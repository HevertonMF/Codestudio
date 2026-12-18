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
//  - red y firma (Bloco 1, SEC-03): http/https sslVerify/proxy del proyecto se sustituyen por los de la persona o por el
//    valor seguro; core.attributesFile/excludesFile y commit/tag.gpgsign + user.signingkey del proyecto no mandan. Las
//    reescritas url.*.insteadOf/pushInsteadOf y los http.extraHeader del proyecto no se pueden borrar con un -c (son
//    listas que se suman), así que una operación de red con esas claves ajenas se rechaza (fail-closed).
//  - si la lectura de la configuración falla, tarda o pasa del límite, no se sigue a ciegas: se aborta (fail-closed).
// Leer la configuración (git config --get-regexp) no ejecuta nada del repositorio.
import { execFile, spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { buscarSecretos, esSensible } from "./secretos.mjs";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(path.delimiter);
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
// listas que un -c no puede borrar (se suman a las del proyecto): en operaciones de red se rechaza si vienen del proyecto
const REESCRITURA_RED = /^url\..+\.(insteadof|pushinsteadof)$/;
const CABECERA_RED = /^https?\.(.+\.)?extraheader$/;
const SUBORDENES_RED = new Set(["push", "pull", "fetch", "ls-remote", "clone", "submodule"]);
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
  // red/firma/archivos de atributos del proyecto: valor seguro de serie (el de la persona, si lo hay, gana antes)
  if (/^https?\.(.+\.)?sslverify$/.test(clave)) return "true";
  if (/^https?\.(.+\.)?proxy$/.test(clave) || /^remote\..+\.proxy$/.test(clave)) return "";
  if (/^https?\.(.+\.)?sslca(info|path)$/.test(clave)) return "";   // un CA del proyecto validaría al atacante
  if (clave === "core.attributesfile" || clave === "core.excludesfile") return "";
  if (clave === "commit.gpgsign" || clave === "tag.gpgsign") return "false";
  if (clave === "user.signingkey") return "";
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
  return new Promise((ok, mal) => {
    execFile("git", [...OPCIONES_GIT_SEGURAS, "config", "--show-scope", "-z", "--get-regexp",
      "^(filter|diff|credential|core|remote|gpg|merge|http|https|url|commit|tag|user)\\."],
      { cwd, timeout: 10_000, maxBuffer: 2_000_000, env }, (error, stdout) => {
        // fail-closed: código 1 sin salida = ninguna clave coincide (normal); cualquier otro fallo (timeout, límite,
        // config ilegible) aborta en vez de ejecutar git sin saber qué manda el .git/config del proyecto
        if (error && !(error.code === 1 && !stdout)) {
          return mal(Object.assign(new Error("git_config"), { status: 422,
            detalle: "Não consegui ler a configuração Git do projeto com segurança; a operação foi cancelada." }));
        }
        const entradas = [];
        // con -z cada entrada es «ámbito\0clave\nvalor\0» (sin valor: «ámbito\0clave\0»)
        const partes = String(stdout || "").split("\0");
        for (let i = 0; i + 1 < partes.length; i += 2) {
          const ambito = partes[i], salto = partes[i + 1].indexOf("\n");
          const clave = salto < 0 ? partes[i + 1] : partes[i + 1].slice(0, salto), valor = salto < 0 ? "" : partes[i + 1].slice(salto + 1);
          entradas.push({ confiable: DE_CONFIANZA.has(ambito), global: ambito === "global", clave, valor });
        }
        const pares = [], extra = {};
        // drivers de filtro/diff que no vengan de ~/.gitconfig; los de /etc/gitconfig no hace falta anularlos:
        // al ejecutar va GIT_CONFIG_NOSYSTEM=1 y ni se leen (en el runner de GitHub, filter.lfs del sistema
        // sumaba 6 pares y rompía el conteo). Los heredados por GIT_CONFIG_* ya los quita entornoBase.
        const drivers = new Set(entradas.filter(e => !e.confiable && DRIVER.test(e.clave)).map(e => e.clave));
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
        // reescritas de URL y cabeceras HTTP del proyecto: no se pueden borrar con un -c; quedan anotadas para
        // rechazar operaciones de red (prepararGit), sin tocar las operaciones locales
        const bloqueosRed = [...ajenas].filter(c => REESCRITURA_RED.test(c) || CABECERA_RED.test(c));
        for (const clave of ajenas) {
          if (AYUDANTE_CREDENCIAL.test(clave) || REESCRITURA_RED.test(clave) || CABECERA_RED.test(clave)) continue;
          else if (clave === "core.gitproxy") {
            if (process.env.GIT_PROXY_COMMAND == null) extra.GIT_PROXY_COMMAND = "";   // gana a la configuración: sin proxy
          } else {
            const serie = valorDeSerie(clave);
            if (serie === undefined) continue;
            const propios = deConfianza(clave);
            pares.push([clave, propios.length ? propios[propios.length - 1] : serie]);
          }
        }
        ok({ pares, extra, bloqueosRed });
      });
  });
}

