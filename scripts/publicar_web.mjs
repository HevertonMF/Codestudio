// «Publicar site»: sube un sitio estático (HTML/CSS/JS, PWA o el dist/ de Vite) a Cloudflare Pages con el wrangler del PC,
// que ya tiene la sesión de la persona. Solo se publica cuando la persona pulsa el botón (nunca solo).
// Cada publicación deja una copia en ~/.local/share/codestudio-publicaciones/<proyecto>/<fecha>/ para poder volver a ella,
// y una línea en .codestudio/publicaciones.json del proyecto (fecha, dirección, commit).
//  - POST /pc/publicar/info {proyecto}            -> { carpeta, nombre, flask, construir, historial, wrangler (true/false; null si --version tardó más de 60 s),
//                                                       archivos (hasta 500, ordenados), totalArchivos, excluidos (hasta 50 sensibles) }
//  - POST /pc/publicar {proyecto, carpeta?, nombre?, construir?, sinConstruir?, ignorarSegredos?} -> { url, registro, salida }
//      sinConstruir: no ejecuta «npm run build» (que corre código del proyecto) y publica la carpeta como está
//      antes de subir se buscan claves en los archivos de texto copiados: si hay, 422 { error: "segredos", achados: [{archivo, linea, tipo}] }
//      y no se publica, salvo con ignorarSegredos: true
//  - POST /pc/publicar/volver {proyecto, indice, ignorarSegredos?} -> publica otra vez la copia guardada de esa versión
//      la copia tiene que estar en la carpeta de historial de ESTE proyecto (la misma que usa publicar) y pasa por la misma
//      búsqueda de claves: si hay, 422 { error: "segredos", achados } y no se publica, salvo con ignorarSegredos: true
//  - POST /pc/publicar/verificar {proyecto, carpeta?} -> portão antes de publicar (no publica nada):
//      { pruebas: { tipo: "pytest"|"junit"|null, ok, total, fallos, resumen }, secretos: [{archivo, linea, tipo}], excluidos: [...] }
//  - POST /pc/publicar/variables {proyecto, accion: "listar"}                -> { proyecto, nombres: [...] }  ({ nombres: [], sinProyecto: true } si aún no existe)
//                                {proyecto, accion: "definir", nombre, valor} -> { ok }   (el valor va por stdin, nunca en argumentos ni en log)
//                                {proyecto, accion: "borrar", nombre}         -> { ok }
//      variables/secretos del proyecto de Cloudflare Pages (wrangler pages secret …), con el nombre del historial o el del proyecto
import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";
import { ejecutarGit } from "./git_seguro.mjs";   // git sin ejecutar nada del .git/config del proyecto
import { buscarSecretosEnArchivo, esSensible as esSensibleComun } from "./secretos.mjs";   // mismas reglas que la revisión antes del commit
import { correrJunitTodas, archivosDePrueba, junitDisponible } from "./java_pruebas.mjs";
import { entornoProceso } from "./entorno_agente.mjs";

const ARCHIVO = path.join(os.homedir(), ".local", "share", "codestudio-publicaciones");
const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(path.delimiter);
// lo que nunca sube a la web (código del servidor, notas, secretos, bases de datos y dependencias)
const NO_SUBIR_DIR = new Set([".git", "node_modules", ".codestudio", "venv", ".venv", "__pycache__", ".idea", ".vscode"]);
const NO_SUBIR = /(\.md|\.py|\.pyc|\.db|\.sqlite3?|\.sql|\.env|\.log|^\.gitignore|^package(-lock)?\.json|^vite\.config\.js)$/i;
// secretos y datos que nunca suben, se miran en cada parte del camino relativo (carpeta o archivo): .env y .env.*, llaves,
// configuración con tokens, carpetas de credenciales, CSV y los archivos auxiliares de SQLite
// la lista común (secretos.mjs) y además las tablas .csv, que en un sitio publicado quedarían a la vista de todos
const esSensible = rel => esSensibleComun(rel) || /\.csv$/i.test(rel);
const MAX_ARCHIVOS = 5000, MAX_LISTA = 500, MAX_EXCLUIDOS = 50;
let publicando = false;

