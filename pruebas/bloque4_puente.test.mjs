// Pruebas del Bloco 4 (SEC-07/08/09/10/13/14/15): la puente impone las protecciones.
// HOME falso, zenity/mysql/wrangler falsos en ~/.local/bin, red solo 127.0.0.1.
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-bloque4-casa-"));
const casaAntes = process.env.HOME;
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
process.env.SECRETO_AYUDANTE_PRUEBA = "no-debe-salir";
process.env.SSH_AUTH_SOCK = "/tmp/agente-prueba.sock";
process.env.CLOUDFLARE_API_TOKEN = "token-cf-prueba";

const sha256 = t => crypto.createHash("sha256").update(String(t)).digest("hex");
const token = crypto.randomBytes(32).toString("base64url");
const proyectoDir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-bloque4-proyecto-"));
fs.writeFileSync(path.join(proyectoDir, "hola.txt"), "hola\n");
const configPath = path.join(casa, ".config", "codestudio", "puente.json");
function escribirConfig(c) { fs.mkdirSync(path.dirname(configPath), { recursive: true }); fs.writeFileSync(configPath, JSON.stringify(c, null, 1), { mode: 0o600 }); }
function comProyecto(id, puertos = []) {
  const c = JSON.parse(fs.readFileSync(configPath, "utf8"));
  c.proyectos = { ...(c.proyectos || {}), [id]: { nombre: "Proyecto Prueba", ruta: proyectoDir, puertosHttp: puertos } };
  escribirConfig(c);
}
escribirConfig({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {} });

const bin = path.join(casa, ".local", "bin");
fs.mkdirSync(bin, { recursive: true });
// zenity falso: aprueba solo si existe ~/zenity-ok
fs.writeFileSync(path.join(bin, "zenity"), '#!/bin/sh\ntest -f "$HOME/zenity-ok"\n', { mode: 0o755 });
// mysql falso: registra argumentos y nombres de variables (nunca valores) y responde una tabla mínima
fs.writeFileSync(path.join(bin, "mysql"), `#!/usr/bin/env node
const fs = require("node:fs"), path = require("node:path");
let entrada = ""; process.stdin.on("data", d => { entrada += d; });
process.stdin.on("end", () => {
  fs.appendFileSync(path.join(process.env.HOME, "mysql.jsonl"),
    JSON.stringify({ args: process.argv.slice(2), vars: Object.keys(process.env), tieneClave: "MYSQL_PWD" in process.env, sql: entrada.slice(0, 200) }) + "\\n");
  process.stdout.write("uno\\n1\\n");
});
`, { mode: 0o755 });
// wrangler falso para publicar
fs.writeFileSync(path.join(bin, "wrangler"), `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[1] === "deploy") console.log("https://mi-sitio.pages.dev");
else console.log("ok");
`, { mode: 0o755 });

let puente, lenguajes, disco, espacios, secretos, entorno, navegador, publicar;
before(async () => {
  puente = await import("../scripts/puente_pc.mjs");
  lenguajes = await import("../scripts/puente_lenguajes.mjs");
  disco = await import("../scripts/puente_disco.mjs");
  espacios = await import("../scripts/puente_espacios.mjs");
  secretos = await import("../scripts/secretos.mjs");
  entorno = await import("../scripts/entorno_agente.mjs");
  navegador = await import("../escritorio/navegador.mjs");
  publicar = await import("../scripts/publicar_web.mjs");
});
after(() => {
  if (casaAntes === undefined) delete process.env.HOME; else process.env.HOME = casaAntes;
  delete process.env.SECRETO_AYUDANTE_PRUEBA;
  for (const d of [casa, proyectoDir]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
});

function peticion({ metodo = "GET", rota = "/pc/hola", tk, corpo } = {}) {
  return { method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) },
    on: () => {}, async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(JSON.stringify(corpo)); } };
}
function respuesta() {
  return { status: null, corpo: "", writeHead(c) { this.status = c; }, write(d) { this.corpo += d; }, end(d) { if (d) this.corpo += d; } };
}
async function llamarPuente(opciones) {
  const res = respuesta();
  await puente.atenderPuente(peticion(opciones), res, {});
  let corpo = null; try { corpo = JSON.parse(res.corpo); } catch {}
  return { status: res.status, corpo, texto: res.corpo };
}

