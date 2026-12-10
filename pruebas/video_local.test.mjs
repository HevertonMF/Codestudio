// Pruebas de scripts/video_local.mjs: nombres y escapes puros,
// infoVideo con un vídeo real generado por ffmpeg, preparación
// de la exportación (solo validación, sin exportar) y grabación
// en trozos (inicio/trozo/fin/cancelar).
// Red: ninguna. ffmpeg/ffprobe del PC: solo sobre archivos del
// proyecto temporal. Nunca se ejecuta código del proyecto.
import test from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { escaparFiltro, nombreGrabacion, infoVideo, prepararExportacion, atenderVideo } from "../scripts/video_local.mjs";
import { dirTemporal } from "./ayuda.mjs";

const correr = (exe, args) => new Promise((ok, mal) => execFile(exe, args, { timeout: 60_000 }, (e, out, err) => e ? mal(new Error(err || e.message)) : ok(out)));

function proyecto(t) {
  const raiz = dirTemporal(t, "codestudio-video-");
  return raiz;
}
async function videoPrueba(raiz, nombre = "clip.mp4") {
  const abs = path.join(raiz, nombre);
  await correr("ffmpeg", ["-hide_banner", "-nostdin", "-y", "-f", "lavfi", "-i", "testsrc=duration=1:size=320x240:rate=10",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", abs]);
  return abs;
}
function llamarVideo(raizPorId, { metodo = "POST", rota, corpo, url = "http://127.0.0.1/pc/video/trabajo" } = {}) {
  let codigo = null, cuerpo = null;
  const responder = (c, b) => { codigo = c; cuerpo = b; };
  const req = { method: metodo, headers: {}, async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(JSON.stringify(corpo)); } };
  const carpetaDe = (id) => { const r = raizPorId[id]; if (!r) throw Object.assign(new Error("proyecto"), { status: 404 }); return r; };
  return atenderVideo({ req, res: {}, ruta: rota, url: new URL(url), responder, carpetaDe, cabeceras: {} })
    .then((atendido) => ({ atendido, codigo, cuerpo }));
}

test("escaparFiltro: escapa :, ', \\, [, ], , y ; para el filtro de ffmpeg", () => {
  // Dos niveles (opción y grafo): «:» y «'» quedan con doble escape,
  // «[», «]», «,» y «;» con uno solo.
  assert.equal(escaparFiltro("a:b"), "a\\\\:b");
  assert.equal(escaparFiltro("a[b,c;d]"), "a\\[b\\,c\\;d\\]");
  assert.equal(escaparFiltro("normal-123"), "normal-123");
  assert.ok(escaparFiltro("a'b").includes("\\'"));
  assert.ok(escaparFiltro("a\\b").length > 3);
  // Ningún «:» queda sin escapar.
  assert.ok(!/(?<!\\) :/.test(escaparFiltro("a:b")));
});

test("nombreGrabacion: quita la fecha del nombre, deja solo caracteres seguros, nunca vacío", () => {
  assert.equal(nombreGrabacion("2026-12-09-1849-demo"), "demo");
  assert.equal(nombreGrabacion("grabacion-2026-12-09T17-48-41-158Z"), "grabacion");
  assert.equal(nombreGrabacion("demo 2026-12-09 18:49:00"), "demo");
  assert.equal(nombreGrabacion("Olá, mundo! (teste)"), "Ola-mundo-teste");
  assert.equal(nombreGrabacion(""), "grabacion");
  assert.equal(nombreGrabacion("..."), "grabacion");
  assert.ok(nombreGrabacion("a".repeat(100)).length <= 60);
});

test("infoVideo: vídeo real de 1 s, 320x240, sin audio", async (t) => {
  const raiz = proyecto(t);
  const abs = await videoPrueba(raiz);
  const info = await infoVideo(abs);
  assert.ok(info.duracion >= 0.9 && info.duracion <= 1.2, String(info.duracion));
  assert.equal(info.ancho, 320);
  assert.equal(info.alto, 240);
  assert.ok(info.fps >= 9 && info.fps <= 11, String(info.fps));
  assert.equal(info.audio, false);
  assert.equal(info.video, true);
  await assert.rejects(infoVideo(path.join(raiz, "nao-existe.mp4")), (e) => e.status === 422);
});

test("prepararExportacion: formato inválido, sin clips y corte vacío dan 400; vídeo sin vídeo da 422", async (t) => {
  const raiz = proyecto(t);
  const abs = await videoPrueba(raiz);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-video-exp-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const base = { clips: [{ ruta: "clip.mp4", inicio: 0, fin: 1 }] };
  await assert.rejects(prepararExportacion(raiz, { ...base, formato: "tiktok" }, tmp), (e) => e.status === 400);
  await assert.rejects(prepararExportacion(raiz, { formato: "original", clips: [] }, tmp), (e) => e.status === 400);
  await assert.rejects(prepararExportacion(raiz, { formato: "original", clips: Array.from({ length: 101 }, () => ({ ruta: "clip.mp4" })) }, tmp), (e) => e.status === 400);
  await assert.rejects(prepararExportacion(raiz, { formato: "original", clips: [{ ruta: "clip.mp4", inicio: 0.5, fin: 0.5 }] }, tmp), (e) => e.status === 400);
  fs.writeFileSync(path.join(raiz, "texto.txt"), "hola\n");
  await assert.rejects(prepararExportacion(raiz, { formato: "original", clips: [{ ruta: "texto.txt", inicio: 0, fin: 1 }] }, tmp), (e) => e.status === 422);
  await assert.rejects(prepararExportacion(raiz, { formato: "original", clips: [{ ruta: "../fora.mp4", inicio: 0, fin: 1 }] }, tmp), (e) => e.status === 400 || e.status === 404);
});

test("prepararExportacion: un clip válido prepara los argumentos de ffmpeg sin exportar", async (t) => {
  const raiz = proyecto(t);
  await videoPrueba(raiz);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-video-exp-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const p = await prepararExportacion(raiz, { formato: "original", clips: [{ ruta: "clip.mp4", inicio: 0, fin: 1 }], titulo: { texto: "Mi video", segundos: 2 } }, tmp);
  assert.ok(p.args.includes("-filter_complex"));
  assert.ok(p.args.includes("libx264"));
  assert.ok(p.duracionTotal >= 3 && p.duracionTotal <= 3.1, String(p.duracionTotal));
  assert.equal(p.segundosTitulo, 2);
  // El título con % y : va en archivo, nunca en el filtro: no aparece tal cual en los argumentos.
  assert.ok(!p.args.join(" ").includes("Mi video"));
  // Sin título, la duración es solo el clip.
  const p2 = await prepararExportacion(raiz, { formato: "youtube", clips: [{ ruta: "clip.mp4", inicio: 0, fin: 0.5 }] }, tmp);
  assert.equal(p2.ancho, 1920);
  assert.equal(p2.alto, 1080);
});

test("atenderVideo: trabajo desconocido da 404; ruta fuera de /pc/video/ no se atiende", async (t) => {
  const raiz = proyecto(t);
  const r = await llamarVideo({ p1: raiz }, { metodo: "GET", rota: "/pc/video/trabajo", url: "http://127.0.0.1/pc/video/trabajo?id=inexistente" });
  assert.equal(r.atendido, true);
  assert.equal(r.codigo, 404);
  const fuera = await llamarVideo({ p1: raiz }, { metodo: "GET", rota: "/pc/otra", url: "http://127.0.0.1/pc/otra" });
  assert.equal(fuera.atendido, false);
});

test("atenderVideo: info y silencios sobre el vídeo del proyecto", async (t) => {
  const raiz = proyecto(t);
  await videoPrueba(raiz);
  const info = await llamarVideo({ p1: raiz }, { rota: "/pc/video/info", corpo: { proyecto: "p1", ruta: "clip.mp4" } });
  assert.equal(info.codigo, 200);
  assert.equal(info.cuerpo.ancho, 320);
  const sil = await llamarVideo({ p1: raiz }, { rota: "/pc/video/silencios", corpo: { proyecto: "p1", ruta: "clip.mp4" } });
  assert.equal(sil.codigo, 200);
  assert.deepEqual(sil.cuerpo, { silencios: [], audio: false });
  const fuera = await llamarVideo({ p1: raiz }, { rota: "/pc/video/info", corpo: { proyecto: "p1", ruta: "../fora.mp4" } });
  assert.equal(fuera.codigo, 400);
});

test("grabar: inicio, trozos en orden, fin guarda en videos/ con fecha, cancelar borra", async (t) => {
  const raiz = proyecto(t);
  const mapa = { p1: raiz };
  const inicio = await llamarVideo(mapa, { rota: "/pc/video/guardar-inicio", corpo: { proyecto: "p1", nombre: "Minha demo" } });
  assert.equal(inicio.codigo, 200);
  const id = inicio.cuerpo.id;
  const b64 = Buffer.from("dados-falsos-de-video").toString("base64");
  const t1 = await llamarVideo(mapa, { rota: "/pc/video/guardar-trozo", corpo: { id, b64, n: 0 } });
  assert.equal(t1.codigo, 200);
  assert.equal(t1.cuerpo.total, Buffer.from("dados-falsos-de-video").length);
  // Trozo fuera de orden: 409.
  const fora = await llamarVideo(mapa, { rota: "/pc/video/guardar-trozo", corpo: { id, b64, n: 5 } });
  assert.equal(fora.codigo, 409);
  assert.equal(fora.cuerpo.error, "orden");
  const t2 = await llamarVideo(mapa, { rota: "/pc/video/guardar-trozo", corpo: { id, b64, n: 1 } });
  assert.equal(t2.cuerpo.n, 2);
  const fin = await llamarVideo(mapa, { rota: "/pc/video/guardar-fin", corpo: { id } });
  assert.equal(fin.codigo, 200);
  assert.match(fin.cuerpo.ruta, /^videos\/\d{4}-\d{2}-\d{2}-\d{4}-Minha-demo\.webm$/);
  assert.ok(fs.existsSync(path.join(raiz, fin.cuerpo.ruta)));
  // Segunda vez con el mismo id: ya no existe.
  assert.equal((await llamarVideo(mapa, { rota: "/pc/video/guardar-fin", corpo: { id } })).codigo, 404);
  // Cancelar una grabación nueva no deja archivo.
  const inicio2 = await llamarVideo(mapa, { rota: "/pc/video/guardar-inicio", corpo: { proyecto: "p1", nombre: "x" } });
  const cancelar = await llamarVideo(mapa, { rota: "/pc/video/guardar-cancelar", corpo: { id: inicio2.cuerpo.id } });
  assert.deepEqual(cancelar.cuerpo, { ok: true });
  assert.equal(fs.readdirSync(path.join(raiz, "videos")).length, 1);
  // Trozo demasiado grande y grabación desconocida.
  const inicio3 = await llamarVideo(mapa, { rota: "/pc/video/guardar-inicio", corpo: { proyecto: "p1", nombre: "y" } });
  t.after(async () => { await llamarVideo(mapa, { rota: "/pc/video/guardar-cancelar", corpo: { id: inicio3.cuerpo.id } }); });
  assert.equal((await llamarVideo(mapa, { rota: "/pc/video/guardar-trozo", corpo: { id: inicio3.cuerpo.id, b64: Buffer.alloc(8 * 1024 * 1024 + 1).toString("base64") } })).codigo, 413);
  assert.equal((await llamarVideo(mapa, { rota: "/pc/video/guardar-trozo", corpo: { id: "inexistente", b64 } })).codigo, 404);
});

test("grabar: como mucho 3 grabaciones a la vez", async (t) => {
  const raiz = proyecto(t);
  const mapa = { p1: raiz };
  const ids = [];
  for (let i = 0; i < 3; i++) ids.push((await llamarVideo(mapa, { rota: "/pc/video/guardar-inicio", corpo: { proyecto: "p1", nombre: `g${i}` } })).cuerpo.id);
  t.after(async () => { for (const id of ids) await llamarVideo(mapa, { rota: "/pc/video/guardar-cancelar", corpo: { id } }); });
  assert.equal((await llamarVideo(mapa, { rota: "/pc/video/guardar-inicio", corpo: { proyecto: "p1", nombre: "g3" } })).codigo, 409);
});
