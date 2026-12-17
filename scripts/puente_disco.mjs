// Puente con el PC, parte 2: el editor trabaja directo en las carpetas del disco (como el VS Code) y con una terminal completa.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el token; aquí todas las rutas se comprueban dentro de la carpeta vinculada,
// también siguiendo enlaces simbólicos, y borrar manda a la papelera del proyecto (.codestudio/lixeira, se puede deshacer);
// vaciarla la manda a la papelera del sistema (gio trash): nunca borra para siempre.
import { spawn, execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Worker } from "node:worker_threads";
import { ejecutarGit } from "./git_seguro.mjs";
import { entornoProceso } from "./entorno_agente.mjs";

export const IGNORAR = /(^|\/)(node_modules|\.git|__pycache__|\.venv|venv|\.idea|\.vscode|\.mypy_cache|\.pytest_cache|\.codestudio\/lixeira)(\/|$)/;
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
// El árbol y las lecturas no bloquean el event loop: en NTFS por FUSE (~/SSD) un árbol síncrono tardaba 0,6–1,2 s
// y en ese tiempo el ayudante no atendía nada. El trabajo en masa (árbol y lotes) va por turnoDisco: como mucho
// 2 operaciones a la vez, para que el pool de libuv (4 hilos) tenga sitio para el archivo que la persona abre;
// /pc/fs/leer (un archivo, el que se ve) no espera turno.
function limitador(maximo) {
  let activos = 0;
  const cola = [];
  return async tarea => {
    if (activos < maximo) activos++; else await new Promise(ok => cola.push(ok));
    try { return await tarea(); } finally { const siguiente = cola.shift(); if (siguiente) siguiente(); else activos--; }
  };
}
const OPERACIONES_EN_MASA_A_LA_VEZ = 2, turnoDisco = limitador(OPERACIONES_EN_MASA_A_LA_VEZ);
async function arbol(raiz) {
  const archivos = [], carpetas = []; let omitidos = 0, contadas = 0;
  let baseReal = raiz; try { baseReal = await fsp.realpath(raiz); } catch {}
  async function recorrer(rel) {
    let entradas; try { entradas = await turnoDisco(() => fsp.readdir(path.join(raiz, rel), { withFileTypes: true })); } catch { return; }
    const tareas = [];
    for (const e of entradas) {
      const r = rel ? rel + "/" + e.name : e.name;
      if (IGNORAR.test(r)) { omitidos++; continue; }
      if (contadas >= MAX_ENTRADAS) { omitidos++; continue; }
      if (e.isDirectory()) { contadas++; carpetas.push(r); tareas.push(recorrer(r)); }
      else if (e.isFile() || e.isSymbolicLink()) {
        contadas++;
        tareas.push(turnoDisco(async () => {
          // Bloco 4 (SEC-14): un enlace simbólico solo entra si su destino real sigue dentro del proyecto;
          // antes el stat lo seguía y el árbol enseñaba archivos de fuera (leerlos ya estaba bloqueado).
          if (e.isSymbolicLink()) {
            const real = await fsp.realpath(path.join(raiz, r));
            if (real !== baseReal && !real.startsWith(baseReal + path.sep)) throw error("ruta", 400);
          }
          return fsp.stat(path.join(raiz, r));
        }).then(st => {
          if (st.isFile()) archivos.push({ ruta: r, tam: st.size, mtime: st.mtimeMs, binario: EXT_BINARIAS.test(r) }); else contadas--;
        }, () => { contadas--; }));
      }
    }
    await Promise.all(tareas);
  }
  await recorrer("");
  // .codestudio que solo guarda la papelera (ignorada) no se muestra como carpeta vacía
  if (carpetas.includes(".codestudio") && !carpetas.some(c => c.startsWith(".codestudio/")) && !archivos.some(a => a.ruta.startsWith(".codestudio/")))
    carpetas.splice(carpetas.indexOf(".codestudio"), 1);
  return { archivos: archivos.sort((a, b) => a.ruta.localeCompare(b.ruta)), carpetas: carpetas.sort(), omitidos };
}

