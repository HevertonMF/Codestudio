// Puente con el PC, parte 2: el editor trabaja directo en las carpetas del disco (como el VS Code) y con una terminal completa.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el token; aquí todas las rutas se comprueban dentro de la carpeta vinculada,
// también siguiendo enlaces simbólicos, y borrar manda a la papelera (gio trash), nunca borra para siempre.
import { spawn, execFile } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

export const IGNORAR = /(^|\/)(node_modules|\.git|__pycache__|\.venv|venv|\.idea|\.vscode|\.mypy_cache|\.pytest_cache)(\/|$)/;
const MAX_ENTRADAS = 50_000, MAX_LEER = 50_000_000;
// IGNORAR y EXT_BINARIAS también los usa la búsqueda en varias carpetas (puente_espacios.mjs)
export const EXT_BINARIAS = /\.(png|jpe?g|gif|webp|ico|bmp|pdf|zip|gz|7z|rar|mp3|mp4|webm|wav|ogg|ttf|otf|woff2?|db|sqlite3?|exe|bin|class|jar|pyc|so|o)$/i;
const error = (codigo, status) => Object.assign(new Error(codigo), { status });

// ruta real dentro de la carpeta del proyecto (sin salir por «..» ni por un enlace simbólico); la usan también
// puente_pc, puente_claude y copias_local
export function dentroReal(raiz, relativa, { debeExistir = false } = {}) {
  const base = fs.realpathSync(raiz), destino = path.resolve(base, String(relativa || ""));
  if (destino !== base && !destino.startsWith(base + path.sep)) throw error("ruta", 400);
  let real = destino;
  try { real = fs.realpathSync(destino); }
  catch {   // todavía no existe: se comprueba la carpeta existente más cercana y se le añade el resto
    if (debeExistir) throw error("no_existe", 404);
    let existente = path.dirname(destino), resto = [path.basename(destino)];
    while (!fs.existsSync(existente)) { resto.unshift(path.basename(existente)); existente = path.dirname(existente); }
    real = path.join(fs.realpathSync(existente), ...resto);
  }
  if (real !== base && !real.startsWith(base + path.sep)) throw error("ruta", 400);
  return real;
}
const relativa = (raiz, absoluta) => path.relative(fs.realpathSync(raiz), absoluta).split(path.sep).join("/");
function esBinario(ruta, primeros) { return EXT_BINARIAS.test(ruta) || (primeros && primeros.includes(0)); }

// ---- árbol, leer, escribir, crear, renombrar, borrar ----
function arbol(raiz) {
  const archivos = [], carpetas = [], pila = [""]; let omitidos = 0;
  while (pila.length) {
    const rel = pila.pop();
    let entradas; try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch { continue; }
    for (const e of entradas) {
      const r = rel ? rel + "/" + e.name : e.name;
      if (IGNORAR.test(r)) { omitidos++; continue; }
      if (archivos.length + carpetas.length >= MAX_ENTRADAS) { omitidos++; continue; }
      if (e.isDirectory()) { carpetas.push(r); pila.push(r); }
      else if (e.isFile() || e.isSymbolicLink()) {
        try { const st = fs.statSync(path.join(raiz, r)); if (st.isFile()) archivos.push({ ruta: r, tam: st.size, mtime: st.mtimeMs, binario: EXT_BINARIAS.test(r) }); } catch {}
      }
    }
  }
  return { archivos: archivos.sort((a, b) => a.ruta.localeCompare(b.ruta)), carpetas: carpetas.sort(), omitidos };
}
function leer(raiz, ruta) {
  const abs = dentroReal(raiz, ruta, { debeExistir: true }), st = fs.statSync(abs);
  if (!st.isFile()) throw error("no_es_archivo", 400);
  if (st.size > MAX_LEER) throw error("grande", 413);
  const buf = fs.readFileSync(abs);
  return esBinario(ruta, buf.subarray(0, 8000)) ? { b64: buf.toString("base64"), mtime: st.mtimeMs, tam: st.size } : { texto: buf.toString("utf8"), mtime: st.mtimeMs, tam: st.size };
}

