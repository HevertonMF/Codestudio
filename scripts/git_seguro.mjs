// Git sin ejecutar nada que mande el .git/config del proyecto (revisión Muse 5, seguridad R5-1).
// Un proyecto bajado de internet puede traer un .git/config con core.fsmonitor, filtros (clean/smudge/process), textconv,
// diff externo o hooks: con un simple «git status» Git ejecutaría esos comandos. Toda llamada a git de la puente pasa por aquí:
//  - opciones fijas en la línea de comandos (-c, ganan a cualquier archivo de configuración): sin fsmonitor, sin hooks,
//    sin diff externo, sin paginador, sin caché de no seguidos y sin el protocolo ext:: (que ejecuta un comando);
//  - entorno: GIT_CONFIG_NOSYSTEM=1, GIT_TERMINAL_PROMPT=0, sin paginador;
//  - los drivers de filtro y de diff (filter.*.clean/smudge/process, diff.*.textconv/command, diff.external) que NO vengan
//    de la configuración global de la persona (~/.gitconfig) se anulan con GIT_CONFIG_KEY_n/VALUE_n (aceptan cualquier nombre);
//  - en diff/log/show/blame se añade --no-ext-diff y --no-textconv.
// Leer la configuración (git config --get-regexp) no ejecuta nada del repositorio.
import { execFile, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
export const OPCIONES_GIT_SEGURAS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "diff.external=",
  "-c", "core.pager=cat", "-c", "core.untrackedCache=false", "-c", "protocol.ext.allow=never"];
const ENTORNO_FIJO = { GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_PAGER: "cat", PAGER: "cat" };
// variables del entorno que cambiarían lo que se ejecuta: se quitan siempre
const VARIABLES_QUITADAS = ["GIT_EXTERNAL_DIFF", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT", "GIT_CONFIG", "GIT_CONFIG_SYSTEM"];
const SUBORDENES_DIFF = new Set(["diff", "log", "show", "blame", "diff-tree", "diff-files", "diff-index", "whatchanged", "format-patch"]);
const DRIVER = /^(filter\..+\.(clean|smudge|process)|diff\..+\.(textconv|command)|diff\.external)$/;

function entornoBase(extra) {
  const env = { ...process.env, PATH: PATH_COMPLETO, ...extra, ...ENTORNO_FIJO };
  for (const v of VARIABLES_QUITADAS) delete env[v];
  for (const v of Object.keys(env)) if (/^GIT_CONFIG_(KEY|VALUE)_\d+$/.test(v)) delete env[v];
  return env;
}

// drivers definidos fuera de la configuración global -> anulados (valor vacío = no se ejecuta nada)
function driversAnulados(cwd, entorno) {
  return new Promise(ok => {
    execFile("git", [...OPCIONES_GIT_SEGURAS, "config", "--show-scope", "-z", "--get-regexp", "^(filter|diff)\\."],
      { cwd, timeout: 10_000, maxBuffer: 2_000_000, env: entornoBase(entorno) }, (error, stdout) => {
        const claves = new Set();
        // con -z cada entrada es «ámbito\0clave\nvalor\0»
        const partes = String(stdout || "").split("\0");
        for (let i = 0; i + 1 < partes.length; i += 2) {
          const ambito = partes[i], clave = partes[i + 1].split("\n")[0];
          if (ambito !== "global" && DRIVER.test(clave)) claves.add(clave);
        }
        ok([...claves]);
      });
  });
}

// argumentos y entorno listos para ejecutar git con seguridad en «cwd»
export async function prepararGit(cwd, args, entorno = {}) {
  const env = entornoBase(entorno);
  const anulados = await driversAnulados(cwd, entorno);
  const valores = anulados.flatMap(clave => clave.startsWith("filter.")
    ? [[clave, ""], [clave.replace(/\.(clean|smudge|process)$/, ".required"), "false"]] : [[clave, ""]]);
  valores.forEach(([clave, valor], i) => { env[`GIT_CONFIG_KEY_${i}`] = clave; env[`GIT_CONFIG_VALUE_${i}`] = valor; });
  if (valores.length) env.GIT_CONFIG_COUNT = String(valores.length);
  return { args: [...OPCIONES_GIT_SEGURAS, ...conOpcionesDiff(args)], env };
}

// --no-ext-diff y --no-textconv justo después de la subordem de diff/log/show/blame (las opciones globales van antes)
function conOpcionesDiff(args) {
  let i = 0;
  while (i < args.length) {
    if (args[i] === "-c" || args[i] === "-C") { i += 2; continue; }
    if (args[i].startsWith("-")) { i++; continue; }
    break;
  }
  if (i >= args.length || !SUBORDENES_DIFF.has(args[i])) return args;
  const extra = args[i] === "blame" ? ["--no-textconv"] : ["--no-ext-diff", "--no-textconv"];
  return [...args.slice(0, i + 1), ...extra, ...args.slice(i + 1)];
}

// como execFile: devuelve { codigo, stdout, stderr, error } y nunca lanza
export async function ejecutarGit(cwd, args, { entorno = {}, ...opciones } = {}) {
  const preparado = await prepararGit(cwd, args, entorno);
  return new Promise(ok => {
    execFile("git", preparado.args, { cwd, timeout: 120_000, maxBuffer: 20_000_000, ...opciones, env: preparado.env },
      (error, stdout, stderr) => ok({ codigo: error ? (typeof error.code === "number" ? error.code : 1) : 0,
        stdout: opciones.encoding === "buffer" ? stdout : String(stdout || ""), stderr: String(stderr || ""), error }));
  });
}

// con stdin opcional (para «git apply»)
export async function lanzarGit(cwd, args, { entorno = {}, ...opciones } = {}) {
  const preparado = await prepararGit(cwd, args, entorno);
  return spawn("git", preparado.args, { cwd, ...opciones, env: preparado.env });
}
