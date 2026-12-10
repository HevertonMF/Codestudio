// Pruebas de scripts/voz_local.mjs: narración con la voz de la
// persona en el PC. Sin modelo ni micrófono: se prueban el estado,
// la validación de la muestra WAV, los límites de narrarEscenas y
// el narrador con un «python» falso (un guion ejecutable en una
// carpeta temporal). Nunca se toca el HOME real: HOME falso
// temporal; la muestra se guarda con modo 0600.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after } from "node:test";
import { dirTemporal } from "./ayuda.mjs";

// HOME falso antes de importar: CARPETA y MUESTRA se calculan en
// la importación desde os.homedir().
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-casa-voz-"));
const casaReal = process.env.HOME;
process.env.HOME = casa;
const { MUESTRA, motorVoz, estadoVoz, narrarEscenas, atenderVoz } = await import("../scripts/voz_local.mjs");
after(() => {
  process.env.HOME = casaReal;
  delete process.env.FAKE_VOZ_CAPTURA;
  try { fs.rmSync(casa, { recursive: true, force: true }); } catch {}
});

const CARPETA_VOZ = path.join(casa, ".local", "share", "codestudio-voz");
const PYTHON_FALSO = path.join(CARPETA_VOZ, "entorno", "bin", "python");

// WAV mínimo de 44 bytes (RIFF/WAVE) con `extra` bytes de datos.
function wavValido(extra = 0) {
  const buf = Buffer.alloc(44 + extra);
  buf.write("RIFF", 0, "ascii"); buf.writeUInt32LE(36 + extra, 4);
  buf.write("WAVE", 8, "ascii"); buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii"); buf.writeUInt32LE(extra, 40);
  return buf;
}

