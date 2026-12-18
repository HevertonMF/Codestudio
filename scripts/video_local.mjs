// Vídeo dentro del editor: grabar (en trozos del MediaRecorder), ver datos, silencios y miniaturas, y exportar cortes.
// Rutas /pc/video/* de la puente (con el mismo token que las demás). Todo con ffmpeg/ffprobe del PC.
//
//  POST /pc/video/guardar-inicio {proyecto, nombre}        → {id}
//  POST /pc/video/guardar-trozo  {id, b64, n?}             → {ok, total}   (n opcional: número del trozo, desde 0, para comprobar el orden)
//  POST /pc/video/guardar-fin    {id}                      → {ruta}        (videos/AAAA-MM-DD-HHMM-<nombre>.webm)
//  POST /pc/video/guardar-cancelar {id}                    → {ok}
//  POST /pc/video/info       {proyecto, ruta}              → {duracion, ancho, alto, fps, audio}
//  POST /pc/video/silencios  {proyecto, ruta, umbralDb, minimoSeg} → {silencios:[{inicio, fin}], audio}
//  POST /pc/video/miniaturas {proyecto, ruta, cantidad}    → {imagenes:[{t, b64}]}   (jpg de 160 px de ancho)
//  POST /pc/video/exportar   {proyecto, clips, titulo?, subtitulos?, formato, salida} → {trabajo}
//  GET  /pc/video/trabajo?id=  (JSON; con «Accept: text/event-stream» o &sse=1, SSE hasta el final)
//  POST /pc/video/cancelar   {trabajo}                     → {ok}
//
// Los tiempos de «subtitulos» son del vídeo ya cortado (la suma de los clips), sin contar el cartón del título.
//
// Seguridad: ffmpeg/ffprobe con execFile/spawn y argumentos en lista (nunca shell); las rutas siempre dentro de la
// carpeta del proyecto (dentroReal); el texto de la persona nunca entra en el filtro: el título va en un archivo
// (drawtext textfile, sin expansión de %) y los subtítulos en un .srt; las únicas rutas que entran en el filtro se
// escapan con escaparFiltro (niveles de opción y de grafo).
import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";

const MAX_TROZO = 8 * 1024 * 1024, MAX_GRABACION = 4 * 1024 ** 3, MAX_GRABACIONES = 3;
const INACTIVIDAD = Number(process.env.CODESTUDIO_VIDEO_INACTIVIDAD_MS) || 10 * 60_000;   // 10 min sin trozos: se cancela (la variable es solo para las pruebas)
const MAX_JSON_TROZO = Math.ceil(MAX_TROZO / 3) * 4 + 64 * 1024;   // base64 de 8 MB y el resto del JSON
const MAX_JSON = 2_000_000, MAX_CLIPS = 100, MAX_SUBTITULOS = 2000;
const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(path.delimiter);
const ENTORNO = { ...process.env, PATH: PATH_COMPLETO };
const FORMATOS = { youtube: [1920, 1080], linkedin: [1920, 1080], vertical: [1080, 1920], cuadrado: [1080, 1080] };

const error = (mensaje, status = 400, detalle) => Object.assign(new Error(mensaje), { status, detalle });

// ---- utilidades ----
async function leerJson(req, max) {
  let total = 0; const trozos = [];
  for await (const t of req) { total += t.length; if (total > max) throw error("grande", 413); trozos.push(t); }
  if (!total) return {};
  try { return JSON.parse(Buffer.concat(trozos).toString("utf8")); } catch { throw error("json", 400); }
}
const ejecutar = (exe, args, { timeout = 120_000, binario = false } = {}) => new Promise(ok => {
  execFile(exe, args, { timeout, maxBuffer: 64_000_000, env: ENTORNO, cwd: os.tmpdir(), encoding: binario ? "buffer" : "utf8" },
    (e, stdout, stderr) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, stdout, stderr: String(stderr || ""), error: e }));
});
const numero = (v, def, min, max) => { const n = Number(v ?? def); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def; };
// nombre de archivo seguro: sin acentos, solo letras, números, «-», «_» y «.»; nunca vacío
const nombreSeguro = (texto, def) => String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^\w.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 60) || def;
// Escape de un valor para una opción de filtro de ffmpeg dentro de -filter_complex (dos niveles, como en la documentación):
// 1) opción: «\», «'» y «:»; 2) grafo: «\», «'», «[», «]», «,» y «;»
export const escaparFiltro = v => String(v).replace(/[\\':]/g, m => "\\" + m).replace(/[\\'[\],;]/g, m => "\\" + m);

