// Telas del programa: el programa de Linux abre SIEMPRE la copia de web/ que va dentro de él (web_local/, la pone
// copiar_scripts.mjs al empaquetar), no el sitio. La copia se sirve con un servidor HTTP propio, solo en 127.0.0.1 y en
// una puerta fija (8793; si está ocupada, la siguiente libre), para que la origen no cambie entre aperturas (lo que la
// página guarda en localStorage y la cookie de la sesión siguen ahí). No es file://: así la página sigue aislada con
// COOP/COEP (las cabeceras de web/_headers), que el input() interactivo de Python necesita.
// /api/* se reenvía al sitio publicado (cuenta, progreso, ejercicios, IA): método, cuerpo y cookies; las Set-Cookie
// vuelven sin Domain ni Secure para valer en http://127.0.0.1. Sin red, error claro (502/504 sin_conexion).
// Con CODESTUDIO_URL (pruebas y desarrollo) se carga esa dirección como antes. Sin Electron aquí: se prueba con node:test.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";

export const PUERTO_TELAS = 8793;
export const INTENTOS_PUERTO = 20;            // 8793…8812
export const ESPERA_API = 120_000;            // hasta las cabeceras de la respuesta del sitio (la IA tarda)
export const MENSAJE_SIN_CONEXION = "Sem acesso ao site: esta função precisa de internet. Tente de novo em instantes.";

// Las cabeceras de la regla «/*» de web/_headers (formato de Cloudflare): las mismas que el sitio publicado
export function leerCabecerasSitio(texto) {
  const cab = {}; let dentro = false;
  for (const linea of String(texto || "").split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith("#")) continue;
    if (!/^\s/.test(linea)) { dentro = linea.trim() === "/*"; continue; }
    const m = dentro && linea.trim().match(/^([A-Za-z0-9-]+):\s*(.+)$/);
    if (m) cab[m[1]] = m[2].trim();
  }
  return cab;
}
// si no hay _headers en la copia, las del sitio (las mismas de web/_headers)
const CABECERAS_AISLADA = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" };

const TIPOS = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff": "font/woff", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8", ".wasm": "application/wasm",
};

// La carpeta con la copia: la del programa empaquetado (web_local/) o, en desarrollo, la web/ del repositorio
export function carpetaTelas(aqui, existe = fs.existsSync) {
  for (const c of [path.join(aqui, "web_local"), path.join(aqui, "..", "web")]) if (existe(path.join(c, "index.html"))) return c;
  return null;
}

// Set-Cookie del sitio → la misma cookie para http://127.0.0.1: sin Domain (queda en el anfitrión local) ni Secure
// (http); SameSite=None exige Secure, así que pasa a Lax. Nombre, valor, Path, HttpOnly, Max-Age y Expires no cambian.
export function reescribirCookie(cookie) {
  const [par, ...atributos] = String(cookie).split(";");
  const quedan = [];
  for (const a of atributos) {
    const t = a.trim(), nombre = t.split("=")[0].trim().toLowerCase();
    if (!t || nombre === "domain" || nombre === "secure" || nombre === "partitioned") continue;
    quedan.push(nombre === "samesite" && /^samesite\s*=\s*none$/i.test(t) ? "SameSite=Lax" : t);
  }
  return [par.trim(), ...quedan].join("; ");
}

// cabeceras que no se copian entre las dos conexiones (de salto a salto) o que fetch ya resuelve (cuerpo descomprimido)
const NO_REENVIAR = new Set(["host", "connection", "keep-alive", "proxy-connection", "proxy-authorization", "te", "trailer",
  "transfer-encoding", "upgrade", "content-length", "expect", "accept-encoding"]);
const NO_DEVOLVER = new Set(["connection", "keep-alive", "transfer-encoding", "content-encoding", "content-length", "set-cookie",
  "strict-transport-security", "alt-svc", "upgrade", "trailer", "te"]);

// pedido de la página (node) → Request al sitio: misma ruta y consulta, Origin y Referer del sitio (el Worker exige su
// propia origen en lo que no es GET), cookies tal cual, cuerpo en stream
export function pedidoAlSitio(req, origenSitio, origenLocal) {
  const u = new URL(req.url, origenSitio);
  const destino = new URL(u.pathname + u.search, origenSitio);
  const cab = new Headers();
  for (const [n, v] of Object.entries(req.headers)) {
    const k = n.toLowerCase();
    if (NO_REENVIAR.has(k) || k.startsWith("sec-") || k.startsWith(":")) continue;
    for (const valor of Array.isArray(v) ? v : [v]) cab.append(k, valor);
  }
  if (req.headers.origin) cab.set("Origin", origenSitio);
  if (req.headers.referer) {
    try { const r = new URL(req.headers.referer); cab.set("Referer", r.origin === origenLocal ? origenSitio + r.pathname + r.search : origenSitio + "/"); }
    catch { cab.delete("Referer"); }
  }
  const conCuerpo = req.method !== "GET" && req.method !== "HEAD";
  return new Request(destino, { method: req.method, headers: cab, redirect: "manual",
    ...(conCuerpo ? { body: Readable.toWeb(req), duplex: "half" } : {}) });
}