// ---- leer varios archivos en un solo pedido (la carga en masa del Editor: POST /pc/fs/leer-varios) ----
// Los mismos controles que /pc/fs/leer (dentro de la carpeta también por enlaces simbólicos, MAX_LEER, binario en base64),
// como mucho MAX_LOTE rutas y MAX_LOTE_BYTES por pedido: el primer archivo siempre entra; los que ya no caben vuelven con
// { error: "limite" } y la pantalla los pide aparte. Todo asíncrono y, entre todos los lotes, solo OPERACIONES_EN_MASA_A_LA_VEZ
// lecturas a la vez (turnoDisco, el mismo del árbol): el pool de libuv tiene 4 hilos y deben quedar libres para el archivo
// que la persona abre.
const MAX_LOTE = 100, MAX_LOTE_BYTES = 16_000_000;
const CODIGOS_LECTURA = new Set(["ruta", "no_existe", "no_es_archivo", "grande", "limite"]);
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
  await Promise.all([...new Set(rutas)].map(ruta => turnoDisco(async () => {
    try { archivos[ruta] = await leerAsinc(base, ruta, reservar); }
    catch (e) { archivos[ruta] = { error: CODIGOS_LECTURA.has(e.message) ? e.message : "lectura" }; }
  })));
  return { archivos };
}
const leer = async (raiz, ruta) => leerAsinc(await fsp.realpath(raiz), ruta);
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
// ---- papelera del proyecto (Lixeira): borrar mueve a <proyecto>/.codestudio/lixeira/<id>/<nombre> ----
// Así el programa puede deshacer el borrado. En el mismo disco es un rename (instantáneo, también en NTFS por FUSE).
// indice.json guarda { id, ruta, nombre, tipo: "archivo"|"carpeta", tam, fecha } de cada elemento. Vaciar la manda a la
// papelera del sistema (gio trash): nada se borra para siempre. La carpeta queda fuera del árbol, de la búsqueda y de
// git (en .git/info/exclude, sin tocar el .gitignore de la persona).
export const CARPETA_LIXEIRA = ".codestudio/lixeira";
const ID_LIXEIRA = /^[a-z0-9]{6,20}-[a-f0-9]{6}$/, MAX_CONTAR = 20_000;
const turnoLixeira = new Map();   // una operación de papelera a la vez por proyecto (el índice se reescribe entero)
function enTurnoLixeira(base, tarea) {
  if (!turnoLixeira.has(base)) turnoLixeira.set(base, limitador(1));
  return turnoLixeira.get(base)(tarea);
}
const papeleraSistema = abs => new Promise((ok, mal) =>
  execFile("gio", ["trash", "--", abs], { env: entornoProceso("herramienta") }, e => (e ? mal(Object.assign(error("papelera", 500), { detalle: String(e.message).slice(0, 300) })) : ok())));
