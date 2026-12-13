// Telas del programa: el programa de Linux abre SIEMPRE la copia de web/ que va dentro de él (web_local/, la pone
// copiar_scripts.mjs al empaquetar), no el sitio. La copia se sirve con un servidor HTTP propio, solo en 127.0.0.1 y en
// una puerta fija (8793; si está ocupada, la siguiente libre), para que la origen no cambie entre aperturas (lo que la
// página guarda en localStorage y la cookie de la sesión siguen ahí). No es file://: así la página sigue aislada con
// COOP/COEP (las cabeceras de web/_headers), que el input() interactivo de Python necesita.
// /api/* NO va a internet: se reenvía al ayudante del PC (127.0.0.1:8790), que corre el propio worker.js del sitio con
// una base SQLite local, el usuario local y la IA del PC (scripts/api_local.mjs). Método, cuerpo y cookies; Origin = la de
// las telas y la clave de este servidor en X-Codestudio-Telas (el ayudante la lee en telas_locales.json); las Set-Cookie
// vuelven sin Domain ni Secure para valer en http://127.0.0.1. Sin ayudante, error claro (502/504 sin_servicio_local).
// Con CODESTUDIO_URL (pruebas y desarrollo) se carga esa dirección como antes. Sin Electron aquí: se prueba con node:test.
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { Readable } from "node:stream";

export const PUERTO_TELAS = 8793;
export const INTENTOS_PUERTO = 20;            // 8793…8812
export const API_LOCAL = "http://127.0.0.1:8790";   // el ayudante del PC (servicio codestudio-openscreen o dentro del programa)
export const ESPERA_API = 300_000;            // hasta las cabeceras de la respuesta (la IA del PC: Claude hasta 240 s)
export const MENSAJE_SIN_SERVICIO = "O serviço local do Codestudio não respondeu. Feche e abra o programa de novo.";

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

// pedido de la página (node) → Request al ayudante: misma ruta y consulta, Origin = la de las telas (el worker local exige
// esa origen en lo que no es GET; el ayudante, en todo), la clave de este servidor, cookies tal cual, cuerpo en stream
export function pedidoAlAyudante(req, destinoApi, origenLocal, clave) {
  const u = new URL(req.url, destinoApi);
  const destino = new URL(u.pathname + u.search, destinoApi);
  const cab = new Headers();
  for (const [n, v] of Object.entries(req.headers)) {
    const k = n.toLowerCase();
    if (NO_REENVIAR.has(k) || k.startsWith("sec-") || k.startsWith(":") || k === "referer" || k === "x-codestudio-telas") continue;
    for (const valor of Array.isArray(v) ? v : [v]) cab.append(k, valor);
  }
  cab.set("Origin", origenLocal);
  cab.set("X-Codestudio-Telas", clave);
  const conCuerpo = req.method !== "GET" && req.method !== "HEAD";
  return new Request(destino, { method: req.method, headers: cab, redirect: "manual",
    ...(conCuerpo ? { body: Readable.toWeb(req), duplex: "half" } : {}) });
}

