// Pruebas de scripts/puente_lenguajes.mjs (MySQL y DAP) y de
// scripts/migraciones.mjs (SQLite real y MySQL simulado).
// La confirmación 428 se prueba en los dos motores: importar MySQL
// por /pc/mysql/importar y aplicar/revertir/seed de SQLite por
// accionMigraciones, con el sqlite_puente.py real (python3) y un
// .db real en una carpeta temporal.
// El cliente «mysql» es falso: un script en un directorio temporal
// en el PATH que registra argumentos y stdin y responde con TSV.
// Sin red fuera de 127.0.0.1, sin tocar el HOME real, sin zenity.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dirTemporal } from "./ayuda.mjs";
import { ejecutarMysql, leerTsv, sqlSoloLectura, esHostLocal, exigirConfirmacion, validarConexion, atenderLenguajes } from "../scripts/puente_lenguajes.mjs";
import { accionMigraciones, leerMigraciones } from "../scripts/migraciones.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT_SQLITE = path.join(raiz, "scripts", "sqlite_puente.py");

// ---- cliente «mysql» falso ----
// Registra cada llamada (argumentos, stdin y si MYSQL_PWD venía puesto)
// en un archivo de registro y responde con el TSV de config.json
// (o con su stderr y código). Por archivo, no por entorno: desde el
// Bloco 4 el cliente corre con entorno mínimo.
let configMysqlActual = null;
function configMysqlFalso(cambios) {
  let actual = {}; try { actual = JSON.parse(fs.readFileSync(configMysqlActual, "utf8")); } catch {}
  fs.writeFileSync(configMysqlActual, JSON.stringify({ ...actual, ...cambios }));
}
function instalarMysqlFalso(t) {
  const bin = dirTemporal(t, "codestudio-mysql-falso-");
  const registro = path.join(bin, "llamadas.log");
  configMysqlActual = path.join(bin, "config.json");
  fs.writeFileSync(registro, "");
  fs.writeFileSync(configMysqlActual, "{}");
  // La puente pone ~/.local/bin antes que /usr/bin en su PATH completo:
  // el falso va ahí, con HOME temporal, para que un mysql real instalado
  // en el sistema no tape al falso durante la prueba.
  const binLocal = path.join(bin, ".local", "bin");
  fs.mkdirSync(binLocal, { recursive: true });
  fs.writeFileSync(path.join(binLocal, "mysql"), `#!/usr/bin/env node
const fs = require("node:fs");
let entrada = "";
process.stdin.on("data", d => { entrada += d; });
process.stdin.on("end", () => {
  fs.appendFileSync(${JSON.stringify(registro)}, JSON.stringify({ args: process.argv.slice(2), stdin: entrada, pwd: !!process.env.MYSQL_PWD }) + "\\n");
  let cfg = {}; try { cfg = JSON.parse(fs.readFileSync(${JSON.stringify(configMysqlActual)}, "utf8")); } catch {}
  if (cfg.stderr) { process.stderr.write(cfg.stderr); process.exit(Number(cfg.codigo || 1)); }
  process.stdout.write(cfg.tsv || "");
  process.exit(Number(cfg.codigo || 0));
});
`, { mode: 0o755 });
  const pathAntes = process.env.PATH;
  const homeAntes = process.env.HOME;
  process.env.PATH = binLocal + ":" + pathAntes;
  process.env.HOME = bin;
  t.after(() => { process.env.PATH = pathAntes; process.env.HOME = homeAntes; });
  const llamadas = () => fs.readFileSync(registro, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  return { bin, registro, llamadas };
}

const CONEXION = { host: "127.0.0.1", puerto: 3306, usuario: "root", clave: "clave-falsa", base: "prueba" };

// ---- SQLite real: el mismo protocolo JSON que usa la puente ----
// (pedido por stdin a scripts/sqlite_puente.py, respuesta JSON por stdout)
function ejecutarSqliteReal(pedido, limite = 20_000) {
  return new Promise((ok, mal) => {
    const p = spawn("python3", [SCRIPT_SQLITE], { stdio: ["pipe", "pipe", "pipe"] });
    let out = "", err = "";
    const reloj = setTimeout(() => p.kill("SIGKILL"), limite);
    p.stdout.on("data", d => { out += d; });
    p.stderr.on("data", d => { err = (err + d).slice(-500); });
    p.on("close", () => { clearTimeout(reloj); try { ok(JSON.parse(out)); } catch { mal(new Error("sqlite: " + err)); } });
    p.stdin.end(JSON.stringify(pedido));
  });
}
function consultarSqliteCli(db, sql) {
  return execFileSync("sqlite3", [db, sql], { encoding: "utf8" }).trim();
}

// Proyecto temporal con migraciones/ y un .db (aún sin crear).
function proyectoConMigraciones(t, { rota = false } = {}) {
  const dir = dirTemporal(t, "codestudio-mig-");
  fs.mkdirSync(path.join(dir, "migraciones"));
  fs.writeFileSync(path.join(dir, "migraciones", "001_crear.up.sql"), "CREATE TABLE clientes (id INTEGER PRIMARY KEY, nombre TEXT NOT NULL);\n");
  fs.writeFileSync(path.join(dir, "migraciones", "001_crear.down.sql"), "DROP TABLE clientes;\n");
  if (rota) {
    fs.writeFileSync(path.join(dir, "migraciones", "002_email.up.sql"), "CREATE TABLA rota (id INTEGER);\n");
    fs.writeFileSync(path.join(dir, "migraciones", "002_email.down.sql"), "DROP TABLE rota;\n");
  } else {
    fs.writeFileSync(path.join(dir, "migraciones", "002_email.up.sql"), "ALTER TABLE clientes ADD COLUMN email TEXT;\n");
    fs.writeFileSync(path.join(dir, "migraciones", "002_email.down.sql"), "ALTER TABLE clientes DROP COLUMN email;\n");
  }
  fs.writeFileSync(path.join(dir, "migraciones", "seed.sql"), "INSERT INTO clientes (id, nombre) VALUES (1, 'Ana');\n");
  // una migración sin .up.sql no entra en la lista
  fs.writeFileSync(path.join(dir, "migraciones", "003_sin_up.down.sql"), "DROP TABLE nada;\n");
  return dir;
}

// Llama a atenderLenguajes con un cuerpo ya leído y una carpeta fija.
async function llamarLenguajes(proyecto, ruta, cuerpo, confiable) {
  let respuesta = null;
  const responder = (codigo, cuerpo) => { respuesta = { codigo, cuerpo }; return true; };
  await atenderLenguajes({
    req: { method: "POST", headers: {} }, res: null, ruta,
    url: new URL("http://127.0.0.1" + ruta), responder,
    leerCuerpo: async () => cuerpo, carpetaDe: () => proyecto, cabeceras: {}, confiable,
  });
  return respuesta;
}

// ---- leerTsv ----

test("leerTsv: columnas, filas, NULL y escapes de --batch", () => {
  assert.deepEqual(leerTsv("id\tnombre\n1\tAna\n2\tNULL\n"), { columnas: ["id", "nombre"], filas: [["1", "Ana"], ["2", null]] });
  assert.deepEqual(leerTsv("a\nx\\ny\\tz\\\\w\n"), { columnas: ["a"], filas: [["x\ny\tz\\w"]] });
  assert.deepEqual(leerTsv(""), { columnas: [], filas: [] });
  assert.deepEqual(leerTsv("solo\n"), { columnas: ["solo"], filas: [] });
});

// ---- sqlSoloLectura ----

test("sqlSoloLectura: envuelve la consulta en READ ONLY y ROLLBACK", () => {
  const envuelto = sqlSoloLectura("SELECT id FROM clientes");
  assert.match(envuelto, /^SET SESSION TRANSACTION READ ONLY;\nSTART TRANSACTION READ ONLY;\nSELECT id FROM clientes\n;\nROLLBACK;\n$/);
  // sin punto y coma final, lo añade en otra línea (para no comerse un comentario final)
  assert.ok(sqlSoloLectura("SELECT 1 -- comentario").includes("SELECT 1 -- comentario\n;\nROLLBACK;"));
  assert.ok(sqlSoloLectura("SELECT 1;").endsWith("SELECT 1;\nROLLBACK;\n"));
});

test("sqlSoloLectura: rechaza volver a READ WRITE, por las vías que mira el servidor", () => {
  for (const sql of [
    "SELECT 1; SET TRANSACTION READ WRITE",
    "SELECT 1 /*x*/ READ /*y*/ WRITE",
    "SELECT 'read write' FROM t",   // falso positivo aceptado: el texto en una cadena también se rechaza
    "SELECT 1; SET transaction_read_only = 0",
    "SELECT 1; SET tx_read_only = OFF",
    "DELIMITER ;; SELECT 1",
    "SELECT /*!80000 READ */ WRITE",
  ]) assert.throws(() => sqlSoloLectura(sql), e => e.status === 400 && e.detalle === "soloLectura", sql);
  // una lectura normal con la palabra «read» en un nombre no se bloquea
  assert.doesNotThrow(() => sqlSoloLectura("SELECT bread FROM pantry"));
});

// ---- exigirConfirmacion, esHostLocal, validarConexion ----

test("exigirConfirmacion: sin confirmado:true lanza 428 con host, base y local", () => {
  assert.throws(() => exigirConfirmacion({}), e => e.message === "confirmar" && e.status === 428 && e.host === "127.0.0.1" && e.base === "" && e.local === true);
  assert.throws(() => exigirConfirmacion({ host: "8.8.8.8", base: "clientes" }),
    e => e.status === 428 && e.host === "8.8.8.8" && e.base === "clientes" && e.local === false);
  assert.doesNotThrow(() => exigirConfirmacion({ host: "8.8.8.8", base: "clientes", confirmado: true }));
  assert.equal(esHostLocal("localhost"), true);
  assert.equal(esHostLocal("127.0.0.1"), true);
  assert.equal(esHostLocal("::1"), true);
  assert.equal(esHostLocal("192.168.1.5"), false);
  assert.equal(esHostLocal(undefined), true);   // por defecto es localhost
});

test("validarConexion: usuario, host y base con caracteres raros dan 400", () => {
  assert.doesNotThrow(() => validarConexion({ usuario: "root", host: "127.0.0.1", base: "prueba" }));
  assert.doesNotThrow(() => validarConexion({ usuario: "ana.maria", host: "db.empresa.local", base: "mi-base_1" }));
  for (const c of [
    { usuario: "root; rm -rf /", host: "127.0.0.1", base: "prueba" },
    { usuario: "root", host: "127.0.0.1; echo x", base: "prueba" },
    { usuario: "root", host: "127.0.0.1", base: "prueba; DROP" },
  ]) assert.throws(() => validarConexion(c), e => e.status === 400, JSON.stringify(c));
  // usuario vacío no es error: cae al valor por defecto («root»)
  assert.doesNotThrow(() => validarConexion({ usuario: "", host: "127.0.0.1", base: "prueba" }));
});

// ---- ejecutarMysql con el cliente falso ----

test("ejecutarMysql: --skip-commands, --batch y la clave solo en MYSQL_PWD", async (t) => {
  const falso = instalarMysqlFalso(t);
  configMysqlFalso({ tsv: "id\tnombre\n1\tAna\n" });
  const salida = await ejecutarMysql(CONEXION, "SELECT * FROM clientes;");
  assert.equal(salida, "id\tnombre\n1\tAna\n");
  const [llamada] = falso.llamadas();
  assert.equal(llamada.stdin, "SELECT * FROM clientes;");
  assert.equal(llamada.pwd, true);
  assert.ok(llamada.args.includes("--skip-commands"), "sin --skip-commands el SQL podría ejecutar comandos del cliente");
  assert.ok(llamada.args.includes("--batch") && llamada.args.includes("--binary-mode"));
  assert.deepEqual(llamada.args.slice(llamada.args.indexOf("-h"), llamada.args.indexOf("-h") + 6),
    ["-h", "127.0.0.1", "-P", "3306", "-u", "root"]);
  assert.ok(llamada.args.includes("-D") && llamada.args.includes("prueba"));
  assert.ok(!llamada.args.join(" ").includes("clave-falsa"), "la clave nunca va en los argumentos");
});

test("ejecutarMysql: host o usuario inválidos dan 400 sin llamar al cliente", async (t) => {
  const falso = instalarMysqlFalso(t);
  await assert.rejects(() => ejecutarMysql({ ...CONEXION, host: "a b" }, "SELECT 1"), e => e.status === 400);
  await assert.rejects(() => ejecutarMysql({ ...CONEXION, usuario: "x;y" }, "SELECT 1"), e => e.status === 400);
  assert.equal(falso.llamadas().length, 0);
});

test("ejecutarMysql: los comandos del cliente van como texto en stdin (los apaga --skip-commands)", async (t) => {
  const falso = instalarMysqlFalso(t);
  configMysqlFalso({ tsv: "" });
  await ejecutarMysql(CONEXION, "\\! touch /tmp/pwned\nSOURCE /etc/passwd\ntee /tmp/salida.txt\nSELECT 1;");
  const [llamada] = falso.llamadas();
  assert.ok(llamada.stdin.includes("\\! touch /tmp/pwned"));
  assert.ok(llamada.args.includes("--skip-commands"));
  assert.ok(!fs.existsSync("/tmp/pwned"), "el cliente falso no ejecuta nada; el real tampoco con --skip-commands");
});

test("ejecutarMysql: el error del cliente es 422 con el detalle recortado", async (t) => {
  instalarMysqlFalso(t);
  configMysqlFalso({ stderr: "ERROR 1146 (42S02): Table 'prueba.nada' doesn't exist" });
  configMysqlFalso({ codigo: "1" });
  await assert.rejects(() => ejecutarMysql(CONEXION, "SELECT * FROM nada"),
    e => e.status === 422 && e.message === "mysql" && e.detalle.includes("1146"));
});

// ---- /pc/mysql/* por atenderLenguajes ----

test("/pc/mysql/importar sin confirmado da 428; con confirmado importa el .sql", async (t) => {
  const falso = instalarMysqlFalso(t);
  const proyecto = dirTemporal(t, "codestudio-mysql-");
  fs.writeFileSync(path.join(proyecto, "dump.sql"), "CREATE TABLE t (id INT);\nINSERT INTO t VALUES (1);\n");
  const sin = await llamarLenguajes(proyecto, "/pc/mysql/importar", { ...CONEXION, origen: "dump.sql" });
  assert.equal(sin.codigo, 428);
  assert.deepEqual(sin.cuerpo, { error: "confirmar", host: "127.0.0.1", base: "prueba", local: true });
  assert.equal(falso.llamadas().length, 0, "sin confirmar no se toca la base");
  configMysqlFalso({ tsv: "" });
  const con = await llamarLenguajes(proyecto, "/pc/mysql/importar", { ...CONEXION, origen: "dump.sql", confirmado: true });
  assert.equal(con.codigo, 200);
  assert.deepEqual(con.cuerpo, { ok: true });
  const [llamada] = falso.llamadas();
  assert.ok(llamada.stdin.includes("CREATE TABLE t"), "el .sql entero va al cliente mysql");
});

test("/pc/mysql/consulta con soloLectura envuelve el SQL; sin él va tal cual", async (t) => {
  const falso = instalarMysqlFalso(t);
  configMysqlFalso({ tsv: "id\n1\n2\n" });
  const proyecto = dirTemporal(t, "codestudio-mysql-");
  const r = await llamarLenguajes(proyecto, "/pc/mysql/consulta", { ...CONEXION, sql: "SELECT id FROM t", soloLectura: true });
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.cuerpo, { columnas: ["id"], filas: [["1"], ["2"]], total: 2, truncado: false, ms: r.cuerpo.ms });
  assert.equal(typeof r.cuerpo.ms, "number");
  const [llamada] = falso.llamadas();
  assert.ok(llamada.stdin.startsWith("SET SESSION TRANSACTION READ ONLY;\nSTART TRANSACTION READ ONLY;\nSELECT id FROM t"));
  assert.ok(llamada.stdin.trimEnd().endsWith("ROLLBACK;"));
  const r2 = await llamarLenguajes(proyecto, "/pc/mysql/consulta", { ...CONEXION, sql: "SELECT 9", confirmado: true });
  assert.equal(falso.llamadas()[1].stdin, "SELECT 9");
  assert.equal(r2.cuerpo.filas.length, 2);
});