// ---- SEC-13: entorno mínimo por tipo ----
test("SEC-13: entornoProceso no hereda secretos del ayudante y conserva lo necesario", () => {
  for (const tipo of ["terminal", "pty", "lsp", "dap", "mysql", "demo", "pruebas", "build", "herramienta"]) {
    const e = entorno.entornoProceso(tipo);
    assert.equal(e.SECRETO_AYUDANTE_PRUEBA, undefined, tipo);
    assert.equal(e.CLOUDFLARE_API_TOKEN, undefined, tipo);
    assert.ok(e.PATH.includes("/usr/bin") && e.HOME === casa, tipo);
  }
  assert.equal(entorno.entornoProceso("terminal").SSH_AUTH_SOCK, "/tmp/agente-prueba.sock");
  assert.equal(entorno.entornoProceso("mysql").SSH_AUTH_SOCK, undefined);
  assert.equal(entorno.entornoProceso("wrangler").CLOUDFLARE_API_TOKEN, "token-cf-prueba");
  assert.equal(entorno.entornoProceso("mysql", { MYSQL_PWD: "x" }).MYSQL_PWD, "x");
});

// ---- SEC-10: scanner ----
test("SEC-10: patrones y nombres sensibles nuevos, sin falsos positivos de código normal", () => {
  const casos = [
    ["github_pat_" + "A".repeat(30), "github"], ["glpat-" + "A".repeat(24), "gitlab"],
    ["npm_" + "A".repeat(36), "npm"], ["eyJ" + "a".repeat(12) + "." + "b".repeat(12) + "." + "c".repeat(12), "jwt"],
    ["Authorization: Bearer " + "A1".repeat(16), "bearer"],
    ["https://usuario:clave123@ejemplo.com/x", "url_con_clave"],
    ["api_key=abc123def456ghi789", "contrasena"],
  ];
  for (const [linea, tipo] of casos) assert.equal(secretos.tipoSecreto(linea), tipo, linea.slice(0, 30));
  assert.equal(secretos.tipoSecreto("const token = hash(token);"), null);
  assert.equal(secretos.tipoSecreto("secret: process.env.SECRET"), null);
  for (const nombre of [".envrc", "clave.txt", "password.txt", "secreto.json", "contrasena.md", "sub/clave.txt"])
    assert.ok(secretos.esSensible(nombre), nombre);
  assert.ok(!secretos.esSensible("password-reset.js"));
});

test("SEC-10: archivo ilegible o binario enorme no sale como limpio", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-secretos-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(secretos.buscarSecretosEnArchivo(path.join(dir, "no-existe.bin"), "no-existe.bin"),
    [{ archivo: "no-existe.bin", linea: 1, tipo: "ilegible" }]);
  const grande = path.join(dir, "grande.bin");
  const fd = fs.openSync(grande, "w"); fs.writeSync(fd, Buffer.from([0, 1, 2])); fs.ftruncateSync(fd, secretos.LIMITE_BINARIO + 1); fs.closeSync(fd);
  assert.deepEqual(secretos.buscarSecretosEnArchivo(grande, "grande.bin"),
    [{ archivo: "grande.bin", linea: 1, tipo: "binario_grande" }]);
  const limpio = path.join(dir, "limpio.txt"); fs.writeFileSync(limpio, "hola\n");
  assert.deepEqual(secretos.buscarSecretosEnArchivo(limpio, "limpio.txt"), []);
});