// archivo de vídeo del proyecto (tiene que existir y ser un archivo normal)
function archivoDe(raiz, ruta) {
  const abs = dentroReal(raiz, String(ruta || ""), { debeExistir: true });
  if (!fs.statSync(abs).isFile()) throw error("ruta", 400);
  return abs;
}
// carpeta videos/ del proyecto (se crea si falta; si fuera un enlace hacia fuera, dentroReal lo rechaza)
function carpetaVideos(raiz) {
  const dir = dentroReal(raiz, "videos");
  fs.mkdirSync(dir, { recursive: true });
  return dentroReal(raiz, "videos", { debeExistir: true });
}
// ¿el nombre ya está tomado? lstat no sigue enlaces: un enlace (roto o no) también cuenta como ocupado
const ocupado = p => !!fs.lstatSync(p, { throwIfNoEntry: false });
// carpeta privada para trabajar (0700, creada nueva por mkdtemp: nadie pudo dejar enlaces dentro)
function carpetaPrivada(padre, prefijo) {
  const dir = fs.mkdtempSync(path.join(padre, prefijo));
  fs.chmodSync(dir, 0o700);
  return dir;
}
// Mueve un archivo de una carpeta privada a «dir» (videos/ del proyecto) con el primer nombre libre (base.ext, base-2.ext…;
// con «extras», ninguna de esas extensiones puede existir con ese nombre). Nunca sigue enlaces ni pisa nada:
// link() y copyFile con COPYFILE_EXCL (O_CREAT|O_EXCL) fallan con EEXIST si el nombre existe, aunque sea un enlace.
// Al final se comprueba con dentroReal que el archivo está dentro del proyecto y que es un archivo normal.
function colocar(raiz, origen, dir, base, ext, extras = []) {
  const real = fs.realpathSync(raiz);
  if (dentroReal(raiz, path.relative(real, dir), { debeExistir: true }) !== dir || fs.lstatSync(dir).isSymbolicLink()) throw error("ruta", 400);
  for (let i = 1; i < 10_000; i++) {
    const nombre = i === 1 ? base : `${base}-${i}`, destino = path.join(dir, nombre + ext);
    if ([ext, ...extras].some(e => ocupado(path.join(dir, nombre + e)))) continue;
    try { fs.linkSync(origen, destino); }
    catch (e) {
      if (e.code === "EEXIST") continue;
      if (!["EXDEV", "EPERM", "ENOTSUP", "EOPNOTSUPP", "EMLINK"].includes(e.code)) throw e;
      try { fs.copyFileSync(origen, destino, fs.constants.COPYFILE_EXCL); }
      catch (e2) { if (e2.code === "EEXIST") continue; throw e2; }
    }
    fs.rmSync(origen, { force: true });
    const st = fs.lstatSync(destino);
    if (!st.isFile() || dentroReal(raiz, path.relative(real, destino), { debeExistir: true }) !== destino) { if (!st.isSymbolicLink()) fs.rmSync(destino, { force: true }); throw error("ruta", 400); }
    return destino;
  }
  throw error("nombre", 409);
}
// nombre de una grabación: sin la fecha/hora que la página ya haya puesto (guardar-fin pone la suya delante)
// «2026-12-09-1849-demo», «grabacion-2026-12-09T17-48-41-158Z», «demo 2026-12-09 18:49:00» → «demo» / «grabacion»
const FECHA_EN_NOMBRE = /\d{4}-\d{2}-\d{2}(?:[T_ -]?\d{2}[-:h.]?\d{2}(?:[-:.]?\d{2}(?:[.,-]\d{1,6})?)?(?:Z|[+-]\d{2}:?\d{2})?)?/gi;
export const nombreGrabacion = texto => nombreSeguro(String(texto || "").replace(FECHA_EN_NOMBRE, "-"), "grabacion");
const relativaA = (raiz, abs) => path.relative(fs.realpathSync(raiz), abs).split(path.sep).join("/");