// Bloco 4 (SEC-13): build del proyecto con entorno mínimo; wrangler con el suyo (sesión en el HOME)
const ejecutar = (exe, args, cwd, max = 600_000, tipo = "build") => new Promise(ok => execFile(exe, args, { cwd, timeout: max, maxBuffer: 20_000_000, env: entornoProceso(tipo, { PATH: PATH_COMPLETO, CI: "1" }) },
  (e, out, err) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, tiempoAgotado: !!(e && e.killed), salida: (String(out || "") + String(err || "")).slice(-6000) })));
const nombreCf = n => String(n).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "sitio";

function leerHistorial(raiz) { try { return JSON.parse(fs.readFileSync(path.join(raiz, ".codestudio", "publicaciones.json"), "utf8")); } catch { return []; } }
function guardarHistorial(raiz, h) {
  fs.mkdirSync(path.join(raiz, ".codestudio"), { recursive: true });
  const destino = path.join(raiz, ".codestudio", "publicaciones.json"), tmp = destino + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(h.slice(-50), null, 2)); fs.renameSync(tmp, destino);
}
function info(raiz, nombreProyecto) {
  let pkg = null; try { pkg = JSON.parse(fs.readFileSync(path.join(raiz, "package.json"), "utf8")); } catch {}
  const construir = !!pkg?.scripts?.build;
  const flask = !construir && fs.existsSync(path.join(raiz, "app.py")) && /from\s+flask\s+import|import\s+flask/.test(fs.readFileSync(path.join(raiz, "app.py"), "utf8"));
  const historial = leerHistorial(raiz);
  return { carpeta: construir ? "dist" : ".", nombre: historial.at(-1)?.nombre || nombreCf(nombreProyecto || path.basename(raiz)), construir, flask, historial };
}
// lo que se publicaría de esa carpeta: { archivos: [caminos relativos con «/»], excluidos: [sensibles que se quedan fuera] }
export function listarSitio(origen) {
  const archivos = [], excluidos = [];
  const ir = rel => {
    for (const e of fs.readdirSync(path.join(origen, rel), { withFileTypes: true })) {
      if (e.isSymbolicLink()) continue;
      const r = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory() && NO_SUBIR_DIR.has(e.name)) continue;
      if (esSensible(r)) { excluidos.push(r); continue; }
      if (e.isDirectory()) { ir(r); continue; }
      if (!e.isFile() || NO_SUBIR.test(e.name)) continue;
      archivos.push(r);
      if (archivos.length > MAX_ARCHIVOS) throw Object.assign(new Error("grande"), { status: 413 });
    }
  };
  ir("");
  archivos.sort(); excluidos.sort();
  return { archivos, excluidos };
}
// copia lo que se publica (sin lo de NO_SUBIR ni lo sensible) a la carpeta del historial
function copiarSitio(origen, destino) {
  const { archivos } = listarSitio(origen);
  if (!archivos.includes("index.html")) throw Object.assign(new Error("sin_index"), { status: 400 });
  for (const r of archivos) {
    const d = path.join(destino, ...r.split("/"));
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.copyFileSync(path.join(origen, ...r.split("/")), d);
  }
  return archivos.length;
}
// resumen para la pantalla antes de publicar (si la carpeta aún no existe, p. ej. dist/ sin construir, va vacío)
function resumenArchivos(raiz, carpeta) {
  try {
    const { archivos, excluidos } = listarSitio(dentroReal(raiz, carpeta, { debeExistir: true }));
    return { archivos: archivos.slice(0, MAX_LISTA), totalArchivos: archivos.length, excluidos: excluidos.slice(0, MAX_EXCLUIDOS) };
  } catch (e) {
    if (e.status === 413) return { archivos: [], totalArchivos: MAX_ARCHIVOS + 1, excluidos: [] };
    return { archivos: [], totalArchivos: 0, excluidos: [] };
  }
}
// claves o contraseñas en los archivos de la copia que se va a subir (hasta 20 hallazgos): todos los archivos, leídos en trozos,
// sin saltar los grandes; los binarios hasta LIMITE_BINARIO (secretos.mjs)
export function secretosEnCopia(copia, archivos) {
  const achados = [];
  for (const r of archivos) {
    if (achados.length >= 20) break;
    achados.push(...buscarSecretosEnArchivo(path.join(copia, ...r.split("/")), r, 20 - achados.length));
  }
  return achados;
}