// ---- SEC-14: búsqueda y árbol ----
test("SEC-14: la búsqueda excluye sensibles y tapa líneas con posible secreto", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-buscar-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, ".env"), "BUSCADO=valor-secreto\n");
  fs.writeFileSync(path.join(dir, "clave.txt"), "BUSCADO\n");
  fs.writeFileSync(path.join(dir, "codigo.js"), "const BUSCADO = 1;\nconst api_key = \"abc123def456\"; // BUSCADO\n");
  const r = espacios.buscarEnProyectos([{ id: "p", nombre: "P", ruta: dir }], "BUSCADO");
  assert.ok(!r.archivos.some(a => a.ruta === ".env" || a.ruta === "clave.txt"));
  assert.ok(!r.coincidencias.some(c => c.ruta === ".env" || c.ruta === "clave.txt"));
  assert.ok(r.coincidencias.some(c => c.texto.includes("const BUSCADO")));
  const tapada = r.coincidencias.find(c => c.linea === 2);
  assert.ok(tapada && !tapada.texto.includes("abc123def456"), JSON.stringify(r.coincidencias));
});

async function llamarDisco(rota, corpo, metodo = "POST") {
  const res = respuesta();
  const ok = await disco.atenderDisco({ req: peticion({ metodo, rota, corpo }), res, ruta: rota.split("?")[0],
    url: new URL(rota, "http://127.0.0.1"), responder: (codigo, cuerpo) => { res.status = codigo; res.corpo = JSON.stringify(cuerpo); },
    leerCuerpo: async () => corpo, carpetaDe: () => corpo.__raiz, cabeceras: {} });
  return { ok, status: res.status, corpo: JSON.parse(res.corpo || "null") };
}

test("SEC-14: el árbol no enseña enlaces que salen del proyecto y sí los de dentro", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-arbol-"));
  const fuera = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-fuera-"));
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(fuera, { recursive: true, force: true }); });
  fs.writeFileSync(path.join(dir, "dentro.txt"), "dentro\n");
  fs.writeFileSync(path.join(fuera, "fuera.txt"), "fuera\n");
  fs.symlinkSync(path.join(dir, "dentro.txt"), path.join(dir, "enlace-dentro.txt"));
  fs.symlinkSync(path.join(fuera, "fuera.txt"), path.join(dir, "enlace-fuera.txt"));
  const r = await llamarDisco("/pc/fs/arbol?proyecto=p", { __raiz: dir }, "GET");
  const rutas = r.corpo.archivos.map(a => a.ruta);
  assert.ok(rutas.includes("dentro.txt") && rutas.includes("enlace-dentro.txt"), rutas.join(","));
  assert.ok(!rutas.includes("enlace-fuera.txt"), rutas.join(","));
});

test("SEC-14: borrar no escribe info/exclude fuera del proyecto; en repo normal sí", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-git-"));
  const fuera = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-gitfuera-"));
  t.after(() => { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(fuera, { recursive: true, force: true }); });
  execFileSync("git", ["init", "-q"], { cwd: dir, env: entorno.entornoProceso("herramienta") });
  fs.writeFileSync(path.join(dir, "a.txt"), "a\n");
  await llamarDisco("/pc/fs/borrar", { __raiz: dir, ruta: "a.txt" });
  assert.match(fs.readFileSync(path.join(dir, ".git", "info", "exclude"), "utf8"), /\.codestudio\/lixeira\//);
  // exclude como enlace a un archivo de fuera: no se toca
  const objetivo = path.join(fuera, "exclude");
  fs.writeFileSync(objetivo, "intacto\n");
  fs.rmSync(path.join(dir, ".git", "info", "exclude"));
  fs.symlinkSync(objetivo, path.join(dir, ".git", "info", "exclude"));
  fs.writeFileSync(path.join(dir, "b.txt"), "b\n");
  await llamarDisco("/pc/fs/borrar", { __raiz: dir, ruta: "b.txt" });
  assert.equal(fs.readFileSync(objetivo, "utf8"), "intacto\n");
});

