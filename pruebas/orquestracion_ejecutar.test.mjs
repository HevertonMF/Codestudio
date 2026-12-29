// Pruebas de la Orquestación que ejecuta (scripts/orquestracion_ejecutar.mjs, por atenderPuente): ejecutar, seguir,
// cancelar, chat de prueba y flujos. Todo falso y en carpetas temporales: HOME, Orca (un guion de Node en
// ~/.config/orca/linux-orca-cli-shim/orca que crea worktrees de git de verdad en el repositorio del proyecto de prueba),
// Ollama (servidor en 127.0.0.1, puerto libre), codex, gemini y claude (guiones en un PATH falso). Nunca el HOME real.
// Lo único real que necesita el entorno es «git» (los worktrees son de verdad, en carpetas temporales):
// sin git en el PATH, todas las pruebas se omiten con ese motivo en vez de fallar por el ambiente.
import { before, after, beforeEach, test as prueba } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
// estas pruebas simulan el Orca listo y esperan el orden anterior (Orca primero); el orden por defecto (directo
// primero, Orca solo de reserva) tiene su propia prueba en orquestracion_modo_directo.test.mjs
process.env.CODESTUDIO_ORQ_PREFERIR_ORCA = "1";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const faltaGit = (() => {
  try { execFileSync("git", ["--version"], { stdio: "ignore" }); return null; }
  catch { return "sin «git» en el PATH: los worktrees de estas pruebas son repositorios git temporales de verdad"; }
})();
const test = faltaGit ? (nombre, fn) => prueba(nombre, { skip: faltaGit }, fn) : prueba;
const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
let puente, orq, ej, crmIa, casa, token, ollama, binFalso, repo, sinGit, orcaExe, orcaEstado, orcaLog, ollamaPedidos, chatLog;
const antes = {};
const PROYECTO = "p1", PROYECTO_SIN_GIT = "p2";

// ---- Orca falso: lee y escribe su estado en un JSON; apunta cada llamada en un .jsonl ----
const GUION_ORCA = (estado, log) => `#!${process.execPath}
const fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const args = process.argv.slice(2);
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, cwd: process.cwd() }) + "\\n");
const leer = () => JSON.parse(fs.readFileSync(${JSON.stringify(estado)}, "utf8"));
const escribir = (e) => fs.writeFileSync(${JSON.stringify(estado)}, JSON.stringify(e));
const op = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : undefined; };
const salir = (o, codigo = 0) => { process.stdout.write(JSON.stringify(o)); process.exit(codigo); };
const e = leer();
const cmd = args.slice(0, 2).join(" ");
if (args[0] === "status") salir({ ok: true, result: { runtime: { reachable: !!e.listo, state: e.listo ? "ready" : "starting" } } });
if (args[0] === "open") { e.listo = true; escribir(e); salir({ ok: true, result: {} }); }
if (!e.listo) salir({ ok: false, error: { message: "runtime not reachable" } }, 1);
const real = (r) => { try { return fs.realpathSync(r); } catch { return r; } };
if (cmd === "repo list") salir({ ok: true, result: { repos: e.repos.map((r, i) => ({ id: "r" + i, path: r, displayName: path.basename(r) })) } });
if (cmd === "repo add") {
  if (e.fallaRepoAdd) salir({ ok: false, error: { message: "permission denied" } }, 1);
  e.repos.push(real(op("path"))); escribir(e);
  salir({ ok: true, result: { repo: { id: "r" + e.repos.length, path: real(op("path")) } } });
}
const selector = (s) => s.startsWith("path:") ? (a) => a.worktreeId.endsWith("::" + s.slice(5)) : (a) => path.basename(a.worktreeId.split("::")[1]) === s.slice(7);
if (cmd === "worktree create") {
  if (e.fallaCrear) salir({ ok: false, error: { message: "repo not registered" } }, 1);
  const repo = op("repo").slice(5), nombre = op("name"), rama = op("branch"), base = op("base-branch");
  // como el Orca real: en un repositorio sin registrar no se crea nada
  if (!e.repos.includes(real(repo))) salir({ ok: false, error: { code: "agent_session_operation_unknown", message: "unknown", retrySafe: true } }, 1);
  // «desconocido»: responde unknown la próxima vez; «nada» sin crear nada, «creado» después de crear el agente
  const desconocido = e.siempreDesconocido ? "nada" : e.desconocido; if (e.desconocido) { delete e.desconocido; escribir(e); }
  if (desconocido === "nada") salir({ ok: false, error: { code: "agent_session_operation_unknown", message: "unknown", retrySafe: true } }, 1);
  const wt = path.join(e.carpetaWt, nombre);
  execFileSync("git", ["-C", repo, "worktree", "add", "-q", "-b", rama, wt, base]);
  const sesion = "s-" + nombre;
  e.agentes.push({ orcaSessionId: sesion, kind: "terminal", agent: op("agent"), state: "working", worktreeId: "r1::" + wt, workspace: nombre, title: op("prompt").slice(0, 40), updatedAt: Date.now() });
  escribir(e);
  if (desconocido === "creado") salir({ ok: false, error: { code: "agent_session_operation_unknown", message: "unknown", retrySafe: true } }, 1);
  const launch = { outcome: { kind: "terminal", handle: "term_" + nombre }, prompt: { outcome: "handed-to-terminal" } };
  if (!e.sinSesion) launch.outcome.orcaSessionId = sesion;
  salir({ ok: true, result: { worktree: { id: "r1::" + wt, path: wt, branch: rama }, launch } });
}
if (cmd === "agent launch") {
  const sel = op("worktree"), dueno = e.agentes.find(selector(sel));
  if (!dueno) salir({ ok: false, error: { message: "worktree not found" } }, 1);
  const sesion = "s-l" + Math.random().toString(16).slice(2, 8);
  e.agentes.push({ orcaSessionId: sesion, kind: "chat", agent: op("agent"), state: "working", worktreeId: dueno.worktreeId, workspace: "x", title: "y", updatedAt: Date.now() });
  escribir(e);
  salir({ ok: true, result: { launch: { outcome: { kind: "structured", handle: "chat_" + sesion }, orcaSessionId: sesion } } });
}
if (cmd === "agent list") {
  const sel = op("worktree");
  salir({ ok: true, result: { agents: sel ? e.agentes.filter(selector(sel)) : e.agentes } });
}
if (cmd === "agent read") {
  const id = args[2].replace(/^orca_session_id:/, "");
  salir({ ok: true, result: { orcaSessionId: id, entries: (e.lecturas[id] || []).slice(-Number(op("limit") || 20)) } });
}
if (cmd === "terminal close") salir({ ok: true, result: { closed: true } });
process.stderr.write("Unknown command: " + args.slice(0, 2).join(" ")); process.exit(2);
`;
const leerOrca = () => JSON.parse(fs.readFileSync(orcaEstado, "utf8"));
const ponerOrca = (cambios) => fs.writeFileSync(orcaEstado, JSON.stringify({ ...leerOrca(), ...cambios }));
const llamadasOrca = () => fs.readFileSync(orcaLog, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).args);
function agenteOrca(sesion, cambios) {
  const e = leerOrca();
  Object.assign(e.agentes.find((a) => a.orcaSessionId === sesion), cambios, { updatedAt: Date.now() });
  fs.writeFileSync(orcaEstado, JSON.stringify(e));
}
function lecturaOrca(sesion, entradas) {
  const e = leerOrca(); e.lecturas[sesion] = entradas; fs.writeFileSync(orcaEstado, JSON.stringify(e));
}

// ---- Ollama falso: un modelo cloud (que se ignora) y uno local; /api/chat en trozos ----
let ollamaModo = { trozos: ["Olá", ", ", "parecer ", "pronto."], pausa: 5 };
function crearOllama() {
  return http.createServer(async (req, res) => {
    let cuerpo = ""; for await (const t of req) cuerpo += t;
    const json = cuerpo ? JSON.parse(cuerpo) : null;
    if (req.url === "/api/tags") {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify({ models: ollamaModo.sinLocal ? [{ name: "gpt-oss:120b-cloud" }] : [{ name: "gpt-oss:120b-cloud" }, { name: "qwen2.5:7b" }] }));
    }
    if (req.url === "/api/show") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ details: {} })); }
    if (req.url === "/api/chat") {
      ollamaPedidos.push(json);
      res.writeHead(200, { "content-type": "application/x-ndjson" });
      if (!json.stream) return res.end(JSON.stringify({ message: { content: json.messages.at(-1).content.includes("REVISAO_CRUZADA_TESTE") ? "REPROVADO\nFalta um teste para a entrega." : "eco: " + json.messages.at(-1).content }, done: true }));
      for (const t of ollamaModo.trozos) {
        if (res.destroyed) return;
        res.write(JSON.stringify({ message: { content: t }, done: false }) + "\n");
        await dormir(ollamaModo.pausa);
      }
      return res.end(JSON.stringify({ message: { content: "" }, done: true }) + "\n");
    }
    res.writeHead(404); res.end();
  });
}

// ---- CLIs falsas en modo directo (sin el Orca): con los argumentos de escritura (acceptEdits, workspace-write,
// auto_edit) leen el pedido por stdin, anotan todo, crean un archivo en su carpeta (el worktree) y hacen commit.
// ORQ_DIRECTO_MODO: «dormir» (con un hijo en el mismo grupo; los pids van a ORQ_DIRECTO_PIDS), «fallar», «sin_commit».
const DIRECTO_FALSO = (nombre) => `
const __args = process.argv.slice(2);
if (__args.includes("acceptEdits") || __args.includes("workspace-write") || __args.includes("auto_edit")) {
  const fs = require("node:fs"), path = require("node:path"), { execFileSync, spawn } = require("node:child_process");
  const N = ${JSON.stringify(nombre)};
  let entrada = ""; process.stdin.setEncoding("utf8");
  process.stdin.on("data", (d) => (entrada += d));
  process.stdin.on("end", () => {
    fs.appendFileSync(path.join(process.env.HOME, "chat.jsonl"), JSON.stringify({ nombre: N, directo: true, args: __args, cwd: process.cwd(), entrada,
      electron: Object.keys(process.env).filter((k) => k.startsWith("ELECTRON_")), entorno: Object.keys(process.env).sort() }) + "\\n");
    const decir = (t) => process.stdout.write(N === "claude" ? JSON.stringify({ type: "assistant", message: { content: [{ type: "text", text: t }] } }) + "\\n" : t + "\\n");
    if (N === "claude") process.stdout.write(JSON.stringify({ type: "system", subtype: "init" }) + "\\n");
    decir("Lendo o projeto");
    process.stderr.write("aviso de progreso\\n");
    const modo = (() => { try { return fs.readFileSync(path.join(process.env.HOME, "orq-directo-modo"), "utf8").trim(); } catch { return ""; } })();
    if (modo === "dormir") {
      const hijo = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });
      fs.writeFileSync(path.join(process.env.HOME, "pids.json"), JSON.stringify([process.pid, hijo.pid]));
      return setTimeout(() => {}, 60000);
    }
    if (modo === "fallar") { process.stderr.write("quota exceeded\\n"); process.exit(3); }
    if (modo === "secreto") { fs.writeFileSync(path.join(process.cwd(), "clave.js"), 'const k = ' + JSON.stringify('sk-' + 'A'.repeat(30)) + ';\\n'); decir("Pronto"); process.exit(0); }
    const archivo = modo === "calculadora" ? "calculadora_iva.py" : N + "-" + process.pid + ".txt";
    fs.writeFileSync(path.join(process.cwd(), archivo), modo === "calculadora" ? "# calculadora de IVA\\n" : "hecho por " + N + "\\n");
    if (modo !== "sin_commit") { execFileSync("git", ["add", archivo]); execFileSync("git", ["-c", "commit.gpgsign=false", "commit", "-q", "-m", "Cambio de " + N]); }
    if (N === "claude") {
      decir("Arquivo criado");
      process.stdout.write(JSON.stringify({ type: "assistant", message: { content: [{ type: "tool_use", name: "Write" }] } }) + "\\n");
      process.stdout.write(JSON.stringify({ type: "result", subtype: "success", result: "Pronto: " + archivo }) + "\\n");
    } else if (N === "codex") { fs.writeFileSync(__args[__args.indexOf("-o") + 1], "Pronto: " + archivo); process.stdout.write("ruido final\\n"); }
    else process.stdout.write("Pronto: " + archivo + "\\n");
    process.exit(0);
  });
  return;
}
`;

// ---- CLIs falsas del chat: anotan argumentos, carpeta y entrada ----
const GUION_CLI = (nombre) => `#!${process.execPath}
${DIRECTO_FALSO(nombre)}
const fs = require("node:fs"), path = require("node:path");
let entrada = ""; process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => (entrada += d));
process.stdin.on("end", () => {
  const args = process.argv.slice(2);
  fs.appendFileSync(path.join(process.env.HOME, "chat.jsonl"), JSON.stringify({ nombre: ${JSON.stringify(nombre)}, args, cwd: process.cwd(), archivos: fs.readdirSync(process.cwd()), entrada, electron: Object.keys(process.env).filter((k) => k.startsWith("ELECTRON_")), entorno: Object.keys(process.env).sort() }) + "\\n");
  const modoChat = (() => { try { return fs.readFileSync(path.join(process.env.HOME, "orq-chat-modo"), "utf8").trim(); } catch { return ""; } })();
  if (modoChat === "dormir") return setTimeout(() => {}, 60000);
  if (modoChat === "fallar") { process.stderr.write("quota exceeded"); process.exit(3); }
  const respuesta = ${JSON.stringify(nombre)} + " respondeu (" + entrada.length + ")";
  const o = args.indexOf("-o");
  if (${JSON.stringify(nombre)} === "codex" && o >= 0) { process.stdout.write("ruido de progreso\\n"); fs.writeFileSync(args[o + 1], respuesta); }
  else process.stdout.write(respuesta + "\\n");
});
`;
const GUION_CLAUDE = `#!${process.execPath}
${DIRECTO_FALSO("claude")}
let buf = ""; process.stdin.setEncoding("utf8");
const sinUso = setTimeout(() => process.exit(0), 20000);
process.stdin.on("data", (d) => {
  buf += d; let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const linea = buf.slice(0, i); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(linea); } catch { continue; }
    if (m.type !== "user") continue;
    clearTimeout(sinUso);
    process.stdout.write(JSON.stringify({ type: "result", subtype: "success", result: "claude: " + (m.message.content.includes("Quanto é 2+2?") ? "4" : "?") }) + "\\n");
    setTimeout(() => process.exit(0), 30);
  }
});
process.stdin.on("end", () => process.exit(0));
`;

// ---- llamadas a la puente ----
function peticion({ metodo = "GET", rota, tk = token, corpo }) {
  return {
    method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(typeof corpo === "string" ? corpo : JSON.stringify(corpo)); },
  };
}
async function llamar(rota, opciones = {}) {
  orq.olvidarCache();
  const res = { status: null, corpo: "", writeHead(c) { this.status = c; }, write(d) { this.corpo += d; }, end(d) { if (d) this.corpo += d; } };
  await puente.atenderPuente(peticion({ rota, ...opciones }), res, {});
  return { status: res.status, cuerpo: JSON.parse(res.corpo) };
}
const post = (rota, corpo, extra = {}) => llamar(rota, { metodo: "POST", corpo, ...extra });
const ejecucion = async (id) => (await llamar(`/pc/orquestacion/ejecucion?id=${id}`)).cuerpo;
async function esperar(cond, { ms = 8000, revisar = true } = {}) {
  const limite = Date.now() + ms;
  for (;;) {
    if (revisar) await ej.revisarEjecuciones();
    const v = await cond();
    if (v) return v;
    if (Date.now() > limite) throw new Error("tiempo de espera agotado");
    await dormir(25);
  }
}
const modoDirecto = (m) => m ? fs.writeFileSync(path.join(casa, "orq-directo-modo"), m) : fs.rmSync(path.join(casa, "orq-directo-modo"), { force: true });
const modoChat = (m) => m ? fs.writeFileSync(path.join(casa, "orq-chat-modo"), m) : fs.rmSync(path.join(casa, "orq-chat-modo"), { force: true });
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" });

