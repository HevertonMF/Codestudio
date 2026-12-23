// Puente con el PC, parte de la Orquestación: «Meus projetos» y «Baixar projeto».
// Lo usa scripts/orquestracion.mjs, que ya está detrás del Host y del token de scripts/puente_pc.mjs.
//
//   POST /pc/orquestacion/proyectos/abrir {} → { ok: true, ruta }
//        Abre SOLO ~/Codestudio/projetos en el explorador de archivos del sistema (xdg-open con execFile,
//        sin shell). Si la carpeta no existe se crea (~/Codestudio y proyectos, sin seguir enlaces:
//        si alguna de las dos es un enlace simbólico o no es carpeta, 409 proyectos_ruta y no se abre nada).
//   POST /pc/orquestacion/proyectos/descargar { proyecto?: id vinculado, ruta?: carpeta } →
//        { nombre, b64, archivos, bytes } con el .zip del proyecto elegido/actual.
//        Solo se acepta un proyecto vinculado en la puente o una carpeta dentro de ~/Codestudio/projetos
//        (nunca la carpeta proyectos entera, nunca fuera de ella por «..» ni por enlace simbólico).
//        El .zip deja fuera .git, node_modules y todo lo sensible (secretos.mjs: .env*, *.pem, *.key,
//        credenciales, .ssh…), no sigue enlaces simbólicos ni archivos especiales, y se bloquea entero
//        (422 proyecto_secreto, solo archivo:línea:tipo) si un archivo parece llevar una clave o contraseña.
//        Límites: 5000 entradas, 100 MB sin comprimir, 25 MB por archivo, 64 MB de .zip (413 proyecto_limite).
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { entornoProceso } from "./entorno_agente.mjs";
import { esSensible, buscarSecretosEnArchivo } from "./secretos.mjs";

export const MAX_ENTRADAS_ZIP = 5000;
export const MAX_BYTES_ZIP = 100 * 1024 * 1024;
export const MAX_BYTES_ARCHIVO_ZIP = 25 * 1024 * 1024;
export const MAX_BYTES_ZIP_FINAL = 64 * 1024 * 1024;
const MAX_PROFUNDIDAD = 32;
const CARPETAS_FUERA = new Set([".git", "node_modules"]);

const falla = (codigo, status = 400, detalle) =>
  Object.assign(new Error(codigo), { status, ...(detalle ? { detalle } : {}) });

// La carpeta de proyectos se calcula en cada llamada: las pruebas cambian el HOME.
export const carpetaProyectos = () => path.join(os.homedir(), "Codestudio", "projetos");

