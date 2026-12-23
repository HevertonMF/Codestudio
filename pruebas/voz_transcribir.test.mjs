import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { crearAtenderTranscripcion, leerClave, tipoAudio, URL_TRANSCRIPCION, MODELO_TRANSCRIPCION, MAX_AUDIO } from "../scripts/voz_transcribir.mjs";

const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(60, 1)]);
const pedido = (cuerpo, metodo = "POST") => ({ method: metodo, async *[Symbol.asyncIterator]() { yield cuerpo; } });
const llamar = async (atender, { cuerpo = WEBM, ruta = "/pc/voz/transcribir", idioma } = {}) => {
  let salida = null;
  const url = new URL("http://127.0.0.1" + ruta + (idioma ? "?idioma=" + idioma : ""));
  const atendido = await atender({ req: pedido(cuerpo), ruta, url, responder: (estado, datos) => { salida = { estado, datos }; } });
  return { atendido, ...salida };
};
const conClave = () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voz-"));
  const archivo = path.join(dir, "groq.env");
  fs.writeFileSync(archivo, "GROQ_API_KEY=gsk_prueba_que_no_es_real_123456\n", { mode: 0o600 });
  return archivo;
};

test("tipo de audio por la cabecera (webm, ogg, mp4) y nada más", () => {
  assert.equal(tipoAudio(WEBM).mime, "audio/webm");
  assert.equal(tipoAudio(Buffer.concat([Buffer.from("OggS"), Buffer.alloc(20)])).mime, "audio/ogg");
  assert.equal(tipoAudio(Buffer.concat([Buffer.alloc(4), Buffer.from("ftypM4A "), Buffer.alloc(20)])).mime, "audio/mp4");
  assert.equal(tipoAudio(Buffer.from("<script>alert(1)</script>")), null);
});

test("la clave sale del archivo o del entorno, solo con formato gsk_", () => {
  const archivo = conClave();
  assert.equal(leerClave(archivo, {}), "gsk_prueba_que_no_es_real_123456");
  assert.equal(leerClave("/no/existe", { GROQ_API_KEY: "gsk_del_entorno_123" }), "gsk_del_entorno_123");
  assert.equal(leerClave("/no/existe", { GROQ_API_KEY: "otra-cosa" }), null);
});

test("transcribe con el Whisper de Groq: URL fija, modelo, idioma y la clave solo en la cabecera", async () => {
  const llamadas = [];
  const atender = crearAtenderTranscripcion({ archivoClave: conClave(), entorno: {},
    pedir: async (destino, opciones) => { llamadas.push({ destino, opciones }); return new Response(JSON.stringify({ text: "  olá, crie um teste  " }), { status: 200 }); } });
  for (let vez = 0; vez < 2; vez++) {
    const r = await llamar(atender, { idioma: vez ? "es" : undefined });
    assert.deepEqual([r.atendido, r.estado, r.datos], [true, 200, { texto: "olá, crie um teste" }]);
  }
  assert.equal(llamadas.length, 2);
  assert.equal(llamadas[0].destino, URL_TRANSCRIPCION);
  assert.equal(llamadas[0].opciones.headers.Authorization, "Bearer gsk_prueba_que_no_es_real_123456");
  const f = llamadas[0].opciones.body;
  assert.equal(f.get("model"), MODELO_TRANSCRIPCION);
  assert.equal(f.get("language"), "pt");
  assert.equal(llamadas[1].opciones.body.get("language"), "es");
  assert.equal(f.get("file").type, "audio/webm");
});

test("errores claros y sin llamar a internet cuando no hace falta", async () => {
  let llamadas = 0;
  const pedir = async () => { llamadas++; return new Response("{}", { status: 429 }); };
  const sinClave = crearAtenderTranscripcion({ archivoClave: "/no/existe", entorno: {}, pedir });
  assert.deepEqual((await llamar(sinClave)).datos, { error: "sin_clave" });
  const atender = crearAtenderTranscripcion({ archivoClave: conClave(), entorno: {}, pedir });
  assert.deepEqual((await llamar(atender, { cuerpo: Buffer.from("no es audio, es texto") })).datos, { error: "datos" });
  assert.equal((await llamar(atender, { cuerpo: Buffer.alloc(MAX_AUDIO + 1, 1) })).estado, 413);
  assert.equal(llamadas, 0);
  const r = await llamar(atender);
  assert.deepEqual([r.estado, r.datos], [429, { error: "cota" }]);
  const invalida = crearAtenderTranscripcion({ archivoClave: conClave(), entorno: {}, pedir: async () => new Response("{}", { status: 401 }) });
  assert.deepEqual((await llamar(invalida)).datos, { error: "clave_invalida" });
  const caida = crearAtenderTranscripcion({ archivoClave: conClave(), entorno: {}, pedir: async () => { throw new Error("sin red"); } });
  assert.deepEqual((await llamar(caida)).datos, { error: "red" });
  const silencio = crearAtenderTranscripcion({ archivoClave: conClave(), entorno: {}, pedir: async () => new Response(JSON.stringify({ text: " . " }), { status: 200 }) });
  assert.deepEqual((await llamar(silencio)).datos, { texto: "" });
  // otras rutas no son suyas
  assert.equal((await llamar(atender, { ruta: "/pc/voz/estado" })).atendido, false);
});
