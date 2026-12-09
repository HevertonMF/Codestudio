// Codestudio sin internet: primero la red y, si no hay, la última copia guardada.
// Se guardan solo archivos públicos que el sitio descarga con GET (la página, el editor, Pyodide, Flask de PyPI, fuentes…).
// Nunca se guardan /api/ (cuenta, progreso, sesión), ni peticiones con cookies de sesión en la respuesta, ni trozos (Range).
import { net, protocol } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CARPETA = path.join(os.homedir(), ".cache", "codestudio", "sin-red");
const MAX_ARCHIVO = 60_000_000;
const PUBLICOS = new Set(["cdn.jsdelivr.net", "cdnjs.cloudflare.com", "unpkg.com", "fonts.googleapis.com", "fonts.gstatic.com",
  "pypi.org", "files.pythonhosted.org"]);
const CABECERAS_GUARDADAS = ["content-type", "content-encoding-original", "access-control-allow-origin", "cross-origin-resource-policy", "cache-control"];

// Cada dirección guardada es un par: <clave>.json (url, estado, cabeceras y «cuerpo»: el nombre del archivo del cuerpo)
// y <clave>.<sha256 corto>.cuerpo. Se escribe primero el cuerpo con nombre nuevo, después el .json que apunta a él
// (los dos con temporal + rename) y solo al final se borra el cuerpo anterior: el .json nunca apunta a un cuerpo a medias.
// Al leer, si el cuerpo al que apunta no existe o no tiene el tamaño anotado, esa dirección cuenta como no guardada.
// (Las copias de antes, <clave>.cuerpo sin «cuerpo» en el .json, también se leen.)
export function leerGuardado(base) {
  const meta = JSON.parse(fs.readFileSync(base + ".json", "utf8"));
  const nombre = typeof meta.cuerpo === "string" && /^[0-9a-f]{64}\.[0-9a-f]{16}\.cuerpo$/.test(meta.cuerpo) ? meta.cuerpo : path.basename(base) + ".cuerpo";
  const cuerpo = fs.readFileSync(path.join(path.dirname(base), nombre));
  if (meta.tamano != null && cuerpo.length !== meta.tamano) throw new Error("incompleto");
  return { meta, cuerpo };
}
const atomico = (destino, datos) => { const tmp = `${destino}.tmp-${process.pid}-${Date.now()}`; fs.writeFileSync(tmp, datos); fs.renameSync(tmp, destino); };
export function guardarPar(base, cuerpo, meta) {
  const clave = path.basename(base), carpeta = path.dirname(base);
  let anterior = null; try { anterior = JSON.parse(fs.readFileSync(base + ".json", "utf8")).cuerpo; } catch {}
  const nombre = `${clave}.${crypto.createHash("sha256").update(cuerpo).digest("hex").slice(0, 16)}.cuerpo`;
  atomico(path.join(carpeta, nombre), cuerpo);
  atomico(base + ".json", JSON.stringify({ ...meta, cuerpo: nombre, tamano: cuerpo.length }));
  const viejos = [clave + ".cuerpo", typeof anterior === "string" ? anterior : null];   // el formato antiguo y el cuerpo anterior
  for (const v of viejos) if (v && v !== nombre && /^[0-9a-f]{64}(\.[0-9a-f]{16})?\.cuerpo$/.test(v)) fs.rm(path.join(carpeta, v), { force: true }, () => {});
}

// Lo que ya está guardado para funcionar sin internet (botón «Preparar para o exame»): direcciones y tamaño
export function resumenSinRed() {
  const urls = []; let tamano = 0;
  let nombres = []; try { nombres = fs.readdirSync(CARPETA); } catch {}
  for (const n of nombres) {
    if (!n.endsWith(".json")) continue;
    try {
      const { meta, cuerpo } = leerGuardado(path.join(CARPETA, n.replace(/\.json$/, "")));
      urls.push({ url: String(meta.url), fecha: meta.fecha, tamano: cuerpo.length }); tamano += cuerpo.length;
    } catch {}
  }
  return { total: urls.length, tamano, urls: urls.slice(0, 5000) };
}

// antes(req, pasar): da la primera oportunidad de responder (la IA del PC); null = sigue el camino normal
export function activarSinRed(origenSitio, esquemas = ["https"], antes = null) {
  fs.mkdirSync(CARPETA, { recursive: true });
  const sitio = new URL(origenSitio);
  const clave = url => {
    const u = new URL(url);
    if (u.origin === sitio.origin && (u.pathname === "/" || u.pathname === "/index.html")) u.search = "";   // la portada con ?z=… es la misma
    return crypto.createHash("sha256").update(u.href).digest("hex");
  };
  const guardable = req => {
    if (req.method !== "GET" || req.headers.get("range")) return false;
    const u = new URL(req.url);
    if (u.origin === sitio.origin) return !u.pathname.startsWith("/api/") && u.pathname !== "/sw.js";
    return PUBLICOS.has(u.hostname);
  };
  const pasar = req => net.fetch(req, { bypassCustomProtocolHandlers: true });

  for (const esquema of esquemas) {
    protocol.handle(esquema, async req => {
      const u = new URL(req.url);
      // el aviso «sin conexión» del sitio web no hace falta en el programa: aquí no se registra el service worker
      if (u.origin === sitio.origin && u.pathname === "/sw.js") return new Response("", { status: 404 });
      if (antes && u.origin === sitio.origin && u.pathname.startsWith("/api/")) { const propia = await antes(req, pasar); if (propia) return propia; }
      if (!guardable(req)) return pasar(req);
      const base = path.join(CARPETA, clave(req.url));
      try {
        const r = await pasar(req);
        if (r.ok && !r.headers.get("set-cookie")) {
          const cuerpo = Buffer.from(await r.arrayBuffer());
          if (cuerpo.length <= MAX_ARCHIVO) {
            const cab = {}; for (const n of CABECERAS_GUARDADAS) { const v = r.headers.get(n); if (v) cab[n] = v; }
            // par cuerpo + .json consistente (ver guardarPar): una copia a medias nunca se sirve sin internet
            setImmediate(() => { try { guardarPar(base, cuerpo, { url: req.url, estado: r.status, cab, fecha: Date.now() }); } catch {} });
          }
          return new Response(cuerpo, { status: r.status, statusText: r.statusText, headers: r.headers });
        }
        return r;
      } catch (error) {   // sin red: la copia guardada, si existe
        try {
          const { meta, cuerpo } = leerGuardado(base);
          return new Response(cuerpo, { status: meta.estado, headers: { ...meta.cab, "x-codestudio-copia": "1" } });
        } catch { throw error; }
      }
    });
  }
}
