// Telas guardadas en el PC: cuando el sitio no responde (p. ej. la operadora bloquea las IP de Cloudflare), el programa
// abre la copia de web/ que va dentro del propio programa (web_local/, la pone copiar_scripts.mjs al empaquetar).
// La copia se sirve con un servidor HTTP propio, solo en 127.0.0.1 y en una puerta libre (no file://: así la página
// sigue aislada con COOP/COEP, que el input() interactivo de Python necesita). Sin proxy: /api/* responde 503 con un
// error claro. En la próxima apertura se vuelve a probar el sitio, y si responde se usa el sitio como siempre.
// Sin Electron aquí: todo se puede probar con node:test.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

export const ESPERA_SITIO = 4000;
export const AVISO_LOCAL = "Sem acesso ao site — usando as telas guardadas no PC";

// ¿responde el sitio? HEAD a la portada con plazo corto. Cualquier respuesta por debajo de 500 cuenta (también 3xx/4xx:
// el sitio está ahí); error de red, plazo agotado o 5xx (el bloqueo a veces llega como página de error) → no.
export async function sitioResponde(url, { espera = ESPERA_SITIO, pedir = fetch } = {}) {
  try {
    const r = await pedir(url, { method: "HEAD", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(espera) });
    try { await r.body?.cancel(); } catch {}
    return r.status > 0 && r.status < 500;
  } catch { return false; }
}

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

// Servidor de la copia: solo 127.0.0.1, puerta libre elegida por el sistema → { origen, puerto, cerrar() }
export function servirTelas(carpeta, { anfitrion = "127.0.0.1" } = {}) {
  const raiz = path.resolve(carpeta);
  let extra = CABECERAS_AISLADA;
  try { const leidas = leerCabecerasSitio(fs.readFileSync(path.join(raiz, "_headers"), "utf8")); if (Object.keys(leidas).length) extra = leidas; } catch {}
  let puerto = 0;
  const servidor = http.createServer(async (req, res) => {
    const base = { ...extra, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" };
    const json = (estado, cuerpo) => {
      res.writeHead(estado, { ...base, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(req.method === "HEAD" ? undefined : JSON.stringify(cuerpo));
    };
    // contra DNS rebinding: solo quien llama a esta misma dirección y puerta
    if (req.headers.host !== `${anfitrion}:${puerto}`) return json(403, { error: "host" });
    let ruta;
    try { ruta = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { return json(400, { error: "ruta" }); }
    // sin internet no hay cuenta, progreso ni IA de la web: un error claro que la página ya sabe mostrar
    if (ruta === "/api" || ruta.startsWith("/api/")) return json(503, { error: "sin_conexion", mensaje: "Sem acesso ao site: esta função precisa de internet." });
    if (req.method !== "GET" && req.method !== "HEAD") return json(405, { error: "metodo" });
    if (ruta === "/sw.js") return json(404, { error: "no_existe" });   // el programa no usa el service worker de la web
    if (ruta.endsWith("/")) ruta += "index.html";
    const archivo = path.resolve(raiz, "." + ruta);
    const partes = path.relative(raiz, archivo).split(path.sep);
    if (ruta.includes("\0") || partes[0] === ".." || path.isAbsolute(path.relative(raiz, archivo)) || partes.some(p => p.startsWith(".") || p === "_headers"))
      return json(404, { error: "no_existe" });
    let datos;
    try { datos = await fs.promises.readFile(archivo); } catch { return json(404, { error: "no_existe" }); }
    res.writeHead(200, { ...base, "Content-Type": TIPOS[path.extname(archivo).toLowerCase()] || "application/octet-stream", "Content-Length": datos.length });
    res.end(req.method === "HEAD" ? undefined : datos);
  });
  return new Promise((ok, mal) => {
    servidor.once("error", mal);
    servidor.listen(0, anfitrion, () => {
      puerto = servidor.address().port;
      ok({ origen: `http://${anfitrion}:${puerto}`, puerto, cerrar: () => new Promise(c => servidor.close(() => c())) });
    });
  });
}

// Qué abrir: el sitio si responde (y no se fuerza CODESTUDIO_LOCAL=1); si no, la copia del PC. Sin copia, el sitio
// (con lo guardado por sin_red.mjs). → { modo: "sitio" | "local", url, origenLocal, cerrar }
export async function elegirTelas({ sitio, carpeta, forzarLocal = false, espera = ESPERA_SITIO, pedir = fetch, registrar = console.log }) {
  const enSitio = { modo: "sitio", url: sitio, origenLocal: null, cerrar: async () => {} };
  if (!forzarLocal && await sitioResponde(sitio, { espera, pedir })) return enSitio;
  if (!carpeta) { registrar("telas: el sitio no responde y no hay copia local; se abre el sitio"); return enSitio; }
  try {
    const s = await servirTelas(carpeta);
    const u = new URL(sitio);
    registrar(`telas: ${forzarLocal ? "CODESTUDIO_LOCAL=1" : "el sitio no responde"}; copia local en ${s.origen}`);
    return { modo: "local", url: s.origen + u.pathname + u.search + u.hash, origenLocal: s.origen, cerrar: s.cerrar };
  } catch (e) { registrar("telas: no se pudo abrir la copia local: " + e.message); return enSitio; }
}

// ¿la dirección es del sitio o, exactamente, del servidor que abrió el programa (misma puerta)? Nada más.
export function crearDelSitio(origenSitio, origenLocal = () => null) {
  return url => {
    let o; try { o = new URL(url).origin; } catch { return false; }
    if (o === origenSitio) return true;
    const local = origenLocal();
    return !!local && o === local;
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