// ---- ffprobe ----
const fraccion = t => { const [a, b] = String(t || "").split("/").map(Number); return b ? a / b : a; };
export async function infoVideo(abs) {
  const r = await ejecutar("ffprobe", ["-v", "error", "-print_format", "json", "-show_format", "-show_streams", "--", abs], { timeout: 30_000 });
  if (r.codigo !== 0) throw error("video", 422, r.stderr.split(abs).join(path.basename(abs)).trim().slice(0, 500) || "ffprobe falhou");   // sin la ruta completa del PC
  let datos; try { datos = JSON.parse(r.stdout); } catch { throw error("video", 422, "ffprobe: resposta inválida"); }
  const streams = datos.streams || [], v = streams.find(s => s.codec_type === "video" && !s.disposition?.attached_pic);
  const audio = streams.some(s => s.codec_type === "audio");
  let duracion = Number(datos.format?.duration);
  if (!(duracion > 0)) duracion = Math.max(0, ...streams.map(s => Number(s.duration)).filter(n => n > 0));
  if (!(duracion > 0)) duracion = await duracionLeyendo(abs);   // webm del MediaRecorder sin duración en la cabecera
  let fps = v ? fraccion(v.avg_frame_rate) : 0;
  if (!(fps > 0 && fps <= 240)) fps = v ? fraccion(v.r_frame_rate) : 0;
  if (!(fps > 0 && fps <= 240)) fps = 0;
  return { duracion: Math.round(duracion * 1000) / 1000, ancho: v?.width || 0, alto: v?.height || 0, fps: Math.round(fps * 100) / 100, audio, video: !!v };
}
// lee todos los paquetes sin decodificar (rápido) y se queda con el último tiempo
async function duracionLeyendo(abs) {
  const r = await ejecutar("ffmpeg", ["-hide_banner", "-nostdin", "-v", "error", "-i", abs, "-map", "0", "-c", "copy", "-f", "null", "-progress", "pipe:1", "-nostats", "-"], { timeout: 120_000 });
  const tiempos = [...String(r.stdout).matchAll(/out_time_us=(\d+)/g)].map(m => Number(m[1]));
  return tiempos.length ? tiempos.at(-1) / 1e6 : 0;
}

// ---- silencios (silencedetect) ----
async function silencios(abs, umbralDb, minimoSeg) {
  const info = await infoVideo(abs);
  if (!info.audio) return { silencios: [], audio: false };
  const filtro = `silencedetect=noise=${umbralDb}dB:d=${minimoSeg}`;   // solo números ya validados
  const r = await ejecutar("ffmpeg", ["-hide_banner", "-nostdin", "-nostats", "-i", abs, "-map", "0:a:0", "-af", filtro, "-f", "null", "-"], { timeout: 600_000 });
  if (r.codigo !== 0) throw error("video", 422, r.stderr.trim().split("\n").slice(-3).join("\n").slice(0, 500));
  const lista = []; let inicio = null;
  for (const linea of r.stderr.split("\n")) {
    let m = linea.match(/silence_start: (-?[\d.]+)/);
    if (m) { inicio = Math.max(0, Number(m[1])); continue; }
    m = linea.match(/silence_end: (-?[\d.]+)/);
    if (m && inicio !== null) { lista.push({ inicio: +inicio.toFixed(3), fin: +Number(m[1]).toFixed(3) }); inicio = null; }
  }
  if (inicio !== null && info.duracion > inicio) lista.push({ inicio: +inicio.toFixed(3), fin: info.duracion });   // silencio hasta el final
  return { silencios: lista, audio: true };
}

// ---- miniaturas para la línea de tiempo: una búsqueda por imagen (rápido también en vídeos largos), 4 a la vez ----
async function miniaturas(abs, cantidad) {
  const { duracion, video } = await infoVideo(abs);
  if (!video) throw error("sin_video", 422);
  const tiempos = Array.from({ length: cantidad }, (_, i) => +((i + 0.5) * duracion / cantidad).toFixed(3));
  const imagenes = new Array(cantidad);
  let siguiente = 0;
  const trabajador = async () => {
    while (siguiente < cantidad) {
      const i = siguiente++, t = tiempos[i];
      const r = await ejecutar("ffmpeg", ["-hide_banner", "-nostdin", "-v", "error", "-ss", String(t), "-i", abs, "-frames:v", "1",
        "-vf", "scale=160:-2", "-q:v", "6", "-f", "image2pipe", "-c:v", "mjpeg", "-"], { timeout: 30_000, binario: true });
      imagenes[i] = { t, b64: r.codigo === 0 && r.stdout.length ? r.stdout.toString("base64") : null };
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, cantidad) }, trabajador));
  return { imagenes: imagenes.filter(x => x.b64) };
}