// Python falso para narrarEscenas: escribe el WAV de salida y
// captura los argumentos y el guion que recibió.
const GUION_PYTHON_OK = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const valor = n => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const guion = valor("--guion"), salida = valor("--salida");
if (process.env.FAKE_VOZ_CAPTURA) {
  fs.writeFileSync(process.env.FAKE_VOZ_CAPTURA, JSON.stringify({ args, guion: JSON.parse(fs.readFileSync(guion, "utf8")) }));
}
if (salida) fs.writeFileSync(salida, Buffer.from("RIFF....WAVE"));
`;
const GUION_PYTHON_ROTO = `#!/usr/bin/env node
console.error("modelo roto");
process.exit(1);
`;

function ponerPython(t, guion) {
  fs.mkdirSync(path.dirname(PYTHON_FALSO), { recursive: true });
  fs.writeFileSync(PYTHON_FALSO, guion, { mode: 0o755 });
  t.after(() => { try { fs.rmSync(PYTHON_FALSO, { force: true }); } catch {} });
}
function ponerMuestra(t) {
  fs.mkdirSync(CARPETA_VOZ, { recursive: true });
  fs.writeFileSync(MUESTRA, wavValido());
  t.after(() => { try { fs.rmSync(MUESTRA, { force: true }); } catch {} });
}

// Llamada a atenderVoz con un req falso (iterable asíncrono).
function llamada({ metodo, ruta, trozos = [] }) {
  let codigo, cuerpo;
  const req = { method: metodo, [Symbol.asyncIterator]: async function* () { for (const t of trozos) yield t; } };
  const responder = (c, b) => { codigo = c; cuerpo = b; };
  return { req, ruta, responder, ver: () => ({ codigo, cuerpo }) };
}

test("estado inicial: sin motor ni muestra", async () => {
  assert.deepEqual(estadoVoz(), { motor: false, muestra: false });
  const l = llamada({ metodo: "GET", ruta: "/pc/voz/estado" });
  assert.equal(await atenderVoz(l), true);
  assert.deepEqual(l.ver(), { codigo: 200, cuerpo: { motor: false, muestra: false } });
});

test("narrarEscenas sin motor da sin_voz", async () => {
  await assert.rejects(narrarEscenas([{ t: 0, texto: "hola" }], "pt", "/tmp/x.wav"), e => e.message === "sin_voz");
});

test("narrarEscenas con motor pero sin muestra da sin_voz", async (t) => {
  ponerPython(t, GUION_PYTHON_OK);
  await assert.rejects(narrarEscenas([{ t: 0, texto: "hola" }], "pt", "/tmp/x.wav"), e => e.message === "sin_voz");
});

test("narrarEscenas con motor y muestra pero sin texto da sin_texto", async (t) => {
  ponerPython(t, GUION_PYTHON_OK);
  ponerMuestra(t);
  await assert.rejects(narrarEscenas([], "pt", "/tmp/x.wav"), e => e.message === "sin_texto");
  await assert.rejects(narrarEscenas([{ t: 0 }, { t: "x", texto: "  " }, null], "pt", "/tmp/x.wav"), e => e.message === "sin_texto");
});

test("narrarEscenas con python falso: corta a 30 escenas y 300 caracteres, t >= 0, idioma a pt", async (t) => {
  ponerPython(t, GUION_PYTHON_OK);
  ponerMuestra(t);
  const dir = dirTemporal(t, "codestudio-voz-");
  const salida = path.join(dir, "narrado.wav");
  const captura = path.join(dir, "captura.json");
  process.env.FAKE_VOZ_CAPTURA = captura;
  t.after(() => { delete process.env.FAKE_VOZ_CAPTURA; });
  const escenas = [{ t: -5, texto: "x".repeat(400) }, ...Array.from({ length: 34 }, (_, i) => ({ t: i + 1, texto: `texto ${i}` }))];
  assert.equal(await narrarEscenas(escenas, "xx", salida), salida);
  assert.ok(fs.existsSync(salida));
  assert.ok(!fs.existsSync(salida.replace(/\.wav$/, "") + "-escenas.json"));   // el guion se borra al terminar
  const c = JSON.parse(fs.readFileSync(captura, "utf8"));
  assert.equal(c.guion.length, 30);
  assert.equal(c.guion[0].t, 0);
  assert.equal(c.guion[0].texto.length, 300);
  assert.ok(c.guion.every(e => e.t >= 0));
  const i = c.args.indexOf("--idioma");
  assert.ok(i >= 0 && c.args[i + 1] === "pt");   // idioma inválido -> pt
  assert.ok(c.args.includes("--salida") && c.args[c.args.indexOf("--salida") + 1] === salida);
});

test("narrarEscenas con python que falla da narrar: con el error", async (t) => {
  ponerPython(t, GUION_PYTHON_ROTO);
  ponerMuestra(t);
  const dir = dirTemporal(t, "codestudio-voz-");
  await assert.rejects(narrarEscenas([{ t: 0, texto: "hola" }], "pt", path.join(dir, "n.wav")),
    e => /^narrar: modelo roto/.test(e.message));
});

test("estadoVoz con motor y muestra da true en los dos", async (t) => {
  ponerPython(t, GUION_PYTHON_OK);
  ponerMuestra(t);
  assert.deepEqual(estadoVoz(), { motor: true, muestra: true });
  assert.equal(motorVoz(), true);
});

test("POST /pc/voz/muestra válida guarda el WAV con modo 0600", async (t) => {
  try { fs.rmSync(MUESTRA, { force: true }); } catch {}
  const l = llamada({ metodo: "POST", ruta: "/pc/voz/muestra", trozos: [wavValido(100)] });
  assert.equal(await atenderVoz(l), true);
  assert.equal(l.ver().codigo, 200);
  assert.equal(l.ver().cuerpo.muestra, true);
  assert.ok(fs.existsSync(MUESTRA));
  assert.equal(fs.statSync(MUESTRA).mode & 0o777, 0o600);
  assert.equal(fs.readFileSync(MUESTRA).length, 144);
});

test("POST /pc/voz/muestra corta o con magia mala da 400 datos", async () => {
  const corta = llamada({ metodo: "POST", ruta: "/pc/voz/muestra", trozos: [Buffer.alloc(10)] });
  assert.equal(await atenderVoz(corta), true);
  assert.deepEqual(corta.ver(), { codigo: 400, cuerpo: { error: "datos" } });
  const mala = Buffer.alloc(44); mala.write("NOPE", 0, "ascii");
  const l = llamada({ metodo: "POST", ruta: "/pc/voz/muestra", trozos: [mala] });
  assert.equal(await atenderVoz(l), true);
  assert.deepEqual(l.ver(), { codigo: 400, cuerpo: { error: "datos" } });
});

test("POST /pc/voz/muestra de más de 12 MB da 413 grande", async () => {
  const trozos = Array.from({ length: 13 }, () => Buffer.alloc(1024 * 1024));
  const l = llamada({ metodo: "POST", ruta: "/pc/voz/muestra", trozos });
  assert.equal(await atenderVoz(l), true);
  assert.deepEqual(l.ver(), { codigo: 413, cuerpo: { error: "grande" } });
});

test("atenderVoz ignora rutas que no son de voz", async () => {
  const l = llamada({ metodo: "GET", ruta: "/pc/video/estado" });
  assert.equal(await atenderVoz(l), false);
  const otra = llamada({ metodo: "GET", ruta: "/pc/voz/otra" });
  assert.equal(await atenderVoz(otra), false);
});
