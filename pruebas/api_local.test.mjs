// /api/* del programa de Linux sin internet (scripts/api_local.mjs): el worker.js del sitio corre en el PC con D1 sobre
// node:sqlite, el usuario local automático, la IA del PC (Claude falso y Ollama falso) y limitadores en memoria.
// Se prueba de punta a punta: telas del programa (escritorio/telas_locales.mjs) → ayudante (un servidor con atenderNode,
// como la ruta /api/ de ayudante_openscreen.mjs) → worker.js. HOME temporal; todo en 127.0.0.1.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-api-local-"));
process.env.HOME = casa;

// Ninguna requisición externa: todo fetch de este proceso pasa por aquí (también el que el worker hace a Groq,
// que api_local responde antes de llegar aquí). Solo se acepta 127.0.0.1.
const vistos = [];
const fetchReal = globalThis.fetch;
globalThis.fetch = (entrada, init) => {
  const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada?.url;
  vistos.push(String(url));
  if (new URL(url).hostname !== "127.0.0.1") return Promise.reject(new Error("pedido externo: " + url));
  return fetchReal(entrada, init);
};

// Claude falso (CODESTUDIO_CLAUDE): responde por stream-json y anota lo recibido; sale solo tras 2 s sin pedidos
const binarios = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-claude-falso-"));
const ANOTADO = path.join(binarios, "pedidos.log");
const CLAUDE = path.join(binarios, "claude");
fs.writeFileSync(CLAUDE, `#!/usr/bin/env node
const fs = require("node:fs");
let buf = "";
let reloj = setTimeout(() => process.exit(0), 2000);
process.stdin.setEncoding("utf8");
process.stdin.on("data", d => {
  buf += d; let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const linea = buf.slice(0, i); buf = buf.slice(i + 1);
    let m; try { m = JSON.parse(linea); } catch { continue; }
    if (m.type !== "user") continue;
    clearTimeout(reloj); reloj = setTimeout(() => process.exit(0), 2000);
    const texto = m.message.content;
    const modelo = process.argv[process.argv.indexOf("--model") + 1];
    fs.appendFileSync(${JSON.stringify(ANOTADO)}, JSON.stringify({ modelo, texto }) + "\\n");
    const json = texto.includes("SOMENTE com um objeto JSON");
    const result = json ? JSON.stringify({ pt: { resumen: "hecho por claude" }, es: { resumen: "hecho por claude" }, etiquetas: ["claude"] }) : "Pergunta do Claude local";
    process.stdout.write(JSON.stringify({ type: "result", subtype: "success", is_error: false, result }) + "\\n");
  }
});
`, { mode: 0o755 });
process.env.CODESTUDIO_CLAUDE = CLAUDE;

// Ollama falso en otra puerta de 127.0.0.1 (crm_ia solo deja cambiar la puerta en las pruebas)
const pedidosOllama = [];
const ollama = http.createServer((req, res) => {
  let c = ""; req.on("data", d => (c += d));
  req.on("end", () => {
    pedidosOllama.push({ ruta: req.url, cuerpo: c ? JSON.parse(c) : null });
    res.writeHead(200, { "Content-Type": "application/json" });
    if (req.url === "/api/tags") return res.end(JSON.stringify({ models: [{ name: "qwen2.5:7b" }] }));
    if (req.url === "/api/show") return res.end(JSON.stringify({ details: { family: "qwen2" } }));
    if (req.url === "/api/chat") return res.end(JSON.stringify({ message: { role: "assistant", content: "Pergunta do Ollama local" } }));
    res.end("{}");
  });
});
await new Promise(ok => ollama.listen(0, "127.0.0.1", ok));
const { _puertoIa } = await import("../scripts/crm_ia.mjs");
_puertoIa(ollama.address().port);

const { crearApiLocal, aplicarMigraciones, crearD1, crearLimitador, carpetaSitio, EMAIL_LOCAL, ARCHIVO_DB, GROQ_URL } = await import("../scripts/api_local.mjs");
const { servirTelas } = await import("../escritorio/telas_locales.mjs");
const { DatabaseSync } = await import("node:sqlite");

