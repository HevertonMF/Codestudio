// Puntos de restauración automáticos de las carpetas del PC (copia de seguridad para volver atrás).
// Cada carpeta tiene un repositorio Git APARTE en ~/.local/share/codestudio-copias/<id>.git: no toca el .git del proyecto
// ni deja archivos en la carpeta. Se guarda un punto cada hora (si algo cambió), antes de cada pedido al Claude y antes de restaurar.
//  - GET  /pc/copias?proyecto=            -> { puntos: [{ id, fecha, motivo, archivos }] }
//  - POST /pc/copias/ahora {proyecto}     -> { punto | null }
//  - GET  /pc/copias/cambios?proyecto=&id= -> { cambios: [{ ruta, tipo: "nuevo"|"cambiado"|"borrado" }] } (lo de ahora frente al punto)
//  - GET  /pc/copias/diff?proyecto=&id=&ruta= -> { antes, ahora } (texto, o { binario } / { grande })
//  - POST /pc/copias/restaurar {proyecto, id, rutas?} -> { restaurados, mantenidos } (antes guarda un punto «Antes de restaurar»)
import { ejecutarGit, buscarSecretosPreparados, describirSecretos } from "./git_seguro.mjs";   // git sin ejecutar nada del .git/config del proyecto
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";
import { esSensible } from "./secretos.mjs";   // la misma lista de archivos sensibles que «Publicar site» y la demo

const BASE = path.join(os.homedir(), ".local", "share", "codestudio-copias");
const CADA = 60 * 60_000, MAX_ARCHIVO = 20_000_000, MAX_TEXTO = 300_000;
const EXCLUIR = [".git/", "venv/", ".venv/", "env/", "node_modules/", "__pycache__/", "*.pyc", ".mypy_cache/", ".pytest_cache/",
  "dist/", "build/", "target/", ".gradle/", ".idea/", ".cache/", ".next/", "*.log", ".codestudio/lixeira/",
  "*.mp4", "*.mov", "*.mkv", "*.avi", "*.webm", "*.zip", "*.rar", "*.7z", "*.iso", "*.tar", "*.gz"];   // vídeos y comprimidos: pesados y no son código
const IGNORAR_DIR = new Set([".git", "venv", ".venv", "env", "node_modules", "__pycache__", ".mypy_cache", ".pytest_cache", "dist", "build", "target", ".gradle", ".idea", ".cache", ".next"]);
const BASES_DE_DATOS = /\.(db|sqlite|sqlite3)$/i;
// Archivos con secretos (.env, .env.*, claves .pem/.key, id_rsa*, credentials*, .ssh/…): nunca entran en los puntos,
// porque quedarían para siempre en el historial del repositorio de copias (R7-3). Excepciones:
//  - las plantillas .env.example/.env.sample/.env.template no llevan secretos;
//  - los diarios de SQLite (-wal/-shm/-journal) no son secretos y hacen falta junto a la base;
//  - el código fuente con nombres como token.py, tokenizer.js o secrets.ts es código, no una clave.
const PLANTILLA_ENV = /^\.env\.(example|sample|template)$/i;
const DIARIO_SQLITE = /-(wal|shm|journal)$/i;
const CODIGO = /\.(py|pyi|js|mjs|cjs|ts|tsx|jsx|java|kt|go|rb|php|cs|c|h|cc|cpp|hpp|rs|swift|scala|lua|sh|html|css|vue|svelte|md|txt|json|yml|yaml|toml|xml|sql)$/i;
export function esSecretoCopia(rel) {
  const partes = String(rel).split("/"), nombre = partes[partes.length - 1];
  if (!esSensible(rel)) return false;
  if (partes.slice(0, -1).some(p => /^\.(ssh|aws|gnupg)$/i.test(p))) return true;   // dentro de .ssh/, .aws/, .gnupg/: todo fuera
  if (PLANTILLA_ENV.test(nombre) || DIARIO_SQLITE.test(nombre)) return false;
  if (/^\.env/i.test(nombre) || /\.(pem|key|p12|pfx|kdbx|keystore|jks|ppk|asc|gpg)$/i.test(nombre) || /^id_(rsa|dsa|ecdsa|ed25519)/i.test(nombre)) return true;
  return !CODIGO.test(nombre);
}

const gitDir = id => path.join(BASE, String(id).replace(/[^\w-]/g, "") + ".git");
function git(id, raiz, args, { max = 20_000_000, binario = false } = {}) {
  // el repositorio es nuestro, pero la carpeta de trabajo es del proyecto: las mismas protecciones que el resto (git_seguro.mjs)
  return ejecutarGit(raiz, args, { timeout: 120_000, maxBuffer: max, encoding: binario ? "buffer" : "utf8",
    entorno: { GIT_DIR: gitDir(id), GIT_WORK_TREE: raiz,
      GIT_AUTHOR_NAME: "Codestudio", GIT_AUTHOR_EMAIL: "copias@codestudio.local", GIT_COMMITTER_NAME: "Codestudio", GIT_COMMITTER_EMAIL: "copias@codestudio.local" },
  }).then(r => { if (r.error) throw Object.assign(new Error("copias"), { status: 500, detalle: String(r.stderr || r.error.message).slice(-300) }); return r.stdout; });
}