// ---- grabación en trozos (MediaRecorder → videos/AAAA-MM-DD-HHMM-<nombre>.webm) ----
const grabaciones = new Map();
function cancelarGrabacion(g) {
  grabaciones.delete(g.id); clearTimeout(g.reloj);
  g.cola = g.cola.catch(() => {}).then(async () => { await g.archivo.close().catch(() => {}); fs.rmSync(g.privado, { recursive: true, force: true }); });
  return g.cola;
}
const vigilar = g => { clearTimeout(g.reloj); g.reloj = setTimeout(() => cancelarGrabacion(g), INACTIVIDAD); g.reloj.unref?.(); };
async function grabarInicio(raiz, nombre) {
  if (grabaciones.size >= MAX_GRABACIONES) throw error("ocupado", 409);
  const dir = carpetaVideos(raiz), id = crypto.randomBytes(12).toString("hex");
  // carpeta privada nueva dentro de videos/ (mismo disco: al final se mueve sin copiar 4 GB; /tmp puede ser pequeño)
  const privado = carpetaPrivada(dir, ".grabando-");
  const temporal = path.join(privado, "grabacion.parte");
  const g = { id, raiz, dir, privado, nombre: nombreGrabacion(nombre), temporal, total: 0, n: 0, cola: Promise.resolve() };
  try { g.archivo = await fs.promises.open(temporal, "wx", 0o600); }
  catch (e) { fs.rmSync(privado, { recursive: true, force: true }); throw e; }
  grabaciones.set(id, g); vigilar(g);
  return { id };
}
function grabarTrozo(c) {
  const g = grabaciones.get(String(c.id || ""));
  if (!g) throw error("grabacion", 404);
  if (typeof c.b64 !== "string" || !c.b64) throw error("datos", 400);
  if (c.n !== undefined && Number(c.n) !== g.n) throw error("orden", 409, `esperado o trozo ${g.n}`);
  const datos = Buffer.from(c.b64, "base64");
  if (!datos.length) throw error("datos", 400);
  if (datos.length > MAX_TROZO) throw error("grande", 413);
  if (g.total + datos.length > MAX_GRABACION) { cancelarGrabacion(g); throw error("grande", 413, "a gravação passou de 4 GB e foi cancelada"); }
  g.total += datos.length; g.n++; vigilar(g);
  // en orden de llegada, aunque la página mande el siguiente antes de que termine este
  const escrito = g.cola.then(() => g.archivo.write(datos));
  g.cola = escrito.catch(() => {});
  return escrito.then(() => ({ ok: true, total: g.total, n: g.n }));
}
async function grabarFin(id) {
  const g = grabaciones.get(String(id || ""));
  if (!g) throw error("grabacion", 404);
  grabaciones.delete(g.id); clearTimeout(g.reloj);
  await g.cola; await g.archivo.close();
  if (!g.total) { fs.rmSync(g.privado, { recursive: true, force: true }); throw error("datos", 400, "gravação vazia"); }
  const d = new Date(), dos = n => String(n).padStart(2, "0");
  const base = `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}-${g.nombre}`;
  // el webm del MediaRecorder no trae duración ni índice: se re-empaqueta sin recodificar (rápido); si falla, queda tal cual
  const arreglado = path.join(g.privado, "arreglado.webm");
  try {
    const r = await ejecutar("ffmpeg", ["-hide_banner", "-nostdin", "-v", "error", "-i", g.temporal, "-map", "0", "-c", "copy", "-f", "webm", "-y", arreglado], { timeout: 600_000 });
    const bueno = r.codigo === 0 && fs.lstatSync(arreglado, { throwIfNoEntry: false })?.size > 0;
    const destino = colocar(g.raiz, bueno ? arreglado : g.temporal, g.dir, base, ".webm");
    return { ruta: relativaA(g.raiz, destino) };
  } finally { fs.rmSync(g.privado, { recursive: true, force: true }); }
}