// Crea ~/Codestudio/projetos si falta, sin seguir enlaces: cada tramo tiene que ser carpeta de verdad.
export function asegurarCarpetaProyectos() {
  const casa = os.homedir();
  let actual = casa;
  for (const tramo of ["Codestudio", "projetos"]) {
    actual = path.join(actual, tramo);
    let st;
    try { st = fs.lstatSync(actual); }
    catch (e) {
      if (e.code !== "ENOENT") throw falla("proyectos_ruta", 409);
      try { fs.mkdirSync(actual, { mode: 0o755 }); } catch { throw falla("proyectos_ruta", 409); }
      st = fs.lstatSync(actual);
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw falla("proyectos_ruta", 409);
  }
  // La ruta real tiene que seguir siendo <HOME real>/Codestudio/projetos (HOME puede ser enlace legítimo).
  const real = fs.realpathSync(actual);
  if (real !== path.join(fs.realpathSync(casa), "Codestudio", "projetos")) throw falla("proyectos_ruta", 409);
  return actual;
}

// Abrir en el explorador del sistema con execFile y un solo argumento (sin shell: nada que inyectar):
// xdg-open en Linux, explorer.exe en Windows (devuelve código 1 aunque abra: se acepta), open en macOS.
// Algunos exploradores dejan el proceso vivo: si a los 1,5 s sigue corriendo se da por abierto y se suelta.
export function comandoAbrirCarpeta(plataforma = process.platform) {
  return plataforma === "win32" ? "explorer.exe" : plataforma === "darwin" ? "open" : "xdg-open";
}
function abrirEnExplorador(ruta) {
  return new Promise((ok, mal) => {
    const hijo = execFile(comandoAbrirCarpeta(), [ruta],
      { env: entornoProceso("herramienta"), timeout: 10_000, windowsHide: true },
      error => { clearTimeout(reloj); if (error && process.platform !== "win32") mal(falla("proyectos_abrir", 503)); else ok(); });
    const reloj = setTimeout(() => { hijo.unref(); ok(); }, 1500);
  });
}

export async function abrirProyectosLocales(abrir = abrirEnExplorador, cuerpo = {}, proyectos, enCurso) {
  // con un proyecto (el de la ejecución abierta) se abre SU carpeta, no la de todos los proyectos; si su trabajo todavía
  // está solo en la rama del flujo (commits que la carpeta no tiene), se abre esa copia de trabajo, donde están los archivos
  if (cuerpo && (typeof cuerpo.proyecto === "string" || typeof cuerpo.ruta === "string")) {
    const { ruta } = resolverProyectoZip(cuerpo, proyectos);
    const worktree = typeof enCurso === "function" ? enCurso(ruta) : null;
    const destino = worktree && cabezaGit(worktree) && cabezaGit(worktree) !== cabezaGit(ruta) ? worktree : ruta;
    await abrir(destino);
    return { ok: true, ruta: destino, ...(destino === worktree ? { en_curso: true } : {}) };
  }
  const ruta = asegurarCarpetaProyectos();
  await abrir(ruta);
  return { ok: true, ruta };
}

// commit actual de una carpeta git (sin shell); null si no se puede leer
function cabezaGit(carpeta) {
  try { return execFileSync("git", ["-C", carpeta, "rev-parse", "HEAD"], { encoding: "utf8", timeout: 10_000, stdio: ["ignore", "pipe", "ignore"] }).trim() || null; }
  catch { return null; }
}

// Qué carpeta se puede comprimir: la del proyecto vinculado o una dentro de ~/Codestudio/projetos.
export function resolverProyectoZip(cuerpo, proyectos) {
  const vinculados = typeof proyectos === "function" ? proyectos() : (proyectos || {});
  const id = typeof cuerpo?.proyecto === "string" ? cuerpo.proyecto : "";
  const vinculado = id ? vinculados[id] : null;
  if (vinculado && typeof vinculado.ruta === "string" && vinculado.ruta) {
    const ruta = carpetaRealSegura(vinculado.ruta);
    // Vinculado por la persona, pero nunca la raíz ni su carpeta personal entera.
    if (ruta === path.parse(ruta).root || ruta === fs.realpathSync(os.homedir())) throw falla("proyecto", 400);
    return { ruta, nombre: nombreSeguro(vinculado.nombre || path.basename(ruta)) };
  }
  const pedida = typeof cuerpo?.ruta === "string" ? cuerpo.ruta : "";
  if (!pedida || pedida.includes("\0")) throw falla("proyecto", 404);
  const base = asegurarCarpetaProyectos();
  const baseReal = fs.realpathSync(base);
  const absoluta = path.resolve(base, pedida);   // «..» y rutas absolutas quedan resueltos aquí
  if (absoluta === base || !absoluta.startsWith(base + path.sep)) throw falla("proyecto", 403);
  const ruta = carpetaRealSegura(absoluta);
  if (ruta === baseReal || !ruta.startsWith(baseReal + path.sep)) throw falla("proyecto", 403);
  return { ruta, nombre: nombreSeguro(path.basename(ruta)) };
}

// Carpeta real sin enlace en el último tramo: el enlace a otra carpeta no se sigue.
function carpetaRealSegura(ruta) {
  let st;
  try { st = fs.lstatSync(ruta); } catch { throw falla("proyecto", 404); }
  if (st.isSymbolicLink() || !st.isDirectory()) throw falla("proyecto", 403);
  return fs.realpathSync(ruta);
}

const nombreSeguro = nombre =>
  String(nombre || "proyecto").replace(/[\\/\0-\x1f\x7f]+/g, "-").replace(/^\.+/, "").slice(0, 80) || "proyecto";

// ---- .zip (deflate con zlib, sin dependencias) ----
const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function fechaDos(fecha) {
  const d = new Date(Math.max(fecha.getTime(), Date.UTC(1980, 0, 1)));
  const hora = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const dia = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { hora, dia };
}

function recogerEntradas(raiz, limites) {
  const entradas = [];
  let bytes = 0;
  const recorrer = (abs, rel, profundidad) => {
    if (profundidad > MAX_PROFUNDIDAD) throw falla("proyecto_limite", 413, "profundidad");
    const hijos = fs.readdirSync(abs, { withFileTypes: true })
      .sort((a, b) => a.name.localeCompare(b.name));
    for (const hijo of hijos) {
      if (hijo.isSymbolicLink()) continue;                       // enlaces: ni se siguen ni entran
      const relHijo = rel ? `${rel}/${hijo.name}` : hijo.name;
      if (CARPETAS_FUERA.has(hijo.name) || esSensible(relHijo)) continue;
      const absHijo = path.join(abs, hijo.name);
      if (hijo.isDirectory()) {
        entradas.push({ rel: relHijo + "/", abs: absHijo, carpeta: true });
        recorrer(absHijo, relHijo, profundidad + 1);
      } else if (hijo.isFile()) {
        const st = fs.lstatSync(absHijo);
        if (!st.isFile()) continue;
        if (st.size > limites.maxArchivo) throw falla("proyecto_limite", 413, "archivo");
        bytes += st.size;
        if (bytes > limites.maxBytes) throw falla("proyecto_limite", 413, "total");
        entradas.push({ rel: relHijo, abs: absHijo, tamano: st.size, mtime: st.mtime, ejecutable: Boolean(st.mode & 0o111) });
      }
      // FIFO, socket o dispositivo: fuera (leerlo podría bloquear la puente).
      if (entradas.length > limites.maxEntradas) throw falla("proyecto_limite", 413, "archivos");
    }
  };
  recorrer(raiz, "", 0);
  return entradas;
}

export function crearZipProyecto({ ruta, nombre }, opciones = {}) {
  const limites = {
    maxEntradas: opciones.maxEntradas ?? MAX_ENTRADAS_ZIP,
    maxBytes: opciones.maxBytes ?? MAX_BYTES_ZIP,
    maxArchivo: opciones.maxArchivo ?? MAX_BYTES_ARCHIVO_ZIP,
    maxZip: opciones.maxZip ?? MAX_BYTES_ZIP_FINAL,
  };
  const entradas = recogerEntradas(ruta, limites);
  const prefijo = nombreSeguro(nombre);
  const locales = [], centrales = [];
  let desplazamiento = 0, archivos = 0, bytes = 0;
  for (const entrada of entradas) {
    // Nombre dentro del .zip: con / siempre; «\» y controles de un nombre Linux no viajan tal cual.
    const nombreZip = `${prefijo}/${entrada.rel.replace(/[\\\0-\x1f\x7f]/g, "_")}`;
    const nombreBuf = Buffer.from(nombreZip, "utf8");
    let datos = Buffer.alloc(0), metodo = 0;
    if (!entrada.carpeta) {
      // O_NOFOLLOW: si el archivo se cambió por un enlace tras el recorrido, no se lee el destino.
      let fd;
      try { fd = fs.openSync(entrada.abs, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0)); }
      catch { throw falla("proyecto", 409, entrada.rel); }
      try {
        const st = fs.fstatSync(fd);
        if (!st.isFile() || st.size > limites.maxArchivo) throw falla("proyecto_limite", 413, "archivo");
        datos = fs.readFileSync(fd);
      } finally { fs.closeSync(fd); }
      const hallados = buscarSecretosEnArchivo(entrada.abs, entrada.rel, 1)
        .filter(h => h.tipo !== "ilegible" && h.tipo !== "binario_grande");
      if (hallados.length)
        throw falla("proyecto_secreto", 422, `${hallados[0].archivo}:${hallados[0].linea}:${hallados[0].tipo}`);
      archivos++; bytes += datos.length;
      metodo = 8;
    }
    const comprimido = metodo === 8 ? zlib.deflateRawSync(datos, { level: 6 }) : datos;
    const crc = crc32(datos);
    const { hora, dia } = fechaDos(entrada.mtime || new Date());
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);                       // nombres en UTF-8
    local.writeUInt16LE(metodo, 8); local.writeUInt16LE(hora, 10); local.writeUInt16LE(dia, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(datos.length, 22); local.writeUInt16LE(nombreBuf.length, 26);
    locales.push(local, nombreBuf, comprimido);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(metodo, 10);
    central.writeUInt16LE(hora, 12); central.writeUInt16LE(dia, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(datos.length, 24); central.writeUInt16LE(nombreBuf.length, 28);
    const permisos = entrada.carpeta ? 0o40755 : entrada.ejecutable ? 0o100755 : 0o100644;
    central.writeUInt32LE((permisos << 16) >>> 0, 38);
    central.writeUInt32LE(desplazamiento, 42);
    centrales.push(central, nombreBuf);
    desplazamiento += local.length + nombreBuf.length + comprimido.length;
    if (desplazamiento > limites.maxZip) throw falla("proyecto_limite", 413, "zip");
  }
  const directorio = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(directorio.length, 12); fin.writeUInt32LE(desplazamiento, 16);
  const zip = Buffer.concat([...locales, directorio, fin]);
  if (zip.length > limites.maxZip) throw falla("proyecto_limite", 413, "zip");
  return { nombre: `${prefijo}.zip`, zip, archivos, bytes };
}

// El trabajo del orquestador vive en la rama orq-… (su propio worktree) hasta integrarse en la carpeta al final:
// mientras el flujo más reciente del proyecto no se integre, «Baixar projeto» baja esa versión en andamento
// (si no, solo salía el README inicial). enCurso(ruta) → carpeta del worktree o null; las mismas reglas del .zip.
export async function descargarProyectoZip(cuerpo, proyectos, enCurso) {
  const proyecto = resolverProyectoZip(cuerpo, proyectos);
  const worktree = typeof enCurso === "function" ? enCurso(proyecto.ruta) : null;
  const elegido = worktree ? { ruta: worktree, nombre: `${proyecto.nombre}-em-andamento` } : proyecto;
  const { nombre, zip, archivos, bytes } = crearZipProyecto(elegido);
  return { nombre, b64: zip.toString("base64"), archivos, bytes, ...(worktree ? { en_curso: true } : {}) };
}

// ---- rutas (las llama orquestracion.mjs antes que las de ejecuciones) ----
export async function atenderProyectosLocales({ req, ruta, responder, leerCuerpo, proyectos, abrir, enCurso }) {
  if (ruta !== "/pc/orquestacion/proyectos/abrir" && ruta !== "/pc/orquestacion/proyectos/descargar") return false;
  try {
    if (req.method !== "POST") return responder(405, { error: "metodo" }), true;
    const cuerpo = await leerCuerpo(req).catch(() => ({}));
    if (ruta.endsWith("/abrir")) responder(200, await abrirProyectosLocales(abrir, cuerpo && typeof cuerpo === "object" ? cuerpo : {}, proyectos, enCurso));
    else responder(200, await descargarProyectoZip(cuerpo && typeof cuerpo === "object" ? cuerpo : {}, proyectos, enCurso));
  } catch (err) {
    responder(err.status || 500, { error: err.status ? err.message : "error", ...(err.detalle ? { detalle: err.detalle } : {}) });
  }
  return true;
}