// una sola operación por carpeta a la vez
const colas = new Map();
function enCola(id, tarea) {
  const anterior = colas.get(id) || Promise.resolve();
  const siguiente = anterior.catch(() => {}).then(tarea);
  colas.set(id, siguiente.catch(() => {}));
  return siguiente;
}

// archivos grandes, secretos y bases de datos (estas se guardan aunque el .gitignore del proyecto las ignore)
function recorrer(raiz) {
  const grandes = [], bases = [], secretos = [];
  const ir = (dir, n) => {
    if (n > 40) return;
    let entradas; try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { if (!IGNORAR_DIR.has(e.name)) ir(abs, n + 1); continue; }
      if (!e.isFile()) continue;
      let tam = 0; try { tam = fs.statSync(abs).size; } catch { continue; }
      const rel = path.relative(raiz, abs).split(path.sep).join("/");
      if (esSecretoCopia(rel)) secretos.push(rel);
      else if (tam > MAX_ARCHIVO) grandes.push(rel);
      else if (BASES_DE_DATOS.test(e.name)) bases.push(rel);
    }
  };
  ir(raiz, 0);
  return { grandes, bases, secretos };
}
const patronGit = rel => "/" + rel.replace(/([*?[\]\\!#])/g, "\\$1");

async function preparar(id, raiz) {
  const dir = gitDir(id);
  if (!fs.existsSync(path.join(dir, "HEAD"))) {
    fs.mkdirSync(BASE, { recursive: true });
    await git(id, raiz, ["init", "-q"]);
    await git(id, raiz, ["config", "core.autocrlf", "false"]);
    await git(id, raiz, ["config", "gc.auto", "256"]);
  }
  const { grandes, bases, secretos } = recorrer(raiz);
  fs.mkdirSync(path.join(dir, "info"), { recursive: true });
  fs.writeFileSync(path.join(dir, "info", "exclude"), [...EXCLUIR, ...grandes.map(patronGit), ...secretos.map(patronGit)].join("\n") + "\n");
  return bases;
}
async function prepararIndice(id, raiz) {
  const bases = await preparar(id, raiz);
  await git(id, raiz, ["add", "-A", "--", "."]);
  for (let i = 0; i < bases.length; i += 50) await git(id, raiz, ["add", "-f", "--", ...bases.slice(i, i + 50)]).catch(() => {});
  // lo que ya estaba en el índice de un punto antiguo (de antes de esta regla) sale también: el exclude no lo saca solo
  const enIndice = (await git(id, raiz, ["ls-files", "-z"])).split("\0").filter(Boolean).filter(esSecretoCopia);
  for (let i = 0; i < enIndice.length; i += 50) await git(id, raiz, ["rm", "-q", "--cached", "--ignore-unmatch", "--", ...enIndice.slice(i, i + 50).map(r => ":(literal)" + r)]);
}

export function crearPunto(id, raiz, motivo = "Automático") {
  return enCola(id, () => crearPuntoYa(id, raiz, motivo));
}
// sin cola: solo dentro de una tarea que ya está en la cola de esa carpeta
async function crearPuntoYa(id, raiz, motivo) {
  {
    if (!fs.existsSync(raiz)) return null;
    await prepararIndice(id, raiz);
    const hayHead = await git(id, raiz, ["rev-parse", "--verify", "-q", "HEAD"]).then(() => true, () => false);
    if (hayHead && await git(id, raiz, ["diff", "--cached", "--quiet"]).then(() => true, () => false)) return null;   // nada cambió
    // Bloco 1 (SEC-04): los archivos sensibles ya quedan fuera por nombre; el contenido también se mira antes de
    // confirmar el punto, para que una clave pegada en código no quede para siempre en el historial de copias
    const segredos = await buscarSecretosPreparados(raiz, { entorno: { GIT_DIR: gitDir(id), GIT_WORK_TREE: raiz }, soloContenido: true })   // por nombre ya manda esSecretoCopia (con sus excepciones);
    if (segredos.length) {
      await git(id, raiz, ["reset", "-q"]).catch(() => {});
      throw Object.assign(new Error("segredos"), { status: 422,
        detalle: `ponto não criado: parece haver chave ou senha em ${describirSecretos(segredos)}` });
    }
    await git(id, raiz, ["commit", "-q", "--no-verify", "-m", String(motivo).replace(/\s+/g, " ").slice(0, 140)]);
    return (await git(id, raiz, ["rev-parse", "HEAD"])).trim();
  }
}

async function listar(id, raiz) {
  if (!fs.existsSync(path.join(gitDir(id), "HEAD"))) return [];
  const salida = await git(id, raiz, ["log", "-200", "--pretty=@@%H|%ct|%s", "--shortstat"]).catch(() => "");
  return salida.split("@@").filter(Boolean).map(b => {
    const [cab, ...resto] = b.trim().split("\n"); const [hash, ct, ...m] = cab.split("|");
    return { id: hash, fecha: Number(ct) * 1000, motivo: m.join("|"), archivos: Number((resto.join(" ").match(/(\d+) files? changed/) || [])[1] || 0) };
  });
}
const valido = h => /^[0-9a-f]{40}$/.test(String(h || ""));
async function cambios(id, raiz, hash) {
  return enCola(id, async () => {
    await prepararIndice(id, raiz);
    const salida = await git(id, raiz, ["diff", "--cached", "--name-status", "--no-renames", hash]);
    return salida.split("\n").filter(Boolean).slice(0, 2000).map(l => {
      const [s, ...r] = l.split("\t");
      return { ruta: r.join("\t"), tipo: s === "A" ? "nuevo" : s === "D" ? "borrado" : "cambiado" };   // A: apareció después del punto
    });
  });
}
const comoTexto = b => (b == null ? null : b.subarray(0, 8000).includes(0) ? { binario: true } : b.length > MAX_TEXTO ? { grande: true } : b.toString("utf8"));
function dentro(raiz, relativa) {   // ruta dentro de la carpeta del proyecto: ni «..» ni un enlace simbólico que apunte fuera
  const real = dentroReal(raiz, relativa);
  return path.join(raiz, path.relative(fs.realpathSync(raiz), real));
}
async function diff(id, raiz, hash, ruta) {
  const abs = dentro(raiz, ruta);
  const antes = await git(id, raiz, ["show", `${hash}:${ruta}`], { binario: true, max: 60_000_000 }).catch(() => null);
  let ahora = null; try { ahora = fs.readFileSync(abs); } catch {}
  return { antes: comoTexto(antes), ahora: comoTexto(ahora) };
}
async function restaurar(id, raiz, hash, rutas) {
  return enCola(id, async () => {
    await crearPuntoYa(id, raiz, "Antes de restaurar");   // en la misma tarea: nada se mete entre el punto y la restauración
    const enPunto = new Set((await git(id, raiz, ["ls-tree", "-r", "--name-only", hash])).split("\n").filter(Boolean));
    const lista = Array.isArray(rutas) && rutas.length ? rutas.map(String) : [...(await git(id, raiz, ["diff", "--name-only", "--no-renames", hash])).split("\n").filter(Boolean)];
    const restaurados = [], mantenidos = [];
    for (const r of lista) {
      dentro(raiz, r);
      if (enPunto.has(r) && !esSecretoCopia(r)) { await git(id, raiz, ["checkout", hash, "--", r]); restaurados.push(r); }
      else mantenidos.push(r);   // no existía en el punto (o es un secreto de un punto antiguo): no se toca
    }
    return { restaurados, mantenidos };
  });
}

// ---- automático: cada hora, todas las carpetas vinculadas ----
let reloj = null;
export function iniciarCopias(proyectos) {
  if (reloj) return;
  const pasada = async () => {
    for (const [id, p] of Object.entries(proyectos() || {})) {
      if (!p?.ruta || !fs.existsSync(p.ruta)) continue;
      try { await crearPunto(id, fs.realpathSync(p.ruta), "Automático"); } catch (e) { console.error("copias:", p.nombre, e.detalle || e.message); }
    }
  };
  setTimeout(pasada, 2 * 60_000).unref?.();
  reloj = setInterval(pasada, CADA); reloj.unref?.();
}

export async function atenderCopias({ req, ruta, url, responder, leerCuerpo, carpetaDe }) {
  if (ruta !== "/pc/copias" && !ruta.startsWith("/pc/copias/")) return false;
  const c = req.method === "POST" ? await leerCuerpo(req) : Object.fromEntries(url.searchParams);
  const id = String(c.proyecto || ""), raiz = fs.realpathSync(carpetaDe(id));
  if (req.method === "GET" && ruta === "/pc/copias") return responder(200, { puntos: await listar(id, raiz) }), true;
  if (req.method === "POST" && ruta === "/pc/copias/ahora") return responder(200, { punto: await crearPunto(id, raiz, String(c.motivo || "Ponto manual").slice(0, 80)) }), true;
  if (!valido(c.id)) return responder(400, { error: "datos" }), true;
  if (req.method === "GET" && ruta === "/pc/copias/cambios") return responder(200, { cambios: await cambios(id, raiz, c.id) }), true;
  if (req.method === "GET" && ruta === "/pc/copias/diff") return responder(200, await diff(id, raiz, c.id, String(c.ruta || ""))), true;
  if (req.method === "POST" && ruta === "/pc/copias/restaurar") return responder(200, await restaurar(id, raiz, c.id, c.rutas)), true;
  return false;
}