// Bloco 4 (SEC-10): publicar siempre vuelve a barrer. Solo se ignoran los hallazgos exactos
// (archivo:línea:tipo) que ya se enseñaron en «verificar» o en un 422 anterior de esta misma carpeta,
// o los que el pedido trae confirmados uno a uno (segredosConfirmados). Un secreto nuevo o cambiado
// después de confirmar no queda cubierto por el «ignorarSegredos» genérico y vuelve a bloquear.
const confirmacionesSecretos = new Map();   // clave -> { hallazgos: Set, vence }
const claveHallazgo = a => `${a.archivo}:${a.linea}:${a.tipo}`;
function registrarHallazgos(clave, achados) {
  confirmacionesSecretos.set(clave, { hallazgos: new Set(achados.map(claveHallazgo)), vence: Date.now() + 10 * 60_000 });
}
function puedeIgnorarSecretos(clave, c, achados) {
  if (!achados.length) return true;
  const explicitos = Array.isArray(c.segredosConfirmados) ? c.segredosConfirmados
    : Array.isArray(c.achadosConfirmados) ? c.achadosConfirmados : null;
  if (explicitos) {
    const confirmados = new Set(explicitos.filter(a => a && typeof a.archivo === "string").map(claveHallazgo));
    if (achados.every(a => confirmados.has(claveHallazgo(a)))) return true;
  }
  const guardada = confirmacionesSecretos.get(clave);
  if (c.ignorarSegredos === true && guardada && guardada.vence > Date.now()
      && achados.every(a => guardada.hallazgos.has(claveHallazgo(a)))) return true;
  registrarHallazgos(clave, achados);   // estos son los que la pantalla enseña para confirmar
  return false;
}
async function desplegar(carpeta, nombre) {
  await ejecutar("wrangler", ["pages", "project", "create", nombre, "--production-branch", "main"], carpeta, 120_000, "wrangler");   // si ya existe, da error y sigue
  const r = await ejecutar("wrangler", ["pages", "deploy", carpeta, "--project-name", nombre, "--branch", "main", "--commit-dirty=true"], carpeta, 600_000, "wrangler");
  const url = (r.salida.match(/https:\/\/[a-z0-9.-]+\.pages\.dev/gi) || []).pop();
  if (r.codigo !== 0 || !url) throw Object.assign(new Error("publicar"), { status: 502, detalle: r.salida.slice(-1500) });
  return { url, salida: r.salida.slice(-1500) };
}

