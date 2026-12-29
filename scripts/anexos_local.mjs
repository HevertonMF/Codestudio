// Anexos del pedido del orquestador (archivos de texto y PDF, hasta 300 MB por pedido).
//  - POST /pc/anexos?nombre=<archivo>   (cuerpo = el archivo, sin JSON) -> { id, nombre, tam, texto, extracto }
//      Se graba en ~/.local/share/codestudio/anexos/<id>/<nombre> (carpeta privada 0700). El cuerpo se lee en trozos
//      directo al disco: no pasa por el límite de 6 MB de las otras rutas. Un PDF (cabecera %PDF-) pasa por pdftotext y
//      el texto queda al lado (<nombre>.txt, hasta 5 MB). extracto: los primeros 1500 caracteres de texto, para el pedido.
//      Protegida por el token como todas las /pc/* (puente_pc.mjs comprueba x-codestudio-token antes de llamar aquí).
//  - En el pedido cada anexo va como «[Anexo: <nombre> · <tamaño> · <id>]». copiarAnexosA(worktree, texto) copia los
//    anexos citados a <worktree>/.codestudio/anexos/ para las IAs que trabajan en carpeta (Codex, Claude, Gemini).
//  - Los anexos con más de 30 días se borran solos (al iniciar y una vez al día).
//  - PDF con imágenes: cada página (hasta 20) se convierte en PNG con pdftoppm (<id>/paginas/), para las IAs que ven
//    imágenes (Codex por -i; Claude y Gemini abren los PNG en su carpeta), y si el PDF tiene imágenes (pdfimages) o casi
//    no tiene texto, tesseract lee el texto de las páginas (OCR) y lo añade al .txt para las IAs que solo leen texto.
//  - Imágenes (png, jpg, webp, gif): van tal cual a las IAs que ven imágenes; el texto escrito en ellas (OCR) va al .txt.
//  - Vídeos (mp4, mov, webm, mkv): 12 cuadros repartidos (ffmpeg, <id>/quadros/) y el audio, comprimido, transcrito por el
//    Whisper de Groq (la misma clave del dictado por voz; el audio sale a la nube). Sin audio o sin clave: solo cuadros.
//  - Imágenes y vídeos se comprueban por su formato real (cabecera), no solo por el nombre.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { leerClave, URL_TRANSCRIPCION, MODELO_TRANSCRIPCION } from "./voz_transcribir.mjs";

export const MAX_ANEXO = 300 * 1024 * 1024;
export const MAX_TEXTO_PDF = 5 * 1024 * 1024;
export const MAX_EXTRACTO = 1500;
export const DIAS_ANEXO = 30;
export const MAX_PAGINAS = 20, PPP_PAGINAS = 110, MAX_IMAGENES_CODEX = 10;
export const TIPOS_ANEXO = /\.(txt|md|json|csv|html?|css|js|mjs|ts|php|py|java|sql|xml|ya?ml|pdf|png|jpe?g|webp|gif|mp4|webm|mov|mkv)$/i;
export const EXT_IMAGEN = /\.(png|jpe?g|webp|gif)$/i, EXT_VIDEO = /\.(mp4|webm|mov|mkv)$/i;
export const CUADROS_VIDEO = 12, ANCHO_CUADRO = 1280, MAX_SEGUNDOS_AUDIO = 6000, MAX_AUDIO_GROQ = 24 * 1024 * 1024;
// formato real por la cabecera: "imagen" (PNG, JPEG, WebP, GIF), "video" (MP4/MOV, WebM/MKV) o null
export function tipoBinario(inicio) {
  if (inicio.length >= 8 && inicio.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "imagen";
  if (inicio[0] === 0xff && inicio[1] === 0xd8 && inicio[2] === 0xff) return "imagen";
  if (inicio.toString("ascii", 0, 4) === "RIFF" && inicio.toString("ascii", 8, 12) === "WEBP") return "imagen";
  if (/^GIF8[79]a/.test(inicio.toString("ascii", 0, 6))) return "imagen";
  if (inicio.toString("ascii", 4, 8) === "ftyp") return "video";
  if (inicio.length >= 4 && inicio.readUInt32BE(0) === 0x1a45dfa3) return "video";
  return null;
}
export const duracionLegible = s => { const t = Math.max(0, Math.round(s)); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, x = String(t % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
export const carpetaAnexos = (home = os.homedir()) => path.join(home, ".local", "share", "codestudio", "anexos");
export const CARPETA_EN_WORKTREE = path.join(".codestudio", "anexos");
const ID = /^[a-f0-9]{12}$/;
// «[Anexo: nombre · 12,3 MB · id]»: nombre sin «]» ni barras; el id decide qué carpeta se copia
const MARCA = /\[Anexo: ([^\]\n/\\]{1,120}) · [^\]\n]{1,20} · ([a-f0-9]{12})\]/g;

const falla = (error, status) => Object.assign(new Error(error), { error, status });
export function nombreSeguro(nombre) {
  const base = path.basename(String(nombre || "")).replace(/[\u0000-\u001f\]\\/]/g, "").trim().slice(0, 120);
  if (!base || base.startsWith(".") || !TIPOS_ANEXO.test(base)) throw falla("tipo", 400);
  return base;
}
export function tamanoLegible(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1).replace(".", ",") + " KB";
  return (bytes / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}
