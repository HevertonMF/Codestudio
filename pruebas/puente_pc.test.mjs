// Pruebas de scripts/puente_pc.mjs (atenderPuente): Host estrito,
// token, bilhete SSE (30 s, uso único, ligado ao canal) e allowlist
// de portas do /pc/http.
// HOME falso (o módulo lê a configuração de ~/.config/codestudio/
// puente.json no import, por isso o import é dinâmico, depois de
// trocar o HOME). Nunca zenity/Electron: as rotas testadas não
// chamam o PC gráfico. Rede só para 127.0.0.1.
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const tokenValido = () => crypto.randomBytes(32).toString("base64url");

let puente;
let casa;
let casaAntes;
let configPath;
let token;
let projetoDir;

function lerConfig() { return JSON.parse(fs.readFileSync(configPath, "utf8")); }
function escreverConfig(c) { fs.mkdirSync(path.dirname(configPath), { recursive: true }); fs.writeFileSync(configPath, JSON.stringify(c, null, 1), { mode: 0o600 }); }
function comToken(novoToken) {
  const c = lerConfig();
  c.tokens = [...(c.tokens || []), { h: sha256(novoToken), creado: Date.now() }];
  escreverConfig(c);
  return novoToken;
}
function comProjeto(id, portas = []) {
  const c = lerConfig();
  c.proyectos = { ...(c.proyectos || {}), [id]: { nombre: "Projeto Teste", ruta: projetoDir, puertosHttp: portas } };
  escreverConfig(c);
}

// Petición falsa para atenderPuente (req/res mínimos de node:http).
function peticion({ metodo = "GET", rota = "/pc/hola", host = "127.0.0.1:8790", token: tk, corpo } = {}) {
  return {
    method: metodo,
    url: rota,
    headers: { host, ...(tk ? { "x-codestudio-token": tk } : {}) },
    on: () => {},
    async *[Symbol.asyncIterator]() {
      if (corpo !== undefined) yield Buffer.from(JSON.stringify(corpo));
    },
  };
}
function resposta() {
  const res = {
    status: null, cabeceras: {}, corpo: "",
    writeHead(codigo, cab) { this.status = codigo; this.cabeceras = cab; },
    write(d) { this.corpo += d; },
    end(d) { if (d) this.corpo += d; },
    // como http.ServerResponse: la ruta de salida en vivo usa estos métodos
    once() { return this; },
    flushHeaders() {},
    destroyed: false,
  };
  return res;
}
async function chamar(opcoes) {
  const req = peticion(opcoes);
  const res = resposta();
  await puente.atenderPuente(req, res, {});
  let corpo = null;
  try { corpo = JSON.parse(res.corpo); } catch {}
  return { status: res.status, corpo, texto: res.corpo, cabeceras: res.cabeceras };
}