const callado = () => {};
const carpetaWeb = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-telas-api-"));
  fs.writeFileSync(path.join(d, "index.html"), "<!doctype html><title>telas</title>");
  return d;
};

// telas (servidor del programa) → «ayudante» (servidor con atenderNode, mismas comprobaciones de origen y clave) → worker
async function montar({ ia } = {}) {
  const db = path.join(fs.mkdtempSync(path.join(casa, "db-")), "offline.db");
  const api = await crearApiLocal({ archivoDb: db, registrar: callado, ...(ia ? { ia } : {}) });
  let origenTelas = null, claveTelas = null;
  const recibidos = [];
  const ayudante = http.createServer((req, res) => {
    recibidos.push({ url: req.url, origen: req.headers.origin, clave: req.headers["x-codestudio-telas"] });
    if (req.headers.origin !== origenTelas || req.headers["x-codestudio-telas"] !== claveTelas) {
      res.writeHead(403); return res.end('{"error":"origen"}');
    }
    api.atenderNode(req, res, origenTelas);
  });
  await new Promise(ok => ayudante.listen(0, "127.0.0.1", ok));
  const telas = await servirTelas(carpetaWeb(), { api: `http://127.0.0.1:${ayudante.address().port}`, puerto: 0, registrar: callado });
  origenTelas = telas.origen; claveTelas = telas.clave;
  // un «navegador» con su tarro de cookies
  const tarro = new Map();
  const pedir = async (metodo, ruta, cuerpo, { cabeceras = {} } = {}) => {
    const cab = { Origin: telas.origen, ...cabeceras };
    if (tarro.size) cab.Cookie = [...tarro].map(([k, v]) => `${k}=${v}`).join("; ");
    if (cuerpo !== undefined && !(cuerpo instanceof Uint8Array)) cab["Content-Type"] = "application/json";
    const r = await fetch(telas.origen + ruta, { method: metodo, headers: cab,
      body: cuerpo === undefined ? undefined : cuerpo instanceof Uint8Array ? cuerpo : JSON.stringify(cuerpo) });
    const setCookie = r.headers.getSetCookie();
    for (const c of setCookie) { const [par] = c.split(";"); const i = par.indexOf("="); const v = par.slice(i + 1); if (v) tarro.set(par.slice(0, i), v); else tarro.delete(par.slice(0, i)); }
    const tipo = r.headers.get("content-type") || "";
    return { estado: r.status, setCookie, cuerpo: tipo.includes("json") ? await r.json() : Buffer.from(await r.arrayBuffer()) };
  };
  const cerrar = async () => { await telas.cerrar(); await new Promise(ok => { ayudante.closeAllConnections?.(); ayudante.close(ok); }); api.cerrar(); };
  return { api, db, pedir, tarro, telas, recibidos, cerrar };
}

after(async () => {
  await new Promise(ok => ollama.close(ok));
  globalThis.fetch = fetchReal;
  // sin red: ningún pedido salió de 127.0.0.1 en todo el archivo
  assert.deepEqual(vistos.filter(u => new URL(u).hostname !== "127.0.0.1"), []);
  fs.rmSync(casa, { recursive: true, force: true });
  fs.rmSync(binarios, { recursive: true, force: true });
});

