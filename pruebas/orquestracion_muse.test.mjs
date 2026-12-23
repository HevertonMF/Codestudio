// Pruebas del Muse como orquestador (scripts/orquestracion_muse.mjs, por atenderPuente): POST /pc/orquestacion/muse/planear
// y /revisar. NUNCA el Muse real: un Muse falso en 127.0.0.1 (puerto libre) con /json y un WebSocket CDP escrito aquí
// (handshake y tramas a mano, sin dependencias). Las funciones que la puente manda por Runtime.evaluate se corren de
// verdad en un vm con un DOM mínimo (chats, mensajes, textarea, botones). HOME temporal; nada toca el HOME real.
import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";

const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const dormir = (ms) => new Promise((ok) => setTimeout(ok, ms));
const antes = {};
let puente, orq, casa, token, servidor, repo, servidorOllama;
const PROYECTO = "p1";
const ENV = ["HOME", "PATH", "XDG_CONFIG_HOME", "GIT_CONFIG_GLOBAL", "CODESTUDIO_ORQ_TAREAS", "CODESTUDIO_ORQ_INTERVALO", "CODESTUDIO_MUSE_PUERTO",
  "CODESTUDIO_MUSE_TIEMPO", "CODESTUDIO_MUSE_QUIETO", "CODESTUDIO_MUSE_SONDEO", "CODESTUDIO_MUSE_PAUSA", "CODESTUDIO_ORQ_OLLAMA_PUERTO"];