// carpeta del historial de publicaciones de un proyecto (la usan publicar y volver)
function carpetaHistorial(id) {
  const limpio = String(id).replace(/[^\w-]/g, "");
  if (!limpio) throw Object.assign(new Error("datos"), { status: 400 });
  return path.join(ARCHIVO, limpio);
}
async function publicar(id, raiz, c) {
  const i = info(raiz);
  if (i.flask) throw Object.assign(new Error("flask"), { status: 400 });   // un servidor Flask no corre en Cloudflare Pages
  const nombre = nombreCf(c.nombre || i.nombre);
  let salidaBuild = "";
  if (!c.sinConstruir && (c.construir ?? i.construir)) {
    const b = await ejecutar("npm", ["run", "build"], raiz);
    salidaBuild = b.salida;
    if (b.codigo !== 0) throw Object.assign(new Error("build"), { status: 502, detalle: b.salida.slice(-1500) });
  }
  let origen;
  try { origen = dentroReal(raiz, c.carpeta || i.carpeta, { debeExistir: true }); }
  catch (e) { if (c.sinConstruir && e.status === 404) throw Object.assign(new Error("sin_index"), { status: 400 }); throw e; }   // dist/ aún sin construir
  const fecha = new Date().toISOString().replace(/[:.]/g, "-");
  const copia = path.join(carpetaHistorial(id), fecha);
  const archivos = copiarSitio(origen, copia);
  {
    const { archivos: lista } = listarSitio(copia);
    const achados = secretosEnCopia(copia, lista);
    if (!puedeIgnorarSecretos(raiz, c, achados)) {
      fs.rmSync(copia, { recursive: true, force: true });   // no queda en el historial una copia que no se subió
      throw Object.assign(new Error("segredos"), { status: 422, achados });
    }
  }
  const { url, salida } = await desplegar(copia, nombre);
  const commit = (await ejecutarGit(raiz, ["rev-parse", "--short", "HEAD"], { timeout: 10_000 })).stdout.trim().split("\n")[0];
  const registro = { fecha: Date.now(), url, nombre, archivos, commit: /^[0-9a-f]{4,}$/.test(commit) ? commit : "", copia };
  const historial = leerHistorial(raiz); historial.push(registro); guardarHistorial(raiz, historial);
  return { url, registro, salida: (salidaBuild ? salidaBuild.slice(-1500) + "\n" : "") + salida };
}
async function volver(id, raiz, c) {
  const historial = leerHistorial(raiz), v = historial[Number(c.indice)];
  if (!v || typeof v.copia !== "string" || !v.copia) throw Object.assign(new Error("sesion"), { status: 404 });
  // el historial vive en el proyecto y se puede editar: la copia tiene que estar de verdad (siguiendo enlaces) dentro de la
  // carpeta de historial de este proyecto, no en la de otro ni en cualquier sitio de ARCHIVO
  const base = carpetaHistorial(id);
  let copia, raizHistorial;
  try {
    fs.mkdirSync(base, { recursive: true });
    raizHistorial = fs.realpathSync(base);
    copia = dentroReal(base, path.resolve(v.copia), { debeExistir: true });
  } catch { throw Object.assign(new Error("sesion"), { status: 404 }); }
  if (copia === raizHistorial || !fs.statSync(copia).isDirectory()) throw Object.assign(new Error("sesion"), { status: 404 });
  // la copia guardada pudo cambiar en el disco: misma búsqueda de claves que publicar, siempre
  {
    const achados = secretosEnCopia(copia, listarSitio(copia).archivos);
    if (!puedeIgnorarSecretos(copia, c, achados)) throw Object.assign(new Error("segredos"), { status: 422, achados });
  }
  const nombre = nombreCf(v.nombre || "");
  const { url, salida } = await desplegar(copia, nombre);
  const registro = { ...v, nombre, copia, fecha: Date.now(), url, volverA: v.fecha };
  historial.push(registro); guardarHistorial(raiz, historial);
  return { url, registro, salida };
}