test("base local: ~/.local/share/codestudio/offline.db; migraciones en orden, una sola vez; usuario local una sola vez", async () => {
  assert.equal(ARCHIVO_DB, path.join(casa, ".local", "share", "codestudio", "offline.db"));
  const sitio = carpetaSitio();
  assert.equal(sitio.worker, path.join(raiz, "worker.js"));
  const archivos = fs.readdirSync(path.join(raiz, "migrations")).filter(n => n.endsWith(".sql")).sort();
  const a = await crearApiLocal({ registrar: callado });   // la ruta por defecto, dentro del HOME temporal
  a.cerrar();
  assert.equal(fs.statSync(ARCHIVO_DB).mode & 0o777, 0o600);
  const db = new DatabaseSync(ARCHIVO_DB);
  assert.deepEqual(db.prepare("SELECT name FROM d1_migrations ORDER BY id").all().map(f => f.name), archivos);
  const b = await crearApiLocal({ registrar: callado });   // segunda vez: nada nuevo
  b.cerrar();
  assert.equal(db.prepare("SELECT count(*) AS n FROM d1_migrations").get().n, archivos.length);
  const usuarios = db.prepare("SELECT id, email, nombre FROM usuarios").all();
  assert.equal(usuarios.length, 1);
  assert.equal(usuarios[0].email, EMAIL_LOCAL);
  assert.equal(usuarios[0].nombre, "local");
  // las columnas finales (0003 cambia los nombres al español; 0005 a 0007 añaden)
  const columnas = db.prepare("SELECT name FROM pragma_table_info('ejercicios')").all().map(f => f.name);
  for (const c of ["lenguajes", "etiquetas", "resumen", "datos", "favorito"]) assert.ok(columnas.includes(c), c);
  db.close();
  // una migración nueva entra en la siguiente apertura
  const otra = new DatabaseSync(":memory:");
  const dir = fs.mkdtempSync(path.join(casa, "mig-"));
  fs.writeFileSync(path.join(dir, "0001_a.sql"), "CREATE TABLE a (x INTEGER);");
  assert.deepEqual(aplicarMigraciones(otra, dir), ["0001_a.sql"]);
  fs.writeFileSync(path.join(dir, "0002_b.sql"), "INSERT INTO a VALUES (1);");
  fs.writeFileSync(path.join(dir, "0003_c.sql"), "INSERT INTO a VALUES (2); ESTO NO ES SQL;");
  assert.throws(() => aplicarMigraciones(otra, dir), /0003_c\.sql/);
  assert.deepEqual(otra.prepare("SELECT x FROM a").all().map(f => f.x), [1], "la migración rota no deja nada a medias");
  otra.close();
});

test("D1 sobre node:sqlite: first/all/run/batch/RETURNING, booleanos y ArrayBuffer", async () => {
  const sql = new DatabaseSync(":memory:");
  const d1 = crearD1(sql);
  await d1.exec("CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, n INTEGER, b BLOB); CREATE TABLE c (dia TEXT PRIMARY KEY, k INTEGER)");
  const r = await d1.prepare("INSERT INTO t (n, b) VALUES (?, ?)").bind(true, new Uint8Array([1, 2, 3]).buffer).run();
  assert.equal(r.meta.last_row_id, 1); assert.equal(r.meta.changes, 1);
  const f = await d1.prepare("SELECT n, b FROM t WHERE id = ?").bind(1).first();
  assert.equal(f.n, 1); assert.deepEqual([...new Uint8Array(f.b)], [1, 2, 3]);
  assert.equal(Object.getPrototypeOf(f), Object.prototype);
  assert.equal(await d1.prepare("SELECT n FROM t WHERE id = ?").bind(1).first("n"), 1);
  assert.equal(await d1.prepare("SELECT n FROM t WHERE id = ?").bind(9).first(), null);
  assert.deepEqual((await d1.prepare("SELECT id FROM t").bind().all()).results, [{ id: 1 }]);
  const up = "INSERT INTO c (dia, k) VALUES (?, 1) ON CONFLICT(dia) DO UPDATE SET k = k + 1 RETURNING k";
  await d1.prepare(up).bind("x").first();
  assert.equal((await d1.prepare(up).bind("x").first()).k, 2);
  await assert.rejects(d1.batch([d1.prepare("INSERT INTO t (n) VALUES (?)").bind(5), d1.prepare("INSERT INTO nada VALUES (1)").bind()]));
  assert.equal(sql.prepare("SELECT count(*) AS n FROM t").get().n, 1, "batch: todo o nada");
  sql.close();
});