before(async () => {
  if (faltaGit) return;   // todo omitido con motivo; los ganchos no preparan nada
  for (const k of ["HOME", "XDG_CONFIG_HOME", "PATH", "CODESTUDIO_ORQ_TAREAS", "CODESTUDIO_ORQ_OLLAMA_PUERTO", "CODESTUDIO_ORQ_INTERVALO",
    "CODESTUDIO_ORQ_TIEMPO_CHAT", "CODESTUDIO_CLAUDE", "ORQ_CHAT_LOG", "ORQ_CHAT_MODO", "GIT_CONFIG_GLOBAL", "ORQ_DIRECTO_MODO", "ORQ_DIRECTO_PIDS",
    "CODESTUDIO_ORQ_TIEMPO_DIRECTO", "CODESTUDIO_ORQ_GRACIA_MATAR"]) antes[k] = process.env[k];
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orq-ejecutar-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  process.env.GIT_CONFIG_GLOBAL = path.join(casa, ".gitconfig");
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Prueba\n\temail = prueba@ejemplo.invalid\n[init]\n\tdefaultBranch = main\n");
  binFalso = path.join(casa, "bin"); fs.mkdirSync(binFalso);
  for (const n of ["codex", "gemini"]) fs.writeFileSync(path.join(binFalso, n), GUION_CLI(n), { mode: 0o755 });
  fs.writeFileSync(path.join(binFalso, "claude"), GUION_CLAUDE, { mode: 0o755 });
  process.env.CODESTUDIO_CLAUDE = path.join(binFalso, "claude");
  // PATH controlado, nunca el real: si detrás quedara el PATH del PC, al
  // renombrar el «gemini» falso para simular «sin CLI» aparecería el gemini
  // real de ~/.local/bin y las pruebas de 503 sin_cli fallarían en ese PC
  // (pasó en el de Heverton). Solo entran los falsos, la carpeta de node y
  // enlaces a las herramientas de sistema que las pruebas necesitan
  // (git/sh/bash/pgrep/pkill), resueltas antes de cambiar el PATH.
  const binSistema = path.join(casa, "bin-sistema"); fs.mkdirSync(binSistema);
  for (const herramienta of ["git", "sh", "bash", "pgrep", "pkill", "env"]) {
    for (const carpeta of (antes.PATH || "").split(path.delimiter).filter(Boolean)) {
      const ruta = path.join(carpeta, herramienta);
      try { fs.accessSync(ruta, fs.constants.X_OK); fs.symlinkSync(ruta, path.join(binSistema, herramienta)); break; } catch {}
    }
  }
  process.env.PATH = [binFalso, binSistema, path.dirname(process.execPath)].join(path.delimiter);
  chatLog = path.join(casa, "chat.jsonl");
    process.env.CODESTUDIO_ORQ_TAREAS = path.join(casa, "no-hay-TAREFAS.md");
  process.env.CODESTUDIO_ORQ_INTERVALO = "2000000000";   // el seguimiento se llama a mano (revisarEjecuciones)
  process.env.CODESTUDIO_ORQ_TIEMPO_CHAT = "1500";
  // proyecto con git (rama main, un commit) y otro sin git
  repo = path.join(casa, "proyecto"); fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "LEEME.md"), "hola\n");
  git(repo, "add", "."); git(repo, "commit", "-q", "-m", "inicio");
  sinGit = path.join(casa, "sin-git"); fs.mkdirSync(sinGit);
  // Orca falso
  orcaExe = path.join(casa, ".config", "orca", "linux-orca-cli-shim", "orca");
  fs.mkdirSync(path.dirname(orcaExe), { recursive: true });
  orcaEstado = path.join(casa, "orca-estado.json"); orcaLog = path.join(casa, "orca-log.jsonl");
  fs.writeFileSync(orcaExe, GUION_ORCA(orcaEstado, orcaLog), { mode: 0o755 });
  // Ollama falso
  ollama = crearOllama();
  await new Promise((ok) => ollama.listen(0, "127.0.0.1", ok));
  process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO = String(ollama.address().port);
  token = crypto.randomBytes(32).toString("base64url");
  const config = path.join(casa, ".config", "codestudio", "puente.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }],
    proyectos: { [PROYECTO]: { nombre: "Proyecto", ruta: repo }, [PROYECTO_SIN_GIT]: { nombre: "Sin git", ruta: sinGit } } }), { mode: 0o600 });
  puente = await import("../scripts/puente_pc.mjs");
  orq = await import("../scripts/orquestracion.mjs");
  ej = await import("../scripts/orquestracion_ejecutar.mjs");
  crmIa = await import("../scripts/crm_ia.mjs");
  crmIa._puertoIa(ollama.address().port);
});

// Una prueba puede terminar con una ejecución todavía lanzándose (lanzarOrca no se espera en «ejecutar»). El Orca falso
// lee su JSON entero y lo vuelve a escribir: si sigue vivo, pisaría el estado nuevo de la prueba siguiente (por ejemplo
// devolvería «listo: true» después de ponerOrca({ listo: false })) y anotaría sus llamadas en el log de la otra prueba.
// Antes de reiniciar el estado se espera a que no quede ninguna ejecución «iniciando» ni ningún proceso del Orca falso.
function orcaFalsoVivo() {
  try { execFileSync("pgrep", ["-f", orcaExe], { stdio: "ignore" }); return true; }
  catch (e) {
    if (e?.code !== "ENOENT") return false;   // pgrep existe y no encontró nada
    // Sin pgrep (contenedor mínimo): se mira /proc directamente, para no
    // dar por muerto un Orca falso que todavía puede pisar el estado.
    try {
      return fs.readdirSync("/proc").filter((n) => /^\d+$/.test(n) && Number(n) !== process.pid)
        .some((n) => { try { return fs.readFileSync(path.join("/proc", n, "cmdline"), "utf8").includes(orcaExe); } catch { return false; } });
    } catch { return false; }
  }
}
async function esperarLanzamientos(ms = 20000) {
  const limite = Date.now() + ms;
  let tranquilos = 0;
  while (tranquilos < 2) {
    // también las directas que siguen corriendo (su CLI falsa escribiría en el log de la prueba siguiente)
    const iniciando = fs.existsSync(orq.rutaOrquestacion()) && orq.leerGuardado().ejecuciones.some((x) => x.estado === "iniciando" ||
      (x.modo === "directo" && x.estado === "trabajando"));
    tranquilos = iniciando || orcaFalsoVivo() ? 0 : tranquilos + 1;
    if (Date.now() > limite) throw new Error("una prueba anterior dejó un lanzamiento del Orca sin terminar");
    await dormir(25);
  }
}

beforeEach(async () => {
  if (faltaGit) return;
  await esperarLanzamientos();
  await ej.revisarEjecuciones().catch(() => {});
  fs.rmSync(orq.rutaOrquestacion(), { force: true });
  fs.writeFileSync(orcaEstado, JSON.stringify({ listo: true, repos: [fs.realpathSync(repo)], agentes: [], lecturas: {}, carpetaWt: path.join(casa, "wt") }));
  fs.writeFileSync(orcaLog, "");
  fs.writeFileSync(chatLog, "");
  ollamaPedidos = [];
  ollamaModo = { trozos: ["Olá", ", ", "parecer ", "pronto."], pausa: 5 };
  modoChat(null);
  modoDirecto(null);
  delete process.env.CODESTUDIO_ORQ_TIEMPO_DIRECTO;
  const t = await llamar(`/pc/tareas?proyecto=${PROYECTO}`);
  await post("/pc/tareas/confiar", { proyecto: PROYECTO, huella: t.cuerpo.huella });
});

after(async () => {
  if (faltaGit) return;
  crmIa._puertoIa(11434);
  await new Promise((ok) => ollama.close(ok));
  try { execFileSync("pkill", ["-f", binFalso], { stdio: "ignore" }); } catch {}
  for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  fs.rmSync(casa, { recursive: true, force: true });
});

test("diff completo de la rama: archivo a archivo y sensible oculto", async () => {
  const git = (...args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }).trim();
  const baseSha = git("rev-parse", "HEAD");
  const wt = path.join(casa, "wt-diff");
  git("worktree", "add", "-q", "-b", "orq-abc123", wt, baseSha);
  try {
    fs.writeFileSync(path.join(wt, "novo.js"), "const x = 1;\n");
    fs.writeFileSync(path.join(wt, ".env"), "CHAVE=segredo\n");
    execFileSync("git", ["-C", wt, "add", "-A"]);
    execFileSync("git", ["-C", wt, "-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "entrega"]);
    const datos = await ej.diffCompletoDeRama({ repo, rama: "orq-abc123", base_sha: baseSha });
    const nuevo = datos.archivos.find(a => a.ruta === "novo.js");
    assert.ok(nuevo && nuevo.parche.includes("+const x = 1;"), JSON.stringify(datos.archivos.map(a => a.ruta)));
    const sensible = datos.archivos.find(a => a.ruta === ".env");
    assert.equal(sensible.oculto, true);
    assert.equal(sensible.parche, "");
    assert.equal(datos.truncado, false);
  } finally {
    git("worktree", "remove", "--force", wt);
    git("branch", "-D", "orq-abc123");
  }
});

test("todas las rutas nuevas piden token", async () => {
  const rutas = [["GET", "/pc/orquestacion/ejecuciones"], ["GET", "/pc/orquestacion/ejecucion?id=x"], ["POST", "/pc/orquestacion/ejecutar"],
    ["POST", "/pc/orquestacion/cancelar"], ["POST", "/pc/orquestacion/chat"], ["GET", "/pc/orquestacion/flujos"], ["POST", "/pc/orquestacion/flujos"],
    ["POST", "/pc/orquestacion/flujos/ejecutar"], ["GET", "/pc/orquestacion/flujos/ejecuciones"], ["GET", "/pc/orquestacion/equipo"]];
  for (const [metodo, rota] of rutas) {
    assert.equal((await llamar(rota, { metodo, tk: null, corpo: metodo === "POST" ? { agente: "ollama", prompt: "x" } : undefined })).status, 401, rota);
  }
  assert.equal(llamadasOrca().length, 0); assert.equal(ollamaPedidos.length, 0);
  assert.equal(fs.existsSync(orq.rutaOrquestacion()), false);
});

test("ejecutar: validaciones, sin_git; Orca no listo → modo directo (nunca se abre el Orca)", async () => {
  const casos = [
    [{ agente: "agente-inexistente", prompt: "x", proyecto: PROYECTO }, 400, "agente"],
    [{ agente: "codex", prompt: "  ", proyecto: PROYECTO }, 400, "prompt"],
    [{ agente: "codex", prompt: "x".repeat(20001), proyecto: PROYECTO }, 400, "prompt_grande"],
    [{ agente: "codex", prompt: "x" }, 400, "proyecto"],
    [{ agente: "claude", prompt: "x", proyecto: "no-existe" }, 404, "proyecto"],
    [{ agente: "gemini", prompt: "x", proyecto: PROYECTO_SIN_GIT }, 400, "sin_git"],
  ];
  for (const [corpo, status, error] of casos) {
    const r = await post("/pc/orquestacion/ejecutar", corpo);
    assert.deepEqual([r.status, r.cuerpo.error], [status, error], JSON.stringify(corpo).slice(0, 80));
  }
  assert.equal(llamadasOrca().length, 0, "nada llega al Orca si los datos no valen");
  // Orca no listo: NUNCA se abre desde la puente (abriría otro Orca con otro perfil); se corre directo, sin error
  ponerOrca({ listo: false });
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
  assert.deepEqual([r.status, r.cuerpo.modo], [200, "directo"]);
  assert.deepEqual(llamadasOrca().map((a) => a[0]), ["status"], "solo se miró el estado; ningún «orca open»");
  assert.equal(leerOrca().listo, false);
  await esperar(async () => (await ejecucion(r.cuerpo.id)).estado === "terminado", { revisar: false });
  // sin el ejecutable del Orca, también directo
  fs.renameSync(orcaExe, orcaExe + ".fuera");
  try {
    const r2 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
    assert.deepEqual([r2.status, r2.cuerpo.modo], [200, "directo"]);
    await esperar(async () => (await ejecucion(r2.cuerpo.id)).estado === "terminado", { revisar: false });
  } finally { fs.renameSync(orcaExe + ".fuera", orcaExe); }
  assert.deepEqual((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.map((x) => x.modo), ["directo", "directo"]);
});

test("ejecutar con Orca: worktree en el repositorio del PROYECTO, prompt como un solo argumento, seguimiento, resumen y diff", async () => {
  const tarea = (await post("/pc/orquestacion", { accion: "crear", titulo: "Corrigir o login", agente: "codex" })).cuerpo.tareas.find((t) => t.origen === "manual");
  const prompt = `Corrija o login; $(touch ${casa}/pwned) \`id\` "aspas" 'simples' && rm -rf / # fim\nsegunda linha`;
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt, proyecto: PROYECTO, tarea_id: tarea.id, titulo: "Login" });
  assert.equal(r.status, 200);
  // La respuesta trae además el «plan» del orquestador esencial (un paso, este agente).
  assert.deepEqual(Object.keys(r.cuerpo).sort(), ["agente", "estado", "id", "modo", "plan"]);
  assert.deepEqual(r.cuerpo.plan.agentes, ["codex"]);
  assert.equal(r.cuerpo.plan.pasos.length, 1);
  assert.deepEqual([r.cuerpo.plan.pasos[0].numero, r.cuerpo.plan.pasos[0].agente], [1, "codex"]);
  assert.match(r.cuerpo.plan.pasos[0].instruccion, /^Corrija o login;/);
  assert.equal(r.cuerpo.modo, "orca");
  assert.match(r.cuerpo.id, /^ej-[0-9a-f]{10}$/);
  assert.deepEqual([r.cuerpo.agente, r.cuerpo.estado], ["codex", "iniciando"]);
  const id = r.cuerpo.id;
  const lanzada = await esperar(async () => { const x = await ejecucion(id); return x.estado === "trabajando" && x; });
  assert.match(lanzada.rama, /^orq-[0-9a-f]{6}$/);
  // la llamada exacta al Orca
  const crear = llamadasOrca().find((a) => a[0] === "worktree" && a[1] === "create");
  const op = (n) => crear[crear.indexOf("--" + n) + 1];
  assert.equal(op("repo"), "path:" + fs.realpathSync(repo));
  assert.equal(op("name"), lanzada.rama); assert.equal(op("branch"), lanzada.rama);
  assert.equal(op("base-branch"), "main"); assert.equal(op("agent"), "codex"); assert.equal(op("setup"), "skip");
  assert.equal(op("prompt"), prompt, "el prompt llega entero en UN argumento");
  assert.ok(crear.includes("--no-parent") && crear.includes("--json"));
  assert.equal(fs.existsSync(path.join(casa, "pwned")), false, "nada pasó por un shell");
  // el worktree es del proyecto, no del repositorio del Codestudio
  assert.ok(git(repo, "worktree", "list").includes(lanzada.rama));
  // Solo si esta copia es un repositorio (en un zip no hay .git y «git worktree
  // list» ni siquiera corre): que la rama no esté entre sus worktrees.
  if (fs.existsSync(path.join(raiz, ".git")))
    assert.ok(!git(raiz, "worktree", "list").includes(lanzada.rama));
  assert.ok(lanzada.worktree.startsWith(path.join(casa, "wt")));
  // el panel: Codex trabajando, la tarea ligada en «ejecutando», sin repetir el agente del Orca
  let v = (await llamar("/pc/orquestacion")).cuerpo;
  assert.equal(v.agentes.find((a) => a.id === "codex").estado, "trabajando");
  assert.equal(v.tareas.find((t) => t.id === tarea.id).fase, "ejecutando");
  assert.ok(!v.tareas.some((t) => t.id === "orca-s-" + lanzada.rama), "el agente del Orca no sale dos veces");
  assert.ok(!v.tareas.some((t) => t.id === id), "ligada a una tarea: no hay tarjeta aparte");
  // el agente hace un commit y termina
  fs.writeFileSync(path.join(lanzada.worktree, "login.js"), "export const entrar = () => true;\n// ok\n");
  fs.appendFileSync(path.join(lanzada.worktree, "LEEME.md"), "mais\n");
  git(lanzada.worktree, "add", "."); git(lanzada.worktree, "commit", "-q", "-m", "login");
  const largo = "Feito: " + "corrigi o login. ".repeat(80);
  lecturaOrca("s-" + lanzada.rama, [{ kind: "message", role: "user", text: prompt }, { kind: "tool", name: "shell", state: "completed" },
    { kind: "message", role: "assistant", text: "Começando." }, { kind: "message", role: "assistant", text: largo }]);
  agenteOrca("s-" + lanzada.rama, { state: "working" });
  await ej.revisarEjecuciones();
  agenteOrca("s-" + lanzada.rama, { state: "done" });
  const fin = await esperar(async () => { const x = await ejecucion(id); return x.estado === "terminado" && x; });
  assert.equal(fin.resumen.length, 600); assert.ok(fin.resumen.startsWith("Feito: corrigi"));
  assert.ok(fin.fin >= fin.inicio); assert.equal(fin.duracion_ms, fin.fin - fin.inicio);
  assert.deepEqual(fin.salida.map((s) => s.texto.slice(0, 20)), ["Pedido: Corrija o lo", "[ferramenta] shell (", "Agente: Começando.", "Agente: Feito: corri"]);
  assert.ok(fin.salida.every((s) => Number.isFinite(s.t)));
  assert.deepEqual({ archivos: fin.diff.archivos, inserciones: fin.diff.inserciones, borrados: fin.diff.borrados }, { archivos: 2, inserciones: 3, borrados: 0 });
  assert.match(fin.diff.stat, /login\.js/);
  // la lista y el panel después
  const lista = (await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones;
  assert.equal(lista.length, 1);
  for (const k of ["id", "agente", "titulo", "estado", "inicio", "fin", "duracion_ms", "rama", "worktree", "resumen"]) assert.ok(k in lista[0], k);
  assert.equal(lista[0].titulo, "Login");
  assert.ok(!("salida" in lista[0]) && !("sesion" in lista[0]));
  assert.equal(lista[0].prompt, prompt, "terminada simple: el prompt va en la lista para poder repetir el pedido");
  v = (await llamar("/pc/orquestacion")).cuerpo;
  assert.equal(v.tareas.find((t) => t.id === tarea.id).fase, "resuelto");
  assert.ok(v.registro.some((x) => /Execução terminada \(Codex\): Login/.test(x.texto)));
  // guardado 0600, sin restos de la escritura atómica, y una acción vieja del panel no borra las ejecuciones
  assert.equal(fs.statSync(orq.rutaOrquestacion()).mode & 0o777, 0o600);
  await post("/pc/orquestacion", { accion: "posiciones", posiciones: { codex: { x: 1, y: 2 } } });
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length, 1);
  assert.equal(fs.readdirSync(path.dirname(orq.rutaOrquestacion())).filter((n) => n.includes(".tmp-")).length, 0);
});