// ---- portão antes de publicar: pruebas del proyecto, claves en lo que subiría y lo que se queda fuera ----
const IGNORAR_PRUEBAS = new Set([".git", "node_modules", ".venv", "venv", "__pycache__", ".codestudio", "dist", "build", "target"]);
function hayPruebasPython(raiz) {
  let hay = false;
  const ir = (dir, n) => {
    if (hay || n > 6) return;
    let entradas; try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      if (e.isDirectory()) { if (!IGNORAR_PRUEBAS.has(e.name)) ir(path.join(dir, e.name), n + 1); }
      else if (e.isFile() && /^test_.*\.py$|_test\.py$/.test(e.name)) { hay = true; return; }
    }
  };
  ir(raiz, 0);
  return hay;
}
const resumenPruebas = (tipo, r) => {
  const fallos = r.resultados.filter(x => x.estado === "fallo").length, total = r.resultados.length;
  if (r.compilacion) return { tipo, ok: false, total, fallos, resumen: "Não compilou: " + r.compilacion.split("\n").find(l => l.trim())?.slice(0, 300) };
  // pytest: código 5 = no encontró pruebas (no bloquea); cualquier otro código distinto de 0 es fallo
  const ok = fallos === 0 && (r.codigo === 0 || (tipo === "pytest" && r.codigo === 5 && total === 0));
  const ultima = String(r.salida || "").trim().split("\n").filter(l => l.trim()).pop() || "";
  return { tipo, ok, total, fallos, resumen: (tipo === "pytest" && ultima ? ultima : `${total - fallos}/${total} testes passaram`).slice(0, 300) };
};
async function verificar(raiz, c, correrPytest) {
  let pruebas = { tipo: null, ok: true, total: 0, fallos: 0, resumen: "Sem testes no projeto." };
  if (hayPruebasPython(raiz)) {
    try { pruebas = resumenPruebas("pytest", await correrPytest(raiz, null)); }
    catch (e) { pruebas = { tipo: "pytest", ok: false, total: 0, fallos: 0, resumen: e.status === 404 ? "pytest não está instalado nas ferramentas do Codestudio." : String(e.message).slice(0, 300) }; }
  } else if (archivosDePrueba(raiz).length) {
    try { pruebas = junitDisponible() ? resumenPruebas("junit", await correrJunitTodas(raiz)) : { tipo: "junit", ok: false, total: 0, fallos: 0, resumen: "JUnit não está instalado nas ferramentas do Codestudio." }; }
    catch (e) { pruebas = { tipo: "junit", ok: false, total: 0, fallos: 0, resumen: String(e.message).slice(0, 300) }; }
  }
  let secretos = [], excluidos = [];
  try {
    const origen = dentroReal(raiz, c.carpeta || info(raiz).carpeta, { debeExistir: true });
    const lista = listarSitio(origen);
    excluidos = lista.excluidos.slice(0, MAX_EXCLUIDOS);
    secretos = secretosEnCopia(origen, lista.archivos);
    registrarHallazgos(raiz, secretos);   // lo enseñado en el portón es lo único que «ignorar» puede cubrir
  } catch (e) { if (e.status !== 404) throw e; }   // carpeta aún sin construir (dist/): no hay nada que revisar; fuera del proyecto: 400
  return { pruebas, secretos, excluidos };
}

// ---- variables y secretos del sitio en Cloudflare Pages ----
const NOMBRE_VARIABLE = /^[A-Z_][A-Z0-9_]{0,63}$/;
// wrangler con el valor por stdin (sin TTY lo lee de ahí); la salida se devuelve sin el valor
const ejecutarConEntrada = (args, cwd, entrada) => new Promise(ok => {
  const hijo = spawn("wrangler", args, { cwd, env: entornoProceso("wrangler", { PATH: PATH_COMPLETO, CI: "1" }), stdio: ["pipe", "pipe", "pipe"] });
  let salida = "";
  const reloj = setTimeout(() => hijo.kill("SIGKILL"), 120_000);
  hijo.stdout.on("data", d => { salida = (salida + d).slice(-6000); });
  hijo.stderr.on("data", d => { salida = (salida + d).slice(-6000); });
  hijo.on("error", e => { clearTimeout(reloj); ok({ codigo: 127, salida: String(e.message) }); });
  hijo.on("close", codigo => { clearTimeout(reloj); ok({ codigo: codigo ?? 1, salida }); });
  hijo.stdin.on("error", () => {});
  hijo.stdin.end(entrada);
});
async function variables(raiz, c) {
  const proyecto = nombreCf(info(raiz).nombre);
  const nombre = String(c.nombre || "");
  if (c.accion === "listar") {
    const r = await ejecutarConEntrada(["pages", "secret", "list", "--project-name", proyecto], raiz, "");   // stdin cerrado: nunca espera una pregunta
    // proyecto que aún no existe en Cloudflare (nunca publicado): lista vacía, no es un error
    if (r.codigo !== 0 && /8000007|not\s*found|could not be found|no such project|does not exist/i.test(r.salida)) return { proyecto, nombres: [], sinProyecto: true };
    if (r.codigo !== 0) throw Object.assign(new Error("publicar"), { status: 502, detalle: r.salida.slice(-1500) });
    return { proyecto, nombres: [...new Set([...r.salida.matchAll(/^\s*-\s*([A-Za-z_][\w]{0,63})\s*:/gm)].map(m => m[1]))] };
  }
  if (!NOMBRE_VARIABLE.test(nombre)) throw Object.assign(new Error("datos"), { status: 400, detalle: "nombre" });
  if (c.accion === "definir") {
    const valor = String(c.valor ?? "");
    if (!valor || valor.length > 5000) throw Object.assign(new Error("datos"), { status: 400, detalle: "valor" });
    const r = await ejecutarConEntrada(["pages", "secret", "put", nombre, "--project-name", proyecto], raiz, valor);
    const salida = r.salida.split(valor).join("•••");
    if (r.codigo !== 0) throw Object.assign(new Error("publicar"), { status: 502, detalle: salida.slice(-1500) });
    return { ok: true };
  }
  if (c.accion === "borrar") {
    // «secret delete» pide confirmación: «y» por stdin
    const r = await ejecutarConEntrada(["pages", "secret", "delete", nombre, "--project-name", proyecto], raiz, "y\n");
    if (r.codigo !== 0) throw Object.assign(new Error("publicar"), { status: 502, detalle: r.salida.slice(-1500) });
    return { ok: true };
  }
  throw Object.assign(new Error("datos"), { status: 400 });
}