test("limitadores en memoria: ventana por clave", async () => {
  let t = 0;
  const l = crearLimitador(2, 60_000, () => t);
  assert.deepEqual(await Promise.all([1, 2, 3].map(() => l.limit({ key: "a" }))).then(x => x.map(r => r.success)), [true, true, false]);
  assert.equal((await l.limit({ key: "b" })).success, true);
  t = 60_000;
  assert.equal((await l.limit({ key: "a" })).success, true);
});

test("/api/yo entra solo con el usuario local (cookie sin Secure); progreso guarda y vuelve", async () => {
  const m = await montar();
  try {
    const yo = await m.pedir("GET", "/api/yo");
    assert.equal(yo.estado, 200);
    assert.equal(yo.cuerpo.email, EMAIL_LOCAL);
    assert.equal(yo.cuerpo.nombre, "local");
    assert.equal(yo.cuerpo.podeAdmin, true, "ADMIN_EMAIL = el usuario local");
    const sesion = yo.setCookie.find(c => c.startsWith("sesion="));
    assert.match(sesion, /HttpOnly/); assert.doesNotMatch(sesion, /Secure|Domain/);
    assert.ok(m.tarro.get("sesion") && m.tarro.get("admin"));
    // la clave de las telas y su origen llegaron al ayudante
    assert.equal(m.recibidos.at(-1).origen, m.telas.origen);
    assert.equal(m.recibidos.at(-1).clave, m.telas.clave);
    // con la cookie no se abre otra sesión
    const otra = await m.pedir("GET", "/api/yo");
    assert.equal(otra.setCookie.length, 0);
    assert.equal(new DatabaseSync(m.db).prepare("SELECT count(*) AS n FROM sesiones").get().n, 1);
    // admin (Publicações) sin contraseña para el usuario local
    assert.equal((await m.pedir("GET", "/api/admin")).cuerpo.admin, true);

    const progreso = { resueltos: { fizzbuzz: { estado: "ok" } }, nivel: 3 };
    const g = await m.pedir("PUT", "/api/progreso", { progreso, sustituir: true });
    assert.equal(g.estado, 200, JSON.stringify(g.cuerpo));
    const vuelta = await m.pedir("GET", "/api/yo");
    assert.equal(vuelta.cuerpo.progreso.nivel, 3);
    assert.deepEqual(vuelta.cuerpo.progreso.resueltos, progreso.resueltos);
    // perfil
    assert.equal((await m.pedir("PUT", "/api/perfil", { nombre: "Heverton" })).estado, 200);
    assert.equal((await m.pedir("GET", "/api/yo")).cuerpo.nombre, "Heverton");
    // CSRF: otra web abierta en el navegador no escribe ni lee aquí (la sesión local entra sola)
    const antes = m.recibidos.length, cuerpo = JSON.stringify({ progreso: { nivel: 99 }, sustituir: true });
    for (const cab of [{ Origin: "https://malo.example" }, {}, { Origin: "null" }, { Origin: m.telas.origen, "Sec-Fetch-Site": "cross-site" }]) {
      const r = await fetch(m.telas.origen + "/api/progreso", { method: "PUT", headers: { "Content-Type": "application/json", ...cab }, body: cuerpo });
      assert.equal(r.status, 403, JSON.stringify(cab));
    }
    const ajeno = await fetch(m.telas.origen + "/api/yo", { headers: { "Sec-Fetch-Site": "cross-site" } });
    assert.equal(ajeno.status, 403);
    assert.equal(m.recibidos.length, antes, "nada de eso llegó al ayudante");
    assert.equal((await m.pedir("GET", "/api/yo")).cuerpo.progreso.nivel, 3);
  } finally { await m.cerrar(); }
});

test("salir y volver: la tela sigue entrando sola (nueva sesión local)", async () => {
  const m = await montar();
  try {
    await m.pedir("GET", "/api/yo");
    const viejo = m.tarro.get("sesion");
    assert.equal((await m.pedir("POST", "/api/salir", {})).estado, 200);
    const yo = await m.pedir("GET", "/api/yo");
    assert.equal(yo.cuerpo.email, EMAIL_LOCAL);
    assert.notEqual(m.tarro.get("sesion"), viejo);
  } finally { await m.cerrar(); }
});