test("/pc/mysql/consulta con soloLectura rechaza escapar a READ WRITE antes de llamar", async (t) => {
  const falso = instalarMysqlFalso(t);
  const proyecto = dirTemporal(t, "codestudio-mysql-");
  await assert.rejects(
    llamarLenguajes(proyecto, "/pc/mysql/consulta", { ...CONEXION, sql: "SELECT 1; START TRANSACTION READ WRITE", soloLectura: true }),
    e => e.status === 400 && e.detalle === "soloLectura");
  assert.equal(falso.llamadas().length, 0);
});

test("/pc/mysql/consulta trunca a 1000 filas y avisa", async (t) => {
  instalarMysqlFalso(t);
  const filas = Array.from({ length: 1001 }, (_, i) => String(i + 1)).join("\n");
  configMysqlFalso({ tsv: "id\n" + filas + "\n" });
  const proyecto = dirTemporal(t, "codestudio-mysql-");
  const r = await llamarLenguajes(proyecto, "/pc/mysql/consulta", { ...CONEXION, sql: "SELECT id FROM t", confirmado: true });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.total, 1001);
  assert.equal(r.cuerpo.truncado, true);
  assert.equal(r.cuerpo.filas.length, 1000);
});

test("/pc/mysql/esquema: sin base lista bases y local; con base lista tablas", async (t) => {
  instalarMysqlFalso(t);
  const proyecto = dirTemporal(t, "codestudio-mysql-");
  configMysqlFalso({ tsv: "SCHEMA_NAME\nclientes\nventas\n" });
  const sinBase = await llamarLenguajes(proyecto, "/pc/mysql/esquema", { ...CONEXION, base: undefined });
  assert.deepEqual(sinBase.cuerpo, { bases: ["clientes", "ventas"], local: true });
  configMysqlFalso({ tsv: "TABLE_NAME\tCOLUMN_NAME\tCOLUMN_TYPE\tCOLUMN_KEY\nclientes\tid\tint(11)\tPRI\nclientes\tnombre\tvarchar(100)\t\n" });
  const conBase = await llamarLenguajes(proyecto, "/pc/mysql/esquema", { ...CONEXION, base: "prueba" });
  assert.deepEqual(conBase.cuerpo, { tablas: { clientes: [{ nombre: "id", tipo: "int(11)", clave: "PRI" }, { nombre: "nombre", tipo: "varchar(100)", clave: "" }] }, local: true });
});