// Servidor de las telas: solo 127.0.0.1, puerta fija o la siguiente libre → { origen, puerto, clave, cerrar() }
//  - api: el ayudante local (destino de /api/*); null → /api/* responde 503 sin_servicio_local
//  - clave: la que va en X-Codestudio-Telas (al azar si no se da); se anota con la origen para el ayudante
//  - pedir: fetch (otro en las pruebas)
export async function servirTelas(carpeta, { api = null, clave = crypto.randomBytes(32).toString("base64url"), puerto = PUERTO_TELAS,
  intentos = INTENTOS_PUERTO, anfitrion = "127.0.0.1", pedir = fetch, esperaApi = ESPERA_API, registrar = console.log } = {}) {
  const raiz = path.resolve(carpeta);
  const origenApi = api ? new URL(api).origin : null;
  let extra = CABECERAS_AISLADA;
  try { const leidas = leerCabecerasSitio(fs.readFileSync(path.join(raiz, "_headers"), "utf8")); if (Object.keys(leidas).length) extra = leidas; } catch {}
  let puertoUsado = 0, origen = "";
  const base = () => ({ ...extra, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });

  // /api/* → el ayudante local; la página nunca queda esperando: sin ayudante o sin respuesta, un JSON con el error
  async function reenviar(req, res, json) {
    // la sesión local entra sola: solo la propia página (otra web abierta en el navegador no escribe aquí por CSRF).
    // Lo que no es GET/HEAD trae Origin y tiene que ser la de las telas; Sec-Fetch-Site, si viene, de la misma origen.
    const o = req.headers.origin, sitio = req.headers["sec-fetch-site"];
    if ((o ? o !== origen : req.method !== "GET" && req.method !== "HEAD") || (sitio && sitio !== "same-origin" && sitio !== "none"))
      return json(403, { error: "origen" });
    if (!origenApi) return json(503, { error: "sin_servicio_local", mensaje: MENSAJE_SIN_SERVICIO });
    const corte = new AbortController();
    res.on("close", () => { if (!res.writableFinished) corte.abort(); });   // la página desistió: se corta también al ayudante
    const espera = new AbortController();
    const plazo = setTimeout(() => espera.abort(new DOMException("plazo", "TimeoutError")), esperaApi);
    let r;
    try {
      r = await pedir(pedidoAlAyudante(req, origenApi, origen, clave), { redirect: "manual", signal: AbortSignal.any([corte.signal, espera.signal]) });
    } catch (e) {
      if (corte.signal.aborted) return res.destroy();
      const agotado = e?.name === "TimeoutError" || e?.cause?.name === "TimeoutError";
      registrar(`telas: /api sin respuesta del ayudante (${agotado ? "plazo agotado" : e?.cause?.code || e?.message || e})`);
      return json(agotado ? 504 : 502, { error: "sin_servicio_local", mensaje: MENSAJE_SIN_SERVICIO });
    } finally { clearTimeout(plazo); }
    const cab = {};
    r.headers.forEach((v, n) => { if (!NO_DEVOLVER.has(n.toLowerCase())) cab[n] = v; });
    const cookies = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [];
    if (cookies.length) cab["Set-Cookie"] = cookies.map(reescribirCookie);
    // una redirección del ayudante a sí mismo sigue en las telas locales
    if (cab.location) { try { const l = new URL(cab.location, origenApi); if (l.origin === origenApi) cab.location = origen + l.pathname + l.search + l.hash; } catch {} }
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
        origen, puerto: puertoUsado, clave,
        cerrar: () => new Promise(c => { servidor.closeAllConnections?.(); servidor.close(() => c()); }),
      };
    } catch (e) {
      ultimoError = e;
      if (e.code !== "EADDRINUSE" || puerto === 0) break;
    }
  }
  throw ultimoError || new Error("sin puerta libre");
}

// Qué abrir → { modo: "sitio" | "local", url, origenLocal, clave, cerrar }
//  - con CODESTUDIO_URL (urlPrueba): esa dirección, como antes (sin servidor local)
//  - si no: las telas del programa en 127.0.0.1 (siempre), con /api/* en el ayudante local (api);
//    solo si no hay copia o no se puede abrir el servidor, el sitio
export async function elegirTelas({ sitio, carpeta, api = API_LOCAL, urlPrueba = null, registrar = console.log, ...opciones }) {
  const enSitio = url => ({ modo: "sitio", url, origenLocal: null, clave: null, cerrar: async () => {} });
  if (urlPrueba) return enSitio(sitio);
  if (!carpeta) { registrar("telas: no hay copia de las telas en el programa; se abre el sitio"); return enSitio(sitio); }
  try {
    const s = await servirTelas(carpeta, { api, registrar, ...opciones });
    registrar(`telas: las del programa en ${s.origen} (/api → ${new URL(api).origin}, sin internet)`);
    return { modo: "local", url: s.origen + "/", origenLocal: s.origen, clave: s.clave, cerrar: s.cerrar };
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
// con el pid de este programa (la puente deja de aceptarla cuando el programa se cierra, aunque el archivo quede) y la
// clave con la que las telas le pasan /api/* (X-Codestudio-Telas).
export function anotarTelasLocales(archivo, origen, pid = process.pid, clave = null) {
  try {
    if (!origen) { fs.rmSync(archivo, { force: true }); return; }
    fs.mkdirSync(path.dirname(archivo), { recursive: true });
    const tmp = `${archivo}.tmp-${pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(clave ? { origen, pid, clave } : { origen, pid }), { mode: 0o600 });
    fs.renameSync(tmp, archivo);
  } catch (e) { console.error("telas_locales.json:", e.message); }
}