test("ejercicios: crea, lista, lee y borra en la base local", async () => {
  const m = await montar();
  try {
    const creado = await m.pedir("POST", "/api/ejercicios", { titulo: "Mi app Flask", lenguajes: ["python"], etiquetas: ["flask"],
      archivos: [{ ruta: "app.py", lenguaje: "python", contenido: "print('ñ')" }] });
    assert.ok([200, 201].includes(creado.estado), JSON.stringify(creado.cuerpo));
    const id = creado.cuerpo.id;
    assert.ok(Number.isInteger(id));
    const lista = await m.pedir("GET", "/api/ejercicios");
    assert.equal(lista.cuerpo.ejercicios.length, 1);
    assert.equal(lista.cuerpo.ejercicios[0].titulo, "Mi app Flask");
    const uno = await m.pedir("GET", `/api/ejercicios/${id}`);
    assert.equal(uno.cuerpo.archivos[0].contenido, "print('ñ')");
    assert.equal((await m.pedir("GET", "/api/ejercicios?q=flask")).cuerpo.ejercicios.length, 1);
    assert.equal((await m.pedir("DELETE", `/api/ejercicios/${id}`)).estado, 200);
    assert.equal((await m.pedir("GET", "/api/ejercicios")).cuerpo.ejercicios.length, 0);
  } finally { await m.cerrar(); }
});

test("medios: subida en pedazos guardada en el D1 local y servida de vuelta (también por rango)", async () => {
  const m = await montar();
  try {
    const bytes = Uint8Array.from({ length: 5000 }, (_, i) => i % 251);
    const inicio = await m.pedir("POST", "/api/medios", { mime: "image/png", tamano: bytes.length });
    assert.equal(inicio.estado, 201, JSON.stringify(inicio.cuerpo));
    const { id, partes } = inicio.cuerpo;
    assert.equal(partes, 1);
    assert.equal((await m.pedir("PUT", `/api/medios/${id}/0`, bytes)).estado, 200);
    assert.equal((await m.pedir("POST", `/api/medios/${id}/listo`, {})).estado, 200);
    const r = await fetch(m.telas.origen + `/api/medios/${id}`, { headers: { Cookie: `sesion=${m.tarro.get("sesion")}` } });
    assert.equal(r.status, 200);
    assert.deepEqual(new Uint8Array(await r.arrayBuffer()), bytes);
    const parte = await fetch(m.telas.origen + `/api/medios/${id}`, { headers: { Cookie: `sesion=${m.tarro.get("sesion")}`, Range: "bytes=10-19" } });
    assert.equal(parte.status, 206);
    assert.deepEqual(new Uint8Array(await parte.arrayBuffer()), bytes.slice(10, 20));
    const fila = new DatabaseSync(m.db).prepare("SELECT length(datos) AS n FROM medios_partes WHERE medio_id = ?").get(id);
    assert.equal(fila.n, bytes.length);
  } finally { await m.cerrar(); }
});