// ---- el Muse falso ----
// estado: chats [{ nombre, mensajes: [{ id, rol, texto }] }], abierto (índice), textarea, ocupado, conexiones, comandos
let muse;
function museNuevo(cambios = {}) {
  return { chats: [{ nombre: "Otro chat", mensajes: [{ id: "m0", rol: "assistant", texto: "viejo" }] }], abierto: 0, textarea: "", foco: false,
    seleccion: false, ocupado: false, sinBoton: false, sinTexto: false, sinPagina: false, wsHost: "127.0.0.1",
    responder: () => "```json\n{\"resumen\":\"ok\",\"pasos\":[{\"agente\":\"claude\",\"instruccion\":\"Hacer X\"}]}\n```",
    trozos: 2, cadaTrozo: 30, enviados: [], comandos: [], conexiones: 0, hosts: [], ...cambios };
}
// un elemento falso con lo que usan las funciones de la página
const el = (props) => ({ innerText: "", getAttribute: (k) => props.attrs?.[k] ?? null, click() {}, focus() {}, select() {}, ...props });
function documentoFalso() {
  const chat = () => muse.chats[muse.abierto];
  return {
    querySelectorAll(sel) {
      if (sel === "[data-testid=hatch-thread-row]") return muse.chats.map((c, i) => el({ innerText: `${c.nombre}\nhace 1 min`, click: () => { muse.abierto = i; } }));
      if (sel === "[data-message-item][data-message-role=assistant]")
        return (chat()?.mensajes || []).filter((m) => m.rol === "assistant").map((m) => el({ innerText: `${m.texto}\nCopiar respuesta`, attrs: { "data-message-id": m.id } }));
      if (sel === "button") return [el({ attrs: { "aria-label": "Mensaje de voz" } }), ...(muse.ocupado ? [el({ attrs: { "aria-label": "Detener" } })] : [])];
      throw new Error("selector desconocido: " + sel);
    },
    querySelector(sel) {
      if (sel === "button[aria-label='Nuevo chat paralelo']") return muse.sinBoton ? null : el({ click: () => {
        muse.chats.push({ nombre: "Chat nuevo", mensajes: [] }); muse.abierto = muse.chats.length - 1; } });
      if (sel === "textarea[aria-label=Mensaje]") return muse.sinTexto ? null : el({ focus: () => { muse.foco = true; }, select: () => { muse.seleccion = true; } });
      throw new Error("selector desconocido: " + sel);
    },
  };
}
// el Muse «escribe» la respuesta en trozos, con «Detener» encendido mientras tanto
async function contestar(chat, enviado) {
  const texto = muse.responder(enviado);
  if (texto == null) return;
  const m = { id: "r" + crypto.randomBytes(3).toString("hex"), rol: "assistant", texto: "" };
  chat.mensajes.push(m);
  muse.ocupado = true;
  const n = Math.max(1, muse.trozos), paso = Math.ceil(texto.length / n);
  for (let i = 0; i < n; i++) { await dormir(muse.cadaTrozo); m.texto = texto.slice(0, (i + 1) * paso); }
  muse.ocupado = Boolean(muse.mantenerOcupado);
}
function atenderCdp(m) {
  muse.comandos.push(m.method);
  if (m.method === "Runtime.evaluate") {
    try {
      const valor = vm.runInNewContext(m.params.expression, { document: documentoFalso() });
      return { result: { type: typeof valor, value: valor } };
    } catch (err) { return { result: {}, exceptionDetails: { text: err.message } }; }
  }
  if (m.method === "Input.insertText") {
    // con el texto seleccionado se reemplaza todo; si no, se añade
    muse.textarea = muse.seleccion ? m.params.text : muse.textarea + m.params.text; muse.seleccion = false;
    return {};
  }
  if (m.method === "Input.dispatchKeyEvent") {
    if (m.params.type === "keyDown" && m.params.key === "Enter" && muse.foco && muse.textarea) {
      const chat = muse.chats[muse.abierto], enviado = muse.textarea;
      chat.mensajes.push({ id: "u" + chat.mensajes.length, rol: "user", texto: enviado });
      muse.enviados.push(enviado); muse.textarea = "";
      contestar(chat, enviado);
    }
    return {};
  }
  return null;
}
// WebSocket del lado del servidor: tramas de texto (el cliente siempre enmascara; el servidor no)
function tramaTexto(texto) {
  const datos = Buffer.from(texto), n = datos.length;
  const cab = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => {
    const b = Buffer.alloc(10); b[0] = 0x81; b[1] = 127; b.writeBigUInt64BE(BigInt(n), 2); return b; })();
  return Buffer.concat([cab, datos]);
}
function leerTramas(socket, alMensaje) {
  let buf = Buffer.alloc(0), partes = [];
  socket.on("data", (d) => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, mascara = buf[1] & 0x80;
      let largo = buf[1] & 0x7f, i = 2;
      if (largo === 126) { if (buf.length < 4) return; largo = buf.readUInt16BE(2); i = 4; }
      else if (largo === 127) { if (buf.length < 10) return; largo = Number(buf.readBigUInt64BE(2)); i = 10; }
      const clave = mascara ? buf.subarray(i, i + 4) : null; if (mascara) i += 4;
      if (buf.length < i + largo) return;
      const datos = Buffer.from(buf.subarray(i, i + largo)); buf = buf.subarray(i + largo);
      if (clave) for (let k = 0; k < datos.length; k++) datos[k] ^= clave[k % 4];
      if (op === 0x8) { try { socket.end(Buffer.from([0x88, 0])); } catch {} return; }
      if (op === 0x9) { socket.write(Buffer.concat([Buffer.from([0x8a, datos.length]), datos])); continue; }
      partes.push(datos);
      if (fin) { const t = Buffer.concat(partes).toString("utf8"); partes = []; alMensaje(t); }
    }
  });
}
function crearMuse() {
  const s = http.createServer((req, res) => {
    if (req.url === "/json" || req.url === "/json/list") {
      const puerto = s.address().port, lista = [{ type: "service_worker", url: "https://muse.ai/sw.js", webSocketDebuggerUrl: `ws://127.0.0.1:${puerto}/devtools/page/SW` }];
      if (!muse.sinPagina) lista.push({ type: "page", url: "https://www.muse.ai/chat", webSocketDebuggerUrl: `ws://${muse.wsHost}:${puerto}/devtools/page/ABC123` });
      res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(lista));
    }
    res.writeHead(404); res.end();
  });
  s.on("upgrade", (req, socket) => {
    muse.conexiones++; muse.hosts.push(req.headers.host);
    if (req.url !== "/devtools/page/ABC123") { socket.destroy(); return; }
    const acepta = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acepta}\r\n\r\n`);
    socket.on("error", () => {});
    leerTramas(socket, (texto) => {
      const m = JSON.parse(texto);
      if (m.method === muse.comandoSinRespuesta) return;
      const r = atenderCdp(m);
      socket.write(tramaTexto(JSON.stringify(r ? { id: m.id, result: r } : { id: m.id, error: { code: -32601, message: "no" } })));
    });
  });
  return s;
}

// ---- llamadas a la puente ----
function peticion({ metodo = "POST", rota, tk = token, corpo }) {
  return {
    method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(typeof corpo === "string" ? corpo : JSON.stringify(corpo)); },
  };
}
async function llamar(opciones) {
  let status = null, cuerpo = "";
  const res = { writeHead(c) { status = c; }, write(d) { cuerpo += d; }, end(d) { if (d) cuerpo += d; } };
  await puente.atenderPuente(peticion(opciones), res, {});
  return { status, cuerpo: JSON.parse(cuerpo) };
}
const planear = (corpo, extra) => llamar({ rota: "/pc/orquestacion/muse/planear", corpo, ...extra });
const revisar = (corpo) => llamar({ rota: "/pc/orquestacion/muse/revisar", corpo });
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", "-c", "commit.gpgsign=false", ...args], { cwd, encoding: "utf8" }).trim();

before(async () => {
  for (const k of ENV) antes[k] = process.env[k];
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orq-muse-casa-"));
  process.env.HOME = casa;
  delete process.env.GROQ_API_KEY;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  process.env.GIT_CONFIG_GLOBAL = path.join(casa, ".gitconfig");
  fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Prueba\n\temail = prueba@ejemplo.invalid\n");
  process.env.CODESTUDIO_ORQ_TAREAS = path.join(casa, "no-hay-TAREFAS.md");
  process.env.CODESTUDIO_ORQ_INTERVALO = "2000000000";
  process.env.CODESTUDIO_MUSE_TIEMPO = "4000";
  process.env.CODESTUDIO_MUSE_QUIETO = "150";
  process.env.CODESTUDIO_MUSE_SONDEO = "25";
  process.env.CODESTUDIO_MUSE_PAUSA = "5";
  repo = path.join(casa, "proyecto"); fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "LEEME.md"), "hola\n");
  git(repo, "add", "."); git(repo, "commit", "-q", "-m", "inicio");
  token = crypto.randomBytes(32).toString("base64url");
  const config = path.join(casa, ".config", "codestudio", "puente.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: { [PROYECTO]: { nombre: "Tienda", ruta: repo } } }), { mode: 0o600 });
  // Agentes «instalados» falsos: el plan no debe depender de las CLI del PC
  // (sin claude, ajustarAgentesPlan sustituía el paso por codex; sin Ollama
  // respondiendo, un paso ollama daba 503 agentes_indisponibles).
  const bin = path.join(casa, ".local", "bin");
  fs.mkdirSync(bin, { recursive: true });
  for (const cli of ["claude", "codex", "gemini"]) {
    fs.writeFileSync(path.join(bin, cli), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  }
  // PATH controlado, nunca el real: solo los agentes falsos de arriba, la
  // carpeta de node y enlaces a git/sh/bash/cat. Si quedara el PATH del PC,
  // una CLI real podría tapar a una falsa o aparecer donde no debe.
  const binSistema = path.join(casa, "bin-sistema"); fs.mkdirSync(binSistema);
  for (const herramienta of ["git", "sh", "bash", "cat", "env"]) {
    for (const carpeta of (antes.PATH || "").split(path.delimiter).filter(Boolean)) {
      const ruta = path.join(carpeta, herramienta);
      try { fs.accessSync(ruta, fs.constants.X_OK); fs.symlinkSync(ruta, path.join(binSistema, herramienta)); break; } catch {}
    }
  }
  process.env.PATH = [bin, binSistema, path.dirname(process.execPath)].join(path.delimiter);
  servidorOllama = http.createServer((req, res) => {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ models: [{ name: "falso" }] }));
  });
  await new Promise((ok) => servidorOllama.listen(0, "127.0.0.1", ok));
  process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO = String(servidorOllama.address().port);
  muse = museNuevo();
  servidor = crearMuse();
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  process.env.CODESTUDIO_MUSE_PUERTO = String(servidor.address().port);
  puente = await import("../scripts/puente_pc.mjs");
  orq = await import("../scripts/orquestracion.mjs");
  // SEC-01: el proyecto de prueba queda confiable (huella aprobada), como haría la persona en el diálogo
  const t = await llamar({ metodo: "GET", rota: `/pc/tareas?proyecto=${PROYECTO}` });
  const conf = await llamar({ rota: "/pc/tareas/confiar", corpo: { proyecto: PROYECTO, huella: t.cuerpo.huella } });
  assert.equal(conf.status, 200, JSON.stringify(conf.cuerpo));
});
after(async () => {
  await new Promise((ok) => { servidor.closeAllConnections?.(); servidor.close(ok); });
  await new Promise((ok) => { servidorOllama.closeAllConnections?.(); servidorOllama.close(ok); });
  for (const k of ENV) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k]; }
  fs.rmSync(casa, { recursive: true, force: true });
});
beforeEach(() => { muse = museNuevo(); });

test("planear: crea el chat «Codestudio · Orquestração», escribe, envía con Enter y devuelve el plan validado", async () => {
  muse.responder = () => "Claro, aquí va:\n```json\n{\"resumen\": \"Añadir login\", \"pasos\": [{\"agente\": \"Claude\", \"instruccion\": \" Crear el formulario \"}, {\"agente\": \"codex\", \"instruccion\": \"Revisar\"}]}\n```";
  const r = await planear({ pedido: "Quiero login con correo", proyecto: PROYECTO });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual(r.cuerpo.plan, { chefe: "muse", resumen: "Añadir login", pasos: [{ agente: "claude", instruccion: "Crear el formulario" }, { agente: "codex", instruccion: "Revisar" }] });
  assert.match(r.cuerpo.bruto, /Claro, aquí va/);
  assert.equal(muse.chats.length, 2, "creó un chat paralelo");
  assert.equal(muse.abierto, 1);
  assert.equal(muse.enviados.length, 1);
  const enviado = muse.enviados[0];
  assert.ok(enviado.startsWith("Codestudio · Orquestração\n"), "el nombre va primero para que el Muse lo use");
  assert.match(enviado, /Quiero login con correo/);
  assert.match(enviado, /Proyecto: Tienda/);
  assert.match(enviado, /```json/);
  assert.ok(muse.comandos.includes("Input.insertText") && muse.comandos.includes("Input.dispatchKeyEvent"));
  assert.equal(muse.chats[0].mensajes.length, 1, "el otro chat no se tocó");
});

test("planear: reutiliza el chat que ya existe y solo devuelve la respuesta nueva", async () => {
  muse.chats.push({ nombre: "Codestudio · Orquestração", mensajes: [{ id: "a1", rol: "assistant", texto: "```json\n{\"resumen\":\"viejo\",\"pasos\":[{\"agente\":\"gemini\",\"instruccion\":\"x\"}]}\n```" }] });
  muse.responder = () => "{\"resumen\":\"nuevo\",\"pasos\":[{\"agente\":\"ollama\",\"instruccion\":\"Borrador\"}]}";
  const r = await planear({ pedido: "Algo", proyecto: "ninguno" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.plan.resumen, "nuevo", "sin bloque ```, el JSON suelto también vale");
  assert.equal(muse.chats.length, 2, "no creó otro chat");
  assert.equal(muse.abierto, 1);
  assert.ok(!muse.enviados[0].startsWith("Codestudio · Orquestração"), "en un chat que ya existe no repite el nombre");
  assert.match(muse.enviados[0], /Proyecto: ninguno/);
});