// ---- leer varios archivos en un solo pedido (la carga en masa del Editor: POST /pc/fs/leer-varios) ----
// Los mismos controles que /pc/fs/leer (dentro de la carpeta también por enlaces simbólicos, MAX_LEER, binario en base64),
// como mucho MAX_LOTE rutas y MAX_LOTE_BYTES por pedido: el primer archivo siempre entra; los que ya no caben vuelven con
// { error: "limite" } y la pantalla los pide aparte. Todo asíncrono y, entre todos los lotes, solo LECTURAS_LOTE_A_LA_VEZ
// lecturas a la vez: el pool de libuv tiene 4 hilos y deben quedar libres para el archivo que la persona abre.
const MAX_LOTE = 100, MAX_LOTE_BYTES = 16_000_000, LECTURAS_LOTE_A_LA_VEZ = 2;
const CODIGOS_LECTURA = new Set(["ruta", "no_existe", "no_es_archivo", "grande", "limite"]);
function limitador(maximo) {
  let activos = 0;
  const cola = [];
  return async tarea => {
    if (activos < maximo) activos++; else await new Promise(ok => cola.push(ok));
    try { return await tarea(); } finally { const siguiente = cola.shift(); if (siguiente) siguiente(); else activos--; }
  };
}
const turnoLote = limitador(LECTURAS_LOTE_A_LA_VEZ);
// como dentroReal(…, { debeExistir: true }), pero sin bloquear; base ya es la ruta real de la carpeta
async function dentroRealExistente(base, relativa) {
  const destino = path.resolve(base, String(relativa || ""));
  if (destino !== base && !destino.startsWith(base + path.sep)) throw error("ruta", 400);
  let real; try { real = await fsp.realpath(destino); } catch { throw error("no_existe", 404); }
  if (real !== base && !real.startsWith(base + path.sep)) throw error("ruta", 400);
  return real;
}
// reservar(tam) dice si todavía cabe en el pedido; sin él (un archivo solo) no hay límite de lote
async function leerAsinc(base, ruta, reservar = () => true) {
  const abs = await dentroRealExistente(base, ruta), st = await fsp.stat(abs);
  if (!st.isFile()) throw error("no_es_archivo", 400);   // antes de abrir: ni carpetas ni FIFOs, que dejarían un hilo esperando
  if (st.size > MAX_LEER) throw error("grande", 413);
  if (!reservar(st.size)) throw error("limite", 413);
  const buf = await fsp.readFile(abs);
  return esBinario(ruta, buf.subarray(0, 8000)) ? { b64: buf.toString("base64"), mtime: st.mtimeMs, tam: st.size } : { texto: buf.toString("utf8"), mtime: st.mtimeMs, tam: st.size };
}
async function leerVarios(raiz, rutas) {
  if (!Array.isArray(rutas) || rutas.length > MAX_LOTE || !rutas.every(r => typeof r === "string" && r.length <= 4096))
    throw Object.assign(error("datos", 400), { detalle: "rutas" });
  const base = await fsp.realpath(raiz), archivos = Object.create(null);   // sin prototipo: una ruta «__proto__» es una ruta más
  let total = 0, alguno = false;
  const reservar = tam => {
    if (alguno && total + tam > MAX_LOTE_BYTES) return false;
    alguno = true; total += tam; return true;
  };
  await Promise.all([...new Set(rutas)].map(ruta => turnoLote(async () => {
    try { archivos[ruta] = await leerAsinc(base, ruta, reservar); }
    catch (e) { archivos[ruta] = { error: CODIGOS_LECTURA.has(e.message) ? e.message : "lectura" }; }
  })));
  return { archivos };
}
function escribir(raiz, c) {
  const abs = dentroReal(raiz, c.ruta);
  if (c.mtimeEsperado != null && fs.existsSync(abs) && Math.abs(fs.statSync(abs).mtimeMs - Number(c.mtimeEsperado)) > 1) throw error("cambiado", 409);   // otro programa lo cambió
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, c.b64 != null ? Buffer.from(String(c.b64), "base64") : String(c.texto ?? ""));
  return { mtime: fs.statSync(abs).mtimeMs };
}
function crear(raiz, c) {
  const abs = dentroReal(raiz, c.ruta);
  if (fs.existsSync(abs)) throw error("existe", 409);
  if (c.carpeta) fs.mkdirSync(abs, { recursive: true }); else { fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, ""); }
  return { ok: true };
}
function renombrar(raiz, c) {
  const de = dentroReal(raiz, c.de, { debeExistir: true }), a = dentroReal(raiz, c.a);
  if (fs.existsSync(a)) throw error("existe", 409);
  fs.mkdirSync(path.dirname(a), { recursive: true }); fs.renameSync(de, a);
  return { ok: true };
}
const borrar = (raiz, c) => new Promise((ok, mal) => {
  const abs = dentroReal(raiz, c.ruta, { debeExistir: true });
  if (abs === fs.realpathSync(raiz)) return mal(error("ruta", 400));
  execFile("gio", ["trash", "--", abs], e => (e ? mal(Object.assign(error("papelera", 500), { detalle: String(e.message).slice(0, 300) })) : ok({ ok: true })));
});