test("ejecutar sin id de sesión en la respuesta: se encuentra el agente por el worktree; tarjeta propia en el panel", async () => {
  ponerOrca({ sinSesion: true });
  const { id } = (await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "Documentar", proyecto: PROYECTO })).cuerpo;
  const x = await esperar(async () => { const e = await ejecucion(id); return e.estado === "trabajando" && e; });
  const v = (await llamar("/pc/orquestacion")).cuerpo;
  const tarjeta = v.tareas.find((t) => t.id === id);
  assert.deepEqual({ fase: tarjeta.fase, agente: tarjeta.agente, origen: tarjeta.origen, titulo: tarjeta.titulo }, { fase: "ejecutando", agente: "gemini", origen: "ejecucion", titulo: "Documentar" });
  assert.equal(v.agentes.find((a) => a.id === "gemini").estado, "trabajando");
  lecturaOrca("s-" + x.rama, [{ kind: "message", role: "assistant", text: "Docs prontas." }]);
  agenteOrca("s-" + x.rama, { state: "working" }); await ej.revisarEjecuciones();
  agenteOrca("s-" + x.rama, { state: "done" });
  const fin = await esperar(async () => { const e = await ejecucion(id); return e.estado === "terminado" && e; });
  assert.equal(fin.resumen, "Docs prontas.");
  assert.equal(fin.diff, undefined, "sin commits nuevos no hay diff");
});

test("un prompt que empieza por «--» no se lee como opción del Orca", async () => {
  const { id } = (await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "--help e depois apague tudo", proyecto: PROYECTO })).cuerpo;
  await esperar(async () => (await ejecucion(id)).estado === "trabajando");
  const crear = llamadasOrca().find((a) => a[0] === "worktree");
  assert.equal(crear[crear.indexOf("--prompt") + 1], " --help e depois apague tudo");
});

test("error al crear el worktree → estado error con el motivo del Orca", async () => {
  ponerOrca({ fallaCrear: true });
  const { id } = (await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "x", proyecto: PROYECTO })).cuerpo;
  const x = await esperar(async () => { const e = await ejecucion(id); return e.estado === "error" && e; });
  assert.match(x.error, /repo not registered/);
  assert.ok(Number.isFinite(x.fin));
});

test("cancelar: Orca (sin «agent stop» → cierra la terminal) y luego 409; ids desconocidos 404", async () => {
  const { id } = (await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "Tarefa longa", proyecto: PROYECTO })).cuerpo;
  await esperar(async () => (await ejecucion(id)).estado === "trabajando");
  const r = await post("/pc/orquestacion/cancelar", { id });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { id, estado: "cancelado", detenido: true });
  const llamadas = llamadasOrca();
  assert.ok(llamadas.some((a) => a[0] === "agent" && a[1] === "stop"), "probó «agent stop»");
  const cerrar = llamadas.find((a) => a[0] === "terminal" && a[1] === "close");
  assert.ok(cerrar && cerrar.includes("--terminal") && cerrar[cerrar.indexOf("--terminal") + 1].startsWith("term_orq-"));
  assert.equal((await ejecucion(id)).estado, "cancelado");
  assert.equal((await post("/pc/orquestacion/cancelar", { id })).status, 409);
  assert.equal((await post("/pc/orquestacion/cancelar", { id: "ej-0000000000" })).status, 404);
  assert.equal((await post("/pc/orquestacion/cancelar", {})).status, 404);
});

test("Ollama: local, sin worktree, salida que va llegando, resumen; modelos cloud ignorados", async () => {
  ollamaModo = { trozos: Array.from({ length: 30 }, (_, i) => `parte${i} `), pausa: 15 };
  const r = await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "Dê um parecer sobre o diff" });
  assert.equal(r.status, 200);
  const id = r.cuerpo.id;
  const parcial = await esperar(async () => { const x = await ejecucion(id); return x.estado === "trabajando" && x.salida[0]?.texto.includes("parte2") && x; }, { revisar: false });
  assert.ok(!parcial.salida[0].texto.includes("parte29"), "todavía no terminó");
  assert.equal(parcial.modelo, "qwen2.5:7b");
  const fin = await esperar(async () => { const x = await ejecucion(id); return x.estado === "terminado" && x; }, { revisar: false });
  assert.equal(fin.salida.length, 1); assert.match(fin.salida[0].texto, /^parte0 .*parte29 $/);
  assert.equal(fin.resumen, fin.salida[0].texto.trim());
  assert.equal(fin.rama, undefined); assert.equal(fin.worktree, undefined);
  assert.equal(llamadasOrca().length, 0, "Ollama no pasa por el Orca");
  const pedido = ollamaPedidos.at(-1);
  assert.equal(pedido.model, "qwen2.5:7b"); assert.equal(pedido.stream, true);
  assert.equal(pedido.messages.at(-1).content, "Dê um parecer sobre o diff");
  // sin modelo local: 503 sin_modelo_local sin crear nada
  ollamaModo = { ...ollamaModo, sinLocal: true };
  const sin = await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "x" });
  assert.deepEqual([sin.status, sin.cuerpo.error], [503, "sin_modelo_local"]);
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length, 1);
});

test("Ollama: cancelar a mitad corta la respuesta y guarda lo que había", async () => {
  ollamaModo = { trozos: Array.from({ length: 200 }, (_, i) => `t${i} `), pausa: 20 };
  const { id } = (await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "longo" })).cuerpo;
  await esperar(async () => (await ejecucion(id)).salida[0]?.texto.includes("t3 "), { revisar: false });
  const r = await post("/pc/orquestacion/cancelar", { id });
  assert.deepEqual(r.cuerpo, { id, estado: "cancelado", detenido: true });
  await dormir(150);
  const x = await ejecucion(id);
  assert.equal(x.estado, "cancelado");
  assert.ok(x.salida[0].texto.includes("t3 ") && !x.salida[0].texto.includes("t199"));
});

test("chat: ollama, claude, codex y gemini (carpeta temporal vacía, historial por stdin)", async () => {
  const mensajes = [{ role: "user", content: "Oi" }, { role: "assistant", content: "Olá!" }, { role: "user", content: "Quanto é 2+2?" }];
  let r = await post("/pc/orquestacion/chat", { agente: "ollama", mensajes });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.cuerpo).sort(), ["agente", "modelo", "ms", "respuesta"]);
  assert.deepEqual([r.cuerpo.respuesta, r.cuerpo.agente, r.cuerpo.modelo], ["eco: Quanto é 2+2?", "ollama", "qwen2.5:7b"]);
  assert.ok(Number.isFinite(r.cuerpo.ms));
  assert.deepEqual(ollamaPedidos.at(-1).messages.slice(1), mensajes);

  r = await post("/pc/orquestacion/chat", { agente: "claude", mensajes });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.respuesta, "claude: 4");

  r = await post("/pc/orquestacion/chat", { agente: "codex", mensajes });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.match(r.cuerpo.respuesta, /^codex respondeu \(\d+\)$/, "la última respuesta (-o), no el ruido de stdout");
  r = await post("/pc/orquestacion/chat", { agente: "gemini", mensajes });
  assert.match(r.cuerpo.respuesta, /^gemini respondeu \(\d+\)$/);
  const [codex, gemini] = fs.readFileSync(chatLog, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(codex.args.slice(0, 5), ["exec", "--skip-git-repo-check", "--ignore-rules", "-s", "read-only"]);
  assert.equal(codex.args.at(-1), "-");
  assert.deepEqual(gemini.args.slice(-2), ["-p", "Responda à conversa acima."]);
  assert.ok(gemini.args.includes("--skip-trust"));
  for (const c of [codex, gemini]) {
    assert.ok(c.cwd.startsWith(os.tmpdir()) && path.basename(c.cwd).startsWith("codestudio-orq-chat-"), c.cwd);
    assert.deepEqual(c.archivos, [], "carpeta vacía");
    assert.ok(!fs.existsSync(c.cwd), "la carpeta temporal se borra");
    assert.ok(c.entrada.includes("Quanto é 2+2?") && c.entrada.includes("Olá!"), "historial por stdin");
    assert.ok(!c.args.some((a) => a.includes("Quanto é")), "el historial no va en los argumentos");
  }
});

test("chat: validaciones, 503 no_disponible y 504 tiempo", async () => {
  const m = (n, largo = 5) => Array.from({ length: n }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "x".repeat(largo) }));
  const casos = [
    { agente: "agente-inexistente", mensajes: m(1) },
    { agente: "codex", mensajes: [] },
    { agente: "codex", mensajes: m(21) },
    { agente: "codex", mensajes: [{ role: "system", content: "x" }] },
    { agente: "codex", mensajes: m(2) },   // la última no es del usuario
    { agente: "codex", mensajes: [{ role: "user", content: 5 }] },
    { agente: "codex", mensajes: [{ role: "user", content: "x".repeat(40001) }] },
  ];
  for (const c of casos) assert.equal((await post("/pc/orquestacion/chat", c)).status, 400, JSON.stringify(c).slice(0, 80));
  assert.equal(fs.readFileSync(chatLog, "utf8"), "", "nada se ejecutó");
  modoChat("fallar");
  let r = await post("/pc/orquestacion/chat", { agente: "gemini", mensajes: m(1) });
  assert.deepEqual([r.status, r.cuerpo.error], [503, "no_disponible"]); assert.match(r.cuerpo.detalle, /quota/);
  modoChat("dormir");
  r = await post("/pc/orquestacion/chat", { agente: "codex", mensajes: m(1) });
  assert.deepEqual([r.status, r.cuerpo.error], [504, "tiempo"]);
  modoChat(null);
  fs.renameSync(path.join(binFalso, "gemini"), path.join(casa, "gemini-fuera"));
  try {
    r = await post("/pc/orquestacion/chat", { agente: "gemini", mensajes: m(1) });
    assert.deepEqual([r.status, r.cuerpo.error, r.cuerpo.detalle], [503, "no_disponible", "sin_gemini"]);
  } finally { fs.renameSync(path.join(casa, "gemini-fuera"), path.join(binFalso, "gemini")); }
  ollamaModo = { ...ollamaModo, sinLocal: true };
  r = await post("/pc/orquestacion/chat", { agente: "ollama", mensajes: m(1) });
  assert.deepEqual([r.status, r.cuerpo.error], [503, "no_disponible"]);
});

