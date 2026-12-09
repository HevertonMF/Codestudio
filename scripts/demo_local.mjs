// Resumen del proyecto y servidor de demostración para la publicación automática (vídeo del RESULTADO, no del editor).
//  - GET  /pc/proyecto/resumen?proyecto=        -> { entrada, tipo, titulo, descripcion, tecnologias, finalizado, guion? }
//      tipo: "web" | "flask" | "python" | "java" | "node" | "desconocido"; entrada relativa a la raíz ("" si no hay)
//      finalizado y guion vienen de .codestudio/publicacion.json (no se ejecuta nada del proyecto)
//  - POST /pc/proyecto/publicacion {proyecto, finalizado?, guion?} -> { ok, finalizado, guion? }
//      guion = { pasos:[{tipo:"abrir"|"clic"|"escribir"|"esperar"|"rolar", selector?, texto?, ms?, leyenda?}] (≤30), ruta?:"/…" };
//      guion:null lo borra; datos inválidos -> 400 { error:"datos", detalle }
//  - POST /pc/demo/iniciar {proyecto} -> { url, id, tipo }   (un servidor por proyecto: si ya hay uno, devuelve ese)
//      web: servidor de archivos de solo lectura en este proceso (nunca .env/.git/.codestudio ni nada que empiece por «.»,
//           ni bancos .db/.sqlite, ni enlaces que salgan de la carpeta); no ejecuta nada del proyecto
//      flask: python -m flask --app <entrada> run (python del .venv si existe); node: npm start (o node <main>)
//           ambos ejecutan código del proyecto: solo con el proyecto confiable (huella de las tareas), si no 409 «no_confiable»
//      espera a que el puerto responda (20 s, si no 504 «demo_tiempo»; si el proceso muere antes, 502 «demo_fallo»)
//  - POST /pc/demo/parar {id} -> { ok }
//  Todo escucha solo en 127.0.0.1; cada servidor se para solo a los 15 min y cuando el ayudante sale.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";
import { pythonDelProyecto } from "./venv_python.mjs";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
const IGNORADAS = new Set(["node_modules", "dist", "build", "out", "target", ".git", ".venv", "venv", "env", "__pycache__", ".codestudio", ".next", "coverage", "videos"]);
const DURACION_DEMO = 15 * 60_000, ESPERA_PUERTO = 20_000;
const fallo = (mensaje, status, detalle) => Object.assign(new Error(mensaje), { status, detalle });

// ---- lectura del proyecto ----
const leer = (raiz, rel, max = 400_000) => {
  try { const abs = dentroReal(raiz, rel, { debeExistir: true }); const st = fs.statSync(abs);
    return st.isFile() && st.size <= max ? fs.readFileSync(abs, "utf8") : null; } catch { return null; }
};
const leerJson = (raiz, rel) => { const t = leer(raiz, rel); if (t == null) return null; try { return JSON.parse(t); } catch { return null; } };

// archivos del proyecto (relativos, con «/»), por anchura: los menos profundos primero; sin carpetas pesadas ni ocultas
function archivosDe(raiz, { profundidad = 5, maximo = 4000 } = {}) {
  const lista = [], cola = [["", 0]];
  while (cola.length && lista.length < maximo) {
    const [rel, nivel] = cola.shift();
    let entradas; try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch { continue; }
    entradas.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entradas) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isFile()) lista.push(r);
      else if (e.isDirectory() && nivel < profundidad && !IGNORADAS.has(e.name) && !e.name.startsWith(".")) cola.push([r, nivel + 1]);
    }
  }
  return lista;
}
const profundidadDe = r => r.split("/").length;
const usaFlask = texto => /^\s*(from\s+flask\s+import|import\s+flask\b)/m.test(texto || "");