// ---- migraciones: leerMigraciones ----

test("leerMigraciones: ordenadas, con seed, y sin .up.sql no entran", (t) => {
  const proyecto = proyectoConMigraciones(t);
  const { migraciones, seed } = leerMigraciones(proyecto);
  assert.deepEqual(migraciones.map(m => m.id), ["001_crear", "002_email"]);
  assert.equal(migraciones[0].down, "DROP TABLE clientes;\n");
  assert.equal(seed, "INSERT INTO clientes (id, nombre) VALUES (1, 'Ana');\n");
  assert.deepEqual(leerMigraciones(dirTemporal(t, "codestudio-vacio-")), { migraciones: [], seed: null });
});

// ---- migraciones SQLite con el .db real ----

test("migraciones SQLite: aplicar sin confirmado da 428 y no toca el .db", async (t) => {
  const proyecto = proyectoConMigraciones(t);
  const db = path.join(proyecto, "app.db");
  await assert.rejects(
    accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "aplicar" }, ejecutarSqliteReal),
    e => e.status === 428 && e.message === "confirmar");
  assert.ok(!fs.existsSync(db), "sin confirmar no se crea ni el archivo");
});

test("migraciones SQLite: aplicar, estado, seed y revertir con SQLite real", async (t) => {
  const proyecto = proyectoConMigraciones(t);
  const db = path.join(proyecto, "app.db");
  const aplicadas = await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "aplicar", confirmado: true }, ejecutarSqliteReal);
  assert.deepEqual(aplicadas, { aplicadas: ["001_crear", "002_email"] });
  assert.ok(fs.existsSync(db));
  assert.equal(consultarSqliteCli(db, "SELECT COUNT(*) FROM clientes;"), "0");
  assert.equal(consultarSqliteCli(db, "SELECT sql FROM sqlite_master WHERE name='clientes';").includes("email TEXT"), true);
  const estado = await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "estado" }, ejecutarSqliteReal);
  assert.deepEqual(estado.migraciones.map(m => [m.id, m.aplicada, m.tieneDown]),
    [["001_crear", true, true], ["002_email", true, true]]);
  assert.equal(estado.seed, true);
  // aplicar otra vez no repite nada
  assert.deepEqual(await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "aplicar", confirmado: true }, ejecutarSqliteReal), { aplicadas: [] });
  // seed sin confirmado da 428; con confirmado inserta la fila
  await assert.rejects(
    accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "seed" }, ejecutarSqliteReal),
    e => e.status === 428);
  assert.deepEqual(await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "seed", confirmado: true }, ejecutarSqliteReal), { ok: true });
  assert.equal(consultarSqliteCli(db, "SELECT nombre FROM clientes WHERE id = 1;"), "Ana");
  // revertir sin confirmado da 428; con confirmado quita la última
  await assert.rejects(
    accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "revertir" }, ejecutarSqliteReal),
    e => e.status === 428);
  assert.deepEqual(await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "revertir", confirmado: true }, ejecutarSqliteReal), { revertida: "002_email" });
  assert.equal(consultarSqliteCli(db, "SELECT sql FROM sqlite_master WHERE name='clientes';").includes("email TEXT"), false);
  assert.equal(consultarSqliteCli(db, "SELECT COUNT(*) FROM _migraciones;"), "1");
});

