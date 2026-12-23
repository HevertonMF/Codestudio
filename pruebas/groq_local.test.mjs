import test from "node:test";
import assert from "node:assert/strict";
import { pedirGroq } from "../scripts/groq_local.mjs";

const mensajes = [{ role: "user", content: "hola" }];
const entorno = { GROQ_API_KEY: "gsk_ficticia" };
const exito = () => Response.json({ choices: [{ message: { content: "bien" } }] });
const pedir = (fetch, cambios) => pedirGroq({ mensajes, entorno, archivoClave: "/dev/null", pedir: fetch, ...cambios });

test("Groq usa el modelo principal y no devuelve la clave", async () => {
  const r = await pedir(async (url, o) => {
    assert.equal(new URL(url).hostname, "api.groq.com");
    assert.equal(JSON.parse(o.body).model, "openai/gpt-oss-120b");
    return Response.json({ choices: [{ message: { content: entorno.GROQ_API_KEY } }] });
  });
  assert.equal(r.texto, "[omitido]");
  assert.ok(r.ms >= 0);
});

test("Groq rechaza sin clave, exceso de texto, credenciales incorrectas y errores de red", async () => {
  await assert.rejects(pedir(assert.fail, { entorno: {} }), { message: "sin_clave", status: 503 });
  await assert.rejects(pedir(assert.fail, { mensajes: [{ role: "user", content: "x".repeat(40001) }] }), { status: 400 });
  await assert.rejects(pedir(() => new Response(null, { status: 401 })), { message: "clave_invalida", status: 503 });
  await assert.rejects(pedir(() => { throw Error(entorno.GROQ_API_KEY); }), { message: "red", status: 502 });
});

test("Groq espera una vez ante 429 y respeta el máximo", async () => {
  const cota = segundos => new Response(null, { status: 429, headers: { "Retry-After": segundos } });
  let n = 0;
  assert.equal((await pedir(() => ++n === 1 ? cota("0") : exito())).texto, "bien");
  assert.equal(n, 2);
  await assert.rejects(pedir(() => { n++; return cota("0"); }), { status: 429 });
  assert.equal(n, 4);
  await assert.rejects(pedir(() => { n++; return cota("21"); }), { message: "cota" });
  assert.equal(n, 5);
});

test("Groq cambia al modelo de reserva solo por modelo indisponible", async () => {
  for (const status of [400, 404]) {
    const modelos = [];
    const r = await pedir((url, o) => {
      modelos.push(JSON.parse(o.body).model);
      return modelos.length === 1 ? Response.json({ error: { code: "model_not_found" } }, { status }) : exito();
    });
    assert.equal(r.modelo, "openai/gpt-oss-20b");
    assert.equal(modelos.length, 2);
  }
  await assert.rejects(pedir(() => new Response(null, { status: 400 })), { message: "servicio" });
});

test("gpt-oss razona con esfuerzo bajo y, si la respuesta sale vacía por falta de tokens, repite una vez con el doble", async () => {
  const cuerpos = [];
  const pedir = async (_, o) => {
    cuerpos.push(JSON.parse(o.body));
    return cuerpos.length === 1
      ? new Response(JSON.stringify({ choices: [{ message: { content: "" }, finish_reason: "length" }] }), { status: 200 })
      : new Response(JSON.stringify({ choices: [{ message: { content: "ok" }, finish_reason: "stop" }] }), { status: 200 });
  };
  const r = await pedirGroq({ mensajes: [{ role: "user", content: "hola" }], max_tokens: 20, pedir, entorno: { GROQ_API_KEY: "gsk_" + "x".repeat(30) } });
  assert.equal(r.texto, "ok");
  assert.deepEqual(cuerpos.map(c => [c.max_tokens, c.reasoning_effort]), [[1024, "low"], [2048, "low"]]);
});
