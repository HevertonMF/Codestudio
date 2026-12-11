// Pruebas de scripts/arreglar_video.mjs: un .webm sin duración en el cabecero (como el de MediaRecorder)
// se rehace con ffmpeg antes de dárselo a OpenScreen. Sin ffmpeg/ffprobe en el PC, se saltan.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { asegurarDuracion, duracionDeCabecero } from "../scripts/arreglar_video.mjs";

const hay = exe => { try { execFileSync(exe, ["-version"], { stdio: "ignore" }); return true; } catch { return false; } };
const sinFfmpeg = !hay("ffmpeg") || !hay("ffprobe");
const carpeta = () => fs.mkdtempSync(path.join(os.tmpdir(), "arreglar-video-"));

test("webm sin duración (escrito a un pipe, como MediaRecorder): se remuxa y la copia tiene duración", { skip: sinFfmpeg && "sin ffmpeg" }, async t => {
  const dir = carpeta(); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const crudo = path.join(dir, "demo-1-crudo.webm");
  // al escribir en un pipe, ffmpeg no puede volver atrás a poner la duración: queda N/A
  fs.writeFileSync(crudo, execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=d=2:s=320x240:r=30",
    "-c:v", "libvpx", "-deadline", "realtime", "-f", "webm", "pipe:1"], { maxBuffer: 50_000_000 }));
  assert.equal(await duracionDeCabecero(crudo), null, "el .webm de prueba debe salir sin duración");
  const antes = fs.readFileSync(crudo);
  const r = await asegurarDuracion(crudo);
  assert.equal(r.temporal, true);
  assert.notEqual(r.ruta, crudo);
  const d = await duracionDeCabecero(r.ruta);
  assert.ok(d > 1.5 && d < 2.5, `duración ${d}`);
  assert.deepEqual(fs.readFileSync(crudo), antes, "el crudo original no cambia");
});

test("vídeo que ya trae duración: se usa tal cual, sin copia", { skip: sinFfmpeg && "sin ffmpeg" }, async t => {
  const dir = carpeta(); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const bueno = path.join(dir, "bueno.webm");
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=d=1:s=160x120:r=15", "-c:v", "libvpx", "-deadline", "realtime", bueno]);
  assert.deepEqual(await asegurarDuracion(bueno), { ruta: bueno, temporal: false });
  assert.deepEqual(fs.readdirSync(dir), ["bueno.webm"]);
});

test("archivo que no es vídeo: error claro y no deja copias", { skip: sinFfmpeg && "sin ffmpeg" }, async t => {
  const dir = carpeta(); t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const roto = path.join(dir, "roto-crudo.webm"); fs.writeFileSync(roto, "no es un vídeo");
  await assert.rejects(asegurarDuracion(roto));
  assert.deepEqual(fs.readdirSync(dir), ["roto-crudo.webm"]);
});