// paquetes conocidos -> nombre que se muestra
const PAQUETES_PY = { flask: "Flask", django: "Django", fastapi: "FastAPI", sqlalchemy: "SQLAlchemy", "flask-sqlalchemy": "SQLAlchemy",
  pymysql: "MySQL", "mysql-connector-python": "MySQL", mysqlclient: "MySQL", "psycopg2": "PostgreSQL", "psycopg2-binary": "PostgreSQL",
  pandas: "pandas", numpy: "NumPy", pytest: "pytest", requests: "Requests", jinja2: "Jinja", "flask-login": "Flask-Login", streamlit: "Streamlit" };
const PAQUETES_NODE = { react: "React", "react-dom": "React", vue: "Vue", svelte: "Svelte", "@angular/core": "Angular", next: "Next.js",
  express: "Express", vite: "Vite", typescript: "TypeScript", tailwindcss: "Tailwind CSS", "better-sqlite3": "SQLite", sqlite3: "SQLite",
  mysql: "MySQL", mysql2: "MySQL", pg: "PostgreSQL", mongoose: "MongoDB", "socket.io": "Socket.IO", electron: "Electron", jest: "Jest",
  vitest: "Vitest", "chart.js": "Chart.js", three: "Three.js", bootstrap: "Bootstrap", "react-native": "React Native", expo: "Expo" };