// ---- vigilar cambios del disco (SSE) ----
function vigilar(raiz, req, res, cabeceras) {
  res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const pendientes = new Map(); let reloj = null;
  const enviar = () => {
    for (const [ruta, tipo] of pendientes) {
      let mtime = null; try { mtime = fs.statSync(path.join(raiz, ruta)).mtimeMs; } catch {}
      res.write(`data: ${JSON.stringify({ t: "cambio", ruta, tipo: mtime == null ? "borrado" : tipo, mtime })}\n\n`);
    }
    pendientes.clear(); reloj = null;
  };
  let vigia;
  try {
    vigia = fs.watch(raiz, { recursive: true }, (tipo, nombre) => {
      if (!nombre) return;
      const ruta = String(nombre).split(path.sep).join("/");
      if (IGNORAR.test(ruta)) return;
      pendientes.set(ruta, tipo === "rename" ? "creado" : "modificado");
      reloj ||= setTimeout(enviar, 150);
    });
  } catch (e) { res.write(`data: ${JSON.stringify({ t: "error", d: e.message })}\n\n`); return res.end(); }
  const latido = setInterval(() => res.write(": vivo\n\n"), 25_000);
  req.on("close", () => { clearInterval(latido); clearTimeout(reloj); vigia.close(); });
}