test("migraciones SQLite: estado de una base que aún no existe no la crea", async (t) => {
  const proyecto = proyectoConMigraciones(t);
  const db = path.join(proyecto, "app.db");
  const estado = await accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "estado" }, ejecutarSqliteReal);
  assert.deepEqual(estado.migraciones.map(m => m.aplicada), [false, false]);
  assert.ok(!fs.existsSync(db));
});

test("migraciones SQLite: SQL roto da 422 y no anota la migración", async (t) => {
  const proyecto = proyectoConMigraciones(t, { rota: true });
  const db = path.join(proyecto, "app.db");
  // la primera aplica bien; la segunda falla y se para ahí
  await assert.rejects(
    accionMigraciones(proyecto, { motor: "sqlite", ruta: "app.db", accion: "aplicar", confirmado: true }, ejecutarSqliteReal),
    e => e.status === 422 && e.message === "sql" && e.id === "002_email");
  assert.equal(consultarSqliteCli(db, "SELECT id FROM _migraciones;"), "001_crear");
  assert.equal(consultarSqliteCli(db, "SELECT COUNT(*) FROM sqlite_master WHERE name='clientes';"), "1");
});

test("migraciones SQLite: importar un .sql real en el .db (acción importar del puente)", async (t) => {
  const proyecto = dirTemporal(t, "codestudio-sqlite-");
  const db = path.join(proyecto, "app.db");
  // importar exige que el .db ya exista (como en consultarSqlite)
  execFileSync("sqlite3", [db, "VACUUM;"]);
  const r = await ejecutarSqliteReal({ accion: "importar", ruta: db, sql: "CREATE TABLE notas (id INTEGER PRIMARY KEY, texto TEXT);\nINSERT INTO notas VALUES (1, 'hola');\n" });
  assert.equal(r.error, undefined, JSON.stringify(r));
  assert.equal(consultarSqliteCli(db, "SELECT texto FROM notas WHERE id = 1;"), "hola");
});