function tecnologiasDe(raiz, archivos, pkg) {
  const t = [], poner = n => { if (n && !t.includes(n)) t.push(n); };
  const ext = new Set(archivos.map(a => (a.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase()));
  if (archivos.some(a => a.endsWith(".py"))) poner("Python");
  const req = leer(raiz, "requirements.txt");
  if (req) for (const linea of req.split(/\r?\n/)) {
    const nombre = linea.trim().split(/[\s<>=!~;\[#]/)[0].toLowerCase();
    poner(PAQUETES_PY[nombre]);
  }
  for (const a of archivos.filter(a => a.endsWith(".py")).slice(0, 60)) {   // imports (solo leer, nunca ejecutar)
    const texto = leer(raiz, a, 200_000) || "";
    if (usaFlask(texto)) poner("Flask");
    if (/^\s*import\s+sqlite3|^\s*from\s+sqlite3\s+import/m.test(texto)) poner("SQLite");
    if (/^\s*(import|from)\s+(pymysql|mysql\.connector|MySQLdb)\b/m.test(texto)) poner("MySQL");
  }
  if (pkg) {
    poner("Node.js");
    for (const n of Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) })) poner(PAQUETES_NODE[n]);
  }
  if (ext.has("java") || archivos.includes("pom.xml")) poner("Java");
  if (archivos.includes("pom.xml")) poner("Maven");
  if (archivos.some(a => /(^|\/)build\.gradle(\.kts)?$/.test(a))) poner("Gradle");
  if (ext.has("ts") || ext.has("tsx")) poner("TypeScript");
  if (ext.has("html")) poner("HTML");
  if (ext.has("css")) poner("CSS");
  if (ext.has("js") || ext.has("mjs") || ext.has("jsx")) poner("JavaScript");
  if (ext.has("db") || ext.has("sqlite") || ext.has("sqlite3")) poner("SQLite");
  if (ext.has("sql") && !t.includes("MySQL") && !t.includes("SQLite") && !t.includes("PostgreSQL")) poner("SQL");
  return t.slice(0, 20);
}

// entrada y tipo: Flask > Node (start/main) > web (index.html) > Python > Java
function entradaDe(raiz, archivos, pkg) {
  const py = archivos.filter(a => a.endsWith(".py")).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  const preferidos = ["app.py", "main.py", "run.py", "wsgi.py", "server.py", "src/app.py", "app/__init__.py"];
  for (const a of [...preferidos.filter(p => py.includes(p)), ...py.slice(0, 40)])
    if (usaFlask(leer(raiz, a, 200_000)) && /Flask\s*\(/.test(leer(raiz, a, 200_000) || "")) return { tipo: "flask", entrada: a };
  if (pkg) {
    const main = typeof pkg.main === "string" ? pkg.main.replace(/^\.\//, "") : "";
    if (pkg.scripts?.start || (main && /\.(c|m)?js$/.test(main) && archivos.includes(main)))
      return { tipo: "node", entrada: main && archivos.includes(main) ? main : "package.json" };
  }
  const html = archivos.filter(a => /(^|\/)index\.html?$/i.test(a)).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  if (html.length) return { tipo: "web", entrada: html[0] };
  const pyPrincipal = preferidos.find(p => py.includes(p)) || py.find(a => /__name__\s*==\s*["']__main__["']/.test(leer(raiz, a, 200_000) || "")) || py[0];
  if (pyPrincipal) return { tipo: "python", entrada: pyPrincipal };
  const java = archivos.filter(a => a.endsWith(".java")).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  const main = java.find(a => /(^|\/)Main\.java$/.test(a)) || java.find(a => /public\s+static\s+void\s+main\s*\(/.test(leer(raiz, a, 200_000) || ""));
  if (main || archivos.includes("pom.xml")) return { tipo: "java", entrada: main || "pom.xml" };
  const otroHtml = archivos.filter(a => /\.html?$/i.test(a)).sort((a, b) => profundidadDe(a) - profundidadDe(b))[0];
  if (otroHtml) return { tipo: "web", entrada: otroHtml };
  return { tipo: "desconocido", entrada: "" };
}

// título y descripción: README (primer «# » y primer párrafo), si no package.json, si no el nombre de la carpeta
const limpiarMd = s => String(s).replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/[*_`]+/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
function textosDe(raiz, archivos, pkg) {
  const nombreReadme = archivos.find(a => /^readme(\.(md|markdown|txt))?$/i.test(a));
  let titulo = "", descripcion = "";
  const readme = nombreReadme ? leer(raiz, nombreReadme, 200_000) : null;
  if (readme) {
    const lineas = readme.replace(/\r/g, "").split("\n");
    const iTitulo = lineas.findIndex(l => /^#\s+\S/.test(l));
    if (iTitulo >= 0) titulo = limpiarMd(lineas[iTitulo].replace(/^#\s+/, ""));
    const parrafo = [];
    for (const l of lineas.slice(iTitulo + 1)) {
      const s = l.trim();
      if (!s) { if (parrafo.length) break; continue; }
      if (/^(#|```|[-*_]{3,}$|\||>)/.test(s) || /^(\[!\[|!\[|<img|<p\b|<div\b)/i.test(s)) { if (parrafo.length) break; continue; }
      parrafo.push(s);
    }
    descripcion = limpiarMd(parrafo.join(" "));
  }
  if (!titulo && typeof pkg?.name === "string") titulo = pkg.name;
  if (!descripcion && typeof pkg?.description === "string") descripcion = pkg.description.trim();
  if (!titulo) titulo = path.basename(raiz);
  return { titulo: titulo.slice(0, 200), descripcion: descripcion.slice(0, 1000) };
}

// ---- .codestudio/publicacion.json ----
const TIPOS_PASO = new Set(["abrir", "clic", "escribir", "esperar", "rolar"]);
function validarGuion(g) {
  if (!g || typeof g !== "object" || Array.isArray(g)) throw fallo("datos", 400, "guion");
  if (!Array.isArray(g.pasos) || g.pasos.length > 30) throw fallo("datos", 400, "pasos");
  const texto = (v, max, campo) => { if (v == null) return undefined; if (typeof v !== "string" || v.length > max) throw fallo("datos", 400, campo); return v; };
  const pasos = g.pasos.map((p, i) => {
    if (!p || typeof p !== "object" || !TIPOS_PASO.has(p.tipo)) throw fallo("datos", 400, `pasos[${i}].tipo`);
    const paso = { tipo: p.tipo, selector: texto(p.selector, 500, `pasos[${i}].selector`), texto: texto(p.texto, 2000, `pasos[${i}].texto`),
      leyenda: texto(p.leyenda, 300, `pasos[${i}].leyenda`) };
    if (p.ms != null) { if (!Number.isInteger(p.ms) || p.ms < 0 || p.ms > 60_000) throw fallo("datos", 400, `pasos[${i}].ms`); paso.ms = p.ms; }
    if ((p.tipo === "clic" || p.tipo === "escribir") && !paso.selector) throw fallo("datos", 400, `pasos[${i}].selector`);
    if (p.tipo === "escribir" && paso.texto == null) throw fallo("datos", 400, `pasos[${i}].texto`);
    return Object.fromEntries(Object.entries(paso).filter(([, v]) => v !== undefined));
  });
  const guion = { pasos };
  if (g.ruta != null) {   // camino de la página dentro del mismo servidor: «/…», nunca «//otro-sitio» ni un esquema
    if (typeof g.ruta !== "string" || g.ruta.length > 500 || !/^\/(?![\/\\])[^\s]*$/.test(g.ruta)) throw fallo("datos", 400, "ruta");
    guion.ruta = g.ruta;
  }
  return guion;
}
function leerPublicacion(raiz) {
  const j = leerJson(raiz, ".codestudio/publicacion.json") || {};
  let guion; try { if (j.guion) guion = validarGuion(j.guion); } catch {}   // un archivo editado a mano con errores: sin guion
  return { finalizado: j.finalizado === true, ...(guion ? { guion } : {}) };
}
function guardarPublicacion(raiz, c) {
  const actual = leerPublicacion(raiz), nuevo = { ...actual };
  if (c.finalizado !== undefined) { if (typeof c.finalizado !== "boolean") throw fallo("datos", 400, "finalizado"); nuevo.finalizado = c.finalizado; }
  if (c.guion === null) delete nuevo.guion; else if (c.guion !== undefined) nuevo.guion = validarGuion(c.guion);
  const carpeta = dentroReal(raiz, ".codestudio");
  if (fs.lstatSync(carpeta, { throwIfNoEntry: false })?.isSymbolicLink()) throw fallo("ruta", 400);
  fs.mkdirSync(carpeta, { recursive: true });
  const destino = dentroReal(raiz, ".codestudio/publicacion.json");
  // temporal con O_EXCL y rename: si publicacion.json es un enlace, se reemplaza el enlace, nunca se escribe en su destino
  const tmp = path.join(carpeta, `.publicacion-${crypto.randomBytes(6).toString("hex")}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(nuevo, null, 2) + "\n", { flag: "wx", mode: 0o644 });
  fs.renameSync(tmp, destino);
  return { ok: true, ...nuevo };
}

export function resumenProyecto(raiz) {
  const archivos = archivosDe(raiz), pkg = archivos.includes("package.json") ? leerJson(raiz, "package.json") : null;
  return { ...entradaDe(raiz, archivos, pkg), ...textosDe(raiz, archivos, pkg), tecnologias: tecnologiasDe(raiz, archivos, pkg), ...leerPublicacion(raiz) };
}

// ---- servidores de demostración ----
const arrancando = new Map();   // proyecto -> promesa del arranque en curso
const demos = new Map();   // id -> { proyecto, tipo, url, puerto, hijo?, servidor?, reloj, salida }
const puertoLibre = () => new Promise((ok, mal) => {
  const s = net.createServer(); s.unref(); s.on("error", mal);
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); });
});
const responde = puerto => new Promise(ok => {
  const r = http.get({ host: "127.0.0.1", port: puerto, path: "/", timeout: 1500 }, res => { res.resume(); ok(true); });
  r.on("error", () => ok(false)); r.on("timeout", () => { r.destroy(); ok(false); });
});

const TIPOS_MIME = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf",
  mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", txt: "text/plain; charset=utf-8", map: "application/json",
  wasm: "application/wasm", xml: "application/xml", pdf: "application/pdf", md: "text/plain; charset=utf-8", csv: "text/csv; charset=utf-8" };
const PROHIBIDO = /\.(db|sqlite3?|db-journal|db-wal|db-shm|env|pem|key|p12|pfx|crt|sql)$/i;

// servidor de archivos de solo lectura: GET/HEAD, Host 127.0.0.1/localhost del propio puerto, nada oculto ni fuera de la carpeta
function servidorEstatico(base, puerto) {
  const servidor = http.createServer((req, res) => {
    const cabeceras = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
    const negar = (codigo, texto) => { res.writeHead(codigo, { ...cabeceras, "Content-Type": "text/plain; charset=utf-8" }); res.end(texto); };
    if (!new RegExp(`^(127\\.0\\.0\\.1|localhost):${puerto}$`).test(String(req.headers.host || ""))) return negar(403, "host");
    if (req.method !== "GET" && req.method !== "HEAD") return negar(405, "solo lectura");
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname).replace(/^\/+/, ""); } catch { return negar(400, "ruta"); }
    const partes = rel.split("/").filter(Boolean);
    if (rel.includes("\0") || partes.some(p => p.startsWith(".") || p === "..") || PROHIBIDO.test(rel)) return negar(404, "no encontrado");
    let abs;
    try {
      abs = dentroReal(base, partes.join("/"), { debeExistir: true });
      if (fs.statSync(abs).isDirectory()) abs = dentroReal(base, [...partes, "index.html"].join("/"), { debeExistir: true });
      if (!fs.statSync(abs).isFile() || PROHIBIDO.test(abs)) throw new Error();
    } catch { return negar(404, "no encontrado"); }
    const ext = (abs.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
    res.writeHead(200, { ...cabeceras, "Content-Type": TIPOS_MIME[ext] || "application/octet-stream", "Content-Length": fs.statSync(abs).size });
    if (req.method === "HEAD") return res.end();
    fs.createReadStream(abs).on("error", () => res.destroy()).pipe(res);
  });
  return new Promise((ok, mal) => { servidor.on("error", mal); servidor.listen(puerto, "127.0.0.1", () => ok(servidor)); });
}

function pararDemo(id) {
  const d = demos.get(id); if (!d) return false;
  demos.delete(id); clearTimeout(d.reloj);
  if (d.servidor) { d.servidor.close(); d.servidor.closeAllConnections?.(); }
  if (d.hijo && d.hijo.exitCode == null) { try { process.kill(-d.hijo.pid, "SIGTERM"); } catch { try { d.hijo.kill("SIGTERM"); } catch {} }
    const h = d.hijo; setTimeout(() => { try { process.kill(-h.pid, "SIGKILL"); } catch {} }, 3000).unref(); }
  return true;
}
// al salir el ayudante (reinicio por scripts cambiados, cierre del programa) no queda ningún servidor colgado
process.on("exit", () => { for (const d of demos.values()) if (d.hijo) { try { process.kill(-d.hijo.pid, "SIGKILL"); } catch {} } });

async function iniciarDemo(id, raiz, confiable) {
  for (const [idDemo, d] of demos) if (d.proyecto === id) {   // uno por proyecto: si sigue vivo, el mismo; se renueva el plazo
    clearTimeout(d.reloj); d.reloj = setTimeout(() => pararDemo(idDemo), DURACION_DEMO); d.reloj.unref?.();
    return { url: d.url, id: idDemo, tipo: d.tipo };
  }
  const { tipo, entrada } = resumenProyecto(raiz);
  if (!["web", "flask", "node"].includes(tipo)) throw fallo("sin_servidor", 400, tipo);
  if (tipo !== "web" && !confiable()) throw fallo("no_confiable", 409);
  const puerto = await puertoLibre(), idDemo = crypto.randomBytes(8).toString("hex");
  const d = { proyecto: id, tipo, puerto, url: `http://127.0.0.1:${puerto}/`, salida: "" };
  if (tipo === "web") {
    const base = path.dirname(dentroReal(raiz, entrada, { debeExistir: true }));
    d.servidor = await servidorEstatico(base, puerto);
    const archivo = path.basename(entrada);
    if (!/^index\.html?$/i.test(archivo)) d.url += encodeURIComponent(archivo);
  } else {
    let exe, args;
    if (tipo === "flask") { exe = pythonDelProyecto(raiz) || "python3"; args = ["-m", "flask", "--app", entrada, "run", "--host", "127.0.0.1", "--port", String(puerto), "--no-debugger", "--no-reload"]; }
    else {
      const pkg = leerJson(raiz, "package.json") || {};
      if (pkg.scripts?.start) { exe = "npm"; args = ["start"]; } else { exe = "node"; args = [entrada]; }
    }
    d.hijo = spawn(exe, args, { cwd: raiz, detached: true, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PATH: PATH_COMPLETO, PORT: String(puerto), HOST: "127.0.0.1", FLASK_RUN_HOST: "127.0.0.1", BROWSER: "none",
        PYTHONUNBUFFERED: "1", PYTHONDONTWRITEBYTECODE: "1", FLASK_DEBUG: "0", NO_COLOR: "1", FORCE_COLOR: "0" } });
    const guardar = t => { d.salida = (d.salida + t).slice(-4000); };
    d.hijo.stdout.on("data", guardar); d.hijo.stderr.on("data", guardar); d.hijo.on("error", e => guardar(String(e.message)));
    d.hijo.on("close", () => { if (demos.get(idDemo) === d) pararDemo(idDemo); });
  }
  demos.set(idDemo, d);
  d.reloj = setTimeout(() => pararDemo(idDemo), DURACION_DEMO); d.reloj.unref?.();
  const limite = Date.now() + ESPERA_PUERTO;
  while (Date.now() < limite) {
    if (await responde(puerto)) return { url: d.url, id: idDemo, tipo };
    if (d.hijo && (d.hijo.exitCode != null || d.hijo.signalCode != null || !demos.has(idDemo))) { pararDemo(idDemo); throw fallo("demo_fallo", 502, d.salida.slice(-1500)); }
    await new Promise(r => setTimeout(r, 300));
  }
  pararDemo(idDemo);
  throw fallo("demo_tiempo", 504, d.salida.slice(-1500));
}

// confiable(id) -> true si la huella de las tareas está aprobada (la da puente_pc.mjs)
export async function atenderDemo({ req, ruta, url, responder, leerCuerpo, carpetaDe, confiable }) {
  if (req.method === "GET" && ruta === "/pc/proyecto/resumen")
    return responder(200, resumenProyecto(fs.realpathSync(carpetaDe(url.searchParams.get("proyecto"))))), true;
  if (req.method === "POST" && ruta === "/pc/proyecto/publicacion") {
    const c = await leerCuerpo(req);
    return responder(200, guardarPublicacion(fs.realpathSync(carpetaDe(c.proyecto)), c)), true;
  }
  if (req.method === "POST" && ruta === "/pc/demo/iniciar") {
    const c = await leerCuerpo(req), id = String(c.proyecto || ""), raiz = fs.realpathSync(carpetaDe(id));
    // dos pedidos a la vez para el mismo proyecto esperan el mismo arranque (nunca dos servidores)
    if (!arrancando.has(id)) arrancando.set(id, iniciarDemo(id, raiz, () => confiable(id)).finally(() => arrancando.delete(id)));
    return responder(200, await arrancando.get(id)), true;
  }
  if (req.method === "POST" && ruta === "/pc/demo/parar") {
    const c = await leerCuerpo(req);
    return responder(200, { ok: pararDemo(String(c.id || "")) }), true;
  }
  return false;
}
