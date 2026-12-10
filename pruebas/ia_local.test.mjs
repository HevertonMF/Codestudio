// Pruebas de escritorio/ia_local.mjs (R7-11): los pedidos de IA con un cuerpo
// demasiado grande dan 413 sin leerlos enteros, y los normales siguen pasando.
// ia_local.mjs importa ./ayudante/*, que solo existe al empaquetar: se copia a una
// carpeta temporal junto a un Claude falso (sin el CLI claude, sin Electron, sin red).
// Nunca toca el HOME real.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-ia-local-"));
after(() => { if (dir.startsWith(os.tmpdir())) fs.rmSync(dir, { recursive: true, force: true }); });
fs.mkdirSync(path.join(dir, "ayudante"));
fs.copyFileSync(path.join(raiz, "escritorio", "ia_local.mjs"), path.join(dir, "ia_local.mjs"));
fs.copyFileSync(path.join(raiz, "scripts", "ia_completar.mjs"), path.join(dir, "ayudante", "ia_completar.mjs"));
fs.writeFileSync(path.join(dir, "ayudante", "claude_local.mjs"), `
export const MODELO_RAPIDO = "haiku", MODELO_NORMAL = "sonnet";
export const pedidos = [];
export const claudeDisponible = () => true, precalentar = () => {};
export async function pedirClaude(p) { pedidos.push(p); return "respuesta del claude falso"; }
`);
const ia = await import(pathToFileURL(path.join(dir, "ia_local.mjs")).href);
const claude = await import(pathToFileURL(path.join(dir, "ayudante", "claude_local.mjs")).href);

const ORIGEN = "https://treino-entrevista.hmfapps.workers.dev";
// Cuerpo en streaming sin Content-Length: cuenta cuánto se llegó a leer.
function cuerpoEnTrozos(total, trozo = 64 * 1024) {
  const estado = { leidos: 0 };
  const flujo = new ReadableStream({
    pull(c) {
      if (estado.leidos >= total) return c.close();
      const n = Math.min(trozo, total - estado.leidos); estado.leidos += n;
      c.enqueue(new Uint8Array(n).fill(32));
    },
  });
  return { flujo, estado };
}
const pedido = (ruta, body, cabeceras = {}) => new Request(ORIGEN + ruta, { method: "POST", body, headers: cabeceras, duplex: "half" });

test("Content-Length por encima del límite da 413 sin pasar al Worker ni a Claude", async () => {
  let pasados = 0;
  for (const ruta of ["/api/completar", "/api/explicar"]) {
    const { flujo, estado } = cuerpoEnTrozos(10 * 1024 * 1024);
    const r = await ia.atenderIaLocal(pedido(ruta, flujo, { "Content-Length": String(ia.LIMITE_CUERPO + 1) }), () => { pasados++; }, ORIGEN);
    assert.equal(r.status, 413, ruta);
    assert.equal((await r.json()).error, "grande");
    assert.ok(estado.leidos <= 2 * 64 * 1024, `no debe leer el cuerpo (leyó ${estado.leidos})`);   // el flujo pide un trozo solo al crearse
  }
  assert.equal(pasados, 0);
});

test("cuerpo en streaming sin Content-Length: se corta al pasar el límite (no se lee todo)", async () => {
  const total = 50 * 1024 * 1024;
  const { flujo, estado } = cuerpoEnTrozos(total);
  let pasados = 0;
  const r = await ia.atenderIaLocal(pedido("/api/entrevistador", flujo), () => { pasados++; }, ORIGEN);
  assert.equal(r.status, 413);
  assert.equal(pasados, 0);
  assert.ok(estado.leidos < ia.LIMITE_CUERPO + 1024 * 1024, `leyó ${estado.leidos} bytes de ${total}`);
  const c = cuerpoEnTrozos(total);
  const rc = await ia.atenderIaLocal(pedido("/api/completar", c.flujo), () => {}, ORIGEN);
  assert.equal(rc.status, 413);
  assert.ok(c.estado.leidos < ia.LIMITE_CUERPO_COMPLETAR + 1024 * 1024);
});

test("un pedido normal sigue funcionando: completar con Claude y las otras rutas por el Worker", async () => {
  const rc = await ia.atenderIaLocal(pedido("/api/completar", JSON.stringify({ prefijo: "def suma(a, b):\n    ", sufijo: "", lenguaje: "python" })), () => {}, ORIGEN);
  assert.equal(rc.status, 200);
  assert.equal((await rc.json()).ia, "claude");
  const vistos = [];
  const pasar = async (r) => {
    vistos.push({ cab: Object.fromEntries(r.headers), cuerpo: await r.text() });
    return vistos.length === 1
      ? new Response(JSON.stringify({ preparado: { mensajes: [{ role: "user", content: "hola" }] } }), { status: 200 })
      : new Response(JSON.stringify({ respuesta: "ok" }), { status: 200 });
  };
  const r = await ia.atenderIaLocal(pedido("/api/explicar", JSON.stringify({ codigo: "x = 1" })), pasar, ORIGEN);
  assert.equal(r.status, 200);
  assert.equal(vistos.length, 2);
  assert.equal(vistos[0].cuerpo, JSON.stringify({ codigo: "x = 1" }), "el cuerpo llega entero al Worker");
  assert.equal(vistos[0].cab["x-codestudio-ia"], "preparar");
  assert.equal(Buffer.from(vistos[1].cab["x-codestudio-respuesta-local"], "base64").toString(), "respuesta del claude falso");
  assert.ok(claude.pedidos.length >= 2);
});

test("Publicaciones deja la generación de la cuenta del dueño en Groq", async () => {
  const antes = claude.pedidos.length;
  const respuesta = await ia.atenderIaLocal(pedido("/api/admin/linkedin", "{}"),
    () => assert.fail("La petición debe seguir directamente al Worker"), ORIGEN);
  assert.equal(respuesta, null);
  assert.equal(claude.pedidos.length, antes);
});