// la suborden de git saltando las opciones globales (-c clave=valor, -C carpeta, banderas)
function subordenGit(args) {
  let i = 0;
  while (i < args.length) {
    if (args[i] === "-c" || args[i] === "-C") { i += 2; continue; }
    if (args[i].startsWith("-")) { i++; continue; }
    break;
  }
  return i < args.length ? { nombre: args[i], indice: i } : { nombre: "", indice: i };
}

// argumentos y entorno listos para ejecutar git con seguridad en «cwd»
export async function prepararGit(cwd, args, entorno = {}) {
  const env = entornoBase(entorno);
  const { pares: valores, extra, bloqueosRed } = await configuracionAnulada(cwd, entorno);
  if (bloqueosRed.length && SUBORDENES_RED.has(subordenGit(args).nombre)) {
    throw Object.assign(new Error("git_config"), { status: 422,
      detalle: `O projeto define ${bloqueosRed.join(", ")} na configuração Git, que pode redirecionar o push/pull. ` +
        "A operação de rede foi cancelada; retira essas chaves do .git/config se não foram postas por ti." });
  }
  Object.assign(env, extra);
  valores.forEach(([clave, valor], i) => { env[`GIT_CONFIG_KEY_${i}`] = clave; env[`GIT_CONFIG_VALUE_${i}`] = valor; });
  if (valores.length) env.GIT_CONFIG_COUNT = String(valores.length);
  return { args: [...OPCIONES_GIT_SEGURAS, ...conOpcionesDiff(args)], env };
}

// --no-ext-diff y --no-textconv justo después de la subordem de diff/log/show/blame (las opciones globales van antes)
function conOpcionesDiff(args) {
  const { indice: i } = subordenGit(args);
  if (i >= args.length || !SUBORDENES_DIFF.has(args[i])) return args;
  const extra = args[i] === "blame" ? ["--no-textconv"] : ["--no-ext-diff", "--no-textconv"];
  return [...args.slice(0, i + 1), ...extra, ...args.slice(i + 1)];
}

// como execFile: devuelve { codigo, stdout, stderr, error } y nunca lanza (ni siquiera el fail-closed de la config)
export async function ejecutarGit(cwd, args, { entorno = {}, ...opciones } = {}) {
  let preparado;
  try { preparado = await prepararGit(cwd, args, entorno); }
  catch (error) { return { codigo: 1, stdout: "", stderr: error.detalle || error.message, error }; }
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

// ---- varredura de segredos antes de cualquier commit de la puente (Bloco 1, SEC-04) ----
// Mira lo que está preparado en el índice (o solo «rutas», si se dan): nombres sensibles (.env, llaves…) y claves en
// las líneas añadidas del diff, con las mismas reglas de secretos.mjs. Devuelve [{ archivo, linea, tipo }] sin valores.
// Fail-closed: si el diff no se puede leer entero, lanza en vez de dejar pasar el commit sin mirar.
export async function buscarSecretosPreparados(cwd, { rutas = null, entorno = {}, soloContenido = false } = {}) {
  const limite = rutas?.length ? ["--", ...rutas] : [];
  const nombres = await ejecutarGit(cwd, ["diff", "--cached", "--name-only", "-z", ...limite], { entorno, timeout: 60_000 });
  if (nombres.codigo !== 0) throw Object.assign(new Error("git"), { status: 422, detalle: "Não consegui conferir os arquivos preparados antes do commit." });
  const hallados = soloContenido ? [] : nombres.stdout.split("\0").filter(Boolean).filter(esSensible)
    .map(archivo => ({ archivo, linea: 0, tipo: "archivo_sensible" }));
  const diff = await ejecutarGit(cwd, ["diff", "--cached", "--no-ext-diff", "--no-textconv", "-U0", ...limite],
    { entorno, timeout: 60_000, maxBuffer: 50_000_000 });
  if (diff.codigo !== 0) throw Object.assign(new Error("git"), { status: 422, detalle: "Não consegui conferir o conteúdo preparado antes do commit." });
  hallados.push(...buscarSecretos(diff.stdout));
  return hallados.slice(0, 20);
}
// texto corto para la pantalla: archivo:línea:tipo, nunca el valor del secreto
export const describirSecretos = hallados => hallados
  .map(h => `${h.archivo}${h.linea ? ":" + h.linea : ""} (${h.tipo})`).join(", ");