test("planear: espera a que la respuesta quede quieta (no corta a la mitad)", async () => {
  const largo = "```json\n{\"resumen\":\"" + "a".repeat(300) + "\",\"pasos\":[{\"agente\":\"claude\",\"instruccion\":\"fin\"}]}\n```";
  Object.assign(muse, { responder: () => largo, trozos: 6, cadaTrozo: 60 });   // 360 ms escribiendo, más que el «quieto» de 150 ms
  const r = await planear({ pedido: "Largo" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.plan.resumen.length, 300);
});

test("planear: datos malos → 400 sin hablar con el Muse", async () => {
  for (const [corpo, error] of [[{}, "pedido"], [{ pedido: "   " }, "pedido"], [{ pedido: 5 }, "pedido"], [{ pedido: "x".repeat(8001) }, "pedido_grande"]]) {
    const r = await planear(corpo);
    assert.equal(r.status, 400); assert.equal(r.cuerpo.error, error);
  }
  assert.equal(muse.conexiones, 0);
  muse.responder = () => JSON.stringify({ resumen: "Plan", pasos: ["claude", "codex"].map(agente => ({ agente, instruccion: "Revisar" })) });
  assert.equal((await planear({ pedido: "x".repeat(8000) })).status, 200, "8000 justos valen");
});

test("sin token → 401; GET → 405", async () => {
  assert.equal((await planear({ pedido: "a" }, { tk: null })).status, 401);
  const r = await llamar({ metodo: "GET", rota: "/pc/orquestacion/muse/planear" });
  assert.equal(r.status, 405);
  assert.equal(muse.conexiones, 0);
});

test("respuestas inválidas → 502 respuesta_invalida con el bruto", async () => {
  const malas = [
    "No sé hacer eso.",
    "```json\n{\"resumen\":\"x\",\"pasos\":[]}\n```",
    "```json\n{\"resumen\":\"x\",\"pasos\":[{\"agente\":\"bash\",\"instruccion\":\"rm -rf /\"}]}\n```",
    "```json\n{\"resumen\":\"\",\"pasos\":[{\"agente\":\"claude\",\"instruccion\":\"a\"}]}\n```",
    "```json\n{\"resumen\":\"x\",\"pasos\":[{\"agente\":\"claude\",\"instruccion\":\"" + "a".repeat(4001) + "\"}]}\n```",
    "```json\n{\"resumen\":\"x\",\"pasos\":" + JSON.stringify(Array.from({ length: 9 }, () => ({ agente: "claude", instruccion: "a" }))) + "}\n```",
    "```json\n{\"resumen\":\"x\",\"pasos\":[{\"agente\":\"claude\"}]}\n```",
  ];
  for (const t of malas) {
    muse.responder = () => t;
    const r = await planear({ pedido: "a" });
    assert.equal(r.status, 502, t.slice(0, 60)); assert.equal(r.cuerpo.error, "respuesta_invalida");
    assert.equal(r.cuerpo.bruto, t);
  }
});

test("Muse cerrado (puerto sin respuesta) → 503 sin_muse", async () => {
  const libre = http.createServer(); await new Promise((ok) => libre.listen(0, "127.0.0.1", ok));
  const p = libre.address().port; await new Promise((ok) => libre.close(ok));
  process.env.CODESTUDIO_MUSE_PUERTO = String(p);
  try {
    const r = await planear({ pedido: "a" });
    assert.equal(r.status, 503); assert.equal(r.cuerpo.error, "sin_muse");
  } finally { process.env.CODESTUDIO_MUSE_PUERTO = String(servidor.address().port); }
});

test("sin la página de muse.ai, sin botón de chat nuevo o sin el cuadro de texto → 503 sin_muse", async () => {
  muse.sinPagina = true;
  let r = await planear({ pedido: "a" });
  assert.equal(r.status, 503); assert.equal(r.cuerpo.error, "sin_muse"); assert.equal(muse.conexiones, 0);
  muse = museNuevo({ sinBoton: true });
  r = await planear({ pedido: "a" });
  assert.equal(r.status, 503); assert.equal(r.cuerpo.detalle, "sin_chat");
  muse = museNuevo({ sinTexto: true });
  r = await planear({ pedido: "a" });
  assert.equal(r.status, 503); assert.equal(r.cuerpo.detalle, "sin_texto");
  assert.equal(muse.enviados.length, 0);
});

test("el WebSocket va siempre a 127.0.0.1, aunque /json diga otra máquina", async () => {
  muse.wsHost = "malo.ejemplo.invalid";
  const r = await planear({ pedido: "a" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual(muse.hosts, [`127.0.0.1:${servidor.address().port}`]);
});

test("sin respuesta del Muse → 504 tiempo; mientras espera, otro pedido → 429 ocupado", async () => {
  process.env.CODESTUDIO_MUSE_TIEMPO = "600";
  muse.responder = () => null;
  try {
    const primero = planear({ pedido: "a" });
    await dormir(50);
    const segundo = await planear({ pedido: "b" });
    assert.equal(segundo.status, 429); assert.equal(segundo.cuerpo.error, "ocupado");
    const r = await primero;
    assert.equal(r.status, 504); assert.equal(r.cuerpo.error, "tiempo");
    assert.equal(muse.enviados.length, 1);
  } finally { process.env.CODESTUDIO_MUSE_TIEMPO = "4000"; }
  muse = museNuevo();
  assert.equal((await planear({ pedido: "c" })).status, 200, "después del 504 se puede volver a pedir");
});

test("«Detener» encendido: espera el doble antes de dar la respuesta por terminada", async () => {
  muse.mantenerOcupado = true;
  muse.responder = () => "{\"resumen\":\"r\",\"pasos\":[{\"agente\":\"gemini\",\"instruccion\":\"i\"}]}";
  const inicio = Date.now();
  const r = await planear({ pedido: "a" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.ok(Date.now() - inicio >= 300, "esperó 2 × 150 ms con «Detener» encendido");
});

// ---- revisar ----
function flujoGuardado() {
  // un flujo de 2 pasos ya hecho en la rama orq-abc123: cada paso con un commit; inicio_sha = la punta al empezar el paso
  const base = git(repo, "rev-parse", "HEAD");
  git(repo, "branch", "-f", "orq-abc123", base);
  const wt = path.join(casa, "wt-" + crypto.randomBytes(3).toString("hex"));
  git(repo, "worktree", "add", "-q", wt, "orq-abc123");
  fs.writeFileSync(path.join(wt, "login.js"), "export const login = 1;\n".repeat(5)); git(wt, "add", "."); git(wt, "commit", "-q", "-m", "paso 1");
  const medio = git(wt, "rev-parse", "HEAD");
  fs.writeFileSync(path.join(wt, "prueba.js"), "ok\n"); git(wt, "add", "."); git(wt, "commit", "-q", "-m", "paso 2");
  const ahora = Date.now();
  const comun = { modo: "directo", repo, base: "main", base_sha: base, rama: "orq-abc123", worktree: wt, ejecucion_flujo: "fe-0000aa", proyecto: PROYECTO };
  fs.writeFileSync(orq.rutaOrquestacion(), JSON.stringify({
    ejecuciones: [
      { id: "ej-0000000001", agente: "claude", titulo: "Login · passo 1/2", estado: "terminado", inicio: ahora - 9000, fin: ahora - 5000, paso: 0, inicio_sha: base, resumen: "Formulario de login creado", ...comun },
      { id: "ej-0000000002", agente: "codex", titulo: "Login · passo 2/2", estado: "terminado", inicio: ahora - 4000, fin: ahora - 1000, paso: 1, inicio_sha: medio, resumen: "Pruebas añadidas", ...comun },
    ],
    flujos_ejec: [{ id: "fe-0000aa", flujo_id: "fl-1", nombre: "Login", estado: "terminado", paso_actual: 1, pasos: ["ej-0000000001", "ej-0000000002"],
      inicio: ahora - 9000, fin: ahora - 1000, tarea: "Añadir login", repo, base: "main", base_sha: base, rama: "orq-abc123", worktree: wt, modo: "directo", proyecto: PROYECTO,
      definicion: [{ agente: "claude", instruccion: "Crear el login" }, { agente: "codex", instruccion: "Escribir pruebas" }] }],
  }));
}

test("revisar: manda el resumen y el diff --stat de cada paso y devuelve el parecer", async () => {
  flujoGuardado();
  muse.responder = () => "Parece bien. Falta validar el correo.";
  const r = await revisar({ ejecucion_flujo: "fe-0000aa" });
  assert.equal(r.status, 200, JSON.stringify(r.cuerpo));
  assert.deepEqual(r.cuerpo, { texto: "Parece bien. Falta validar el correo." });
  const m = muse.enviados[0];
  assert.match(m, /Flujo: Login \(terminado\) · rama orq-abc123/);
  assert.match(m, /Tarea: Añadir login/);
  const p1 = m.slice(m.indexOf("## Paso 1"), m.indexOf("## Paso 2")), p2 = m.slice(m.indexOf("## Paso 2"), m.indexOf("## Total"));
  assert.match(p1, /claude · terminado/); assert.match(p1, /Formulario de login creado/); assert.match(p1, /login\.js/); assert.doesNotMatch(p1, /prueba\.js/);
  assert.match(p2, /codex · terminado/); assert.match(p2, /Pruebas añadidas/); assert.match(p2, /prueba\.js/); assert.doesNotMatch(p2, /login\.js/);
  assert.match(m, /## Total de la rama: 2 archivo\(s\), \+6 −0/);
});

test("revisar: flujo que no existe → 404 sin hablar con el Muse", async () => {
  for (const id of ["fe-ffffff", "ej-0000000001", "", 5, "../x"]) {
    const r = await revisar({ ejecucion_flujo: id });
    assert.equal(r.status, 404); assert.equal(r.cuerpo.error, "no_existe");
  }
  assert.equal(muse.conexiones, 0);
});

test("el módulo nunca ejecuta nada: sin child_process y sin puppeteer", () => {
  const fuente = fs.readFileSync(new URL("../scripts/orquestracion_muse.mjs", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");
  assert.doesNotMatch(fuente, /child_process|puppeteer|\bspawn\(|\bexec(File)?\(/);
  assert.doesNotMatch(fuente, /\b(?:wss?|https?):\/\/(?!127\.0\.0\.1:)/, "solo 127.0.0.1");
});

test("planear: acepta seis instrucciones largas incluso si el JSON supera el límite del texto mostrado", async () => {
  const plan = { resumen: "Plan", pasos: Array.from({ length: 6 }, () => ({ agente: "codex", instruccion: "x".repeat(4000) })) };
  muse.responder = () => JSON.stringify(plan);
  const respuesta = await planear({ pedido: "Un plan largo" });
  assert.equal(respuesta.status, 200);
  assert.deepEqual(respuesta.cuerpo.plan, { ...plan, chefe: "muse" });
  assert.ok(respuesta.cuerpo.bruto.length <= 20_000);
});

test("planear: un comando sin respuesta vence y libera la siguiente petición", async () => {
  const tiempoAnterior = process.env.CODESTUDIO_MUSE_TIEMPO;
  process.env.CODESTUDIO_MUSE_TIEMPO = "400";
  try {
    muse.comandoSinRespuesta = "Input.insertText";
    const vencida = await planear({ pedido: "Primera petición" });
    assert.equal(vencida.status, 504);
    assert.equal(vencida.cuerpo.error, "tiempo");
  } finally {
    process.env.CODESTUDIO_MUSE_TIEMPO = tiempoAnterior;
  }
  delete muse.comandoSinRespuesta;
  assert.equal((await planear({ pedido: "Segunda petición" })).status, 200);
});

test("Muse como agente procesa dos canales independientes y guarda ambas respuestas", async () => {
  muse.responder = mensaje => mensaje.includes("Primera tarea") ? "Primer resultado" : "Segundo resultado";
  const lanzar = (prompt, canal_muse) => llamar({ rota: "/pc/orquestacion/ejecutar",
    corpo: { agente: "muse", prompt, proyecto: "ninguno", canal_muse } });
  const a = await lanzar("Primera tarea", "muse-abcdef123456");
  const b = await lanzar("Segunda tarea", "muse-abcdef123457");
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  const detalle = id => llamar({ metodo: "GET", rota: `/pc/orquestacion/ejecucion?id=${id}` });
  const vence = Date.now() + 5000;
  let primero, segundo;
  do {
    primero = (await detalle(a.cuerpo.id)).cuerpo;
    segundo = (await detalle(b.cuerpo.id)).cuerpo;
    if (primero.estado === "terminado" && segundo.estado === "terminado") break;
    await dormir(50);
  } while (Date.now() < vence);
  assert.equal(primero.estado, "terminado", JSON.stringify(primero));
  assert.equal(segundo.estado, "terminado", JSON.stringify(segundo));
  assert.equal(primero.salida[0].texto, "Primer resultado");
  assert.equal(segundo.salida[0].texto, "Segundo resultado");
  assert.match(muse.enviados[0], /^Codestudio · Agente Muse muse-abcdef123456/);
  assert.match(muse.enviados[1], /^Codestudio · Agente Muse muse-abcdef123457/);
});

test("un flujo conserva el canal de cada nodo Muse y pasa el resultado al siguiente", async () => {
  muse.responder = mensaje => mensaje.includes("Resultado do passo anterior") ? "Conclusión" : "Primer hallazgo";
  const creado = await llamar({ rota: "/pc/orquestacion/flujos", corpo: {
    accion: "guardar", nombre: "Dos ventanas Muse", pasos: [
      { agente: "muse", instruccion: "Buscar", canal_muse: "muse-abcdef123458" },
      { agente: "muse", instruccion: "Concluir", canal_muse: "muse-abcdef123459" },
    ],
  } });
  assert.equal(creado.status, 200);
  assert.equal(creado.cuerpo.flujo.pasos[1].canal_muse, "muse-abcdef123459");
  const lanzado = await llamar({ rota: "/pc/orquestacion/flujos/ejecutar",
    corpo: { id: creado.cuerpo.flujo.id, proyecto: "ninguno", tarea: "Revisar el diseño" } });
  assert.equal(lanzado.status, 200);
  const vence = Date.now() + 5000;
  let actual;
  do {
    const { cuerpo } = await llamar({ metodo: "GET", rota: "/pc/orquestacion/flujos/ejecuciones" });
    actual = cuerpo.find(f => f.id === lanzado.cuerpo.ejecucion_flujo);
    if (actual.estado !== "ejecutando") break;
    await dormir(50);
  } while (Date.now() < vence);
  assert.equal(actual.estado, "terminado", JSON.stringify(actual));
  assert.equal(actual.pasos.length, 2);
  assert.match(muse.enviados[1], /^Codestudio · Agente Muse muse-abcdef123459/);
  assert.match(muse.enviados[1], /Resultado do passo anterior: Primer hallazgo/);
});

test("reemplaza agentes bloqueados por equivalentes con cuota confirmada", async () => {
  const { ajustarAgentesPlan } = await import("../scripts/orquestracion_muse.mjs");
  const plan = { pasos: [{ agente: "codex", instruccion: "Editar el CSS" }] };
  const agentes = [
    { id: "codex", estado: "espera", restante: 0 },
    { id: "claude", estado: "espera", restante: null },
    { id: "gemini", estado: "espera", restante: 80 },
  ];
  assert.deepEqual(ajustarAgentesPlan(plan, agentes), [{ paso: 1, anterior: "codex", agente: "gemini" }]);
  assert.equal(plan.pasos[0].agente, "gemini");
  const local = { pasos: [{ agente: "ollama", instruccion: "Revisar de forma local" }] };
  assert.throws(() => ajustarAgentesPlan(local, [{ id: "ollama", estado: "inactivo" }]), /agentes_indisponibles/);
});

test("la ejecución directa con Muse cerrado falla antes de registrar una tarea", async () => {
  muse.sinPagina = true;
  const respuesta = await llamar({ rota: "/pc/orquestacion/ejecutar",
    corpo: { agente: "muse", prompt: "Revisar", proyecto: "ninguno", evitar_sin_cuota: true } });
  assert.equal(respuesta.status, 503);
  assert.equal(respuesta.cuerpo.error, "sin_muse");
  assert.equal(respuesta.cuerpo.id, undefined);
});

test("una solicitud de edición recibe un responsable de implementar en el proyecto", async () => {
  muse.responder = () => JSON.stringify({ resumen: "Visual", pasos: [{ agente: "muse", instruccion: "Esbozar proposta" }] });
  const respuesta = await planear({ pedido: "Vamos deixar mais bonito", proyecto: PROYECTO });
  assert.equal(respuesta.status, 200, JSON.stringify(respuesta.cuerpo));
  assert.equal(respuesta.cuerpo.plan.pasos.length, 2);
  assert.match(respuesta.cuerpo.plan.pasos[1].instruccion, /Implemente no projeto/);
  assert.ok(["codex", "claude", "gemini"].includes(respuesta.cuerpo.plan.pasos[1].agente));
});

test("Muse encamina el conflicto, verifica la corrección y permite aprobar el commit probado", async () => {
  const antesPath = process.env.PATH;
  const bin = fs.mkdtempSync(path.join(casa, "agente-revision-"));
  fs.writeFileSync(path.join(bin, "codex"), `#!/bin/sh
pedido=$(cat)
case "$pedido" in
  *"Aumente o botão"*) printf '<button>Botão maior</button>\\n' > index.html ;;
esac
printf 'unido\\n' > LEEME.md
echo 'Resolvi as duas entregas'
`, { mode: 0o700 });
  process.env.PATH = bin + path.delimiter + antesPath;
  try {
    const grupo = "pa-revision-muse";
    const dirPruebas = path.join(repo, "tests");
    fs.mkdirSync(dirPruebas, { recursive: true });
    fs.writeFileSync(path.join(dirPruebas, "revision.test.mjs"), `
      import assert from "node:assert/strict";
      import { readFileSync } from "node:fs";
      assert.equal(readFileSync("LEEME.md", "utf8").trim(), "unido");
    `);
    fs.writeFileSync(path.join(repo, "index.html"), "<button>Original</button>");
    git(repo, "add", "tests/revision.test.mjs", "index.html");
    git(repo, "commit", "-qm", "Prueba de integración");
    const base = git(repo, "rev-parse", "HEAD");
    const ejecuciones = ["claude", "gemini", "codex"].map((agente, paso) => {
      const rama = "orq-fac00" + paso, worktree = path.join(casa, rama);
      git(repo, "worktree", "add", "-qb", rama, worktree, base);
      const arquivo = paso === 2 ? "tercera.txt" : "LEEME.md";
      fs.writeFileSync(path.join(worktree, arquivo), agente + "\n");
      git(worktree, "add", arquivo);
      git(worktree, "commit", "-qm", agente);
      return { id: "ej-00000000a" + paso, agente, paso, repo, rama, worktree, proyecto: PROYECTO, base_sha: base, inicio: Date.now(),
        titulo: "Integrar as entregas", pedido_equipo: "Integrar as entregas", grupo_equipo: grupo, total_equipo: 3, estado: "terminado" };
    });
    orq.guardarOrquestacion({ ...orq.leerGuardado(), ejecuciones });
    muse.responder = () => JSON.stringify({ parecer: "As entregas conflitam no LEEME.md.", agente: "codex",
      instruccion: "Combine as entregas no LEEME.md." });
    const rota = "/pc/orquestacion/equipo";
    const post = (accion, extras) => llamar({ rota: rota + "/" + accion, corpo: { id: grupo, ...extras } });
    async function esperarRevision(condicion) {
      for (let i = 0; i < 160; i++) {
        const { cuerpo } = await llamar({ metodo: "GET", rota: rota + "?id=" + grupo });
        if (condicion(cuerpo.conversa)) return cuerpo.conversa;
        await dormir(50);
      }
      assert.fail("La revisión no llegó al estado esperado");
    }
    assert.equal((await post("reunir")).status, 200);
    await esperarRevision(c => c?.revision?.estado === "conflicto");
    assert.equal((await post("aprobar-revision")).status, 409);
    assert.equal((await post("revision-muse")).status, 200);
    const esperando = await esperarRevision(c => c?.revision?.revision_estado === "esperando_confirmacion");
    assert.equal(esperando.correccion, undefined, "la corrección no arranca sin confirmación");
    assert.equal((await post("confirmar-correccion")).status, 200);
    const conversa = await esperarRevision(c => ["concluida", "interrumpida"].includes(c?.revision?.revision_estado));
    assert.equal(conversa.revision.revision_estado, "concluida", JSON.stringify(conversa.revision));
    assert.equal(conversa.revision.pruebas, "aprobadas", conversa.revision.salida);
    assert.equal(conversa.correccion.agente, "codex");
    assert.match(conversa.correccion.instruccion, /Combine/);
    assert.match(conversa.correccion.entrega, /Resolvi/);
    assert.match(muse.enviados[0], /LEEME.md/);
    assert.equal(fs.readFileSync(path.join(conversa.revision.worktree, "tercera.txt"), "utf8"), "codex\n");
    assert.equal(git(repo, "rev-parse", "HEAD"), base);
    const ajuste = path.join(conversa.revision.worktree, "pendiente.txt");
    fs.writeFileSync(ajuste, "sin revisión");
    assert.equal((await post("aprobar-revision")).cuerpo.error, "revision_sin_commit");
    fs.unlinkSync(ajuste);
    const aprovada = await post("aprobar-revision");
    assert.equal(aprovada.status, 200, JSON.stringify(aprovada.cuerpo));
    assert.ok(aprovada.cuerpo.aprobada);
    muse.responder = () => JSON.stringify({ parecer: "Vou aumentar o botão.", agente: "codex",
      instruccion: "Aumente o botão em index.html." });
    const novo = await post("ajuste-revision", { pedido: "Aumente o botão no celular" });
    assert.equal(novo.status, 200, JSON.stringify(novo.cuerpo));
    assert.equal(novo.cuerpo.aprobada, 0);
    assert.equal((await post("ajuste-revision", { pedido: "Outro ajuste" })).status, 409);
    assert.equal((await post("aprobar-revision")).status, 409);
    const rodada = await esperarRevision(c => ["concluida", "interrumpida"].includes(c?.revision?.revision_estado));
    assert.equal(rodada.revision.revision_estado, "concluida", JSON.stringify(rodada.revision));
    assert.equal(rodada.revision.rama, conversa.revision.rama);
    assert.equal(rodada.revision.pruebas, "aprobadas");
    assert.equal(rodada.anteriores[0].id, conversa.correccion.id);
    assert.match(muse.enviados.at(-1), /Aumente o botão no celular/);
    // la previa corre git con timeout corto: bajo carga puede venir null en
    // una llamada y bien en la siguiente; se reintenta sin bajar la aserción
    let resultado;
    for (let i = 0; i < 40; i++) {
      resultado = await llamar({ metodo: "GET", rota: rota + "/resultado?id=" + grupo + "&previa=1" });
      if (resultado.cuerpo?.previa) break;
      await dormir(100);
    }
    assert.equal(resultado.status, 200, JSON.stringify(resultado.cuerpo));
    assert.ok(resultado.cuerpo.verificada);
    assert.ok(resultado.cuerpo.arquivos.includes("index.html"));
    assert.match(resultado.cuerpo.previa.antes[0].contenido, /Original/);
    assert.match(resultado.cuerpo.previa.depois[0].contenido, /Botão maior/);
    assert.ok((await post("aprobar-revision")).cuerpo.aprobada);
    assert.equal(git(repo, "rev-parse", "HEAD"), base);
  } finally { process.env.PATH = antesPath; }
});

test("replanificar conserva el plan previo como referencia y devuelve pasos sin iniciar una ejecución", async () => {
  muse.responder = () => JSON.stringify({ resumen: "Ajustar somente no celular", pasos: [
    { agente: "codex", instruccion: "Ajuste o layout no celular e preserve as cores." },
  ] });
  const antes = orq.leerGuardado().ejecuciones.map(e => e.id);
  const propuesta = await planear({
    pedido: "Melhorar o visual.\n\nAjuste do usuário: mantenha as cores e mexa só no celular.", proyecto: PROYECTO,
    plano_anterior: { resumen: "Revisar o visual inteiro", pasos: [{ agente: "codex", instruccion: "Revise layout e paleta." }] },
  });
  assert.equal(propuesta.status, 200, JSON.stringify(propuesta.cuerpo));
  assert.match(muse.enviados[0], /Revisar o visual inteiro/);
  assert.match(muse.enviados[0], /mantenha as cores e mexa só no celular/);
  assert.match(propuesta.cuerpo.plan.pasos[0].instruccion, /preserve as cores/);
  assert.deepEqual(orq.leerGuardado().ejecuciones.map(e => e.id), antes);
});

test("la verificación final espera todas las entregas, integra las ramas y revisa los resultados", async () => {
  const antesPath = process.env.PATH;
  const bin = fs.mkdtempSync(path.join(casa, "agentes-fases-"));
  const liberar = path.join(bin, "liberar-gemini");
  for (const agente of ["codex", "gemini"]) {
    fs.writeFileSync(path.join(bin, agente), `#!/bin/sh
[ "$1" = "--version" ] && exit 0
cat >/dev/null
${agente === "gemini" ? `while [ ! -f '${liberar}' ]; do sleep 0.05; done` : ""}
printf '%s\\n' '${agente}' > ${agente}-fase.txt
echo 'Entrega de ${agente}'
`, { mode: 0o700 });
  }
  process.env.PATH = bin + path.delimiter + antesPath;
  try {
    fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
    fs.writeFileSync(path.join(repo, "LEEME.md"), "unido\n");
    fs.writeFileSync(path.join(repo, "tests", "fase.test.mjs"), `
      import assert from "node:assert/strict";
      import { existsSync } from "node:fs";
      assert.ok(existsSync("codex-fase.txt") && existsSync("gemini-fase.txt"));
    `);
    git(repo, "add", "LEEME.md", "tests/fase.test.mjs");
    git(repo, "commit", "-qm", "Base para la prueba de fases");
    const base = git(repo, "rev-parse", "HEAD");
    const t = await llamar({ metodo: "GET", rota: `/pc/tareas?proyecto=${PROYECTO}` });   // la huella cambió con la tarea nueva
    await llamar({ rota: "/pc/tareas/confiar", corpo: { proyecto: PROYECTO, huella: t.cuerpo.huella } });
    muse.responder = () => "As duas entregas foram integradas e os testes passaram.";
    const rota = "/pc/orquestacion/equipo";
    const lanzamiento = await llamar({ rota: "/pc/orquestacion/delegar", corpo: {
      proyecto: PROYECTO, tarea: "Atualizar layout e textos",
      pasos: [{ agente: "codex", instruccion: "Ajustar layout" }, { agente: "gemini", instruccion: "Atualizar textos" }],
      verificacion: "Confira o resultado das duas entregas e os testes.",
    } });
    assert.equal(lanzamiento.status, 200, JSON.stringify(lanzamiento.cuerpo));
    assert.ok(lanzamiento.cuerpo.resultados.every(e => e.id), JSON.stringify(lanzamiento.cuerpo));
    const { grupo } = lanzamiento.cuerpo;
    async function esperarVista(condicion) {
      for (let i = 0; i < 160; i++) {
        const { cuerpo } = await llamar({ metodo: "GET", rota: rota + "?id=" + grupo });
        if (condicion(cuerpo.conversa)) return cuerpo.conversa;
        await dormir(50);
      }
      assert.fail("La conversación no llegó al estado esperado");
    }
    const pendiente = await esperarVista(c => c?.pasos.some(p => p.agente === "codex" && p.estado === "terminado"));
    assert.deepEqual(pendiente.dependencias.faltan.map(p => p.agente), ["gemini"]);
    assert.equal(pendiente.revision, undefined);
    assert.equal(muse.enviados.length, 0);
    fs.writeFileSync(liberar, "");
    const completa = await esperarVista(c => c?.revision?.parecer || c?.revision?.correccion_error || c?.dependencias.error);
    assert.equal(completa.revision?.pruebas, "aprobadas", JSON.stringify(completa.revision || completa.dependencias));
    assert.match(completa.revision.parecer, /duas entregas/);
    assert.equal(muse.enviados.length, 1);
    assert.match(muse.enviados[0], /Confira o resultado das duas entregas/);
    assert.match(muse.enviados[0], /Entrega de codex/);
    assert.match(muse.enviados[0], /gemini-fase.txt/);
    assert.equal(git(repo, "rev-parse", "HEAD"), base);
    assert.equal(fs.existsSync(path.join(repo, "gemini-fase.txt")), false);
  } finally { fs.writeFileSync(liberar, ""); process.env.PATH = antesPath; }
});