before(async () => {
  casaAntes = process.env.HOME;
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-puente-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  configPath = path.join(casa, ".config", "codestudio", "puente.json");
  projetoDir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-puente-projeto-"));
  fs.writeFileSync(path.join(projetoDir, "hola.txt"), "hola\n");
  token = tokenValido();
  escreverConfig({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {} });
  // Bloco 4 (SEC-08): autorizar porta nova pede confirmação nativa; zenity falso que aprova
  const bin = path.join(casa, ".local", "bin");
  fs.mkdirSync(bin, { recursive: true });
  fs.writeFileSync(path.join(bin, "zenity"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  puente = await import("../scripts/puente_pc.mjs");
});

after(() => {
  if (casaAntes === undefined) delete process.env.HOME; else process.env.HOME = casaAntes;
  try { fs.rmSync(casa, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(projetoDir, { recursive: true, force: true }); } catch {}
});

test("Host estrito: só 127.0.0.1:8790 e localhost:8790 entram", async () => {
  assert.equal((await chamar({ host: "evil.com:8790" })).corpo.error, "host");
  assert.equal((await chamar({ host: "evil.com:8790" })).status, 403);
  assert.equal((await chamar({ host: "127.0.0.1:9999" })).status, 403);
  assert.equal((await chamar({ host: "127.0.0.1" })).status, 403);
  assert.equal((await chamar({ host: "" })).status, 403);
  assert.equal((await chamar({ host: "localhost:8790" })).status, 200);
});

test("/pc/hola responde sem token; rotas protegidas sem token dão 401", async () => {
  const hola = await chamar({ rota: "/pc/hola" });
  assert.equal(hola.status, 200);
  assert.deepEqual(hola.corpo, { ok: true, version: 1 });
  assert.equal((await chamar({ rota: "/pc/proyectos" })).status, 401);
  assert.equal((await chamar({ rota: "/pc/proyectos" })).corpo.error, "token");
  assert.equal((await chamar({ metodo: "POST", rota: "/pc/http", corpo: { url: "http://127.0.0.1:8000/" } })).status, 401);
  assert.equal((await chamar({ rota: "/pc/proyecto/roteiro-auto?proyecto=x&ia=0" })).status, 401);
});

test("token curto ou desconhecido dá 401; token válido entra", async () => {
  assert.equal((await chamar({ rota: "/pc/proyectos", token: "curto" })).status, 401);
  assert.equal((await chamar({ rota: "/pc/proyectos", token: tokenValido() })).status, 401);
  const ok = await chamar({ rota: "/pc/proyectos", token });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.corpo.proyectos, []);
});

test("token expirado (31 dias) dá 401 e é podado da configuração", async () => {
  const velho = tokenValido();
  const c = lerConfig();
  c.tokens = [...c.tokens, { h: sha256(velho), creado: Date.now() - 31 * 24 * 3600_000 }];
  escreverConfig(c);
  assert.equal((await chamar({ rota: "/pc/proyectos", token: velho })).status, 401);
  assert.ok(!lerConfig().tokens.some((x) => x.h === sha256(velho)));
  assert.equal((await chamar({ rota: "/pc/proyectos", token })).status, 200);
});

test("CANALES_SSE e novoToken: canais conhecidos e formato do token", () => {
  for (const canal of ["/pc/salida", "/pc/pty/salida", "/pc/fs/vigilar", "/pc/lsp/salida", "/pc/dap/salida", "/pc/claude/salida", "/pc/video/trabajo"]) {
    assert.ok(puente.CANALES_SSE.has(canal), canal);
  }
  assert.ok(!puente.CANALES_SSE.has("/pc/http"));
  const t = puente.nuevoToken("abc");
  assert.equal(t.h, "abc");
  assert.ok(typeof t.creado === "number" && Date.now() - t.creado < 5000);
});

test("/pc/bilhete: cria bilhete de 30 s; canal inválido dá 400", async () => {
  const r = await chamar({ metodo: "POST", rota: "/pc/bilhete", token, corpo: { canal: "/pc/salida" } });
  assert.equal(r.status, 200);
  assert.ok(typeof r.corpo.bilhete === "string" && r.corpo.bilhete.length >= 32);
  assert.ok(r.corpo.vence > Date.now() + 25000 && r.corpo.vence <= Date.now() + 30000);
  const mau = await chamar({ metodo: "POST", rota: "/pc/bilhete", token, corpo: { canal: "/pc/http" } });
  assert.equal(mau.status, 400);
  assert.equal(mau.corpo.error, "datos");
  const sem = await chamar({ metodo: "POST", rota: "/pc/bilhete", token, corpo: {} });
  assert.equal(sem.status, 400);
});

test("bilhete SSE: vale uma vez, só para o canal, e sem bilhete dá 401", async () => {
  assert.equal((await chamar({ rota: "/pc/salida?bilhete=inventado&id=x" })).status, 401);
  const { corpo } = await chamar({ metodo: "POST", rota: "/pc/bilhete", token, corpo: { canal: "/pc/salida" } });
  // Bilhete certo, processo inexistente: 404 (não 401) prova que o bilhete foi aceite.
  assert.equal((await chamar({ rota: `/pc/salida?bilhete=${corpo.bilhete}&id=inexistente` })).status, 404);
  // Segundo uso do mesmo bilhete: já não vale.
  assert.equal((await chamar({ rota: `/pc/salida?bilhete=${corpo.bilhete}&id=inexistente` })).status, 401);
  // Bilhete de um canal não vale noutro.
  const outro = await chamar({ metodo: "POST", rota: "/pc/bilhete", token, corpo: { canal: "/pc/salida" } });
  assert.equal((await chamar({ rota: `/pc/pty/salida?bilhete=${outro.corpo.bilhete}&id=inexistente` })).status, 401);
  // Com token no cabeçalho, o canal SSE não precisa de bilhete.
  assert.equal((await chamar({ rota: "/pc/salida?id=inexistente", token })).status, 404);
});

test("La salida nativa espera stdin y acepta respuestas preparadas y en vivo", { skip: process.platform !== "linux" }, async () => {
  comProjeto("entrada");
  const post = (rota, corpo) => chamar({ metodo: "POST", rota, token, corpo });
  const inicio = await post("/pc/ejecutar", {
    proyecto: "entrada", interactivo: true, entrada: "preparada",
    comando: 'IFS= read -r primera && IFS= read -r segunda && IFS= read -r tercera && echo "$primera/$segunda/$tercera"'
  });
  assert.equal(inicio.status, 200);
  const { id } = inicio.corpo;
  const eventos = [];
  const req = peticion({ rota: "/pc/salida?id=" + id, token });
  const res = resposta();
  const escribir = res.write;
  res.write = function (texto) {
    escribir.call(this, texto);
    eventos.push(JSON.parse(texto.slice(6)));
  };
  const esperar = async condicion => {
    const limite = Date.now() + 5000;
    while (!condicion()) {
      assert.ok(Date.now() < limite, JSON.stringify(eventos));
      await new Promise(resolve => setTimeout(resolve, 25));
    }
  };
  const solicitudes = () => eventos.filter(evento => evento.t === "entrada").length;
  try {
    await puente.atenderPuente(req, res, {});
    assert.equal(res.status, 200);
    await esperar(() => solicitudes() === 1);
    assert.equal((await post("/pc/entrada", { id, texto: "en vivo" })).status, 200);
    await esperar(() => solicitudes() === 2);
    assert.equal((await post("/pc/entrada", { id, texto: "" })).status, 200);
    await esperar(() => eventos.some(evento => evento.t === "fin"));
    assert.deepEqual(eventos.at(-1), { t: "fin", codigo: 0 });
    assert.equal(eventos.filter(evento => evento.t === "out").map(evento => evento.d).join(""), "preparada/en vivo/\n");
  } finally {
    await post("/pc/detener", { id });
  }
});

test("/pc/http/portas: listar, permitir, remover e validar", async () => {
  comProjeto("proj1", [8000]);
  const lista = await chamar({ rota: "/pc/http/portas?proyecto=proj1", token });
  assert.equal(lista.status, 200);
  assert.deepEqual(lista.corpo.portas, [8000]);
  assert.ok(Array.isArray(lista.corpo.automaticas));
  const permitir = await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 8001, accion: "permitir" } });
  assert.deepEqual(permitir.corpo.portas, [8000, 8001]);
  const remover = await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 8000, accion: "remover" } });
  assert.deepEqual(remover.corpo.portas, [8001]);
  assert.equal((await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 8790, accion: "permitir" } })).status, 400);
  assert.equal((await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 0, accion: "permitir" } })).status, 400);
  assert.equal((await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 70000, accion: "permitir" } })).status, 400);
  assert.equal((await chamar({ metodo: "POST", rota: "/pc/http/portas", token, corpo: { proyecto: "proj1", puerto: 8002, accion: "banir" } })).status, 400);
  assert.equal((await chamar({ rota: "/pc/http/portas?proyecto=inexistente", token })).status, 404);
});