// ---- exportar: cortes, título, subtítulos y formato en un solo ffmpeg ----
let fuenteSistema;
async function fuente() {
  if (fuenteSistema !== undefined) return fuenteSistema;
  const r = await ejecutar("fc-match", ["-f", "%{file}", "DejaVu Sans:bold"], { timeout: 5000 });
  const candidatas = [r.codigo === 0 ? r.stdout.trim() : "", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", "/usr/share/fonts/TTF/DejaVuSans-Bold.ttf", "/usr/share/fonts/dejavu-sans-fonts/DejaVuSans-Bold.ttf"];
  return (fuenteSistema = candidatas.find(f => f && fs.existsSync(f)) || null);
}
// tiempo SRT: 00:01:02,345
const tiempoSrt = s => { const ms = Math.round(Math.max(0, s) * 1000), h = Math.floor(ms / 3600000), m = Math.floor(ms / 60000) % 60, seg = Math.floor(ms / 1000) % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(seg).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
// texto de un subtítulo: libass interpreta {…} (etiquetas ASS, también sin «\»: comentarios ocultos), <…> (html del SRT) y «\N»;
// libass no tiene escape para «{», así que las llaves pasan a ❴❵ (se ven casi iguales) y tras cada «\» va un separador invisible
const textoSubtitulo = t => String(t).replace(/\r/g, "").replace(/\\/g, "\\\u2060").replace(/\{/g, "\u2774").replace(/\}/g, "\u2775").replace(/</g, "\u2039").replace(/>/g, "\u203A")
  .split("\n").map(l => l.trim()).filter(Boolean).join("\n") || " ";
// título en varias líneas cortas (drawtext no corta solo)
function partirTitulo(texto, porLinea) {
  const lineas = [];
  for (const parrafo of String(texto).replace(/\r/g, "").split("\n")) {
    let actual = "";
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      if (actual && (actual + " " + palabra).length > porLinea) { lineas.push(actual); actual = ""; }
      actual = actual ? actual + " " + palabra : palabra;
      while (actual.length > porLinea) { lineas.push(actual.slice(0, porLinea)); actual = actual.slice(porLinea); }
    }
    if (actual) lineas.push(actual);
  }
  return lineas.slice(0, 6).join("\n");
}

// prepara todo (valida, escribe el .srt y el texto del título) y devuelve los argumentos de ffmpeg
export async function prepararExportacion(raiz, c, temporal) {
  const formato = ["original", "youtube", "vertical", "cuadrado", "linkedin"].includes(c.formato) ? c.formato : null;
  if (!formato) throw error("datos", 400, "formato inválido");
  if (!Array.isArray(c.clips) || !c.clips.length || c.clips.length > MAX_CLIPS) throw error("datos", 400, `de 1 a ${MAX_CLIPS} clipes`);
  const infos = new Map(), clips = [];
  for (const clip of c.clips) {
    const abs = archivoDe(raiz, clip?.ruta);
    if (!infos.has(abs)) infos.set(abs, await infoVideo(abs));
    const info = infos.get(abs);
    if (!info.video) throw error("sin_video", 422, `${clip.ruta}: sem vídeo`);
    const inicio = numero(clip.inicio, 0, 0, info.duracion), fin = numero(clip.fin, info.duracion, 0, info.duracion);
    if (!(fin - inicio >= 0.05)) throw error("datos", 400, `${clip.ruta}: corte vazio (${inicio}–${fin})`);
    clips.push({ abs, inicio: +inicio.toFixed(3), duracion: +(fin - inicio).toFixed(3), info });   // sin notación 1e-7 en los argumentos
  }
  // tamaño y fps de salida
  const primero = clips[0].info, par = n => Math.max(2, Math.round(n / 2) * 2);
  let [ancho, alto] = FORMATOS[formato] || [par(primero.ancho), par(primero.alto)];
  if (formato === "original" && ancho * alto > 3840 * 2160) { const f = Math.sqrt(3840 * 2160 / (ancho * alto)); ancho = par(ancho * f); alto = par(alto * f); }
  const fps = formato === "original" && primero.fps >= 10 && primero.fps <= 60 ? Math.round(primero.fps * 100) / 100 : 30;

  const args = ["-hide_banner", "-nostdin", "-y"], filtros = [];
  clips.forEach((clip, i) => {
    args.push("-ss", String(clip.inicio), "-t", String(clip.duracion), "-i", clip.abs);
    const D = clip.duracion, base = `[${i}:v:0]trim=duration=${D},setpts=PTS-STARTPTS,fps=${fps}`;
    if (formato === "vertical") {   // fondo: el mismo vídeo ampliado y desenfocado (desenfoque a ¼ de tamaño: mucho más rápido)
      const a4 = par(ancho / 4), h4 = par(alto / 4);
      filtros.push(`${base},split[fa${i}][fb${i}]`,
        `[fa${i}]scale=${a4}:${h4}:force_original_aspect_ratio=increase,crop=${a4}:${h4},gblur=sigma=8,scale=${ancho}:${alto},eq=brightness=-0.12[fo${i}]`,
        `[fb${i}]scale=${ancho}:${alto}:force_original_aspect_ratio=decrease:force_divisible_by=2[fr${i}]`,
        `[fo${i}][fr${i}]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v${i}]`);
    } else {
      filtros.push(`${base},scale=${ancho}:${alto}:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=${ancho}:${alto}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1,format=yuv420p[v${i}]`);
    }
    filtros.push(clip.info.audio
      ? `[${i}:a:0]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,apad=whole_dur=${D},atrim=duration=${D},asetpts=PTS-STARTPTS[a${i}]`
      : `anullsrc=r=48000:cl=stereo,atrim=duration=${D},aformat=sample_fmts=fltp:channel_layouts=stereo[a${i}]`);
  });
  filtros.push(`${clips.map((_, i) => `[v${i}][a${i}]`).join("")}concat=n=${clips.length}:v=1:a=1[vc][ac]`);
  let video = "[vc]", duracionTotal = clips.reduce((s, x) => s + x.duracion, 0);

  // subtítulos quemados (tiempos sobre el vídeo cortado, antes del título)
  const subtitulos = Array.isArray(c.subtitulos) ? c.subtitulos.slice(0, MAX_SUBTITULOS) : [];
  const validos = subtitulos.map(s => ({ inicio: Number(s?.inicio), fin: Number(s?.fin), texto: String(s?.texto ?? "").slice(0, 500) }))
    .filter(s => Number.isFinite(s.inicio) && Number.isFinite(s.fin) && s.fin > s.inicio && s.texto.trim()).sort((a, b) => a.inicio - b.inicio);
  if (validos.length) {
    const srt = path.join(temporal, "subtitulos.srt");
    fs.writeFileSync(srt, validos.map((s, i) => `${i + 1}\n${tiempoSrt(s.inicio)} --> ${tiempoSrt(s.fin)}\n${textoSubtitulo(s.texto)}\n`).join("\n"));
    const vertical = alto > ancho;
    const estilo = `FontName=DejaVu Sans,FontSize=${vertical ? 13 : 18},Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=2,Shadow=0,MarginV=${vertical ? 60 : 22}`;
    filtros.push(`${video}subtitles=filename=${escaparFiltro(srt)}:charenc=UTF-8:original_size=${ancho}x${alto}:force_style=${escaparFiltro(estilo)}[vs]`);
    video = "[vs]";
  }

  // cartón de apertura con el título (texto en archivo, sin expansión: «%», «:» y «'» se ven tal cual)
  let segundosTitulo = 0;
  const textoTitulo = String(c.titulo?.texto ?? "").trim().slice(0, 300);
  if (textoTitulo) {
    const fontfile = await fuente();
    if (!fontfile) throw error("video", 500, "nenhuma fonte do sistema encontrada (instale fonts-dejavu)");
    segundosTitulo = numero(c.titulo.segundos, 3, 1, 15);
    const tamano = Math.round(Math.min(ancho, alto) / (alto > ancho ? 11 : 12));
    const porLinea = Math.max(8, Math.floor(ancho * 0.84 / (tamano * 0.6)));
    // una drawtext por línea: el ffmpeg 8 dibuja el salto de línea como un cuadrado y así cada línea se centra sola
    const lineas = partirTitulo(textoTitulo, porLinea).split("\n"), paso = Math.round(tamano * 1.4);
    const T = segundosTitulo, fundido = Math.min(0.5, T / 4), arriba = Math.round(alto / 2 - lineas.length * paso / 2);
    const dibujos = lineas.map((linea, k) => {
      const archivo = path.join(temporal, `titulo-${k}.txt`);
      fs.writeFileSync(archivo, linea);
      return `drawtext=fontfile=${escaparFiltro(fontfile)}:textfile=${escaparFiltro(archivo)}:expansion=none:y_align=font:fontcolor=0xF3F1EA:fontsize=${tamano}:x=(w-text_w)/2:y=${arriba + k * paso},`;
    });
    // raya de acento debajo del bloque de texto
    const raya = Math.round(ancho * 0.07), grosor = Math.max(4, Math.round(tamano / 12));
    filtros.push(`color=c=0x111318:s=${ancho}x${alto}:r=${fps}:d=${T},format=yuv420p,` + dibujos.join("") +
      `drawbox=x=${Math.round((ancho - raya) / 2)}:y=${arriba + lineas.length * paso + Math.round(tamano * 0.4)}:w=${raya}:h=${grosor}:color=0xE0A84B:t=fill,` +
      `fade=t=in:st=0:d=${fundido},fade=t=out:st=${(T - fundido).toFixed(3)}:d=${fundido},setsar=1[vt]`,
      `anullsrc=r=48000:cl=stereo,atrim=duration=${T},aformat=sample_fmts=fltp:channel_layouts=stereo[at]`,
      `[vt][at]${video}[ac]concat=n=2:v=1:a=1[vf][af]`);
    video = "[vf]"; duracionTotal += T;
  }
  const audio = textoTitulo ? "[af]" : "[ac]";
  const limite = formato === "linkedin" || formato === "youtube" ? ["-maxrate", "12M", "-bufsize", "24M"] : formato === "vertical" || formato === "cuadrado" ? ["-maxrate", "8M", "-bufsize", "16M"] : [];
  args.push("-filter_complex", filtros.join(";"), "-map", video, "-map", audio,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", ...limite, "-pix_fmt", "yuv420p", "-r", String(fps),
    "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-movflags", "+faststart",
    "-progress", "pipe:1", "-nostats");
  return { args, duracionTotal, segundosTitulo, ancho, alto, fps };
}

// un solo trabajo a la vez; se guardan los últimos para que la página pueda leer el resultado
const trabajos = new Map();
let trabajoActual = null;
async function exportar(raiz, c) {
  if (trabajoActual) throw error("ocupado", 409);
  const temporal = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-video-"));
  let preparado;
  try { preparado = await prepararExportacion(raiz, c, temporal); }
  catch (e) { fs.rmSync(temporal, { recursive: true, force: true }); throw e; }
  fs.chmodSync(temporal, 0o700);
  let dir;
  try { dir = carpetaVideos(raiz); } catch (e) { fs.rmSync(temporal, { recursive: true, force: true }); throw e; }
  // ffmpeg escribe en la carpeta privada (fuera del proyecto); solo al final se mueve a videos/ con colocar()
  const base = nombreSeguro(String(c.salida || "").replace(/\.mp4$/i, ""), "video");
  const parcial = path.join(temporal, "exportando.mp4"), jpgTemporal = path.join(temporal, "miniatura.jpg");
  const id = crypto.randomBytes(9).toString("hex");
  const t = { id, estado: "trabajando", progreso: 0, oyentes: new Set(), creado: Date.now() };
  trabajos.set(id, t); trabajoActual = t;
  for (const [viejo, x] of trabajos) if (x !== t && Date.now() - x.creado > 3600_000) trabajos.delete(viejo);
  const avisar = () => { const v = vistaTrabajo(t); for (const o of t.oyentes) o(v); };

  const hijo = spawn("ffmpeg", [...preparado.args, "-f", "mp4", parcial], { cwd: temporal, env: ENTORNO, stdio: ["ignore", "pipe", "pipe"] });
  t.hijo = hijo;
  let resto = "", errores = "";
  hijo.stdout.on("data", d => {
    resto += d.toString("utf8");
    const lineas = resto.split("\n"); resto = lineas.pop();
    for (const l of lineas) {
      const m = l.match(/^out_time_us=(\d+)/);
      if (m) { const p = Math.min(99, Math.floor(Number(m[1]) / 1e6 / preparado.duracionTotal * 100)); if (p > t.progreso) { t.progreso = p; avisar(); } }
    }
  });
  hijo.stderr.on("data", d => { errores = (errores + d.toString("utf8")).slice(-4000); });
  const terminar = (estado, extra = {}) => {
    Object.assign(t, { estado, ...extra }); t.hijo = null; trabajoActual = null;
    fs.rmSync(temporal, { recursive: true, force: true });
    avisar();
  };
  hijo.on("error", e => terminar("error", { error: "ffmpeg", detalle: e.message }));
  hijo.on("close", async codigo => {
    if (t.estado !== "trabajando") return;
    if (t.cancelado) return terminar("cancelado");
    if (codigo !== 0) return terminar("error", { error: "ffmpeg", detalle: errores.trim().split("\n").slice(-6).join("\n") });
    try {
      // miniatura: un fotograma del título (si hay) o de cerca del principio, también en la carpeta privada
      const momento = preparado.segundosTitulo ? preparado.segundosTitulo / 2 : Math.min(1, preparado.duracionTotal / 3);
      const r = await ejecutar("ffmpeg", ["-hide_banner", "-nostdin", "-v", "error", "-y", "-ss", momento.toFixed(3), "-i", parcial, "-frames:v", "1", "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", jpgTemporal], { timeout: 60_000 });
      const destino = colocar(raiz, parcial, dir, base, ".mp4", [".jpg"]);
      let jpg = null;
      if (r.codigo === 0 && fs.lstatSync(jpgTemporal, { throwIfNoEntry: false })?.isFile()) {
        try { jpg = colocar(raiz, jpgTemporal, dir, path.basename(destino, ".mp4"), ".jpg"); } catch {}
      }
      terminar("listo", { progreso: 100, ruta: relativaA(raiz, destino), miniatura: jpg ? relativaA(raiz, jpg) : null });
    } catch (e) { terminar("error", { error: e.message === "ruta" ? "ruta" : "guardar", detalle: e.message }); }
  });
  return { trabajo: id };
}
const vistaTrabajo = t => ({ id: t.id, estado: t.estado, progreso: t.progreso, ...(t.ruta ? { ruta: t.ruta, miniatura: t.miniatura } : {}), ...(t.error ? { error: t.error, detalle: t.detalle } : {}) });

// ---- rutas ----
export async function atenderVideo({ req, res, ruta, url, responder, carpetaDe, cabeceras }) {
  if (!ruta.startsWith("/pc/video/")) return false;
  const raizDe = c => fs.realpathSync(carpetaDe(c.proyecto));
  try {
    if (req.method === "GET" && ruta === "/pc/video/trabajo") {
      const t = trabajos.get(url.searchParams.get("id") || "");
      if (!t) return responder(404, { error: "trabajo" }), true;
      const sse = url.searchParams.get("sse") === "1" || String(req.headers.accept || "").includes("text/event-stream");
      if (!sse) return responder(200, vistaTrabajo(t)), true;
      res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
      const enviar = v => { res.write(`data: ${JSON.stringify(v)}\n\n`); if (v.estado !== "trabajando") { t.oyentes.delete(enviar); res.end(); } };
      enviar(vistaTrabajo(t));
      if (t.estado === "trabajando") { t.oyentes.add(enviar); req.on("close", () => t.oyentes.delete(enviar)); }
      return true;
    }
    if (req.method !== "POST") return false;
    const c = await leerJson(req, ruta === "/pc/video/guardar-trozo" ? MAX_JSON_TROZO : MAX_JSON);
    switch (ruta) {
      case "/pc/video/guardar-inicio": responder(200, await grabarInicio(raizDe(c), c.nombre)); return true;
      case "/pc/video/guardar-trozo": responder(200, await grabarTrozo(c)); return true;
      case "/pc/video/guardar-fin": responder(200, await grabarFin(c.id)); return true;
      case "/pc/video/guardar-cancelar": { const g = grabaciones.get(String(c.id || "")); if (g) await cancelarGrabacion(g); responder(200, { ok: !!g }); return true; }
      case "/pc/video/info": responder(200, await infoVideo(archivoDe(raizDe(c), c.ruta))); return true;
      case "/pc/video/silencios":
        responder(200, await silencios(archivoDe(raizDe(c), c.ruta), numero(c.umbralDb, -35, -90, -1), numero(c.minimoSeg, 0.6, 0.05, 60))); return true;
      case "/pc/video/miniaturas":
        responder(200, await miniaturas(archivoDe(raizDe(c), c.ruta), Math.round(numero(c.cantidad, 20, 1, 40)))); return true;
      case "/pc/video/exportar": responder(200, await exportar(raizDe(c), c)); return true;
      case "/pc/video/cancelar": {
        const t = trabajos.get(String(c.trabajo || ""));
        if (!t || t.estado !== "trabajando") { responder(404, { error: "trabajo" }); return true; }
        t.cancelado = true; try { t.hijo?.kill("SIGTERM"); } catch {}
        responder(200, { ok: true }); return true;
      }
    }
    return false;
  } catch (e) {
    if (!e.status) throw e;   // errores inesperados: los trata la puente
    responder(e.status, { error: e.message, ...(e.detalle ? { detalle: e.detalle } : {}) });
    return true;
  }
}