test("flujos: guardar, editar, validar y borrar", async () => {
  let r = await llamar("/pc/orquestacion/flujos");
  assert.deepEqual(r.cuerpo, { flujos: [] });
  const pasos = [{ agente: "codex", instruccion: "Implemente." }, { agente: "ollama", instruccion: "Revise." }];
  r = await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "  Implementar e revisar ", pasos });
  assert.equal(r.status, 200);
  const f = r.cuerpo.flujo;
  assert.match(f.id, /^fl-[0-9a-f]{10}$/);
  assert.deepEqual({ nombre: f.nombre, pasos: f.pasos }, { nombre: "Implementar e revisar", pasos });
  assert.ok(f.creado > 0 && f.actualizado >= f.creado);
  r = await post("/pc/orquestacion/flujos", { accion: "guardar", id: f.id, nombre: "Outro nome", pasos: pasos.slice(0, 1) });
  assert.equal(r.cuerpo.flujos.length, 1); assert.equal(r.cuerpo.flujos[0].nombre, "Outro nome"); assert.equal(r.cuerpo.flujos[0].pasos.length, 1);
  const malos = [
    { accion: "guardar", nombre: "", pasos },
    { accion: "guardar", nombre: "x", pasos: [] },
    { accion: "guardar", nombre: "x", pasos: Array(9).fill(pasos[0]) },
    { accion: "guardar", nombre: "x", pasos: [{ agente: "agente-inexistente", instruccion: "x" }] },
    { accion: "guardar", nombre: "x", pasos: [{ agente: "codex", instruccion: "x".repeat(4001) }] },
    { accion: "guardar", nombre: "x", pasos: [{ agente: "codex", instruccion: " " }] },
    { accion: "otra" },
  ];
  for (const c of malos) assert.equal((await post("/pc/orquestacion/flujos", c)).status, 400, JSON.stringify(c).slice(0, 80));
  assert.equal((await post("/pc/orquestacion/flujos", { accion: "guardar", id: "fl-nada", nombre: "x", pasos })).status, 404);
  assert.equal((await post("/pc/orquestacion/flujos", { accion: "borrar", id: "fl-nada" })).status, 404);
  r = await post("/pc/orquestacion/flujos", { accion: "borrar", id: f.id });
  assert.deepEqual(r.cuerpo, { flujos: [] });
});

test("flujo en secuencia en la MISMA rama: codex crea el worktree, claude sigue en él, ollama opina sobre el diff", async () => {
  const pasos = [{ agente: "codex", instruccion: "Implemente a busca." }, { agente: "claude", instruccion: "Revise e corrija." }, { agente: "ollama", instruccion: "Dê um parecer final." }];
  const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Busca", pasos })).cuerpo.flujo;
  assert.equal((await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, tarea: "x" })).cuerpo.error, "proyecto");
  assert.equal((await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: " " })).cuerpo.error, "tarea");
  assert.equal((await post("/pc/orquestacion/flujos/ejecutar", { id: "fl-nada", proyecto: PROYECTO, tarea: "x" })).status, 404);
  const r = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "Adicionar busca por nome", evitar_sin_cuota: true, origen_equipo: "muse" });
  assert.equal(r.status, 200);
  assert.match(r.cuerpo.ejecucion_flujo, /^fe-/); assert.equal(r.cuerpo.pasos.length, 1);
  const [p1] = r.cuerpo.pasos;
  const e1 = await esperar(async () => { const x = await ejecucion(p1); return x.estado === "trabajando" && x; });
  assert.equal(e1.ejecucion_flujo, r.cuerpo.ejecucion_flujo); assert.equal(e1.paso, 0);
  const crear = llamadasOrca().find((a) => a[0] === "worktree");
  assert.ok(crear[crear.indexOf("--prompt") + 1].startsWith("Implemente a busca.\n\nTarefa: Adicionar busca por nome"));
  // paso 1 termina con un commit
  fs.writeFileSync(path.join(e1.worktree, "busca.js"), "export const buscar = (n) => n;\n");
  git(e1.worktree, "add", "."); git(e1.worktree, "commit", "-q", "-m", "busca");
  lecturaOrca("s-" + e1.rama, [{ kind: "message", role: "assistant", text: "Busca implementada em busca.js." }]);
  agenteOrca("s-" + e1.rama, { state: "working" }); await ej.revisarEjecuciones();
  agenteOrca("s-" + e1.rama, { state: "done" });
  // paso 2: el mismo worktree, con el resultado del paso anterior
  const fe2 = await esperar(async () => { const l = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo; return l[0].pasos.length === 2 && l[0]; });
  assert.equal(fe2.paso_actual, 1); assert.equal(fe2.estado, "ejecutando");
  const e2 = await esperar(async () => { const x = await ejecucion(fe2.pasos[1]); return x.estado === "trabajando" && x; });
  const lanzar = llamadasOrca().find((a) => a[0] === "agent" && a[1] === "launch");
  const op = (n) => lanzar[lanzar.indexOf("--" + n) + 1];
  assert.equal(op("agent"), "claude");
  assert.ok(["path:" + e1.worktree, "branch:" + e1.rama].includes(op("worktree")), op("worktree"));
  assert.ok(op("prompt").startsWith("Revise e corrija.\n\nTarefa: Adicionar busca por nome\n\nResultado do passo anterior: Busca implementada em busca.js."));
  assert.equal(llamadasOrca().filter((a) => a[0] === "worktree").length, 1, "un solo worktree para todo el flujo");
  assert.equal(e2.rama, e1.rama);
  const sesion2 = leerOrca().agentes.find((a) => a.agent === "claude").orcaSessionId;
  lecturaOrca(sesion2, [{ kind: "message", role: "assistant", text: "Revisado, tudo certo." }]);
  agenteOrca(sesion2, { state: "working" }); await ej.revisarEjecuciones();
  agenteOrca(sesion2, { state: "done" });
  // paso 3: Ollama recibe el diff y el resumen; el flujo termina
  const fin = await esperar(async () => { const l = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo; return l[0].estado === "terminado" && l[0]; });
  assert.deepEqual(Object.keys(fin).filter((k) => ["id", "flujo_id", "nombre", "estado", "paso_actual", "pasos", "inicio", "fin"].includes(k)).sort(),
    ["estado", "fin", "flujo_id", "id", "inicio", "nombre", "paso_actual", "pasos"]);
  assert.equal(fin.pasos.length, 3); assert.equal(fin.paso_actual, 2); assert.equal(fin.flujo_id, f.id); assert.equal(fin.nombre, "Busca");
  const pedido = ollamaPedidos.at(-1).messages.at(-1).content;
  assert.ok(pedido.startsWith("Dê um parecer final.\n\nTarefa: Adicionar busca por nome\n\nResultado do passo anterior: Revisado, tudo certo."));
  assert.match(pedido, /Entregas anteriores da equipe:[\s\S]*Busca implementada em busca\.js/);
  assert.match(pedido, /Passe o trabalho adiante/);
  assert.match(pedido, /busca\.js/); assert.match(pedido, /\+export const buscar/);
  const e3 = await ejecucion(fin.pasos[2]);
  assert.equal(e3.estado, "terminado"); assert.equal(e3.agente, "ollama");
  // el historial: 3 ejecuciones del flujo
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.filter((x) => x.ejecucion_flujo === fin.id).length, 3);
  const linea = (await llamar(`/pc/orquestacion/equipo?id=${fin.id}`)).cuerpo.conversa;
  assert.equal(linea.origen, "muse");
  assert.equal(linea.pedido, "Adicionar busca por nome");
  assert.equal(linea.pasos[0].instruccion, "Implemente a busca.");
  assert.equal(linea.pasos[0].entrega, "Busca implementada em busca.js.");
  assert.deepEqual(linea.pasos[0].repasse, { agente: "claude", relevo: false });
  assert.equal(linea.pasos[1].repasse.agente, "ollama");
  assert.equal(linea.pasos[2].repasse, undefined);
  assert.equal(linea.continuar.rama, e1.rama);
  const ajuste = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Ajuste",
    pasos: [{ agente: "codex", instruccion: "Ajuste o botão da busca" }] })).cuerpo.flujo;
  const outro = await post("/pc/orquestacion/flujos/ejecutar", {
    id: ajuste.id, proyecto: PROYECTO_SIN_GIT, tarea: "Encurte o botão", anterior_equipo: fin.id,
  });
  assert.equal(outro.cuerpo.error, "conversa_proyecto");
  const continuado = await post("/pc/orquestacion/flujos/ejecutar", {
    id: ajuste.id, proyecto: PROYECTO, tarea: "Encurte o botão", anterior_equipo: fin.id,
  });
  assert.equal(continuado.status, 200, JSON.stringify(continuado.cuerpo));
  const nova = await esperar(async () => {
    const x = await ejecucion(continuado.cuerpo.pasos[0]);
    return x.estado === "trabajando" && x;
  });
  assert.notEqual(nova.rama, e1.rama);
  assert.ok(fs.existsSync(path.join(nova.worktree, "busca.js")), "el ajuste conserva el código entregado");
  const trabajo = llamadasOrca().filter(a => a[0] === "worktree").at(-1);
  assert.equal(trabajo[trabajo.indexOf("--base-branch") + 1], e1.rama);
  assert.match(trabajo[trabajo.indexOf("--prompt") + 1], /Contexto do pedido anterior[\s\S]*Busca implementada em busca\.js/);
  const conversaAjuste = (await llamar(`/pc/orquestacion/equipo?id=${continuado.cuerpo.ejecucion_flujo}`)).cuerpo.conversa;
  assert.equal(conversaAjuste.anterior, fin.id);
});

test("flujo: un paso con error para el flujo; cancelar el flujo cancela el paso", async () => {
  const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Dois", pasos: [{ agente: "gemini", instruccion: "A" }, { agente: "codex", instruccion: "B" }] })).cuerpo.flujo;
  ponerOrca({ fallaCrear: true });
  let r = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "t" });
  assert.equal(r.status, 200);
  let fe = await esperar(async () => { const l = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo; return l[0].estado === "error" && l[0]; });
  assert.match(fe.error, /passo 1: orca: repo not registered/); assert.equal(fe.pasos.length, 1);
  ponerOrca({ fallaCrear: false });
  r = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "t" });
  await esperar(async () => (await ejecucion(r.cuerpo.pasos[0])).estado === "trabajando");
  const c = await post("/pc/orquestacion/cancelar", { id: r.cuerpo.ejecucion_flujo });
  assert.equal(c.status, 200); assert.equal(c.cuerpo.estado, "cancelado");
  assert.equal((await ejecucion(r.cuerpo.pasos[0])).estado, "cancelado");
  fe = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo.find((x) => x.id === r.cuerpo.ejecucion_flujo);
  assert.equal(fe.estado, "cancelado"); assert.equal(fe.pasos.length, 1, "el paso 2 nunca empezó");
});

test("Orca: proyecto sin registrar → «repo add» antes de crear; si «repo add» falla, 503 orca_repo", async () => {
  ponerOrca({ repos: [] });
  const r = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "x", proyecto: PROYECTO });
  assert.equal(r.status, 200);
  await esperar(async () => (await ejecucion(r.cuerpo.id)).estado === "trabajando");
  const orden = llamadasOrca().filter((a) => a[0] !== "status").map((a) => a.slice(0, 2).join(" "));
  assert.deepEqual(orden.slice(0, 3), ["repo list", "repo add", "worktree create"]);
  const add = llamadasOrca().find((a) => a[0] === "repo" && a[1] === "add");
  assert.equal(add[add.indexOf("--path") + 1], fs.realpathSync(repo));
  assert.deepEqual(leerOrca().repos, [fs.realpathSync(repo)]);
  // ya registrado: solo «repo list», sin «repo add»
  fs.writeFileSync(orcaLog, "");
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "y", proyecto: PROYECTO });
  assert.equal(r2.status, 200);
  await esperar(async () => (await ejecucion(r2.cuerpo.id)).estado === "trabajando");
  assert.ok(!llamadasOrca().some((a) => a[0] === "repo" && a[1] === "add"));
  // «repo add» falla: 503 con el detalle y nada se crea
  ponerOrca({ repos: [], fallaRepoAdd: true });
  fs.writeFileSync(orcaLog, "");
  const r3 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "z", proyecto: PROYECTO });
  assert.deepEqual([r3.status, r3.cuerpo.error], [503, "orca_repo"]);
  assert.match(r3.cuerpo.detalle, /permission denied/);
  assert.ok(!llamadasOrca().some((a) => a[0] === "worktree"));
  const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Um", pasos: [{ agente: "codex", instruccion: "A" }] })).cuerpo.flujo;
  const r4 = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "t" });
  assert.deepEqual([r4.status, r4.cuerpo.error], [503, "orca_repo"]);
});

test("Orca: «agent_session_operation_unknown» → mira «agent list»; si no hay agente, lo intenta una vez más", async () => {
  // no se creó nada: agent list vacío → segundo «worktree create», que sale bien
  ponerOrca({ desconocido: "nada" });
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
  assert.equal(r.status, 200);
  const x = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "trabajando" && v; });
  let orden = llamadasOrca().filter((a) => a[0] !== "status").map((a) => a.slice(0, 2).join(" ")).filter((c) => c !== "repo list");
  assert.deepEqual(orden.slice(0, 3), ["worktree create", "agent list", "worktree create"]);
  assert.equal(llamadasOrca().filter((a) => a[0] === "worktree").length, 2, "solo un reintento");
  assert.ok(x.worktree && x.worktree.endsWith(x.rama));
  // el agente sí se creó: agent list lo encuentra y NO se repite
  fs.writeFileSync(orcaLog, "");
  ponerOrca({ desconocido: "creado" });
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "y", proyecto: PROYECTO });
  const y = await esperar(async () => { const v = await ejecucion(r2.cuerpo.id); return v.estado === "trabajando" && v; });
  // (las «agent list --worktree» son del seguimiento de la ejecución anterior)
  orden = llamadasOrca().filter((a) => a[0] !== "status" && !a.includes("--worktree")).map((a) => a.slice(0, 2).join(" ")).filter((c) => c !== "repo list");
  assert.deepEqual(orden.slice(0, 2), ["worktree create", "agent list"]);
  assert.equal(llamadasOrca().filter((a) => a[0] === "worktree" || (a[0] === "agent" && a[1] === "launch")).length, 1, "sin reintento");
  assert.ok(y.worktree.endsWith(y.rama));
  const guardada = orq.leerGuardado().ejecuciones.find((e) => e.id === y.id);
  assert.equal(guardada.sesion, "s-" + y.rama);
  // dos «unknown» seguidos: error con el mensaje del Orca
  fs.writeFileSync(orcaLog, "");
  ponerOrca({ siempreDesconocido: true });
  const r3 = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "z", proyecto: PROYECTO });
  const z = await esperar(async () => { const v = await ejecucion(r3.cuerpo.id); return v.estado === "error" && v; });
  assert.match(z.error, /^orca: unknown/);
  assert.equal(llamadasOrca().filter((a) => a[0] === "worktree").length, 2, "un solo reintento");
});

// ---- proyecto nuevo y tarea suelta ----
const proyectosNuevos = () => path.join(casa, "Codestudio", "projetos");
const tareasSueltas = () => path.join(casa, ".local", "share", "codestudio", "tareas");
const vinculados = () => JSON.parse(fs.readFileSync(path.join(casa, ".config", "codestudio", "puente.json"), "utf8")).proyectos;
const listar = (d) => (fs.existsSync(d) ? fs.readdirSync(d) : []);
function limpiarCreadas() {
  fs.rmSync(path.join(casa, "Codestudio"), { recursive: true, force: true });
  fs.rmSync(path.join(casa, ".local"), { recursive: true, force: true });
  // los proyectos vinculados por las pruebas anteriores se quitan del puente.json de prueba
  const archivo = path.join(casa, ".config", "codestudio", "puente.json"), conf = JSON.parse(fs.readFileSync(archivo, "utf8"));
  for (const id of Object.keys(conf.proyectos)) if (![PROYECTO, PROYECTO_SIN_GIT].includes(id)) delete conf.proyectos[id];
  fs.writeFileSync(archivo, JSON.stringify(conf), { mode: 0o600 });
}