test("/pc/http: porta não permitida dá 403; porta 8790 dá 403", async () => {
  comProjeto("proj1", [8001]);
  const r = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://127.0.0.1:9999/", metodo: "GET" } });
  assert.equal(r.status, 403);
  assert.equal(r.corpo.error, "puerto_no_permitido");
  assert.equal(r.corpo.puerto, 9999);
  const proprio = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://127.0.0.1:8790/", metodo: "GET" } });
  assert.equal(proprio.status, 403);
});

test("/pc/http: host externo, userinfo e método inválido dão 400", async () => {
  comProjeto("proj1", [8001]);
  // Porta permitida mas host externo: passa na allowlist e cai na validação do peticionLocal.
  const externo = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://example.com:8001/", metodo: "GET" } });
  assert.equal(externo.status, 400);
  const userinfo = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://user:pass@127.0.0.1:8001/", metodo: "GET" } });
  assert.equal(userinfo.status, 400);
  assert.equal(userinfo.corpo.detalle, "userinfo");
  const metodo = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://127.0.0.1:8001/", metodo: "TRACE" } });
  assert.equal(metodo.status, 400);
  const invalida = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "nao-e-url", metodo: "GET" } });
  assert.equal(invalida.status, 400);
});

test("/pc/http: porta permitida sem servidor dá erro sem lançar; com servidor responde", async (t) => {
  comProjeto("proj1", [8001]);
  const sem = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: "http://127.0.0.1:8001/", metodo: "GET" } });
  assert.equal(sem.status, 200);
  assert.equal(sem.corpo.error, true);
  assert.match(sem.corpo.mensaje, /Nada respondendo/);

  let hostVisto = "";
  const servidor = http.createServer((req, res) => { hostVisto = req.headers.host || ""; res.writeHead(200, { "Content-Type": "text/plain" }); res.end("ola do servidor"); });
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise((ok) => servidor.close(ok)));
  const porta = servidor.address().port;
  comProjeto("proj1", [porta]);
  const com = await chamar({ metodo: "POST", rota: "/pc/http", token, corpo: { proyecto: "proj1", url: `http://127.0.0.1:${porta}/hola`, metodo: "GET", cabeceras: [["Host", "evil.com"], ["X-Teste", "1"]] } });
  assert.equal(com.status, 200);
  assert.equal(com.corpo.estado, 200);
  assert.equal(com.corpo.texto, "ola do servidor");
  // O Host que o cliente mandou é ignorado: sai sempre da URL.
  assert.notEqual(hostVisto, "evil.com");
  assert.match(hostVisto, /^127\.0\.0\.1:/);
});