export function marcasAnexos(texto) {
  const vistos = new Map();
  for (const m of String(texto || "").matchAll(MARCA)) if (!vistos.has(m[2])) vistos.set(m[2], m[1]);
  return [...vistos].map(([id, nombre]) => ({ id, nombre }));
}
const leerInicio = (archivo, bytes) => {
  const fd = fs.openSync(archivo, "r");
  try { const b = Buffer.alloc(bytes); const n = fs.readSync(fd, b, 0, bytes, 0); return b.subarray(0, n); } finally { fs.closeSync(fd); }
};
const extracto = archivo => leerInicio(archivo, MAX_EXTRACTO * 4).toString("utf8").replace(/�+$/, "").slice(0, MAX_EXTRACTO);

// pdftotext <pdf> - (texto por la salida) con tiempo y tamaño máximos; sin pdftotext o con error: sin texto
export function extraerTextoPdf(pdf, destino, { ejecutar = execFile } = {}) {
  return new Promise(resolver => {
    ejecutar("pdftotext", ["-enc", "UTF-8", "-q", pdf, "-"], { timeout: 120_000, maxBuffer: MAX_TEXTO_PDF + 1024, encoding: "buffer" }, (error, salida) => {
      const datos = Buffer.isBuffer(salida) ? salida : Buffer.from(salida || "");
      if (!datos.length && error) return resolver(false);
      fs.writeFileSync(destino, datos.subarray(0, MAX_TEXTO_PDF), { mode: 0o600 });
      resolver(true);
    });
  });
}

const correr = (ejecutar, cmd, args, opciones) => new Promise(resolver =>
  ejecutar(cmd, args, opciones, (error, salida) => resolver({ error, salida: Buffer.isBuffer(salida) ? salida : Buffer.from(salida || "") })));