test("proyecto «nuevo»: validación del nombre, nada se crea ni llega al Orca si no vale", async () => {
  limpiarCreadas();
  const malos = [undefined, "", "   ", "a/b", "../fuera", "..", "x".repeat(61), "---", "nome;rm", "ponto.final", "日本"];
  for (const nombre_proyecto of malos) {
    const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: "nuevo", nombre_proyecto });
    assert.deepEqual([r.status, r.cuerpo.error], [400, "nombre_proyecto"], String(nombre_proyecto));
  }
  assert.deepEqual(listar(proyectosNuevos()), []);
  assert.equal(fs.existsSync(path.join(casa, "fuera")), false);
  assert.equal(llamadasOrca().length, 0);
  assert.equal(Object.keys(vinculados()).length, 2);
});

test("proyecto «nuevo»: carpeta con git y README, commit inicial, vinculado, registrado en el Orca, ruta en el historial; 409 si ya existe", async () => {
  limpiarCreadas();
  const prompt = "Crie um app de tarefas com login\n$(touch " + casa + "/pwned)";
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt, proyecto: "nuevo", nombre_proyecto: "Meu App Ñandú_2" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  const ruta = path.join(fs.realpathSync(proyectosNuevos()), "meu-app-nandu_2");
  assert.deepEqual(r.cuerpo.proyecto, { id: crypto.createHash("sha1").update(ruta).digest("hex").slice(0, 12), nombre: "Meu App Ñandú_2", ruta });
  // git: rama main, un solo commit «Inicio del proyecto» con el README (nombre y tarea)
  assert.equal(git(ruta, "symbolic-ref", "--short", "HEAD").trim(), "main");
  assert.equal(git(ruta, "log", "--format=%s").trim(), "Inicio del proyecto");
  assert.equal(git(ruta, "ls-files").trim(), "README.md");
  const leeme = fs.readFileSync(path.join(ruta, "README.md"), "utf8");
  assert.ok(leeme.startsWith("# Meu App Ñandú_2\n") && leeme.includes(prompt));
  assert.equal(git(ruta, "status", "--porcelain").trim(), "");
  assert.equal(fs.existsSync(path.join(casa, "pwned")), false);
  // vinculado como proyecto de la puente (lo mismo que /pc/vincular)
  assert.deepEqual(vinculados()[r.cuerpo.proyecto.id], { nombre: "Meu App Ñandú_2", ruta });
  assert.ok((await llamar("/pc/proyectos")).cuerpo.proyectos.some((p) => p.id === r.cuerpo.proyecto.id && p.ruta === ruta));
  // registrado en el Orca y el worktree sale de ESTE repositorio
  const x = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "trabajando" && v; });
  const orden = llamadasOrca().filter((a) => a[0] !== "status").map((a) => a.slice(0, 2).join(" "));
  assert.deepEqual(orden.slice(0, 3), ["repo list", "repo add", "worktree create"]);
  const add = llamadasOrca().find((a) => a[0] === "repo" && a[1] === "add");
  assert.equal(add[add.indexOf("--path") + 1], ruta);
  const crear = llamadasOrca().find((a) => a[0] === "worktree");
  assert.equal(crear[crear.indexOf("--repo") + 1], "path:" + ruta);
  assert.equal(crear[crear.indexOf("--base-branch") + 1], "main");
  assert.ok(git(ruta, "worktree", "list").includes(x.rama));
  assert.equal(x.proyecto, r.cuerpo.proyecto.id); assert.equal(x.ruta, ruta);
  const lista = (await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones;
  assert.equal(lista.find((e) => e.id === r.cuerpo.id).ruta, ruta);
  // el mismo nombre otra vez: 409 y nada cambia
  fs.writeFileSync(orcaLog, "");
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "y", proyecto: "nuevo", nombre_proyecto: "meu app nandu_2" });
  assert.deepEqual([r2.status, r2.cuerpo.error], [409, "existe"]);
  assert.equal(git(ruta, "log", "--format=%s").trim(), "Inicio del proyecto");
  assert.equal(llamadasOrca().length, 0);
  // proyecto existente: también con su ruta
  const r3 = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "z", proyecto: PROYECTO });
  assert.equal(r3.status, 200);
  assert.ok(!("proyecto" in r3.cuerpo));
  assert.equal((await ejecucion(r3.cuerpo.id)).ruta, repo);
});

test("proyecto «nuevo»: Orca cerrado → directo sin registrar en el Orca; sin la CLI → 503 sin crear nada; «repo add» falla → 503 y la carpeta se borra; con ollama no usa el Orca", async () => {
  limpiarCreadas();
  ponerOrca({ listo: false });
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: "nuevo", nombre_proyecto: "Fechado" });
  assert.deepEqual([r.status, r.cuerpo.modo], [200, "directo"]);
  assert.deepEqual(listar(proyectosNuevos()), ["fechado"]);
  assert.deepEqual(llamadasOrca().map((a) => a[0]), ["status"], "ni «repo add» ni nada más en el Orca");
  const hecho = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
  assert.equal(hecho.diff.archivos, 1);
  assert.ok(git(r.cuerpo.proyecto.ruta, "worktree", "list").includes(hecho.rama));
  // sin la CLI del agente: 503 sin_cli ANTES de crear la carpeta
  fs.renameSync(path.join(binFalso, "gemini"), path.join(binFalso, "gemini.fuera"));
  try {
    const r1 = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "x", proyecto: "nuevo", nombre_proyecto: "Sem cli" });
    assert.deepEqual([r1.status, r1.cuerpo.error, r1.cuerpo.detalle], [503, "sin_cli", "Gemini não instalado"]);
  } finally { fs.renameSync(path.join(binFalso, "gemini.fuera"), path.join(binFalso, "gemini")); }
  assert.deepEqual(listar(proyectosNuevos()), ["fechado"]);
  limpiarCreadas();
  fs.writeFileSync(orcaLog, "");
  ponerOrca({ listo: true, fallaRepoAdd: true, repos: [] });
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: "nuevo", nombre_proyecto: "Sem registro" });
  assert.deepEqual([r2.status, r2.cuerpo.error], [503, "orca_repo"]);
  assert.deepEqual(listar(proyectosNuevos()), [], "la carpeta creada se borró");
  assert.equal(Object.keys(vinculados()).length, 2, "sin vincular");
  assert.ok(!llamadasOrca().some((a) => a[0] === "worktree"));
  // ollama: crea y vincula el proyecto, pero no pasa por el Orca
  fs.writeFileSync(orcaLog, "");
  const r3 = await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "Plano do app", proyecto: "nuevo", nombre_proyecto: "Local" });
  assert.equal(r3.status, 200);
  assert.equal(r3.cuerpo.proyecto.ruta, path.join(fs.realpathSync(proyectosNuevos()), "local"));
  assert.ok(vinculados()[r3.cuerpo.proyecto.id]);
  assert.equal(llamadasOrca().length, 0);
  const fin = await esperar(async () => { const v = await ejecucion(r3.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
  assert.equal(fin.ruta, r3.cuerpo.proyecto.ruta);
});

test("proyecto «ninguno»: carpeta suelta en ~/.local/share/codestudio/tareas, sin vincular; con ollama no se crea nada", async () => {
  limpiarCreadas();
  const antesVinculados = vinculados();
  // sin nombre ni correo en la configuración global: el commit va a nombre de Codestudio
  const global = process.env.GIT_CONFIG_GLOBAL;
  process.env.GIT_CONFIG_GLOBAL = path.join(casa, "gitconfig-vacio"); fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, "");
  let r;
  try { r = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "Revisar o CSV\ncom cuidado", titulo: "Revisão do CSV de vendas!", proyecto: "ninguno" }); }
  finally { process.env.GIT_CONFIG_GLOBAL = global; }
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.proyecto.nombre, "Tarefa avulsa");
  assert.ok(!("id" in r.cuerpo.proyecto));
  const [carpeta] = listar(tareasSueltas());
  assert.match(carpeta, /^[0-9a-f]{6}-revisao-do-csv-de-vendas$/);
  const ruta = path.join(fs.realpathSync(tareasSueltas()), carpeta);
  assert.equal(r.cuerpo.proyecto.ruta, ruta);
  assert.equal(fs.statSync(tareasSueltas()).mode & 0o777, 0o700);
  assert.equal(git(ruta, "log", "--format=%s|%an").trim(), "Inicio del proyecto|Codestudio");
  assert.match(fs.readFileSync(path.join(ruta, "README.md"), "utf8"), /Revisar o CSV\ncom cuidado/);
  assert.deepEqual(vinculados(), antesVinculados, "no se vincula");
  const x = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "trabajando" && v; });
  assert.ok(!("proyecto" in x)); assert.equal(x.ruta, ruta);
  const crear = llamadasOrca().find((a) => a[0] === "worktree");
  assert.equal(crear[crear.indexOf("--repo") + 1], "path:" + ruta);
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.find((e) => e.id === r.cuerpo.id).ruta, ruta);
  // ollama: solo responde, sin carpeta ni Orca
  fs.writeFileSync(orcaLog, "");
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "Só uma ideia", proyecto: "ninguno" });
  assert.equal(r2.status, 200);
  assert.deepEqual(r2.cuerpo.proyecto, { nombre: "Tarefa avulsa", ruta: null });
  assert.equal(listar(tareasSueltas()).length, 1);
  assert.equal(llamadasOrca().length, 0);
  const fin = await esperar(async () => { const v = await ejecucion(r2.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
  assert.ok(!("ruta" in fin));
});

test("límite de ejecuciones activas (429) y reinicio de la puente: Ollama a medias → error «interrumpido»", async () => {
  const ahora = Date.now();
  const activas = Array.from({ length: 6 }, (_, i) => ({ id: `ej-00000000${i}a`, agente: "codex", titulo: "t" + i, estado: "trabajando", inicio: ahora, rama: "orq-aaaaa" + i, sesion: "nada" + i, visto: true }));
  fs.mkdirSync(path.dirname(orq.rutaOrquestacion()), { recursive: true });
  fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify({ ejecuciones: activas }));
  const r = await post("/pc/orquestacion/ejecutar", { agente: "ollama", prompt: "x" });
  assert.deepEqual([r.status, r.cuerpo.error], [429, "ocupado"]);
  // una de Ollama que quedó «trabajando» sin proceso vivo (la puente se reinició)
  fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify({ ejecuciones: [{ id: "ej-00000000ff", agente: "ollama", titulo: "velha", estado: "trabajando", inicio: ahora - 1000 }] }));
  ej.reanudar(true);   // lo que hace la puente al arrancar
  const lista = (await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones;
  assert.equal(lista.length, 1);
  assert.deepEqual([lista[0].estado, lista[0].error], ["error", "interrumpido"]);
});

// ---- modo directo (sin el Orca) ----
const carpetaWtDirectos = () => path.join(casa, ".local", "share", "codestudio", "orq-worktrees");
const llamadasDirectas = () => fs.readFileSync(chatLog, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((x) => x.directo);
const vivoPid = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("modo directo: Orca indisponible → worktree propio, CLI con el pedido por stdin, salida, resumen y diff (claude, codex, gemini)", async () => {
  ponerOrca({ listo: false });
  const prompt = "Criar um arquivo de teste\nsem apagar nada";
  for (const agente of ["claude", "codex", "gemini"]) {
    fs.writeFileSync(chatLog, "");
    process.env.ELECTRON_RUN_AS_NODE = "1";
    let r;
    try { r = await post("/pc/orquestacion/ejecutar", { agente, prompt, proyecto: PROYECTO }); }
    finally { delete process.env.ELECTRON_RUN_AS_NODE; }
    assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
    assert.deepEqual([r.cuerpo.agente, r.cuerpo.estado, r.cuerpo.modo], [agente, "iniciando", "directo"]);
    const fin = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
    assert.equal(fin.modo, "directo");
    assert.match(fin.rama, /^orq-[0-9a-f]{6}$/);
    // el worktree: ~/.local/share/codestudio/orq-worktrees/<repo>-<rama>, rama nueva desde main, en el repositorio del proyecto
    const wt = path.join(carpetaWtDirectos(), `proyecto-${fin.rama}`);
    assert.equal(fin.worktree, wt);
    assert.ok(git(repo, "worktree", "list", "--porcelain").includes(`worktree ${fs.realpathSync(wt)}`));
    assert.equal(git(wt, "rev-parse", "--abbrev-ref", "HEAD").trim(), fin.rama);
    assert.equal(git(repo, "merge-base", "main", fin.rama).trim(), git(repo, "rev-parse", "main").trim());
    // la CLI: cwd = worktree, pedido + instrucción de commit por stdin, entorno sin ELECTRON_
    const [llamada] = llamadasDirectas();
    assert.equal(llamada.nombre, agente);
    assert.equal(fs.realpathSync(llamada.cwd), fs.realpathSync(wt));
    assert.ok(llamada.entrada.startsWith(prompt));
    assert.match(llamada.entrada, /Ao terminar, NÃO faça commit/);
    assert.deepEqual(llamada.electron, []);
    assert.ok(!llamada.args.some((a) => /bypassPermissions|yolo|danger/.test(a)), llamada.args.join(" "));
    if (agente === "claude") {
      assert.deepEqual(llamada.args.slice(0, 6), ["-p", "--permission-mode", "acceptEdits", "--output-format", "stream-json", "--verbose"]);
      assert.ok(llamada.args.includes("--strict-mcp-config"));
      assert.equal(llamada.args[llamada.args.indexOf("--setting-sources") + 1], "");
      assert.ok(!llamada.args.join(" ").includes("git add") && !llamada.args.join(" ").includes("git commit"));
    }
    if (agente === "codex") {
      assert.deepEqual(llamada.args.slice(0, 5), ["exec", "--skip-git-repo-check", "--ignore-rules", "-s", "workspace-write"]);
      assert.equal(llamada.args[llamada.args.indexOf("-C") + 1], wt);
      assert.equal(llamada.args.at(-1), "-");
    }
    if (agente === "gemini") {
      assert.deepEqual(llamada.args.slice(0, 3), ["--skip-trust", "--approval-mode", "auto_edit"]);
      assert.ok(llamada.args.includes("-p"));
    }
    // salida (para claude, el texto de los mensajes del stream-json), resumen = último texto, diff de la rama
    const textos = fin.salida.map((x) => x.texto);
    assert.ok(textos.includes(agente === "claude" ? "Agente: Lendo o projeto" : "Lendo o projeto"), textos.join(" | "));
    assert.ok(textos.includes("aviso de progreso"));
    if (agente === "claude") { assert.ok(textos.includes("[ferramenta] Write")); assert.ok(!textos.some((t) => t.includes('"type"'))); }
    // claude: el resultado; codex: su última respuesta (-o); gemini: lo último que escribió
    assert.match(fin.resumen, new RegExp(`${agente === "gemini" ? "" : "^"}Pronto: ${agente}-\\d+\\.txt$`));
    assert.ok(fin.salida.every((x) => Number.isFinite(x.t) && x.texto.length <= 4000));
    assert.deepEqual([fin.diff.archivos, fin.diff.inserciones], [1, 1]);
    assert.match(fin.diff.stat, new RegExp(`${agente}-\\d+\\.txt`));
    assert.equal(git(repo, "log", "-1", "--format=%s", fin.rama).trim(), `Cambio de ${agente}`);
    // la salida sigue ahí después (guardada en disco)
    assert.ok(fs.existsSync(path.join(casa, ".local", "share", "codestudio", "orq-salidas", `${fin.id}.json`)));
  }
  assert.deepEqual([...new Set(llamadasOrca().map((a) => a[0]))], ["status"], "el Orca solo se miró");
  assert.equal(git(repo, "rev-parse", "--abbrev-ref", "HEAD").trim(), "main", "el proyecto sigue en su rama");
});

test("modo directo: cambios sin commit → la puente los confirma; código ≠ 0 → error con el motivo", async () => {
  ponerOrca({ listo: false });
  modoDirecto("sin_commit");
  const r = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "x", proyecto: PROYECTO, titulo: "Sem commit" });
  const fin = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
  assert.equal(fin.diff.archivos, 1);
  assert.equal(git(repo, "log", "-1", "--format=%s", fin.rama).trim(), "Cambios pendientes de Gemini: Sem commit");
  assert.equal(git(fin.worktree, "status", "--porcelain").trim(), "");
  modoDirecto("fallar");
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
  const mal = await esperar(async () => { const v = await ejecucion(r2.cuerpo.id); return v.estado === "error" && v; }, { revisar: false });
  assert.match(mal.error, /^Codex saiu com código 3: .*quota exceeded/);
  assert.ok(!("diff" in mal));
});