// Servidor de las telas: solo 127.0.0.1, puerta fija o la siguiente libre → { origen, puerto, cerrar() }
//  - sitio: la origen del sitio publicado (destino de /api/*); null → /api/* responde 503 sin_conexion
//  - antes(request, pasar): primera oportunidad de responder un /api/* (la IA del PC, ia_local.mjs); null = al sitio
//  - pedir: fetch (otro en las pruebas)
export async function servirTelas(carpeta, { sitio = null, puerto = PUERTO_TELAS, intentos = INTENTOS_PUERTO, anfitrion = "127.0.0.1",
  antes = null, pedir = fetch, esperaApi = ESPERA_API, registrar = console.log } = {}) {
  const raiz = path.resolve(carpeta);
  const origenSitio = sitio ? new URL(sitio).origin : null;
  let extra = CABECERAS_AISLADA;
  try { const leidas = leerCabecerasSitio(fs.readFileSync(path.join(raiz, "_headers"), "utf8")); if (Object.keys(leidas).length) extra = leidas; } catch {}
  let puertoUsado = 0, origen = "";
  const base = () => ({ ...extra, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });

  // /api/* → sitio (o la IA del PC); la página nunca queda esperando: sin red o sin respuesta, un JSON con el error
  async function reenviar(req, res, json) {
    if (!origenSitio) return json(503, { error: "sin_conexion", mensaje: MENSAJE_SIN_CONEXION });
    const corte = new AbortController();
    res.on("close", () => { if (!res.writableFinished) corte.abort(); });   // la página desistió: se corta también al sitio
    const pasar = (pedido, senal) => {
      const espera = new AbortController();
      const plazo = setTimeout(() => espera.abort(new DOMException("plazo", "TimeoutError")), esperaApi);
      const senales = [corte.signal, espera.signal, senal].filter(Boolean);
      return pedir(pedido, { redirect: "manual", signal: AbortSignal.any(senales) }).finally(() => clearTimeout(plazo));
    };
    let r;
    try {
      const pedido = pedidoAlSitio(req, origenSitio, origen);
      r = (antes && await antes(pedido, pasar)) || await pasar(pedido);
    } catch (e) {
      if (corte.signal.aborted) return res.destroy();
      const agotado = e?.name === "TimeoutError" || e?.cause?.name === "TimeoutError";
      registrar(`telas: /api sin respuesta del sitio (${agotado ? "plazo agotado" : e?.cause?.code || e?.message || e})`);
      return json(agotado ? 504 : 502, { error: "sin_conexion", mensaje: MENSAJE_SIN_CONEXION });
    }
    const cab = {};
    r.headers.forEach((v, n) => { if (!NO_DEVOLVER.has(n.toLowerCase())) cab[n] = v; });
    const cookies = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [];
    if (cookies.length) cab["Set-Cookie"] = cookies.map(reescribirCookie);
    // una redirección del sitio a sí mismo sigue en las telas locales
    if (cab.location) { try { const l = new URL(cab.location, origenSitio); if (l.origin === origenSitio) cab.location = origen + l.pathname + l.search + l.hash; } catch {} }
    res.writeHead(r.status, cab);
    if (!r.body || req.method === "HEAD") { try { await r.body?.cancel(); } catch {} return res.end(); }
    Readable.fromWeb(r.body).on("error", () => res.destroy()).pipe(res);
  }

  const servidor = http.createServer(async (req, res) => {
    const json = (estado, cuerpo) => {
      if (res.headersSent) return res.destroy();
      res.writeHead(estado, { ...base(), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(req.method === "HEAD" ? undefined : JSON.stringify(cuerpo));
    };
    try {
      // contra DNS rebinding: solo quien llama a esta misma dirección y puerta
      if (req.headers.host !== `${anfitrion}:${puertoUsado}`) return json(403, { error: "host" });
      let ruta;
      try { ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return json(400, { error: "ruta" }); }
      if (ruta === "/api" || ruta.startsWith("/api/")) return await reenviar(req, res, json);
      if (req.method !== "GET" && req.method !== "HEAD") return json(405, { error: "metodo" });
      if (ruta === "/sw.js") return json(404, { error: "no_existe" });   // el programa no usa el service worker de la web
      if (ruta.endsWith("/")) ruta += "index.html";
      const archivo = path.resolve(raiz, "." + ruta);
      const relativa = path.relative(raiz, archivo), partes = relativa.split(path.sep);
      if (ruta.includes("\0") || partes[0] === ".." || path.isAbsolute(relativa) || partes.some(p => p.startsWith(".") || p === "_headers"))
        return json(404, { error: "no_existe" });
      let datos;
      try { datos = await fs.promises.readFile(archivo); } catch { return json(404, { error: "no_existe" }); }
      res.writeHead(200, { ...base(), "Content-Type": TIPOS[path.extname(archivo).toLowerCase()] || "application/octet-stream", "Content-Length": datos.length });
      res.end(req.method === "HEAD" ? undefined : datos);
    } catch (e) { registrar("telas: " + (e?.message || e)); json(500, { error: "interno" }); }
  });

  // la puerta fija; si está ocupada (otro programa), la siguiente libre, y queda en el registro
  let ultimoError = null;
  for (let p = puerto; p < puerto + Math.max(1, intentos) && p < 65536; p++) {
    try {
      await new Promise((ok, mal) => {
        const fallo = e => { servidor.off("listening", listo); mal(e); };
        const listo = () => { servidor.off("error", fallo); ok(); };
        servidor.once("error", fallo); servidor.once("listening", listo);
        servidor.listen(p, anfitrion);
      });
      puertoUsado = servidor.address().port;
      origen = `http://${anfitrion}:${puertoUsado}`;
      if (puerto && puertoUsado !== puerto) registrar(`telas: la puerta ${puerto} está ocupada; se usa ${puertoUsado}`);
      return {
        origen, puerto: puertoUsado,
        cerrar: () => new Promise(c => { servidor.closeAllConnections?.(); servidor.close(() => c()); }),
      };
    } catch (e) {
      ultimoError = e;
      if (e.code !== "EADDRINUSE" || puerto === 0) break;
    }
  }
  throw ultimoError || new Error("sin puerta libre");
}

// Qué abrir → { modo: "sitio" | "local", url, origenLocal, cerrar }
//  - con CODESTUDIO_URL (urlPrueba): esa dirección, como antes (sin servidor local)
//  - si no: las telas del programa en 127.0.0.1 (siempre); solo si no hay copia o no se puede abrir el servidor, el sitio
export async function elegirTelas({ sitio, carpeta, urlPrueba = null, registrar = console.log, ...opciones }) {
  const enSitio = url => ({ modo: "sitio", url, origenLocal: null, cerrar: async () => {} });
  if (urlPrueba) return enSitio(sitio);
  if (!carpeta) { registrar("telas: no hay copia de las telas en el programa; se abre el sitio"); return enSitio(sitio); }
  try {
    const s = await servirTelas(carpeta, { sitio, registrar, ...opciones });
    registrar(`telas: las del programa en ${s.origen} (/api → ${new URL(sitio).origin})`);
    return { modo: "local", url: s.origen + "/", origenLocal: s.origen, cerrar: s.cerrar };
  } catch (e) { registrar("telas: no se pudo abrir el servidor de las telas: " + e.message + "; se abre el sitio"); return enSitio(sitio); }
}

// ¿la dirección es de lo que el programa abrió? En modo local SOLO el servidor de este programa (misma puerta exacta);
// en modo sitio, solo el sitio. Nada más.
export function crearDelSitio(origenSitio, origenLocal = () => null) {
  return url => {
    let o; try { o = new URL(url).origin; } catch { return false; }
    const local = origenLocal();
    return local ? o === local : o === origenSitio;
  };
}

// Anota (o borra, con null) la origen local para la puente del PC: ~/.config/codestudio/telas_locales.json, 0600, atómico,
// con el pid de este programa (la puente deja de aceptarla cuando el programa se cierra, aunque el archivo quede).
export function anotarTelasLocales(archivo, origen, pid = process.pid) {
  try {
    if (!origen) { fs.rmSync(archivo, { force: true }); return; }
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    const tmp = `${archivo}.tmp-${pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify({ origen, pid }), { mode: 0o600 });
    fs.renameSync(tmp, archivo);
  } catch (e) { console.error("telas_locales.json:", e.message); }
}