// ---- terminal completa: bash interactivo dentro de una pseudo-terminal (el programa «script» de util-linux) ----
const terminales = new Map(); let siguienteTerminal = 1;
function abrirTerminal(raiz, c) {
  if ([...terminales.values()].filter(x => !x.fin).length >= 6) throw error("ocupado", 409);
  const cols = Math.min(400, Math.max(20, Number(c.cols) || 100)), filas = Math.min(200, Math.max(5, Number(c.rows) || 30));
  const hijo = spawn("script", ["-qfec", `stty cols ${cols} rows ${filas}; exec bash -i`, "/dev/null"], {
    cwd: raiz, detached: true, env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", COLUMNS: String(cols), LINES: String(filas) } });
  const id = String(siguienteTerminal++), t = { hijo, trozos: [], oyentes: new Set(), fin: false, total: 0 };
  const emitir = ev => { t.trozos.push(ev); t.total += ev.b64?.length || 0; while (t.total > 2_000_000 && t.trozos.length > 1) t.total -= t.trozos.shift().b64?.length || 0; for (const o of t.oyentes) o(ev); };
  hijo.stdout.on("data", d => emitir({ t: "out", b64: d.toString("base64") }));
  hijo.stderr.on("data", d => emitir({ t: "out", b64: d.toString("base64") }));
  hijo.on("close", codigo => { t.fin = true; emitir({ t: "fin", codigo: codigo ?? -1 }); setTimeout(() => terminales.delete(id), 60_000); });
  terminales.set(id, t);
  return { id };
}
const terminal = id => { const t = terminales.get(String(id || "")); if (!t) throw error("terminal", 404); return t; };
// el tamaño se cambia en el pts del bash hijo y se avisa con SIGWINCH al grupo que está en primer plano
function cambiarTamano(t, c) {
  const cols = Math.min(400, Math.max(20, Number(c.cols) || 100)), filas = Math.min(200, Math.max(5, Number(c.rows) || 30));
  return new Promise(ok => execFile("pgrep", ["-P", String(t.hijo.pid)], (e, salida) => {
    const bash = String(salida || "").trim().split("\n")[0];
    if (!bash) return ok({ ok: false });
    let pts; try { pts = fs.readlinkSync(`/proc/${bash}/fd/0`); } catch { return ok({ ok: false }); }
    if (!/^\/dev\/pts\/\d+$/.test(pts)) return ok({ ok: false });
    execFile("stty", ["-F", pts, "cols", String(cols), "rows", String(filas)], () => {
      execFile("ps", ["-o", "tpgid=", "-p", bash], (e2, grupo) => {
        const g = Number(String(grupo).trim());
        try { if (g > 0) process.kill(-g, "SIGWINCH"); else process.kill(Number(bash), "SIGWINCH"); } catch {}
        ok({ ok: true });
      });
    });
  }));
}

// ---- rutas /pc/fs/… y /pc/pty/… ----
export async function atenderDisco({ req, res, ruta, url, responder, leerCuerpo, carpetaDe, cabeceras }) {
  if (!ruta.startsWith("/pc/fs/") && !ruta.startsWith("/pc/pty/")) return false;
  const get = req.method === "GET", post = req.method === "POST";
  if (get && ruta === "/pc/fs/arbol") return responder(200, arbol(carpetaDe(url.searchParams.get("proyecto")))), true;
  if (get && ruta === "/pc/fs/vigilar") return vigilar(fs.realpathSync(carpetaDe(url.searchParams.get("proyecto"))), req, res, cabeceras), true;
  if (get && ruta === "/pc/pty/salida") {
    const t = terminal(url.searchParams.get("id"));
    res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const enviar = ev => res.write(`data: ${JSON.stringify(ev)}\n\n`);
    for (const ev of t.trozos) enviar(ev);
    if (t.fin) return res.end(), true;
    const oyente = ev => { enviar(ev); if (ev.t === "fin") res.end(); };
    t.oyentes.add(oyente); req.on("close", () => t.oyentes.delete(oyente));
    return true;
  }
  if (!post) return false;
  const c = await leerCuerpo(req);
  switch (ruta) {
    case "/pc/fs/leer": return responder(200, leer(carpetaDe(c.proyecto), c.ruta)), true;
    case "/pc/fs/leer-varios": return responder(200, await leerVarios(carpetaDe(c.proyecto), c.rutas)), true;
    case "/pc/fs/escribir": return responder(200, escribir(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/crear": return responder(200, crear(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/renombrar": return responder(200, renombrar(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/borrar": return responder(200, await borrar(carpetaDe(c.proyecto), c)), true;
    case "/pc/pty/abrir": return responder(200, abrirTerminal(carpetaDe(c.proyecto), c)), true;
    case "/pc/pty/escribir": { const t = terminal(c.id); if (!t.fin) t.hijo.stdin.write(String(c.datos ?? "")); return responder(200, { ok: true }), true; }
    case "/pc/pty/tamano": return responder(200, await cambiarTamano(terminal(c.id), c)), true;
    case "/pc/pty/cerrar": { const t = terminal(c.id); try { process.kill(-t.hijo.pid, "SIGHUP"); } catch {} return responder(200, { ok: true }), true; }
  }
  return false;
}
