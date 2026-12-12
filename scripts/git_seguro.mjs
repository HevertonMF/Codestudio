// Git sin ejecutar nada que mande el .git/config del proyecto (revisión Muse 5, seguridad R5-1).
// Un proyecto bajado de internet puede traer un .git/config con core.fsmonitor, filtros (clean/smudge/process), textconv,
// diff externo o hooks: con un simple «git status» Git ejecutaría esos comandos. Toda llamada a git de la puente pasa por aquí:
//  - opciones fijas en la línea de comandos (-c, ganan a cualquier archivo de configuración): sin fsmonitor, sin hooks,
//    sin diff externo, sin paginador, sin caché de no seguidos y sin el protocolo ext:: (que ejecuta un comando);
//  - entorno: GIT_CONFIG_NOSYSTEM=1, GIT_TERMINAL_PROMPT=0, sin paginador;
//  - los drivers de filtro y de diff (filter.*.clean/smudge/process, diff.*.textconv/command, diff.external) que NO vengan
//    de la configuración global de la persona (~/.gitconfig) se anulan con GIT_CONFIG_KEY_n/VALUE_n (aceptan cualquier nombre);
//  - en diff/log/show/blame se añade --no-ext-diff y --no-textconv.
//  - lo que ejecuta comandos al hablar con el remoto (push/pull/fetch) o al firmar (revisión R5, Copilot): si el .git/config
//    del proyecto define credential.helper (también credential.<url>.helper), core.sshCommand, core.askPass, core.gitProxy,
//    remote.*.uploadpack/receivepack o gpg.*program, se pone encima el valor de la persona (~/.gitconfig y /etc/gitconfig)
//    o el de serie; la lista de credential.helper se vacía («») y se vuelve a llenar solo con los ayudantes de la persona;
//  - protocolos solo https, http, ssh, git y file (GIT_ALLOW_PROTOCOL): un url.<x>.insteadOf hacia ext:: o fd:: no funciona;
//    y nunca se entra en submódulos (cada uno tiene su propio .git/config, que aquí no se revisa).
// Leer la configuración (git config --get-regexp) no ejecuta nada del repositorio.
import { execFile, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
export const OPCIONES_GIT_SEGURAS = ["-c", "core.fsmonitor=false", "-c", "core.hooksPath=/dev/null", "-c", "diff.external=",
  "-c", "core.pager=cat", "-c", "core.untrackedCache=false", "-c", "protocol.ext.allow=never",
  "-c", "submodule.recurse=false", "-c", "fetch.recurseSubmodules=false"];
const ENTORNO_FIJO = { GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0", GIT_PAGER: "cat", PAGER: "cat", GIT_ALLOW_PROTOCOL: "https:http:ssh:git:file" };
// variables del entorno que cambiarían lo que se ejecuta: se quitan siempre
const VARIABLES_QUITADAS = ["GIT_EXTERNAL_DIFF", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT", "GIT_CONFIG", "GIT_CONFIG_SYSTEM"];
const SUBORDENES_DIFF = new Set(["diff", "log", "show", "blame", "diff-tree", "diff-files", "diff-index", "whatchanged", "format-patch"]);
const DRIVER = /^(filter\..+\.(clean|smudge|process)|diff\..+\.(textconv|command)|diff\.external|merge\..+\.driver)$/;
// claves con varios valores que ejecutan comandos: se vacía la lista y se repiten los valores de confianza
const AYUDANTE_CREDENCIAL = /^credential\.(.+\.)?helper$/;
// claves de un solo valor que ejecutan comandos -> valor de serie cuando la persona no tiene uno propio
function valorDeSerie(clave) {
  if (clave === "core.sshcommand") return "ssh";
  if (clave === "core.askpass") return process.env.SSH_ASKPASS || "";
  if (clave === "gpg.program" || clave === "gpg.openpgp.program") return "gpg";
  if (clave === "gpg.x509.program") return "gpgsm";
  if (clave === "gpg.ssh.program") return "ssh-keygen";
  if (clave === "gpg.ssh.defaultkeycommand") return "";
  if (/^remote\..+\.uploadpack$/.test(clave)) return "git-upload-pack";
  if (/^remote\..+\.receivepack$/.test(clave)) return "git-receive-pack";
  return undefined;   // no es una clave que ejecute algo
}
const DE_CONFIANZA = new Set(["global", "system"]);

function entornoBase(extra) {
  const env = { ...process.env, PATH: PATH_COMPLETO, ...extra, ...ENTORNO_FIJO };
  for (const v of VARIABLES_QUITADAS) delete env[v];
  for (const v of Object.keys(env)) if (/^GIT_CONFIG_(KEY|VALUE)_\d+$/.test(v)) delete env[v];
  return env;
}

// pares [clave, valor] que anulan lo que el .git/config del proyecto ejecutaría, y variables de entorno extra.
// Esta lectura sí mira /etc/gitconfig (sin GIT_CONFIG_NOSYSTEM) para conservar los valores del sistema; leer no ejecuta nada.
function configuracionAnulada(cwd, entorno) {
  const env = entornoBase(entorno); delete env.GIT_CONFIG_NOSYSTEM;
  return new Promise(ok => {
    execFile("git", [...OPCIONES_GIT_SEGURAS, "config", "--show-scope", "-z", "--get-regexp", "^(filter|diff|credential|core|remote|gpg|merge)\\."],
      { cwd, timeout: 10_000, maxBuffer: 2_000_000, env }, (error, stdout) => {
        const entradas = [];
        // con -z cada entrada es «ámbito\0clave\nvalor\0» (sin valor: «ámbito\0clave\0»)
        const partes = String(stdout || "").split("\0");
        for (let i = 0; i + 1 < partes.length; i += 2) {
          const ambito = partes[i], salto = partes[i + 1].indexOf("\n");
          const clave = salto < 0 ? partes[i + 1] : partes[i + 1].slice(0, salto), valor = salto < 0 ? "" : partes[i + 1].slice(salto + 1);
          entradas.push({ confiable: DE_CONFIANZA.has(ambito), global: ambito === "global", clave, valor });
        }
        const pares = [], extra = {};
        // drivers de filtro/diff que no vengan de ~/.gitconfig (los de /etc/gitconfig tampoco se leen al ejecutar)
        const drivers = new Set(entradas.filter(e => !e.global && DRIVER.test(e.clave)).map(e => e.clave));
        for (const clave of drivers) {
          pares.push([clave, clave.startsWith("merge.") ? "/bin/false" : ""]);
          if (clave.startsWith("filter.")) pares.push([clave.replace(/\.(clean|smudge|process)$/, ".required"), "false"]);
        }
        // claves que ejecutan comandos y que el proyecto define
        const ajenas = new Set(entradas.filter(e => !e.confiable).map(e => e.clave));
        const deConfianza = clave => entradas.filter(e => e.confiable && e.clave === clave).map(e => e.valor);
        // credential.helper: un valor vacío (en cualquier credential.<url>.helper que coincida) olvida la lista ENTERA,
        // así que primero todos los vacíos y después todos los ayudantes de confianza, en su orden original
        const ayudantesAjenos = [...ajenas].filter(c => AYUDANTE_CREDENCIAL.test(c));
        if (ayudantesAjenos.length) {
          for (const clave of ayudantesAjenos) pares.push([clave, ""]);
          for (const e of entradas) if (e.confiable && AYUDANTE_CREDENCIAL.test(e.clave)) pares.push([e.clave, e.valor]);
        }
        for (const clave of ajenas) {
          if (AYUDANTE_CREDENCIAL.test(clave)) continue;
          else if (clave === "core.gitproxy") {
            if (process.env.GIT_PROXY_COMMAND == null) extra.GIT_PROXY_COMMAND = "";   // gana a la configuración: sin proxy
          } else {
            const serie = valorDeSerie(clave);
            if (serie === undefined) continue;
            const propios = deConfianza(clave);
            pares.push([clave, propios.length ? propios[propios.length - 1] : serie]);
          }
        }
        ok({ pares, extra });
      });
  });
}

// argumentos y entorno listos para ejecutar git con seguridad en «cwd»
export async function prepararGit(cwd, args, entorno = {}) {
  const env = entornoBase(entorno);
  const { pares: valores, extra } = await configuracionAnulada(cwd, entorno);
  Object.assign(env, extra);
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