// ---- SEC-07: MySQL ----
test("SEC-07: solo lectura bloquea LOAD_FILE/OUTFILE y deja SELECT legítimo", () => {
  for (const sql of ["SELECT LOAD_FILE('/etc/passwd')", "SELECT * FROM t INTO OUTFILE '/tmp/x'",
                     "SELECT * FROM t INTO DUMPFILE '/tmp/x'", "SELECT /*x*/ LOAD_FILE('/etc/passwd')"])
    assert.throws(() => lenguajes.sqlSoloLectura(sql), /datos/, sql);
  assert.match(lenguajes.sqlSoloLectura("SELECT nombre FROM usuarios"), /READ ONLY/);
});

async function llamarLenguajes(rota, corpo) {
  const res = respuesta();
  await lenguajes.atenderLenguajes({ req: peticion({ metodo: "POST", rota, corpo }), res, ruta: rota,
    url: new URL(rota, "http://127.0.0.1"), responder: (codigo, cuerpo) => { res.status = codigo; res.corpo = JSON.stringify(cuerpo); },
    leerCuerpo: async () => corpo, carpetaDe: () => proyectoDir, cabeceras: {}, confiable: () => true });
  return { status: res.status, corpo: JSON.parse(res.corpo || "null") };
}

test("SEC-07: escritura y host remoto piden confirmado en la puente; remoto va con TLS y sin secretos del ayudante", async () => {
  const escritura = await llamarLenguajes("/pc/mysql/consulta",
    { host: "127.0.0.1", usuario: "root", clave: "x", base: "bd", sql: "DELETE FROM t", soloLectura: false });
  assert.equal(escritura.status, 428);
  assert.equal(escritura.corpo.error, "confirmar");
  const remoto = await llamarLenguajes("/pc/mysql/consulta",
    { host: "db.ejemplo.com", usuario: "root", clave: "x", base: "bd", sql: "SELECT 1", soloLectura: true });
  assert.equal(remoto.status, 428);
  assert.equal(remoto.corpo.local, false);
  const ok = await llamarLenguajes("/pc/mysql/consulta",
    { host: "db.ejemplo.com", usuario: "root", clave: "x", base: "bd", sql: "SELECT 1", soloLectura: true, confirmado: true });
  assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
  const llamadas = fs.readFileSync(path.join(casa, "mysql.jsonl"), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  const ultima = llamadas.at(-1);
  assert.ok(ultima.args.includes("--ssl-mode=REQUIRED"), ultima.args.join(" "));
  assert.ok(ultima.tieneClave && !ultima.vars.includes("SECRETO_AYUDANTE_PRUEBA"));
  // lectura local sin confirmar sigue como hoy
  const local = await llamarLenguajes("/pc/mysql/consulta",
    { host: "127.0.0.1", usuario: "root", clave: "x", base: "bd", sql: "SELECT 1", soloLectura: true });
  assert.equal(local.status, 200);
});

// ---- SEC-09 + SEC-13: bilhete, ids y terminal ----
test("SEC-09: bilhete ligado al recurso cuando el pedido lo trae", async () => {
  const { corpo } = await llamarPuente({ metodo: "POST", rota: "/pc/bilhete", tk: token, corpo: { canal: "/pc/salida", recurso: "abc123" } });
  assert.equal((await llamarPuente({ rota: `/pc/salida?bilhete=${corpo.bilhete}&id=otro` })).status, 401);
  const otro = await llamarPuente({ metodo: "POST", rota: "/pc/bilhete", tk: token, corpo: { canal: "/pc/salida", recurso: "abc123" } });
  // recurso correcto pero proceso inexistente: 404 prueba que el bilhete valía para ese recurso
  assert.equal((await llamarPuente({ rota: `/pc/salida?bilhete=${otro.corpo.bilhete}&id=abc123` })).status, 404);
});

test("SEC-09/13: id de proceso aleatorio y terminal sin secretos del ayudante", async () => {
  comProyecto("term");
  const inicio = await llamarPuente({ metodo: "POST", rota: "/pc/ejecutar", tk: token,
    corpo: { proyecto: "term", comando: 'echo "valor=${SECRETO_AYUDANTE_PRUEBA:-vacio}"' } });
  assert.equal(inicio.status, 200, JSON.stringify(inicio.corpo));
  assert.ok(typeof inicio.corpo.id === "string" && inicio.corpo.id.length >= 12 && !/^\d+$/.test(inicio.corpo.id), inicio.corpo.id);
  let texto = "";
  for (let i = 0; i < 50 && !texto.includes('"fin"'); i++) {
    texto = (await llamarPuente({ rota: `/pc/salida?id=${inicio.corpo.id}`, tk: token })).texto;
    if (!texto.includes('"fin"')) await new Promise(r => setTimeout(r, 100));
  }
  assert.match(texto, /valor=vacio/);
  assert.ok(!texto.includes("no-debe-salir"));
});

// ---- SEC-08: /pc/http y puertos ----
test("SEC-08: /pc/http no reenvía token de la puente ni Proxy-Authorization y limita la respuesta", async (t) => {
  let cabecerasVistas = null;
  const servidor = http.createServer((req, res) => {
    cabecerasVistas = req.headers;
    if (req.url === "/grande") { res.writeHead(200, { "Content-Type": "text/plain" }); res.end("x".repeat(6_000_000)); }
    else { res.writeHead(200, { "Content-Type": "text/plain" }); res.end("ola"); }
  });
  await new Promise(ok => servidor.listen(0, "127.0.0.1", ok));
  t.after(() => new Promise(ok => servidor.close(ok)));
  const puerto = servidor.address().port;
  comProyecto("http1", [puerto]);
  const r = await llamarPuente({ metodo: "POST", rota: "/pc/http", tk: token, corpo: { proyecto: "http1",
    url: `http://127.0.0.1:${puerto}/`, metodo: "GET",
    cabeceras: [["X-Codestudio-Token", "secreto"], ["Proxy-Authorization", "Basic x"], ["Authorization", "Bearer de-su-app"], ["Cookie", "a=b"]] } });
  assert.equal(r.status, 200);
  assert.equal(cabecerasVistas["x-codestudio-token"], undefined);
  assert.equal(cabecerasVistas["proxy-authorization"], undefined);
  assert.equal(cabecerasVistas.authorization, "Bearer de-su-app");
  assert.equal(cabecerasVistas.cookie, "a=b");
  const grande = await llamarPuente({ metodo: "POST", rota: "/pc/http", tk: token,
    corpo: { proyecto: "http1", url: `http://127.0.0.1:${puerto}/grande`, metodo: "GET" } });
  assert.equal(grande.corpo.truncado, true);
  assert.equal(grande.corpo.tamano, 5_000_000);
});

test("SEC-08: autorizar puerto nuevo exige confirmación nativa; quitar no", async () => {
  comProyecto("puertos", [8000]);
  try { fs.rmSync(path.join(casa, "zenity-ok")); } catch {}
  const negado = await llamarPuente({ metodo: "POST", rota: "/pc/http/portas", tk: token,
    corpo: { proyecto: "puertos", puerto: 8001, accion: "permitir" } });
  assert.equal(negado.status, 403);
  fs.writeFileSync(path.join(casa, "zenity-ok"), "si\n");
  const ok = await llamarPuente({ metodo: "POST", rota: "/pc/http/portas", tk: token,
    corpo: { proyecto: "puertos", puerto: 8001, accion: "permitir" } });
  assert.deepEqual(ok.corpo.portas, [8000, 8001]);
  try { fs.rmSync(path.join(casa, "zenity-ok")); } catch {}
  const quitar = await llamarPuente({ metodo: "POST", rota: "/pc/http/portas", tk: token,
    corpo: { proyecto: "puertos", puerto: 8001, accion: "remover" } });
  assert.deepEqual(quitar.corpo.portas, [8000]);
});

// ---- SEC-15: navegador interno ----
test("SEC-15: localhost bloqueado por defecto; autorizado o pedido por la persona pasa", () => {
  const permitida = navegador.crearUrlPermitida(() => ["http://127.0.0.1:8790"], () => ["http://127.0.0.1:5000"]);
  assert.equal(permitida("https://ejemplo.com/"), true);
  assert.equal(permitida("http://127.0.0.1:11434/api/tags"), false);
  assert.equal(permitida("http://localhost:3000/"), false);
  assert.equal(permitida("http://[::1]:3000/"), false);
  assert.equal(permitida("http://127.0.0.1:5000/"), true);
  assert.equal(permitida("http://127.0.0.1:8790/"), false);
  assert.equal(navegador.peticionPermitida({ url: "ws://127.0.0.1:11434/ws", resourceType: "webSocket", referrer: "https://ejemplo.com/" }, permitida), false);
  assert.equal(navegador.peticionPermitida({ url: "ws://127.0.0.1:5000/ws", resourceType: "webSocket", referrer: "http://127.0.0.1:5000/" }, permitida), true);
  assert.equal(navegador.peticionPermitida({ url: "https://ejemplo.com/app.js", resourceType: "script" }, permitida), true);
});

test("SEC-15: escribir la dirección local en la barra la autoriza en la sesión", () => {
  const permitida = navegador.crearUrlPermitida(() => ["http://127.0.0.1:8790"]);
  let manejador = null;
  const contenido = { on: () => {}, isDestroyed: () => false, send: () => {} };
  navegador.conectarNavegador({
    ipcMain: { handle: (n, f) => { manejador = f; }, removeHandler: () => {} },
    contenido,
    sesion: { setPermissionRequestHandler: () => {}, setPermissionCheckHandler: () => {}, webRequest: { onBeforeRequest: () => {} }, on: () => {} },
    esDelSitio: () => true, urlPermitida: permitida,
    almacen: { favoritos: () => [], historial: () => [], visitar: () => {}, titular: () => {} },
    descargas: casa,
  });
  const evento = { sender: contenido, senderFrame: { url: "http://127.0.0.1:8790/" } };
  assert.equal(manejador(evento, "permitida", "http://localhost:5000/"), false);
  assert.equal(manejador(evento, "direccion", "localhost:5000"), "http://localhost:5000/");
  assert.equal(manejador(evento, "permitida", "http://localhost:5000/"), true);
  assert.equal(manejador(evento, "permitida", "http://localhost:6000/"), false);
});

// ---- SEC-10: publicar rebarre y solo ignora lo exacto ----
test("SEC-10: secreto nuevo después de verificar vuelve a bloquear publicar", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-b4-publicar-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, "index.html"), "<h1>ola</h1>\n");
  fs.writeFileSync(path.join(dir, "config.js"), "const token = \"segredo-secreto-123\";\n");
  const llamar = async (rota, corpo) => {
    const res = respuesta();
    await publicar.atenderPublicar({ req: peticion({ metodo: "POST", rota, corpo }), ruta: rota,
      responder: (codigo, cuerpo) => { res.status = codigo; res.corpo = JSON.stringify(cuerpo); },
      leerCuerpo: async () => corpo, carpetaDe: () => dir,
      correrPytest: async () => ({ codigo: 0, resultados: [], salida: "" }), confiable: () => true });
    return { status: res.status, corpo: JSON.parse(res.corpo || "null") };
  };
  const verificado = await llamar("/pc/publicar/verificar", { proyecto: "b4-sitio" });
  assert.equal(verificado.corpo.secretos.length, 1);
  fs.appendFileSync(path.join(dir, "config.js"), "const api_key = \"outro-segredo-456\";\n");
  const bloqueado = await llamar("/pc/publicar", { proyecto: "b4-sitio", nombre: "b4-sitio", sinConstruir: true, ignorarSegredos: true });
  assert.equal(bloqueado.status, 422);
  assert.equal(bloqueado.corpo.achados.length, 2);
  // confirmados exactamente los dos enseñados, publica
  const ok = await llamar("/pc/publicar", { proyecto: "b4-sitio", nombre: "b4-sitio", sinConstruir: true, ignorarSegredos: true });
  assert.equal(ok.status, 200, JSON.stringify(ok.corpo));
});