// ---- migraciones MySQL con el cliente falso ----

test("migraciones MySQL: estado no pide confirmación; aplicar sin ella da 428", async (t) => {
  instalarMysqlFalso(t);
  const proyecto = proyectoConMigraciones(t);
  // estado: COUNT(*) = 0 -> ninguna aplicada, sin segunda consulta
  configMysqlFalso({ tsv: "COUNT(*)\n0\n" });
  const estado = await accionMigraciones(proyecto, { motor: "mysql", ...CONEXION, accion: "estado" }, ejecutarSqliteReal);
  assert.deepEqual(estado.migraciones.map(m => m.aplicada), [false, false]);
  await assert.rejects(
    accionMigraciones(proyecto, { motor: "mysql", ...CONEXION, accion: "aplicar" }, ejecutarSqliteReal),
    e => e.status === 428 && e.message === "confirmar" && e.host === "127.0.0.1" && e.local === true);
});

// ---- DAP: solo puertos abiertos por la propia puente (R7-2) ----
test("/pc/dap/conectar rechaza con 403 un puerto local que la puente no abrió", async (t) => {
  const net = await import("node:net");
  let conexiones = 0;
  const servidor = net.createServer(s => { conexiones++; s.destroy(); });
  await new Promise(ok => servidor.listen(0, "127.0.0.1", ok));
  t.after(() => servidor.close());
  const puerto = servidor.address().port;
  const proyecto = dirTemporal(t, "codestudio-dap-");
  let r;
  try { r = await llamarLenguajes(proyecto, "/pc/dap/conectar", { puerto }); }
  catch (e) { r = { codigo: e.status, cuerpo: { error: e.message } }; }
  assert.equal(r.codigo, 403);
  assert.equal(r.cuerpo.error, "puerto");
  await new Promise(ok => setTimeout(ok, 100));
  assert.equal(conexiones, 0, "la puente no debe ni intentar conectarse");
});