// páginas del PDF en PNG: <dir>/paginas/pagina-01.png … (pdftoppm numera con ceros según el total)
export async function paginasPdf(pdf, dir, { ejecutar = execFile } = {}) {
  const destino = path.join(dir, "paginas");
  fs.mkdirSync(destino, { recursive: true, mode: 0o700 });
  await correr(ejecutar, "pdftoppm", ["-r", String(PPP_PAGINAS), "-png", "-l", String(MAX_PAGINAS), pdf, path.join(destino, "pagina")],
    { timeout: 180_000, maxBuffer: 1024 * 1024, encoding: "buffer" });
  const paginas = (() => { try { return fs.readdirSync(destino); } catch { return []; } })().filter(a => /^pagina-\d+\.png$/.test(a)).sort();
  if (!paginas.length) fs.rmSync(destino, { recursive: true, force: true });
  return paginas.map(a => path.join(destino, a));
}
// ¿tiene imágenes? «pdfimages -list» imprime dos líneas de cabecera y una por imagen
export async function tieneImagenesPdf(pdf, { ejecutar = execFile } = {}) {
  const r = await correr(ejecutar, "pdfimages", ["-list", pdf], { timeout: 60_000, maxBuffer: 4 * 1024 * 1024, encoding: "buffer" });
  return r.salida.toString("utf8").split("\n").filter(l => /^\s*\d+\s+\d+\s/.test(l)).length > 0;
}
// idiomas del OCR: portugués, español e inglés si están instalados; si no, inglés
export async function idiomasOcr({ ejecutar = execFile } = {}) {
  const r = await correr(ejecutar, "tesseract", ["--list-langs"], { timeout: 15_000, encoding: "buffer" });
  const hay = new Set(r.salida.toString("utf8").split(/\s+/));
  const elegidos = ["por", "spa", "eng"].filter(l => hay.has(l));
  return elegidos.length ? elegidos.join("+") : "eng";
}
export async function ocrPaginas(paginas, { ejecutar = execFile } = {}) {
  const idiomas = await idiomasOcr({ ejecutar });
  const partes = [];
  for (const [i, pagina] of paginas.entries()) {
    const r = await correr(ejecutar, "tesseract", [pagina, "-", "-l", idiomas], { timeout: 120_000, maxBuffer: 4 * 1024 * 1024, encoding: "buffer" });
    const texto = r.salida.toString("utf8").replace(/\f/g, "").trim();
    if (texto) partes.push(`— Página ${i + 1} —\n${texto}`);
  }
  return partes.join("\n\n");
}

// texto escrito en una imagen (OCR); vacío si no hay
export async function ocrImagen(imagen, { ejecutar = execFile } = {}) {
  const idiomas = await idiomasOcr({ ejecutar });
  const r = await correr(ejecutar, "tesseract", [imagen, "-", "-l", idiomas], { timeout: 120_000, maxBuffer: 4 * 1024 * 1024, encoding: "buffer" });
  return r.salida.toString("utf8").replace(/\f/g, "").trim();
}
// Whisper de Groq con la clave del dictado; null sin clave o con error (el vídeo sigue con sus cuadros)
export async function transcribirGroq(audio, { pedir = globalThis.fetch, clave = leerClave() } = {}) {
  if (!clave) return null;
  const formulario = new FormData();
  formulario.append("file", new Blob([fs.readFileSync(audio)], { type: "audio/ogg" }), "audio.ogg");
  formulario.append("model", MODELO_TRANSCRIPCION);
  formulario.append("response_format", "json");
  formulario.append("temperature", "0");
  try {
    const r = await pedir(URL_TRANSCRIPCION, { method: "POST", headers: { Authorization: `Bearer ${clave}` }, body: formulario, signal: AbortSignal.timeout(300_000) });
    if (!r.ok) return null;
    const texto = String((await r.json())?.text || "").trim();
    return texto || null;
  } catch { return null; }
}
// Vídeo: duración (ffprobe), 12 cuadros repartidos (ffmpeg, <dir>/quadros/quadro-NN.png) y audio → transcripción
export async function procesarVideo(video, dir, { ejecutar = execFile, transcribir = transcribirGroq } = {}) {
  const sonda = await correr(ejecutar, "ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", video],
    { timeout: 60_000, encoding: "buffer" });
  const duracion = Number.parseFloat(sonda.salida.toString("utf8")) || 0;
  const destino = path.join(dir, "quadros");
  fs.mkdirSync(destino, { recursive: true, mode: 0o700 });
  const ritmo = duracion > 0 ? (CUADROS_VIDEO / duracion).toFixed(6) : "0.2";
  await correr(ejecutar, "ffmpeg", ["-v", "error", "-i", video, "-vf", `fps=${ritmo},scale='min(${ANCHO_CUADRO},iw)':-2`, "-frames:v", String(CUADROS_VIDEO),
    path.join(destino, "quadro-%02d.png")], { timeout: 600_000, maxBuffer: 1024 * 1024, encoding: "buffer" });
  const cuadros = (() => { try { return fs.readdirSync(destino); } catch { return []; } })().filter(a => /^quadro-\d+\.png$/.test(a)).sort();
  if (!cuadros.length) fs.rmSync(destino, { recursive: true, force: true });
  // audio mono 16 kHz en Opus a 24 kbit/s (≈ 180 KB por minuto), hasta 100 minutos: cabe en el límite de Groq
  const audio = path.join(dir, ".audio.ogg");
  await correr(ejecutar, "ffmpeg", ["-v", "error", "-y", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "libopus", "-b:a", "24k",
    "-t", String(MAX_SEGUNDOS_AUDIO), audio], { timeout: 600_000, maxBuffer: 1024 * 1024, encoding: "buffer" });
  let transcripcion = null;
  try { if (fs.statSync(audio).size > 1024 && fs.statSync(audio).size <= MAX_AUDIO_GROQ) transcripcion = await transcribir(audio); } catch {}
  fs.rmSync(audio, { force: true });
  return { duracion, cuadros: cuadros.length, transcripcion };
}

