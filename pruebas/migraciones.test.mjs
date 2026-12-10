// Pruebas de scripts/migraciones.mjs: leerMigraciones (orden,
// nombres, seed) y accionMigraciones (estado/aplicar/revertir/
// seed, confirmación, motor inválido, uno a la vez).
// El SQLite real no se toca aquí: ejecutarSqlite es un doble
// que devuelve lo que el puente devolvería; el SQLite real se
// prueba en sqlite_puente.test.py.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { leerMigraciones, accionMigraciones } from "../scripts/migraciones.mjs";
import { dirTemporal } from "./ayuda.mjs";

function proyecto(t, archivos) {
  const raiz = dirTemporal(t, "codestudio-mig-");
  for (const [rel, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}
const MIGS = {
  "migraciones/001_criar_clientes.up.sql": "CREATE TABLE clientes (id INTEGER PRIMARY KEY, nome TEXT);\n",
  "migraciones/001_criar_clientes.down.sql": "DROP TABLE clientes;\n",
  "migraciones/002_adicionar_email.up.sql": "ALTER TABLE clientes ADD COLUMN email TEXT;\n",
  "migraciones/003_sin_up.down.sql": "SELECT 1;\n",
  "migraciones/nota.txt": "esto no es una migración\n",
  "migraciones/seed.sql": "INSERT INTO clientes (nome) VALUES ('Ana');\n",
};

test("leerMigraciones: orden por id, tieneDown, seed; sin .up no entra; basura se ignora", (t) => {
  const raiz = proyecto(t, MIGS);
  const { migraciones, seed } = leerMigraciones(raiz);
  assert.deepEqual(migraciones.map((m) => m.id), ["001_criar_clientes", "002_adicionar_email"]);
  assert.equal(migraciones[0].down, "DROP TABLE clientes;\n");
  assert.equal(migraciones[1].down, null);
  assert.equal(seed, "INSERT INTO clientes (nome) VALUES ('Ana');\n");
  assert.deepEqual(leerMigraciones(dirTemporal(t, "codestudio-vazio-")), { migraciones: [], seed: null });
});

test("leerMigraciones: un .sql mayor de 20 MB da 400", (t) => {
  const raiz = proyecto(t, {});
  fs.mkdirSync(path.join(raiz, "migraciones"));
  fs.writeFileSync(path.join(raiz, "migraciones", "001_grande.up.sql"), "x".repeat(100));
  // Trucar el tamaño con truncate para no escribir 20 MB.
  fs.truncateSync(path.join(raiz, "migraciones", "001_grande.up.sql"), 20_000_001);
  assert.throws(() => leerMigraciones(raiz), (e) => e.status === 400);
});

test("accionMigraciones estado (sqlite): pasa ruta, migraciones y seed al puente y devuelve su respuesta", async (t) => {
  const raiz = proyecto(t, MIGS);
  fs.writeFileSync(path.join(raiz, "app.db"), "");
  const llamadas = [];
  const ejecutarSqlite = async (pedido) => { llamadas.push(pedido); return { migraciones: [{ id: "001_criar_clientes", aplicada: true, fecha: "2026-01-01T00:00:00Z", tieneDown: true }], seed: true }; };
  const r = await accionMigraciones(raiz, { accion: "estado", motor: "sqlite", ruta: "app.db" }, ejecutarSqlite);
  assert.equal(r.migraciones[0].id, "001_criar_clientes");
  assert.equal(llamadas[0].accion, "migrar");
  assert.equal(llamadas[0].paso, "estado");
  assert.equal(llamadas[0].ruta, path.join(raiz, "app.db"));
  assert.equal(llamadas[0].migraciones.length, 2);
});

test("accionMigraciones: accion o motor inválidos dan 400; ruta que no es .db da 400", async (t) => {
  const raiz = proyecto(t, MIGS);
  const stub = async () => ({});
  await assert.rejects(accionMigraciones(raiz, { accion: "voar", motor: "sqlite", ruta: "app.db" }, stub), (e) => e.status === 400);
  await assert.rejects(accionMigraciones(raiz, { accion: "estado", motor: "postgres", ruta: "app.db" }, stub), (e) => e.status === 400);
  await assert.rejects(accionMigraciones(raiz, { accion: "estado", motor: "sqlite", ruta: "app.txt" }, stub), (e) => e.status === 400);
  await assert.rejects(accionMigraciones(raiz, { accion: "estado", motor: "sqlite", ruta: "../fora.db" }, stub), (e) => e.status === 400);
});

test("accionMigraciones: aplicar/revertir/seed en sqlite sin confirmado dan 428; con confirmado pasan", async (t) => {
  const raiz = proyecto(t, MIGS);
  fs.writeFileSync(path.join(raiz, "app.db"), "");
  const stub = async () => ({ aplicadas: ["001_criar_clientes"] });
  for (const accion of ["aplicar", "revertir", "seed"]) {
    await assert.rejects(accionMigraciones(raiz, { accion, motor: "sqlite", ruta: "app.db" }, stub), (e) => e.status === 428 && e.message === "confirmar");
  }
  const r = await accionMigraciones(raiz, { accion: "aplicar", motor: "sqlite", ruta: "app.db", confirmado: true }, stub);
  assert.deepEqual(r.aplicadas, ["001_criar_clientes"]);
});

test("accionMigraciones: errores del puente se convierten (sql 422, sin_down 409, sin_seed 404)", async (t) => {
  const raiz = proyecto(t, MIGS);
  fs.writeFileSync(path.join(raiz, "app.db"), "");
  const conError = (respuesta) => async () => respuesta;
  await assert.rejects(
    accionMigraciones(raiz, { accion: "aplicar", motor: "sqlite", ruta: "app.db", confirmado: true }, conError({ error: "sql", id: "002_adicionar_email", detalle: "near \"X\": syntax error", aplicadas: ["001_criar_clientes"] })),
    (e) => e.status === 422 && e.id === "002_adicionar_email" && Array.isArray(e.aplicadas));
  await assert.rejects(
    accionMigraciones(raiz, { accion: "revertir", motor: "sqlite", ruta: "app.db", confirmado: true }, conError({ error: "sin_down", id: "001_criar_clientes" })),
    (e) => e.status === 409 && e.message === "sin_down");
  await assert.rejects(
    accionMigraciones(raiz, { accion: "seed", motor: "sqlite", ruta: "app.db", confirmado: true }, conError({ error: "sin_seed" })),
    (e) => e.status === 404 && e.message === "sin_seed");
  // Revertir/seed con un .db que no existe dan 404; aplicar lo crea, así que no.
  await assert.rejects(
    accionMigraciones(raiz, { accion: "revertir", motor: "sqlite", ruta: "nao-existe.db", confirmado: true }, conError({})),
    (e) => e.status === 404);
});

test("accionMigraciones mysql: sin confirmar dá 428 confirmar con host y base", async (t) => {
  const raiz = proyecto(t, MIGS);
  // MySQL real no se toca: validarConexion exige host/usuario/base y
  // exigirConfirmacion exige confirmado; sin confirmado, 428 antes de conectar.
  await assert.rejects(
    accionMigraciones(raiz, { accion: "aplicar", motor: "mysql", host: "127.0.0.1", usuario: "root", base: "app" }, async () => ({})),
    (e) => e.status === 428 && e.message === "confirmar");
});