// Bloco 1 (SEC-01/SEC-05): sin confianza no se abre LSP Java/TS (build/plugins) ni se depura
test("SEC-05: LSP java/typescript y DAP sin confianza dan 409 no_confiable", async (t) => {
  const dir = dirTemporal(t, "codestudio-lsp-confianza-");
  const sinConfianza = () => false;
  for (const [ruta, cuerpo] of [
    ["/pc/lsp/abrir", { proyecto: "p1", lenguaje: "java" }],
    ["/pc/lsp/abrir", { proyecto: "p1", lenguaje: "typescript" }],
    ["/pc/lsp/abrir", { proyecto: "p1", lenguaje: "javascript" }],
    ["/pc/dap/node", { proyecto: "p1" }],
    ["/pc/dap/python", { proyecto: "p1", archivo: "app.py" }],
  ]) {
    await assert.rejects(llamarLenguajes(dir, ruta, cuerpo, sinConfianza),
      (e) => e.message === "no_confiable" && e.status === 409, ruta + " " + (cuerpo.lenguaje || ""));
  }
  // Python sigue como hoy (Pyright neutralizado): sin confianza no da no_confiable.
  // Si Pyright está instalado abre de verdad; se cierra para no dejar el proceso colgado.
  try {
    const abierto = await llamarLenguajes(dir, "/pc/lsp/abrir", { proyecto: "p1", lenguaje: "python" }, sinConfianza);
    assert.equal(abierto.codigo, 200);
    await llamarLenguajes(dir, "/pc/lsp/cerrar", { id: abierto.cuerpo.id }, sinConfianza);
  } catch (e) {
    assert.notEqual(e.message, "no_confiable");
  }
});