export function limpiarAnexos(base = carpetaAnexos(), ahora = Date.now()) {
  let borrados = 0;
  for (const id of (() => { try { return fs.readdirSync(base); } catch { return []; } })()) {
    if (!ID.test(id)) continue;
    const dir = path.join(base, id);
    try { if (ahora - fs.statSync(dir).mtimeMs > DIAS_ANEXO * 86_400_000) { fs.rmSync(dir, { recursive: true, force: true }); borrados++; } } catch {}
  }
  return borrados;
}

export function crearAtenderAnexos({ base = carpetaAnexos(), ejecutar, transcribir } = {}) {
  return async function atenderAnexos({ req, ruta, url, responder }) {
    if (!(req.method === "POST" && ruta === "/pc/anexos")) return false;
    let nombre;
    try { nombre = nombreSeguro(url.searchParams.get("nombre")); } catch (e) { req.resume(); return responder(e.status, { error: e.error }), true; }
    const declarado = Number(req.headers["content-length"]);
    if (declarado > MAX_ANEXO) { req.resume(); return responder(413, { error: "grande" }), true; }
    const id = crypto.randomBytes(6).toString("hex");
    const dir = path.join(base, id), archivo = path.join(dir, nombre);
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    try { fs.chmodSync(base, 0o700); } catch {}
    const salida = fs.createWriteStream(archivo, { mode: 0o600 });
    let total = 0;
    try {
      for await (const trozo of req) {
        total += trozo.length;
        if (total > MAX_ANEXO) throw falla("grande", 413);
        if (!salida.write(trozo)) await new Promise(r => salida.once("drain", r));
      }
      await new Promise((ok, mal) => salida.end(e => e ? mal(e) : ok()));
      if (!total) throw falla("vacio", 400);
      const inicio = leerInicio(archivo, 8192);
      const pdf = /\.pdf$/i.test(nombre);
      const clase = EXT_IMAGEN.test(nombre) ? "imagen" : EXT_VIDEO.test(nombre) ? "video" : pdf ? "pdf" : "texto";
      if (pdf && !inicio.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw falla("tipo", 400);
      if ((clase === "imagen" || clase === "video") && tipoBinario(inicio) !== clase) throw falla("tipo", 400);   // por el formato real
      if (clase === "texto" && inicio.includes(0)) throw falla("tipo", 400);   // binario disfrazado de texto
      let texto = clase === "texto", paginas = [], ocr = false;
      const extra = {};
      if (clase === "imagen") {
        const leido = await ocrImagen(archivo, ejecutar ? { ejecutar } : {});
        if (leido) { fs.writeFileSync(archivo + ".txt", "[Texto lido da imagem (OCR)]\n" + leido + "\n", { mode: 0o600 }); texto = ocr = true; }
      }
      if (clase === "video") {
        const v = await procesarVideo(archivo, dir, { ...(ejecutar ? { ejecutar } : {}), ...(transcribir ? { transcribir } : {}) });
        Object.assign(extra, { duracion: Math.round(v.duracion), quadros: v.cuadros, transcrito: !!v.transcripcion });
        fs.writeFileSync(archivo + ".txt", `Vídeo de ${duracionLegible(v.duracion)}` + (v.cuadros ? ` com ${v.cuadros} quadros em imagem (pasta «${nombre}-quadros»).` : ".")
          + "\n\n" + (v.transcripcion ? "[Transcrição do áudio]\n" + v.transcripcion + "\n" : "[Sem transcrição do áudio]\n"), { mode: 0o600 });
        texto = true;
      }
      if (pdf) {
        texto = await extraerTextoPdf(archivo, archivo + ".txt", { ejecutar });
        const opciones = ejecutar ? { ejecutar } : {};
        paginas = await paginasPdf(archivo, dir, opciones);
        const corto = !texto || fs.statSync(archivo + ".txt").size < 200;
        if (paginas.length && (corto || await tieneImagenesPdf(archivo, opciones))) {
          const leido = await ocrPaginas(paginas, opciones);
          if (leido) {
            fs.appendFileSync(archivo + ".txt", (texto ? "\n\n" : "") + "[Texto lido das imagens (OCR)]\n" + leido + "\n", { mode: 0o600 });
            texto = ocr = true;
          }
        }
      }
      return responder(200, { id, nombre, tam: total, tipo: clase, texto, paginas: paginas.length, ocr, ...extra,
        extracto: texto ? extracto(clase === "texto" ? archivo : archivo + ".txt") : "" }), true;
    } catch (e) {
      salida.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
      if (!e.status) throw e;
      req.resume();
      return responder(e.status, { error: e.error }), true;
    }
  };
}
export const atenderAnexos = crearAtenderAnexos();

// Copia a <worktree>/.codestudio/anexos/ los anexos citados en el texto del pedido. Devuelve los nombres copiados.
export function copiarAnexosA(worktree, texto, { base = carpetaAnexos() } = {}) {
  const copiados = [];
  for (const { id } of marcasAnexos(texto)) {
    const origen = path.join(base, id);
    let archivos; try { archivos = fs.readdirSync(origen); } catch { continue; }
    const destino = path.join(worktree, CARPETA_EN_WORKTREE);
    fs.mkdirSync(destino, { recursive: true });
    const principal = archivos.find(a => !a.startsWith(".") && a !== "paginas" && a !== "quadros" && !a.endsWith(".txt")) || "";
    for (const a of archivos) {
      if (a.startsWith(".")) continue;
      if (a === "paginas" || a === "quadros") {   // páginas del PDF / cuadros del vídeo en imagen → <nombre>-paginas/ o -quadros/
        const dirImagenes = path.join(destino, `${principal}-${a}`);
        fs.mkdirSync(dirImagenes, { recursive: true });
        const pngs = fs.readdirSync(path.join(origen, a)).filter(p => /\.png$/.test(p)).sort();
        for (const png of pngs) fs.copyFileSync(path.join(origen, a, png), path.join(dirImagenes, png));
        const cuantos = a === "paginas" ? (pngs.length === 1 ? "página" : "páginas") : (pngs.length === 1 ? "quadro" : "quadros");
        if (pngs.length) copiados.push(`${principal}-${a}/ (${pngs.length} ${cuantos} em imagem)`);
        continue;
      }
      fs.copyFileSync(path.join(origen, a), path.join(destino, a));
      copiados.push(a);
    }
  }
  return copiados;
}

// Imágenes de las páginas ya copiadas a la carpeta de trabajo (para «codex -i»), hasta MAX_IMAGENES_CODEX
// orden: imágenes anexadas, después cuadros de vídeo, después páginas de PDF
export function imagenesAnexosWorktree(worktree) {
  const base = path.join(worktree, CARPETA_EN_WORKTREE);
  let entradas; try { entradas = fs.readdirSync(base).sort(); } catch { return []; }
  const pngs = c => fs.readdirSync(path.join(base, c)).filter(p => /\.png$/.test(p)).sort().map(p => path.join(base, c, p));
  const imagenes = [
    ...entradas.filter(e => EXT_IMAGEN.test(e)).map(e => path.join(base, e)),
    ...entradas.filter(c => c.endsWith("-quadros")).flatMap(pngs),
    ...entradas.filter(c => c.endsWith("-paginas")).flatMap(pngs),
  ];
  return imagenes.slice(0, MAX_IMAGENES_CODEX);
}

// Una vez al día, y ahora: lo viejo se va
export function iniciarLimpiezaAnexos(base = carpetaAnexos()) {
  limpiarAnexos(base);
  setInterval(() => limpiarAnexos(base), 86_400_000).unref?.();
}