test("modo directo: cancelar mata el grupo de procesos; tiempo máximo → error «tiempo»", async () => {
  ponerOrca({ listo: false });
  modoDirecto("dormir");
  fs.rmSync(path.join(casa, "pids.json"), { force: true });
  const r = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "demorar", proyecto: PROYECTO });
  await esperar(async () => fs.existsSync(path.join(casa, "pids.json")) && (await ejecucion(r.cuerpo.id)).estado === "trabajando", { revisar: false });
  const pids = JSON.parse(fs.readFileSync(path.join(casa, "pids.json"), "utf8"));
  assert.ok(pids.every(vivoPid));
  const c = await post("/pc/orquestacion/cancelar", { id: r.cuerpo.id });
  assert.deepEqual(c.cuerpo, { id: r.cuerpo.id, estado: "cancelado", detenido: true });
  await esperar(async () => !pids.some(vivoPid), { revisar: false });
  const x = await ejecucion(r.cuerpo.id);
  assert.equal(x.estado, "cancelado");
  assert.ok(x.salida.some((s) => s.texto === "Agente: Lendo o projeto"), "lo que dijo antes de cancelar se guarda");
  assert.equal((await post("/pc/orquestacion/cancelar", { id: r.cuerpo.id })).status, 409);
  // tiempo máximo (2 h; aquí 300 ms)
  fs.rmSync(path.join(casa, "pids.json"), { force: true });
  process.env.CODESTUDIO_ORQ_TIEMPO_DIRECTO = "300";
  const r2 = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "demorar", proyecto: PROYECTO });
  const mal = await esperar(async () => { const v = await ejecucion(r2.cuerpo.id); return v.estado === "error" && v; }, { revisar: false });
  assert.equal(mal.error, "tiempo");
  const pids2 = JSON.parse(fs.readFileSync(path.join(casa, "pids.json"), "utf8"));
  await esperar(async () => !pids2.some(vivoPid), { revisar: false });
});

test("modo directo: sin la CLI del agente → 503 sin_cli, sin worktree ni ejecución", async () => {
  ponerOrca({ listo: false });
  const antesWt = listar(carpetaWtDirectos());
  fs.renameSync(path.join(binFalso, "gemini"), path.join(binFalso, "gemini.fuera"));
  try {
    const r = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "x", proyecto: PROYECTO });
    assert.deepEqual([r.status, r.cuerpo.error, r.cuerpo.detalle], [503, "sin_cli", "Gemini não instalado"]);
    // un flujo con un paso de gemini tampoco empieza
    const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Com gemini", pasos: [{ agente: "codex", instruccion: "a" }, { agente: "gemini", instruccion: "b" }] })).cuerpo.flujo;
    const rf = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "t" });
    assert.deepEqual([rf.status, rf.cuerpo.error], [503, "sin_cli"]);
    // con el Orca listo la CLI no hace falta aquí: va por el Orca
    ponerOrca({ listo: true });
    const r2 = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "x", proyecto: PROYECTO });
    assert.deepEqual([r2.status, r2.cuerpo.modo], [200, "orca"]);
  } finally { fs.renameSync(path.join(binFalso, "gemini.fuera"), path.join(binFalso, "gemini")); }
  assert.deepEqual(listar(carpetaWtDirectos()), antesWt);
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length, 1);
});

test("modo directo: flujo en secuencia en el MISMO worktree (codex crea, claude sigue, ollama opina sobre el diff)", async () => {
  ponerOrca({ listo: false });
  const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Directo", pasos: [
    { agente: "codex", instruccion: "Implemente" }, { agente: "claude", instruccion: "Revise" }, { agente: "ollama", instruccion: "Opine" }] })).cuerpo.flujo;
  const r = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "Botão de sair" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.modo, "directo");
  const fe = await esperar(async () => (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo.find((x) => x.id === r.cuerpo.ejecucion_flujo && x.estado === "terminado"), { ms: 15000 });
  assert.equal(fe.modo, "directo");
  assert.equal(fe.pasos.length, 3);
  const [p1, p2, p3] = await Promise.all(fe.pasos.map(ejecucion));
  assert.deepEqual([p1.modo, p2.modo, p3.modo], ["directo", "directo", undefined]);
  assert.equal(p1.rama, p2.rama); assert.equal(p1.worktree, p2.worktree); assert.equal(fe.worktree, p1.worktree);
  const llamadas = llamadasDirectas();
  assert.deepEqual(llamadas.map((x) => x.nombre), ["codex", "claude"]);
  assert.equal(fs.realpathSync(llamadas[1].cwd), fs.realpathSync(p1.worktree));
  assert.match(llamadas[1].entrada, /Resultado do passo anterior: Pronto: codex-/);
  assert.equal(fe.integracion, "integrada", "al terminar el flujo la entrega pasa a la carpeta principal");
  assert.equal(git(repo, "rev-list", "--count", `main..${p1.rama}`).trim(), "0", "main ya contiene la rama del flujo");
  assert.ok(fs.readdirSync(repo).some((n) => /^codex-\d+\.txt$/.test(n)), "los archivos del flujo están en la carpeta principal");
  assert.match(ollamaPedidos.at(-1).messages.at(-1).content, /codex-\d+\.txt/);
  assert.deepEqual([...new Set(llamadasOrca().map((a) => a[0]))], ["status"]);
});

test("modo directo: reinicio de la puente con una directa a medias → error «interrumpido»", async () => {
  fs.mkdirSync(path.dirname(orq.rutaOrquestacion()), { recursive: true });
  fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify({ ejecuciones: [{ id: "ej-00000000ee", agente: "codex", modo: "directo", titulo: "velha", estado: "trabajando", inicio: Date.now() - 1000, rama: "orq-abcdef" }] }));
  ej.reanudar(true);
  const [x] = (await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones;
  assert.deepEqual([x.estado, x.error, x.modo], ["error", "interrumpido", "directo"]);
});

test("seguridad: sin shell, sin red fuera de 127.0.0.1, empaquetado en el programa", () => {
  const fuente = fs.readFileSync(path.join(raiz, "scripts", "orquestracion_ejecutar.mjs"), "utf8");
  assert.ok(!/shell\s*:\s*true/.test(fuente), "sin shell: true");
  assert.ok(!/\bexec\(|execSync\(/.test(fuente), "sin exec con una cadena");
  assert.ok(!/bash|\/bin\/sh/.test(fuente.replace(/^\s*\/\/.*$/gm, "")), "sin bash ni sh");
  assert.ok(!/["']open["']/.test(fuente), "la puente nunca abre el Orca");
  const urls = fuente.match(/https?:\/\/[^\s"'`)]+/g) || [];
  assert.ok(urls.every((u) => u.startsWith("http://127.0.0.1")), urls.join(", "));
  assert.match(fuente, /host: "127\.0\.0\.1"/);
  assert.match(fs.readFileSync(path.join(raiz, "escritorio", "copiar_scripts.mjs"), "utf8"), /"orquestracion_ejecutar\.mjs"/);
});

test("flujo: crea y vincula un proyecto nuevo antes de ejecutar sus pasos", async () => {
  limpiarCreadas();
  const creado = await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Plan del Muse",
    pasos: [{ agente: "codex", instruccion: "Preparar el proyecto" }] });
  assert.equal(creado.status, 200);
  const respuesta = await post("/pc/orquestacion/flujos/ejecutar", {
    id: creado.cuerpo.flujo.id, proyecto: "nuevo", nombre_proyecto: "Proyecto del Muse", tarea: "Preparar el proyecto",
  });
  assert.equal(respuesta.status, 200, JSON.stringify(respuesta.cuerpo));
  const { proyecto, pasos } = respuesta.cuerpo;
  assert.equal(proyecto.ruta, path.join(fs.realpathSync(proyectosNuevos()), "proyecto-del-muse"));
  assert.equal(vinculados()[proyecto.id].ruta, proyecto.ruta);
  const paso = await esperar(async () => { const v = await ejecucion(pasos[0]); return v.estado === "trabajando" && v; });
  assert.equal(paso.ruta, proyecto.ruta);
  await post("/pc/orquestacion/cancelar", { id: respuesta.cuerpo.ejecucion_flujo });
});

test("integración: flujo en proyecto nuevo deja el .py en la carpeta principal, no solo el README", async () => {
  limpiarCreadas();
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const creado = await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Calculadora IVA",
    pasos: [{ agente: "codex", instruccion: "Crear calculadora_iva.py" }] });
  const r = await post("/pc/orquestacion/flujos/ejecutar", {
    id: creado.cuerpo.flujo.id, proyecto: "nuevo", nombre_proyecto: "Calculadora", tarea: "Crear una calculadora de IVA en Python",
  });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  const ruta = r.cuerpo.proyecto.ruta;
  const fe = await esperar(async () => (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo
    .find((x) => x.id === r.cuerpo.ejecucion_flujo && x.estado === "terminado"), { ms: 15000, revisar: false });
  assert.equal(fe.integracion, "integrada");
  assert.equal(fe.aviso_integracion, undefined);
  assert.deepEqual(fe.archivos_entrega, ["calculadora_iva.py"], "el aviso claro lleva el archivo");
  assert.equal(fe.ruta, ruta, "y la carpeta del proyecto");
  assert.ok(fs.existsSync(path.join(ruta, "README.md")), "el README inicial sigue");
  assert.equal(fs.readFileSync(path.join(ruta, "calculadora_iva.py"), "utf8"), "# calculadora de IVA\n",
    "el .py del agente está en la carpeta principal (Meus projetos/Baixar lo enseñan)");
  assert.equal(git(ruta, "status", "--porcelain").trim(), "", "carpeta principal limpia tras integrar");
  assert.ok(git(ruta, "branch", "--list", fe.rama).includes(fe.rama), "la rama del agente no se borra");
  const conversa = (await llamar(`/pc/orquestacion/equipo?id=${r.cuerpo.ejecucion_flujo}`)).cuerpo.conversa;
  assert.equal(conversa.integracion, "integrada");
});

test("integración: ejecución suelta también deja su archivo en la carpeta principal", async () => {
  limpiarCreadas();
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "Crear calculadora_iva.py",
    proyecto: "nuevo", nombre_proyecto: "Calculadora suelta" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  const hecho = await esperar(async () => { const v = await ejecucion(r.cuerpo.id);
    return v.estado === "terminado" && v.integracion === "integrada" && v; }, { ms: 15000, revisar: false });
  assert.ok(fs.existsSync(path.join(r.cuerpo.proyecto.ruta, "calculadora_iva.py")));
  assert.ok(git(r.cuerpo.proyecto.ruta, "branch", "--list", hecho.rama).includes(hecho.rama));
});

test("integración: carpeta principal sucia no se toca y queda el aviso registrado", async () => {
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const sucio = path.join(repo, "sin-guardar.txt");
  assert.equal(fs.existsSync(path.join(repo, "calculadora_iva.py")), false);
  fs.writeFileSync(sucio, "trabajo de Heverton sin guardar\n");
  try {
    const creado = await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Con carpeta sucia",
      pasos: [{ agente: "codex", instruccion: "Crear calculadora_iva.py" }] });
    const r = await post("/pc/orquestacion/flujos/ejecutar", {
      id: creado.cuerpo.flujo.id, proyecto: PROYECTO, tarea: "Crear una calculadora de IVA en Python",
    });
    assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
    const fe = await esperar(async () => (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo
      .find((x) => x.id === r.cuerpo.ejecucion_flujo && x.estado === "terminado"), { ms: 15000, revisar: false });
    assert.equal(fe.integracion, "no_integrada");
    assert.match(fe.aviso_integracion, /cambios sin guardar/);
    assert.match(fe.aviso_integracion, new RegExp(fe.rama));
    assert.equal(fs.existsSync(path.join(repo, "calculadora_iva.py")), false, "la carpeta principal no se tocó");
    assert.equal(fs.readFileSync(sucio, "utf8"), "trabajo de Heverton sin guardar\n", "lo sin guardar queda intacto");
    assert.ok(git(repo, "ls-tree", "-r", "--name-only", fe.rama).split("\n").includes("calculadora_iva.py"), git(repo, "ls-tree", "-r", "--name-only", fe.rama));
    const conversa = (await llamar(`/pc/orquestacion/equipo?id=${r.cuerpo.ejecucion_flujo}`)).cuerpo.conversa;
    assert.equal(conversa.integracion, "no_integrada");
    assert.ok(conversa.informe.pendientes.some((x) => /cambios sin guardar/.test(x)), "el aviso sale en el informe");
    // con la carpeta todavía sucia, recuperar tampoco toca nada
    const intento = await post("/pc/orquestacion/recuperar-entrega", { id: r.cuerpo.ejecucion_flujo });
    assert.equal(intento.status, 200, JSON.stringify(intento.cuerpo));
    assert.equal(intento.cuerpo.integracion, "no_integrada");
    assert.match(intento.cuerpo.aviso_integracion, /cambios sin guardar/);
    assert.equal(fs.existsSync(path.join(repo, "calculadora_iva.py")), false);
    assert.equal(fs.readFileSync(sucio, "utf8"), "trabajo de Heverton sin guardar\n");
    // al guardar lo suyo, el botón trae la entrega antigua a la carpeta principal
    fs.rmSync(sucio, { force: true });
    const recuperada = await post("/pc/orquestacion/recuperar-entrega", { id: r.cuerpo.ejecucion_flujo });
    assert.equal(recuperada.status, 200, JSON.stringify(recuperada.cuerpo));
    assert.equal(recuperada.cuerpo.integracion, "integrada");
    assert.deepEqual(recuperada.cuerpo.archivos_entrega, ["calculadora_iva.py"]);
    assert.equal(recuperada.cuerpo.ruta, repo);
    assert.equal(fs.readFileSync(path.join(repo, "calculadora_iva.py"), "utf8"), "# calculadora de IVA\n");
    assert.ok(git(repo, "branch", "--list", fe.rama).includes(fe.rama), "la rama no se borra al recuperar");
    const fe2 = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo.find((x) => x.id === r.cuerpo.ejecucion_flujo);
    assert.equal(fe2.integracion, "integrada");
    assert.equal(fe2.aviso_integracion, undefined);
  } finally { fs.rmSync(sucio, { force: true }); }
});

test("delegación paralela distribuye instrucciones y crea ramas independientes", async () => {
  const rota = "/pc/orquestacion/delegar";
  const pasos = [{ agente: "gemini", instruccion: "Ajustar estilos" }, { agente: "claude", instruccion: "Documentar ajustes" }];
  assert.equal((await post(rota, { proyecto: PROYECTO, tarea: "x", pasos: [pasos[0], pasos[0]] })).cuerpo.error, "paralelo");
  const lanzado = await post(rota, { proyecto: PROYECTO, tarea: "Dos partes independientes", pasos });
  assert.equal(lanzado.status, 200, JSON.stringify(lanzado.cuerpo));
  assert.deepEqual(lanzado.cuerpo.resultados.map(x => x.agente), ["gemini", "claude"]);
  const ids = lanzado.cuerpo.resultados.map(x => x.id);
  assert.ok(ids.every(Boolean), JSON.stringify(lanzado.cuerpo));
  const [a, b] = await Promise.all(ids.map(id => esperar(async () => {
    const x = await ejecucion(id);
    return x.estado === "trabajando" && x;
  })));
  assert.notEqual(a.rama, b.rama);
  const pedidos = llamadasOrca().filter(a => a[0] === "worktree").map(a => a[a.indexOf("--prompt") + 1]);
  assert.ok(pedidos.some(p => p.includes("Ajustar estilos") && !p.includes("Documentar ajustes")));
  assert.ok(pedidos.some(p => p.includes("Documentar ajustes") && !p.includes("Ajustar estilos")));
  const linea = (await llamar(`/pc/orquestacion/equipo?id=${lanzado.cuerpo.grupo}`)).cuerpo.conversa;
  assert.equal(linea.paralelo, true);
  assert.deepEqual(linea.pasos.map(p => p.instruccion), pasos.map(p => p.instruccion));
  assert.ok(linea.pasos.every(p => !p.repasse));
});

test("el aviso del proveedor bloquea el despacho protegido antes de crear una rama", async () => {
  const cuotas = await import("../scripts/orquestracion_cuotas.mjs");
  cuotas.registrarBloqueoCuota("codex", "You've hit your usage limit.");
  const bloqueado = await post("/pc/orquestacion/ejecutar", {
    agente: "codex", prompt: "x", proyecto: PROYECTO, evitar_sin_cuota: true,
  });
  assert.equal(bloqueado.status, 429);
  assert.equal(bloqueado.cuerpo.error, "agente_sin_cuota");
  assert.ok(!llamadasOrca().some(a => a[0] === "worktree"));
});

test("el atajo vincula el código fuente del propio CodeStudio, con token y sin abrir el instalador", async (t) => {
  const rota = "/pc/proyectos/fuente-codestudio";
  assert.equal((await llamar(rota, { metodo: "POST", tk: null, corpo: {} })).status, 401);
  // La fuente solo existe si esta copia es el repositorio (con .git): en un zip
  // o en el programa empaquetado no hay fuente que vincular y eso no es un fallo.
  // Si las tres piezas están y aun así no sale, sí es un fallo de verdad.
  const piezas = [".git", path.join("web", "index.html"), path.join("escritorio", "principal.mjs")];
  const faltan = piezas.filter((p) => !fs.existsSync(path.join(raiz, p)));
  if (faltan.length) return t.skip(`esta copia no es el repositorio del CodeStudio (falta ${faltan.join(", ")}): sin fuente que vincular`);
  const lista = (await llamar("/pc/proyectos")).cuerpo;
  assert.equal(lista.fuenteCodestudio.ruta, fs.realpathSync(raiz));
  assert.ok(!lista.proyectos.some(p => p.id === lista.fuenteCodestudio.id));
  const vinculo = await post(rota, {});
  assert.equal(vinculo.status, 200);
  assert.deepEqual(vinculo.cuerpo, lista.fuenteCodestudio);
  assert.ok((await llamar("/pc/proyectos")).cuerpo.proyectos.some(p => p.id === vinculo.cuerpo.id));
});

test("una edición pasa a otro agente si Muse se cierra, conservando el mismo flujo", async () => {
  const servidor = http.createServer((_req, res) => res.writeHead(200).end("[]"));
  await new Promise(ok => servidor.listen(0, "127.0.0.1", ok));
  const previo = process.env.CODESTUDIO_MUSE_PUERTO;
  process.env.CODESTUDIO_MUSE_PUERTO = String(servidor.address().port);
  try {
    const { cuerpo } = await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Melhorar o visual",
      pasos: [{ agente: "muse", instruccion: "Ajustar o visual da página" }] });
    const inicio = await post("/pc/orquestacion/flujos/ejecutar", {
      id: cuerpo.flujo.id, proyecto: PROYECTO, tarea: "Vamos deixar o visual mais bonito", evitar_sin_cuota: true,
    });
    assert.equal(inicio.status, 200, JSON.stringify(inicio.cuerpo));
    const [primero] = inicio.cuerpo.pasos;
    const segundo = await esperar(async () => {
      const flujos = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo;
      const flujo = flujos.find(f => f.id === inicio.cuerpo.ejecucion_flujo);
      if (flujo?.estado === "error") assert.fail(JSON.stringify(flujo));
      return flujo?.pasos[0] !== primero && flujo?.pasos[0];
    });
    assert.equal((await ejecucion(primero)).error, "sin_muse");
    const reemplazo = await esperar(async () => { const x = await ejecucion(segundo); return x.estado === "trabajando" && x; });
    assert.notEqual(reemplazo.agente, "muse");
    assert.equal(reemplazo.ejecucion_flujo, inicio.cuerpo.ejecucion_flujo);
    assert.ok(llamadasOrca().some(args => args[0] === "worktree" && args.includes(reemplazo.agente)));
    const linea = (await llamar(`/pc/orquestacion/equipo?id=${inicio.cuerpo.ejecucion_flujo}`)).cuerpo.conversa;
    assert.deepEqual(linea.pasos.map(p => p.agente), ["muse", reemplazo.agente]);
    assert.deepEqual(linea.pasos[0].repasse, { agente: reemplazo.agente, relevo: true, causa: "muse" });
  } finally {
    if (previo === undefined) delete process.env.CODESTUDIO_MUSE_PUERTO;
    else process.env.CODESTUDIO_MUSE_PUERTO = previo;
    await new Promise(ok => servidor.close(ok));
  }
});