test("/pc/desconectar: tira só esse token; os outros continuam", async () => {
  const outroToken = comToken(tokenValido());
  assert.equal((await chamar({ rota: "/pc/proyectos", token: outroToken })).status, 200);
  const r = await chamar({ metodo: "POST", rota: "/pc/desconectar", token: outroToken, corpo: { todos: false } });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ok, true);
  assert.equal(r.corpo.quedan, 1);
  assert.equal((await chamar({ rota: "/pc/proyectos", token: outroToken })).status, 401);
  assert.equal((await chamar({ rota: "/pc/proyectos", token })).status, 200);
});

// ---- /pc/ia (R7-6): el pedido va por stdin, nunca como argumento ----
// codex y gemini falsos en ~/.local/bin del HOME falso (va primero en el PATH de la puente):
// guardan el tamaño de stdin y el argumento más largo, y responden.
function instalarIasFalsas() {
  const bin = path.join(casa, ".local", "bin");
  fs.mkdirSync(bin, { recursive: true });
  const registro = path.join(casa, "ias.jsonl");
  const comun = `const fs = require("node:fs"); let e = ""; process.stdin.setEncoding("utf8");
process.stdin.on("data", d => { e += d; });
process.stdin.on("end", () => {
  const args = process.argv.slice(2);
  fs.appendFileSync(${JSON.stringify(registro)}, JSON.stringify({ exe: require("node:path").basename(process.argv[1]), stdin: e.length, finStdin: e.slice(-20), maxArg: Math.max(0, ...args.map(a => a.length)), args: args.map(a => a.slice(0, 40)) }) + "\\n");
  responder(args);
});`;
  fs.writeFileSync(path.join(bin, "codex"), `#!/usr/bin/env node\n${comun}\nfunction responder(args) { fs.writeFileSync(args[args.indexOf("-o") + 1], "nuevo de codex"); }\n`, { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "gemini"), `#!/usr/bin/env node\n${comun}\nfunction responder() { process.stdout.write("nuevo de gemini"); }\n`, { mode: 0o755 });
  return () => fs.readFileSync(registro, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
}

test("/pc/ia: 900 KB de código (más de lo que cabe en un argumento) llegan a codex y gemini por stdin, sin argumentos gigantes", async () => {
  const llamadas = instalarIasFalsas();
  const codigo = "x".repeat(900_000) + "FIN_DEL_CODIGO";
  for (const agente of ["gpt", "gemini"]) {
    const r = await chamar({ metodo: "POST", rota: "/pc/ia", token, corpo: { agente, archivo: "a.js", instruccion: "mejorar", codigo } });
    assert.equal(r.status, 200, JSON.stringify(r.corpo));
    assert.equal(r.corpo.codigo, agente === "gpt" ? "nuevo de codex" : "nuevo de gemini");
  }
  const [codex, gemini] = llamadas();
  for (const l of [codex, gemini]) {
    assert.ok(l.stdin > 900_000, `${l.exe}: el pedido debe ir por stdin`);
    assert.ok(l.finStdin.endsWith("FIN_DEL_CODIGO"), `${l.exe}: el código llega entero`);
    assert.ok(l.maxArg < 1000, `${l.exe}: ningún argumento con el código (${l.maxArg})`);
  }
  assert.equal(codex.args.at(-1), "-");
});

test("/pc/ia: código por encima del límite da 413 «grande» con detalle, sin llamar a la IA", async () => {
  const r = await chamar({ metodo: "POST", rota: "/pc/ia", token, corpo: { agente: "gpt", archivo: "a.js", codigo: "x".repeat(puente.MAX_CODIGO_IA + 1) } });
  assert.equal(r.status, 413);
  assert.equal(r.corpo.error, "grande");
  assert.match(r.corpo.detalle, /máximo/);
});