function rutaLixeira(raiz) {
  const dir = dentroReal(raiz, CARPETA_LIXEIRA);   // .codestudio no puede ser un enlace que salga del proyecto
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
const rutaIndice = dir => path.join(dir, "indice.json");
function leerIndice(dir) {
  try { const lista = JSON.parse(fs.readFileSync(rutaIndice(dir), "utf8")); return Array.isArray(lista) ? lista.filter(x => x && ID_LIXEIRA.test(x.id)) : []; }
  catch { return []; }
}
function guardarIndice(dir, lista) {
  const destino = rutaIndice(dir), temporal = destino + ".tmp";
  fs.writeFileSync(temporal, JSON.stringify(lista, null, 1) + "\n"); fs.renameSync(temporal, destino);
}
const nombreSeguro = nombre => typeof nombre === "string" && nombre && nombre !== "." && nombre !== ".." && !/[\/\\\0]/.test(nombre);
function idLixeira(c) {
  const id = String(c.id ?? "");
  if (!ID_LIXEIRA.test(id)) throw error("id", 400);
  return id;
}
// tamaño de una carpeta (hasta MAX_CONTAR entradas: node_modules no debe colgar el borrado)
async function tamanoTotal(abs) {
  let total = 0, vistas = 0;
  async function ir(ruta) {
    if (vistas++ > MAX_CONTAR) return;
    let st; try { st = await fsp.lstat(ruta); } catch { return; }
    if (!st.isDirectory()) { total += st.size; return; }
    let nombres; try { nombres = await fsp.readdir(ruta); } catch { return; }
    for (const n of nombres) await ir(path.join(ruta, n));
  }
  await ir(abs);
  return total;
}
// .codestudio/lixeira/ en .git/info/exclude del repositorio (una vez por carpeta y proceso)
const excluidas = new Set();
async function excluirDeGit(base) {
  if (excluidas.has(base)) return;
  excluidas.add(base);
  // Bloco 4 (SEC-14): git siempre por el camino seguro y el destino se valida antes de escribir.
  // Un .git forjado puede hacer que «--git-path info/exclude» apunte fuera del proyecto: solo se escribe
  // si el archivo real queda dentro de la carpeta del proyecto (repositorio normal). En un worktree con
  // el gitdir fuera no se escribe nada: la papelera funciona igual, solo puede salir en «git status».
  const r = await ejecutarGit(base, ["rev-parse", "--git-path", "info/exclude"], { timeout: 5000 }).catch(() => null);
  if (!r || r.codigo !== 0) return;   // no es un repositorio
  try {
    const baseReal = fs.realpathSync(base);
    const archivo = path.resolve(baseReal, String(r.stdout).trim());
    if (path.basename(archivo) !== "exclude" || path.basename(path.dirname(archivo)) !== "info") return;
    const padre = path.dirname(archivo);
    const padreReal = fs.existsSync(padre) ? fs.realpathSync(padre) : padre;
    if (padreReal !== baseReal && !padreReal.startsWith(baseReal + path.sep)) return;
    if (fs.existsSync(archivo) && fs.lstatSync(archivo).isSymbolicLink()) return;
    const actual = fs.existsSync(archivo) ? fs.readFileSync(archivo, "utf8") : "";
    if (!actual.split(/\r?\n/).includes(CARPETA_LIXEIRA + "/")) {
      fs.mkdirSync(padre, { recursive: true });
      fs.appendFileSync(archivo, (actual && !actual.endsWith("\n") ? "\n" : "") + "# papelera del proyecto (Codestudio)\n" + CARPETA_LIXEIRA + "/\n");
    }
  } catch {}
}
// la ruta que se mueve: la carpeta padre real + el nombre tal cual (un enlace simbólico se mueve él, no su destino)
function origenSinSeguirEnlace(raiz, relativaPedida) {
  const destinoReal = dentroReal(raiz, relativaPedida, { debeExistir: true }), base = fs.realpathSync(raiz);
  const normal = path.normalize(String(relativaPedida || "")).replace(/[\/\\]+$/, "");
  const nombre = path.basename(normal);
  if (!normal || normal === "." || !nombreSeguro(nombre)) throw error("ruta", 400);
  const padre = dentroReal(raiz, path.dirname(normal), { debeExistir: true });
  const origen = path.join(padre, nombre);
  if (origen === base || destinoReal === base) throw error("ruta", 400);
  return { origen, nombre, base };
}
async function borrar(raiz, c) {
  const { origen, nombre, base } = origenSinSeguirEnlace(raiz, c.ruta);
  const lixeira = path.join(base, ...CARPETA_LIXEIRA.split("/"));
  const codestudio = path.dirname(lixeira);
  // dentro de la papelera no se borra; .codestudio entero (contiene la papelera) va a la papelera del sistema, como antes
  if (origen === lixeira || origen.startsWith(lixeira + path.sep)) throw error("ruta", 400);
  if (origen === codestudio) { await papeleraSistema(origen); return { ok: true, sistema: true }; }
  return enTurnoLixeira(base, async () => {
    const st = await fsp.lstat(origen).catch(() => { throw error("no_existe", 404); });
    const dir = rutaLixeira(raiz);
    await excluirDeGit(base);
    const id = Date.now().toString(36) + "-" + crypto.randomBytes(3).toString("hex");
    const carpetaId = path.join(dir, id);
    fs.mkdirSync(carpetaId);
    try { await fsp.rename(origen, path.join(carpetaId, nombre)); }
    catch (e) {
      fs.rmdirSync(carpetaId);
      if (e.code === "EXDEV") { await papeleraSistema(origen); return { ok: true, sistema: true }; }   // otro disco (un montaje dentro del proyecto)
      throw e;
    }
    const elemento = { id, ruta: relativa(raiz, origen), nombre, tipo: st.isDirectory() ? "carpeta" : "archivo",
      tam: st.isDirectory() ? await tamanoTotal(path.join(carpetaId, nombre)) : st.size, fecha: new Date().toISOString() };
    guardarIndice(dir, [...leerIndice(dir), elemento]);
    return { ok: true, ...elemento };
  });
}
function listarLixeira(raiz) {
  const base = fs.realpathSync(raiz), dir = path.join(base, ...CARPETA_LIXEIRA.split("/"));
  if (!fs.existsSync(dir)) return { elementos: [] };
  dentroReal(raiz, CARPETA_LIXEIRA);
  const elementos = leerIndice(dir).filter(x => nombreSeguro(x.nombre) && fs.existsSync(path.join(dir, x.id, x.nombre)))
    .map(({ id, ruta, nombre, tipo, tam, fecha }) => ({ id, ruta, nombre, tipo, tam, fecha }))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return { elementos };
}
// «nombre (restaurado).ext», y si también existe «nombre (restaurado 2).ext»…
function rutaLibre(abs, carpeta) {
  if (!fs.existsSync(abs) && !esEnlace(abs)) return abs;
  const dir = path.dirname(abs), nombre = path.basename(abs);
  const punto = carpeta ? -1 : nombre.lastIndexOf(".");
  const [raizNombre, extension] = punto > 0 ? [nombre.slice(0, punto), nombre.slice(punto)] : [nombre, ""];
  for (let n = 1; n < 1000; n++) {
    const candidata = path.join(dir, `${raizNombre} (restaurado${n > 1 ? " " + n : ""})${extension}`);
    if (!fs.existsSync(candidata) && !esEnlace(candidata)) return candidata;
  }
  throw error("existe", 409);
}
function esEnlace(abs) { try { return fs.lstatSync(abs).isSymbolicLink(); } catch { return false; } }
function restaurar(raiz, c) {
  const id = idLixeira(c), base = fs.realpathSync(raiz);
  return enTurnoLixeira(base, async () => {
    const dir = rutaLixeira(raiz), lista = leerIndice(dir), elemento = lista.find(x => x.id === id);
    if (!elemento || !nombreSeguro(elemento.nombre)) throw error("no_existe", 404);
    const guardado = path.join(dir, id, elemento.nombre);
    if (!fs.existsSync(guardado) && !esEnlace(guardado)) throw error("no_existe", 404);
    const pedido = dentroReal(raiz, elemento.ruta);   // la ruta del índice también se comprueba: nunca fuera del proyecto
    const lixeira = path.join(base, ...CARPETA_LIXEIRA.split("/"));
    if (pedido === base || pedido === lixeira || pedido.startsWith(lixeira + path.sep)) throw error("ruta", 400);
    fs.mkdirSync(path.dirname(pedido), { recursive: true });
    const destino = rutaLibre(pedido, elemento.tipo === "carpeta");
    await fsp.rename(guardado, destino);
    try { fs.rmdirSync(path.join(dir, id)); } catch {}
    guardarIndice(dir, lista.filter(x => x.id !== id));
    return { ok: true, ruta: relativa(raiz, destino), renombrado: destino !== pedido };
  });
}
function vaciar(raiz, c) {
  const base = fs.realpathSync(raiz), uno = c.id != null ? idLixeira(c) : null;
  return enTurnoLixeira(base, async () => {
    const dir = rutaLixeira(raiz), lista = leerIndice(dir), quedan = [];
    let enviados = 0, fallo = null;
    for (const elemento of lista) {
      if (uno && elemento.id !== uno) { quedan.push(elemento); continue; }
      const guardado = path.join(dir, elemento.id, String(elemento.nombre));
      try {
        if (nombreSeguro(elemento.nombre) && (fs.existsSync(guardado) || esEnlace(guardado))) { await papeleraSistema(guardado); enviados++; }
        try { fs.rmdirSync(path.join(dir, elemento.id)); } catch {}   // la carpeta del id ya está vacía
      } catch (e) { fallo ||= e; quedan.push(elemento); }
    }
    if (uno && !lista.some(x => x.id === uno)) throw error("no_existe", 404);
    guardarIndice(dir, quedan);
    if (fallo) throw fallo;
    return { ok: true, enviados };
  });
}

// ---- vigilar cambios del disco (SSE) ----
// hilo del vigía: solo fs.watch recursivo y reenvío de los eventos
const CODIGO_VIGIA = `
const { parentPort, workerData } = require("node:worker_threads");
const fs = require("node:fs");
try {
  fs.watch(workerData.raiz, { recursive: true }, (tipo, nombre) => { if (nombre) parentPort.postMessage({ tipo, nombre: String(nombre) }); });
} catch (e) { parentPort.postMessage({ error: e.message }); }
`;
function vigilar(raiz, req, res, cabeceras) {
  res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const pendientes = new Map(); let reloj = null, cerrado = false;
  const enviar = async () => {   // stat asíncrono: en NTFS cada uno cuesta y el ayudante sigue atendiendo mientras tanto
    const cambios = [...pendientes]; pendientes.clear(); reloj = null;
    for (const [ruta, tipo] of cambios) {
      const mtime = await fsp.stat(path.join(raiz, ruta)).then(st => st.mtimeMs, () => null);
      if (cerrado) return;
      res.write(`data: ${JSON.stringify({ t: "cambio", ruta, tipo: mtime == null ? "borrado" : tipo, mtime })}\n\n`);
    }
  };
  // fs.watch recursivo en Linux recorre todas las carpetas de forma síncrona (en NTFS, segundos): va en un hilo aparte
  // para que el ayudante siga atendiendo mientras tanto
  const vigia = new Worker(CODIGO_VIGIA, { eval: true, workerData: { raiz } });
  let latido = null;
  const terminar = () => { cerrado = true; clearInterval(latido); clearTimeout(reloj); void vigia.terminate(); };
  vigia.on("message", m => {
    if (cerrado) return;
    if (m.error) { res.write(`data: ${JSON.stringify({ t: "error", d: m.error })}\n\n`); terminar(); return res.end(); }
    if (!m.nombre) return;
    const ruta = m.nombre.split(path.sep).join("/");
    if (IGNORAR.test(ruta)) return;
    pendientes.set(ruta, m.tipo === "rename" ? "creado" : "modificado");
    reloj ||= setTimeout(enviar, 150);
  });
  vigia.on("error", e => { if (cerrado) return; res.write(`data: ${JSON.stringify({ t: "error", d: e.message })}\n\n`); terminar(); res.end(); });
  latido = setInterval(() => res.write(": vivo\n\n"), 25_000);
  req.on("close", terminar);
}

// ---- terminal completa: bash interactivo dentro de una pseudo-terminal (el programa «script» de util-linux) ----
const terminales = new Map();
function abrirTerminal(raiz, c) {
  if ([...terminales.values()].filter(x => !x.fin).length >= 6) throw error("ocupado", 409);
  const cols = Math.min(400, Math.max(20, Number(c.cols) || 100)), filas = Math.min(200, Math.max(5, Number(c.rows) || 30));
  const hijo = spawn("script", ["-qfec", `stty cols ${cols} rows ${filas}; exec bash -i`, "/dev/null"], {
    cwd: raiz, detached: true, env: entornoProceso("pty", { TERM: "xterm-256color", COLORTERM: "truecolor", COLUMNS: String(cols), LINES: String(filas) }) });
  // Bloco 4 (SEC-09): id aleatorio, no secuencial (el bilhete SSE no debe poder adivinar el recurso)
  const id = crypto.randomBytes(12).toString("base64url"), t = { hijo, trozos: [], oyentes: new Set(), fin: false, total: 0 };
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
  return new Promise(ok => execFile("pgrep", ["-P", String(t.hijo.pid)], { env: entornoProceso("herramienta") }, (e, salida) => {
    const bash = String(salida || "").trim().split("\n")[0];
    if (!bash) return ok({ ok: false });
    let pts; try { pts = fs.readlinkSync(`/proc/${bash}/fd/0`); } catch { return ok({ ok: false }); }
    if (!/^\/dev\/pts\/\d+$/.test(pts)) return ok({ ok: false });
    execFile("stty", ["-F", pts, "cols", String(cols), "rows", String(filas)], { env: entornoProceso("herramienta") }, () => {
      execFile("ps", ["-o", "tpgid=", "-p", bash], { env: entornoProceso("herramienta") }, (e2, grupo) => {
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
  if (get && ruta === "/pc/fs/arbol") return responder(200, await arbol(carpetaDe(url.searchParams.get("proyecto")))), true;
  if (get && ruta === "/pc/fs/lixeira") return responder(200, listarLixeira(carpetaDe(url.searchParams.get("proyecto")))), true;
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
    case "/pc/fs/leer": return responder(200, await leer(carpetaDe(c.proyecto), c.ruta)), true;
    case "/pc/fs/leer-varios": return responder(200, await leerVarios(carpetaDe(c.proyecto), c.rutas)), true;
    case "/pc/fs/escribir": return responder(200, escribir(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/crear": return responder(200, crear(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/renombrar": return responder(200, renombrar(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/borrar": return responder(200, await borrar(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/lixeira/restaurar": return responder(200, await restaurar(carpetaDe(c.proyecto), c)), true;
    case "/pc/fs/lixeira/esvaziar": return responder(200, await vaciar(carpetaDe(c.proyecto), c)), true;
    case "/pc/pty/abrir": return responder(200, abrirTerminal(carpetaDe(c.proyecto), c)), true;
    case "/pc/pty/escribir": { const t = terminal(c.id); if (!t.fin) t.hijo.stdin.write(String(c.datos ?? "")); return responder(200, { ok: true }), true; }
    case "/pc/pty/tamano": return responder(200, await cambiarTamano(terminal(c.id), c)), true;
    case "/pc/pty/cerrar": { const t = terminal(c.id); try { process.kill(-t.hijo.pid, "SIGHUP"); } catch {} return responder(200, { ok: true }), true; }
  }
  return false;
}