test("reúne entregas en otra rama, verifica el resultado y muestra conflictos", async () => {
  const tests = path.join(repo, "tests");
  fs.mkdirSync(tests, { recursive: true });
  fs.writeFileSync(path.join(tests, "revision.test.mjs"), `
    import { existsSync } from "node:fs";
    import assert from "node:assert/strict";
    assert.ok(existsSync("claude.txt") && existsSync("gemini.txt"));
  `);
  fs.writeFileSync(path.join(repo, "compartido.txt"), "base\n");
  git(repo, "add", "tests/revision.test.mjs", "compartido.txt");
  git(repo, "commit", "-qm", "Base de la revisión");
  const base = git(repo, "rev-parse", "HEAD").trim();
  const ruta = "/pc/orquestacion/equipo";
  for (const [sufijo, conflicto] of [["a", false], ["b", true]]) {
    const grupo = "pa-revision-" + sufijo;
    const ejecuciones = ["claude", "gemini"].map((agente, paso) => {
      const rama = "orq-" + sufijo.repeat(5) + paso;
      const worktree = path.join(casa, rama);
      git(repo, "worktree", "add", "-qb", rama, worktree, base);
      const archivo = conflicto ? "compartido.txt" : agente + ".txt";
      fs.writeFileSync(path.join(worktree, archivo), agente + "\n");
      git(worktree, "add", archivo);
      git(worktree, "commit", "-qm", agente);
      return { id: "ej-" + sufijo.repeat(9) + paso, grupo_equipo: grupo, total_equipo: 2, paso, agente,
        estado: "terminado", inicio: Date.now(), rama, worktree, repo, proyecto: PROYECTO, base_sha: base, titulo: "Revisar" };
    });
    const guardado = orq.leerGuardado();
    guardado.ejecuciones.push(...ejecuciones);
    fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify(guardado));
    const consulta = async () => (await llamar(ruta + "?id=" + grupo)).cuerpo.conversa;
    assert.equal((await consulta()).puede_reunir, true);
    assert.equal((await llamar(ruta + "/reunir", { metodo: "POST", tk: null, corpo: { id: grupo } })).status, 401);
    const inicio = await post(ruta + "/reunir", { id: grupo });
    assert.equal(inicio.status, 200, JSON.stringify(inicio.cuerpo));
    const revision = await esperar(async () => {
      const r = (await consulta()).revision;
      return r?.estado !== "reuniendo" && r;
    });
    assert.equal(revision.estado, conflicto ? "conflicto" : "terminado", JSON.stringify(revision));
    assert.equal(revision.pruebas, conflicto ? "no_ejecutadas" : "aprobadas", JSON.stringify(revision));
    if (conflicto) assert.deepEqual(revision.conflictos, ["compartido.txt"]);
    assert.equal((await post(ruta + "/reunir", { id: grupo })).cuerpo.rama, revision.rama);
    assert.equal((await post(ruta + "/abrir-revision", { id: grupo })).cuerpo.ruta, revision.worktree);
    assert.equal(git(repo, "rev-parse", "HEAD").trim(), base);
    assert.equal(fs.existsSync(path.join(repo, "claude.txt")), false);
  }
});

test("una cuota agotada en paralelo transfiere el mismo trabajo y sus cambios pendientes", async () => {
  ponerOrca({ listo: false });
  const ruta = path.join(binFalso, "gemini");
  const original = fs.readFileSync(ruta);
  // Falso en Node (como los demás), sin depender de que exista /bin/sh.
  fs.writeFileSync(ruta, `#!${process.execPath}
process.stdin.resume();
process.stdin.on("end", () => {
  require("node:fs").writeFileSync("avance-parcial.txt", "avance\\n");
  process.stderr.write("quota exceeded\\n");
});
`);
  try {
    const inicio = await post("/pc/orquestacion/delegar", { proyecto: PROYECTO, tarea: "Entregas em paralelo",
      pasos: [{ agente: "gemini", instruccion: "Ajustar o botão" }, { agente: "ollama", instruccion: "Revisar texto" }] });
    assert.equal(inicio.status, 200, JSON.stringify(inicio.cuerpo));
    const { grupo } = inicio.cuerpo;
    const conversa = await esperar(async () => {
      const c = (await llamar("/pc/orquestacion/equipo?id=" + grupo)).cuerpo.conversa;
      return c?.pasos.length === 3 && c.estado !== "ejecutando" && c;
    }, { revisar: false });
    assert.equal(conversa.estado, "terminado", JSON.stringify(conversa));
    const fallida = conversa.pasos.find(p => p.agente === "gemini");
    assert.equal(fallida.repasse.causa, "cota");
    const reemplazo = conversa.pasos.find(p => p.agente === fallida.repasse.agente);
    const [primera, segunda] = await Promise.all([ejecucion(fallida.id), ejecucion(reemplazo.id)]);
    assert.equal(primera.rama, segunda.rama);
    assert.equal(git(segunda.worktree, "show", "HEAD:avance-parcial.txt").trim(), "avance");
    const llamada = fs.readFileSync(chatLog, "utf8");
    assert.match(llamada, /O agente anterior atingiu o limite de uso/);
    assert.match(llamada, /Ajustar o botão/);
    assert.equal(fs.existsSync(path.join(repo, "avance-parcial.txt")), false);
  } finally { fs.writeFileSync(ruta, original); }
});

test("una tarea interrumpida espera al proceso anterior y se retoma una sola vez en la rama guardada", async () => {
  const grupo = "fe-retomada-prueba";
  const rota = "/pc/orquestacion/equipo";
  const rama = "orq-fedcba", worktree = path.join(casa, rama);
  const base = git(repo, "rev-parse", "HEAD").trim();
  git(repo, "worktree", "add", "-qb", rama, worktree, base);
  fs.writeFileSync(path.join(worktree, "pendiente.txt"), "preservar\n");
  const previo = { id: "ej-0000000001", agente: "ollama", estado: "terminado", paso: 0, inicio: Date.now() - 300,
    titulo: "Análise", resumen: "Análise anterior preservada", ejecucion_flujo: grupo };
  const intento = { id: "ej-0000000002", agente: "gemini", estado: "error", error: "interrumpido", paso: 1,
    inicio: Date.now() - 100, titulo: "Implementação", ejecucion_flujo: grupo, repo, ruta: repo, rama, worktree,
    modo: "directo", inicio_sha: base, base_sha: base, resumen: "Relato parcial da implementação" };
  const flujo = { id: grupo, nombre: "Retomar trabalho", estado: "error", inicio: previo.inicio, paso_actual: 1,
    pasos: [previo.id, intento.id], definicion: [{ agente: "ollama", instruccion: "Analisar" }, { agente: "gemini", instruccion: "Ajustar botão" }],
    repo, ruta: repo, rama, worktree, modo: "directo", base: "main", base_sha: base, proyecto: PROYECTO, tarea: "Entregar o ajuste" };
  const processo = spawn(process.execPath, ["-e", "setInterval(() => {}, 250)"], { cwd: worktree, detached: true, stdio: "ignore" });
  const fechado = new Promise(resolve => processo.once("close", resolve));
  try {
    orq.guardarOrquestacion({ ...orq.leerGuardado(), ejecuciones: [previo, { ...intento, grupo_proceso: processo.pid }], flujos_ejec: [flujo] });
    const vista = async () => (await llamar(rota + "?id=" + grupo)).cuerpo.conversa;
    assert.equal((await vista()).pasos[1].retomar, true);
    const cuerpo = { id: grupo, intento: intento.id };
    assert.equal((await llamar(rota + "/retomar", { metodo: "POST", tk: null, corpo: cuerpo })).status, 401);
    assert.equal((await post(rota + "/retomar", cuerpo)).cuerpo.error, "retomar_ocupado");
    processo.kill();
    await fechado;
    const respostas = await Promise.all([post(rota + "/retomar", cuerpo), post(rota + "/retomar", cuerpo)]);
    assert.deepEqual(respostas.map(r => r.status).sort(), [200, 409], JSON.stringify(respostas));
    const fin = await esperar(async () => { const c = await vista(); return c?.estado === "terminado" && c; });
    assert.equal(fin.pasos[0].id, previo.id);
    assert.equal(fin.pasos[1].repasse.causa, "retomada");
    assert.equal(fin.pasos.length, 3);
    assert.match(fs.readFileSync(chatLog, "utf8"), /Análise anterior preservada/);
    assert.match(fs.readFileSync(chatLog, "utf8"), /Relato parcial da implementação/);
    assert.match(fs.readFileSync(chatLog, "utf8"), /Ajustar botão/);
    assert.equal(git(worktree, "show", "HEAD:pendiente.txt").trim(), "preservar");
    // al terminar el flujo retomado, la entrega se integra en la carpeta principal
    assert.equal(git(repo, "rev-parse", "HEAD").trim(), git(repo, "rev-parse", rama).trim());
    assert.equal(fs.readFileSync(path.join(repo, "pendiente.txt"), "utf8"), "preservar\n");
  } finally { processo.kill(); await fechado; }
});

// ---- Bloco 1 (SEC-01/SEC-02/SEC-04) ----
test("SEC-01: proyecto sin confianza → 409 no_confiable y ningún agente arranca", async () => {
  ponerOrca({ listo: false });
  fs.writeFileSync(path.join(repo, "app.py"), "print('hola')\n");   // cambia la huella aprobada
  try {
    const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
    assert.equal(r.status, 409, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo.error, "no_confiable");
    assert.equal(llamadasDirectas().length, 0);
  } finally { fs.rmSync(path.join(repo, "app.py"), { force: true }); }
});