export async function atenderPublicar({ req, ruta, responder, leerCuerpo, carpetaDe, correrPytest, confiable = () => true }) {
  if (req.method !== "POST" || !ruta.startsWith("/pc/publicar")) return false;
  const c = await leerCuerpo(req), id = String(c.proyecto || ""), raiz = fs.realpathSync(carpetaDe(id));
  if (ruta === "/pc/publicar/info") {
    // con el PC sin memoria el wrangler tarda: 60 s y, si se agota, null (desconocido) en vez de «no instalado»
    const r = await ejecutar("wrangler", ["--version"], raiz, 60_000, "wrangler");
    const i = info(raiz, c.nombreProyecto);
    if (typeof c.carpeta === "string" && c.carpeta && c.carpeta !== ".") {
      const destino = dentroReal(raiz, c.carpeta, { debeExistir: true });
      if (!fs.statSync(destino).isDirectory()) throw Object.assign(new Error("ruta"), { status: 400 });
      const relativa = path.relative(raiz, destino).split(path.sep).join("/") || ".";
      if (relativa !== i.carpeta) {
        i.nombre = nombreCf(path.basename(destino));
        i.construir = false;
        i.carpeta = relativa;
      }
    }
    return responder(200, { ...i, ...resumenArchivos(raiz, i.carpeta), wrangler: r.tiempoAgotado ? null : r.codigo === 0 }), true;
  }
  // Bloco 1 (SEC-01): verificar corre las pruebas del proyecto y publicar puede correr «npm run build»:
  // el mismo portón de confianza que las tareas, antes de ejecutar nada. «info» solo lee y sigue libre.
  if (ruta !== "/pc/publicar/info" && !confiable(id)) {
    return responder(409, { error: "no_confiable",
      detalle: "Confia neste projeto antes de verificar ou publicar (isso executa código dele)." }), true;
  }
  if (ruta === "/pc/publicar/verificar") return responder(200, await verificar(raiz, c, correrPytest)), true;
  if (ruta === "/pc/publicar/variables") return responder(200, await variables(raiz, c)), true;
  if (ruta !== "/pc/publicar" && ruta !== "/pc/publicar/volver") return false;
  if (publicando) return responder(409, { error: "ocupado" }), true;
  publicando = true;
  try { return responder(200, ruta === "/pc/publicar" ? await publicar(id, raiz, c) : await volver(id, raiz, c)), true; }
  catch (e) { if (e.message === "segredos") return responder(422, { error: "segredos", achados: e.achados }), true; throw e; }
  finally { publicando = false; }
}