test("IA: el fetch a Groq del worker lo responde el Claude del PC (falso); nunca sale a la red", async () => {
  assert.match(fs.readFileSync(path.join(raiz, "worker.js"), "utf8"), new RegExp(`const GROQ_URL = "${GROQ_URL.replace(/[.]/g, "\\.")}"`));
  fs.rmSync(ANOTADO, { force: true });
  const m = await montar();
  try {
    const r = await m.pedir("POST", "/api/entrevistador", { tipo: "tecnico", idioma: "pt", contexto: { titulo: "FizzBuzz" }, mensajes: [{ role: "user", content: "Olá" }] });
    assert.equal(r.estado, 200, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo.respuesta, "Pergunta do Claude local");
    const ex = await m.pedir("POST", "/api/explicar", { titulo: "x", archivos: [{ ruta: "a.py", contenido: "print(1)" }] });
    assert.equal(ex.estado, 200, JSON.stringify(ex.cuerpo));
    assert.equal(ex.cuerpo.pt.resumen, "hecho por claude");
    const anotado = fs.readFileSync(ANOTADO, "utf8").trim().split("\n").map(l => JSON.parse(l));
    assert.equal(anotado.length, 2);
    assert.match(anotado[0].texto, /FizzBuzz/);
    assert.equal(anotado[0].modelo, "sonnet");
    assert.match(anotado[1].texto, /SOMENTE com um objeto JSON/, "response_format json_object → pedido JSON al Claude");
    // autocompletar: modelo rápido
    await m.pedir("POST", "/api/completar", { prefijo: "def suma(a, b):\n    ", sufijo: "", lenguaje: "python" });
    assert.equal(JSON.parse(fs.readFileSync(ANOTADO, "utf8").trim().split("\n").at(-1)).modelo, "haiku");
    assert.equal(pedidosOllama.filter(p => p.ruta === "/api/chat").length, 0, "con Claude no se usa el Ollama");
    assert.ok(!vistos.some(u => u.includes("groq.com")), "el fetch a Groq no llegó a la red");
  } finally { await m.cerrar(); }
});

test("IA: sin Claude, el Ollama local (falso) responde en el formato de Groq", async () => {
  const m = await montar({ ia: { claude: { claudeDisponible: () => false, pedirClaude: async () => { throw new Error("no"); } } } });
  try {
    pedidosOllama.length = 0;
    const r = await m.pedir("POST", "/api/entrevistador", { tipo: "comportamental", idioma: "es", contexto: { pregunta: "Un conflicto" }, mensajes: [{ role: "user", content: "Hola" }] });
    assert.equal(r.estado, 200, JSON.stringify(r.cuerpo));
    assert.equal(r.cuerpo.respuesta, "Pergunta do Ollama local");
    const chat = pedidosOllama.find(p => p.ruta === "/api/chat");
    assert.equal(chat.cuerpo.model, "qwen2.5:7b");
    assert.equal(chat.cuerpo.stream, false);
    assert.equal(chat.cuerpo.messages[0].role, "system");
    assert.ok(chat.cuerpo.messages.some(x => /Un conflicto/.test(x.content)));
  } finally { await m.cerrar(); }
});

test("telas: sin ayudante, /api/* responde un error claro (sin_servicio_local) y no va al sitio", async () => {
  const telas = await servirTelas(carpetaWeb(), { puerto: 0, registrar: callado });
  try {
    const r = await fetch(telas.origen + "/api/yo", { headers: { "Sec-Fetch-Site": "same-origin" } });
    assert.equal(r.status, 503);
    assert.equal((await r.json()).error, "sin_servicio_local");
  } finally { await telas.cerrar(); }
});

test("ayudante: /api/ solo con Host exacto, la origen anotada y su clave; empaquetado con worker y migraciones", () => {
  const fuente = fs.readFileSync(path.join(raiz, "scripts", "ayudante_openscreen.mjs"), "utf8");
  assert.match(fuente, /if \(req\.url\.startsWith\("\/api\/"\)\) return atenderApi\(req, res\);/);
  assert.match(fuente, /req\.headers\.host !== `127\.0\.0\.1:\$\{PUERTO\}`/);
  assert.match(fuente, /req\.headers\.origin !== origen \|\| !igualesSeguro\(req\.headers\["x-codestudio-telas"\], claveTelasLocales\(\)\)/);
  const copiar = fs.readFileSync(path.join(raiz, "escritorio", "copiar_scripts.mjs"), "utf8");
  assert.match(copiar, /"api_local\.mjs"/);
  assert.match(copiar, /worker\.mjs/);
  assert.match(copiar, /cpSync\(path\.join\(aqui, "\.\.", "migrations"\)/);
  const principal = fs.readFileSync(path.join(raiz, "escritorio", "principal.mjs"), "utf8");
  assert.match(principal, /api: AYUDANTE/);
  assert.match(principal, /anotarTelasLocales\(ARCHIVO_TELAS, telas\.origenLocal, process\.pid, telas\.clave\)/);
});