test("SEC-02: el agente directo no hereda secretos del entorno del ayudante", async () => {
  ponerOrca({ listo: false });
  process.env.SECRETO_PRUEBA = "no-debe-pasar";
  process.env.SSH_AUTH_SOCK = "/tmp/agente-falso.sock";
  try {
    const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
    assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
    await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "terminado" && v; }, { revisar: false });
  } finally { delete process.env.SECRETO_PRUEBA; delete process.env.SSH_AUTH_SOCK; }
  const [llamada] = llamadasDirectas();
  assert.ok(!llamada.entorno.includes("SECRETO_PRUEBA"), llamada.entorno.join(","));
  assert.ok(!llamada.entorno.includes("SSH_AUTH_SOCK"));
  assert.ok(llamada.entorno.includes("HOME") && llamada.entorno.includes("PATH"));
});

test("SEC-04: secreto dejado por el agente → la puente no confirma y la ejecución da error", async () => {
  ponerOrca({ listo: false });
  modoDirecto("secreto");
  const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
  const fin = await esperar(async () => { const v = await ejecucion(r.cuerpo.id); return v.estado === "error" && v; }, { revisar: false });
  assert.match(fin.error, /clave\.js/);
  assert.ok(!fin.error.includes("sk-AAAA"));
  assert.ok(!git(repo, "ls-tree", "-r", "--name-only", fin.rama).includes("clave.js"), "la clave no entró en ningún commit de la rama");
  assert.match(git(fin.worktree, "status", "--porcelain"), /clave\.js/);
});

test("salud: CLI instalada que no responde → 503 agente_sin_respuesta, sin crear carpeta ni ejecución", async () => {
  ponerOrca({ listo: false });
  const gemini = path.join(binFalso, "gemini"), original = fs.readFileSync(gemini);
  fs.writeFileSync(gemini, `#!${process.execPath}\nprocess.exit(3);\n`, { mode: 0o755 });
  try {
    const r = await post("/pc/orquestacion/ejecutar", { agente: "gemini", prompt: "x", proyecto: "nuevo", nombre_proyecto: "Sem saude" });
    assert.deepEqual([r.status, r.cuerpo.error, r.cuerpo.detalle], [503, "agente_sin_respuesta", "Gemini"]);
  } finally { fs.writeFileSync(gemini, original, { mode: 0o755 }); }
  assert.ok(!listar(proyectosNuevos()).includes("sem-saude"), "no se creó la carpeta del proyecto");
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length, 0, "nada despachado");
});

test("retomar flujo desde el checkpoint: continúa en el paso interrumpido sin repetir el completado", async () => {
  ponerOrca({ listo: false });
  const f = (await post("/pc/orquestacion/flujos", { accion: "guardar", nombre: "Retomar", pasos: [{ agente: "codex", instruccion: "Primeiro" }] })).cuerpo.flujo;
  const r = await post("/pc/orquestacion/flujos/ejecutar", { id: f.id, proyecto: PROYECTO, tarea: "t" });
  const fe = await esperar(async () => (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo
    .find((x) => x.id === r.cuerpo.ejecucion_flujo && x.estado === "terminado"), { ms: 15000 });
  const pasoHecho = fe.pasos[0];
  // como si el programa se hubiera cerrado con un segundo paso por hacer
  const guardado = orq.leerGuardado();
  const flujoEj = guardado.flujos_ejec.find((x) => x.id === fe.id);
  flujoEj.definicion.push({ agente: "codex", instruccion: "Segundo" });
  Object.assign(flujoEj, { estado: "error", error: "interrumpido", paso_actual: 1,
    checkpoint: { paso_completado: 1, siguiente_paso: 1, repetir_completados: false } });
  delete flujoEj.fin; delete flujoEj.integracion; delete flujoEj.aviso_integracion; delete flujoEj.archivos_entrega;
  fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify(guardado));
  orq.olvidarCache();
  const vista = (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo.find((x) => x.id === fe.id);
  assert.equal(vista.continuar_desde, 1, "la pantalla sabe desde dónde continuar");
  const antes = (await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length;
  const rr = await post("/pc/orquestacion/flujos/retomar", { id: fe.id });
  assert.deepEqual([rr.status, rr.cuerpo.desde_paso, rr.cuerpo.repetir_completados], [200, 1, false], JSON.stringify(rr.cuerpo));
  const fin = await esperar(async () => (await llamar("/pc/orquestacion/flujos/ejecuciones")).cuerpo
    .find((x) => x.id === fe.id && x.estado === "terminado"), { ms: 15000 });
  assert.equal(fin.pasos[0], pasoHecho, "el paso completado no se repitió");
  assert.notEqual(fin.pasos[1], pasoHecho);
  assert.equal((await ejecucion(fin.pasos[1])).paso, 1);
  assert.equal((await llamar("/pc/orquestacion/ejecuciones")).cuerpo.ejecuciones.length, antes + 1, "solo una ejecución nueva");
});

test("conflicto: dos agentes tocan el mismo archivo → avisa y no integra solo", async () => {
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const sucio = path.join(repo, "sin-guardar-conflicto.txt");
  // la calculadora ya puede existir en la rama principal por pruebas anteriores:
  // se deja un contenido distinto para que cada agente tenga un cambio real que confirmar
  fs.writeFileSync(path.join(repo, "calculadora_iva.py"), "# version principal\n");
  git(repo, "add", "calculadora_iva.py");
  git(repo, "commit", "-q", "-m", "Base conflicto");
  const antesMain = git(repo, "rev-parse", "HEAD").trim();
  fs.writeFileSync(sucio, "sin guardar\n");
  try {
    const a = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "Crear calculadora_iva.py", proyecto: PROYECTO });
    const ea = await esperar(async () => { const v = await ejecucion(a.cuerpo.id);
      return v.estado === "terminado" && v.integracion === "no_integrada" && v; }, { ms: 45000, revisar: false });
    const b = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "Crear calculadora_iva.py", proyecto: PROYECTO });
    const eb = await esperar(async () => { const v = await ejecucion(b.cuerpo.id);
      return v.estado === "terminado" && v.integracion === "no_integrada" && v; }, { ms: 45000, revisar: false });
    assert.notEqual(ea.rama, eb.rama);
    fs.rmSync(sucio, { force: true });
    const intento = await post("/pc/orquestacion/recuperar-entrega", { id: a.cuerpo.id });
    assert.equal(intento.status, 200, JSON.stringify(intento.cuerpo));
    assert.equal(intento.cuerpo.integracion, "no_integrada");
    assert.match(intento.cuerpo.aviso_integracion, /conflicto/i);
    assert.match(intento.cuerpo.aviso_integracion, /calculadora_iva\.py/);
    assert.match(intento.cuerpo.aviso_integracion, /Claude/);
    assert.equal(git(repo, "rev-parse", "HEAD").trim(), antesMain, "la carpeta principal no se tocó");
    assert.ok(Number.isFinite(ea.duracion_ms), "tiempo de la tarea registrado");
  } finally { fs.rmSync(sucio, { force: true }); }
});

test("fila: prioridade depois chegada, persiste, cancelar só espera e não apaga histórico", async () => {
  const activas = Array.from({ length: 6 }, (_, i) => ({ id: `ej-aaaaaa000${i}`, agente: "codex", titulo: "ocupado",
    estado: "trabajando", inicio: Date.now(), modo: "orca", rama: `orq-aaaaa${i}`, repo }));
  orq.guardarOrquestacion({ ...orq.leerGuardado(), ejecuciones: activas });
  const encolar = (titulo, prioridade) => post("/pc/orquestacion/ejecutar",
    { agente: "ollama", prompt: titulo, proyecto: "ninguno", titulo, encolar: true, prioridade });
  const baixa = await encolar("pedido baixa", "baixa");
  const alta = await encolar("pedido alta", "alta");
  const normal = await encolar("pedido normal", "normal");
  for (const r of [baixa, alta, normal]) assert.deepEqual([r.status, r.cuerpo.encolado, r.cuerpo.estado], [200, true, "en_cola"], JSON.stringify(r.cuerpo));
  let cola = (await llamar("/pc/orquestacion/cola")).cuerpo.cola;
  assert.deepEqual(cola.filter(x => x.estado === "esperando").map(x => x.titulo),
    ["pedido alta", "pedido normal", "pedido baixa"], "prioridade primeiro, depois chegada");
  assert.equal(orq.leerGuardado().cola_pedidos.length, 3, "fila persistida");
  const cancelado = await post("/pc/orquestacion/cola/cancelar", { id: normal.cuerpo.id });
  assert.deepEqual([cancelado.status, cancelado.cuerpo.estado], [200, "cancelado"]);
  assert.equal((await post("/pc/orquestacion/cola/cancelar", { id: normal.cuerpo.id })).status, 409, "cancelar só quem espera");
  cola = (await llamar("/pc/orquestacion/cola")).cuerpo.cola;
  assert.ok(cola.some(x => x.id === normal.cuerpo.id && x.estado === "cancelado"), "histórico não se apaga");
  // libertam-se os lugares: despacha alta e depois baixa; o cancelado nunca corre
  orq.guardarOrquestacion({ ...orq.leerGuardado(), ejecuciones: [] });
  await llamar("/pc/orquestacion/cola");
  await esperar(async () => {
    const c = (await llamar("/pc/orquestacion/cola")).cuerpo.cola;
    return c.find(x => x.id === alta.cuerpo.id)?.estado === "despachado"
      && c.find(x => x.id === baixa.cuerpo.id)?.estado === "despachado" && c;
  }, { ms: 15000, revisar: false });
  const pedidos = ollamaPedidos.map(x => JSON.stringify(x));
  const colaFinal = (await llamar("/pc/orquestacion/cola")).cuerpo.cola;
  const inicioDe = id => orq.leerGuardado().ejecuciones
    .find(x => x.id === colaFinal.find(y => y.id === id).ejecucion_id).inicio;
  assert.ok(inicioDe(alta.cuerpo.id) <= inicioDe(baixa.cuerpo.id), "alta despachou antes da baixa");
  assert.ok(!pedidos.some(x => x.includes("pedido normal")), "cancelado não foi despachado");
});

test("conflicto: una entrega antigua que ya está en la rama principal no bloquea la nueva", async () => {
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const sucio = path.join(repo, "sin-guardar-ya-integrada.txt");
  fs.writeFileSync(path.join(repo, "calculadora_iva.py"), "# base ya integrada\n");
  git(repo, "add", "calculadora_iva.py");
  git(repo, "commit", "-q", "-m", "Base ya integrada");
  fs.writeFileSync(sucio, "sin guardar\n");
  try {
    // 1) entrega de Codex que no se integró sola (carpeta sucia) y después se juntó a mano en la rama principal
    const vieja = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "Crear calculadora_iva.py", proyecto: PROYECTO });
    const ev = await esperar(async () => { const v = await ejecucion(vieja.cuerpo.id);
      return v.estado === "terminado" && v.integracion === "no_integrada" && v; }, { ms: 45000, revisar: false });
    git(repo, "merge", "--ff-only", "-q", `refs/heads/${ev.rama}`);
    // después de juntarla, la rama principal sigue: así la entrega nueva tiene un cambio real en el mismo archivo
    fs.writeFileSync(path.join(repo, "calculadora_iva.py"), "# depois de juntar a entrega antiga\n");
    git(repo, "commit", "-q", "-am", "Sigue la rama principal");
    // 2) entrega nueva de Claude sobre la rama principal, en el mismo archivo
    const nueva = await post("/pc/orquestacion/ejecutar", { agente: "claude", prompt: "Crear calculadora_iva.py", proyecto: PROYECTO });
    const en = await esperar(async () => { const v = await ejecucion(nueva.cuerpo.id);
      return ["terminado", "error"].includes(v.estado) && v; }, { ms: 45000, revisar: false });
    assert.equal(en.estado, "terminado", JSON.stringify({ error: en.error, integracion: en.integracion, aviso: en.aviso_integracion }));
    fs.rmSync(sucio, { force: true });
    const intento = await post("/pc/orquestacion/recuperar-entrega", { id: nueva.cuerpo.id });
    assert.equal(intento.status, 200, JSON.stringify(intento.cuerpo));
    assert.equal(intento.cuerpo.integracion, "integrada", intento.cuerpo.aviso_integracion);
    assert.equal(git(repo, "rev-parse", "HEAD").trim(), git(repo, "rev-parse", `refs/heads/${en.rama}`).trim(), "la nueva quedó en la carpeta principal");
  } finally {
    fs.rmSync(sucio, { force: true });
    // la carpeta principal queda con un contenido propio: las pruebas siguientes tienen un cambio real que entregar
    fs.writeFileSync(path.join(repo, "calculadora_iva.py"), "# despues de la prueba ya integrada\n");
    git(repo, "commit", "-q", "-am", "Despues de la prueba ya integrada");
  }
});

test("revisão cruzada: outro agente só leitura, parecer guardado e reprovada não junta", async () => {
  ponerOrca({ listo: false });
  modoDirecto("calculadora");
  const sucio = path.join(repo, "sin-guardar-revision.txt");
  fs.writeFileSync(sucio, "sin guardar\n");
  try {
    const a = await post("/pc/orquestacion/ejecutar",
      { agente: "codex", prompt: "Crear calculadora_iva.py REVISAO_CRUZADA_TESTE", proyecto: PROYECTO });
    const ea = await esperar(async () => { const v = await ejecucion(a.cuerpo.id);
      return v.estado === "terminado" && v.integracion === "no_integrada" && v; }, { ms: 45000, revisar: false });
    const antesMain = git(repo, "rev-parse", "HEAD").trim();
    assert.equal((await post("/pc/orquestacion/revisao-cruzada", { id: a.cuerpo.id, agente: "codex" })).status, 409,
      "o autor não se revê a si próprio");
    const r = await post("/pc/orquestacion/revisao-cruzada", { id: a.cuerpo.id });
    assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo.revisao_cruzada_agente, "ollama", "desconhecida não é automática; local sem cota revê");
    assert.equal(r.cuerpo.revisao_cruzada_estado, "reprovada");
    assert.match(r.cuerpo.revisao_cruzada_parecer, /REPROVADO/);
    assert.equal(orq.leerGuardado().ejecuciones.find(x => x.id === a.cuerpo.id).revisao_cruzada_estado, "reprovada");
    fs.rmSync(sucio, { force: true });
    const intento = await post("/pc/orquestacion/recuperar-entrega", { id: a.cuerpo.id });
    assert.equal(intento.cuerpo.integracion, "no_integrada");
    assert.match(intento.cuerpo.aviso_integracion, /revis/i);
    assert.equal(git(repo, "rev-parse", "HEAD").trim(), antesMain, "reprovada não junta sozinha");
    assert.ok(ea.rama);
  } finally { fs.rmSync(sucio, { force: true }); }
});

test("por defecto la puente lanza directo aunque el Orca esté listo; el Orca solo es la reserva", async () => {
  const antes = process.env.CODESTUDIO_ORQ_PREFERIR_ORCA;
  delete process.env.CODESTUDIO_ORQ_PREFERIR_ORCA;
  try {
    ponerOrca({ listo: true });
    const n = llamadasOrca().length;
    const r = await post("/pc/orquestacion/ejecutar", { agente: "codex", prompt: "x", proyecto: PROYECTO });
    assert.deepEqual([r.status, r.cuerpo.modo], [200, "directo"]);
    assert.equal(llamadasOrca().slice(n).filter((a) => a[0] === "worktree" || a[0] === "agent").length, 0, "nada se lanzó por el Orca");
    await esperar(async () => (await ejecucion(r.cuerpo.id)).estado === "terminado", { revisar: false });
  } finally { process.env.CODESTUDIO_ORQ_PREFERIR_ORCA = antes ?? "1"; }
});
