// Dictado por voz en los campos de IA del programa: la tela graba con el micrófono (MediaRecorder) y manda el audio
// aquí (POST /pc/voz/transcribir, con el token de la puente); esto lo pasa al Whisper de Groq y devuelve el texto.
// Es la única llamada de la puente a internet: una URL fija, solo el audio de ese pedido, sin guardar nada en disco.
// La clave NO está en el código ni en el paquete: se lee en cada pedido de ~/.config/codestudio/groq.env
// (GROQ_API_KEY=gsk_…, permiso 600) o de la variable de entorno GROQ_API_KEY. Nunca se escribe en registros ni respuestas.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const URL_TRANSCRIPCION = "https://api.groq.com/openai/v1/audio/transcriptions";
export const MODELO_TRANSCRIPCION = "whisper-large-v3-turbo";
export const MAX_AUDIO = 15 * 1024 * 1024;   // ~10 min de opus; el plan de Groq acepta hasta 25 MB
export const ARCHIVO_CLAVE = path.join(os.homedir(), ".config", "codestudio", "groq.env");
const ESPERA = 60_000;

// webm (EBML), ogg y mp4/m4a: lo que puede salir del MediaRecorder de Electron
export function tipoAudio(datos) {
  if (datos.length < 12) return null;
  if (datos.readUInt32BE(0) === 0x1a45dfa3) return { mime: "audio/webm", nombre: "audio.webm" };
  if (datos.toString("ascii", 0, 4) === "OggS") return { mime: "audio/ogg", nombre: "audio.ogg" };
  if (datos.toString("ascii", 4, 8) === "ftyp") return { mime: "audio/mp4", nombre: "audio.m4a" };
  return null;
}

export function leerClave(archivo = ARCHIVO_CLAVE, entorno = process.env) {
  if (entorno.GROQ_API_KEY?.startsWith("gsk_")) return entorno.GROQ_API_KEY;
  try {
    const linea = fs.readFileSync(archivo, "utf8").split(/\r?\n/).find(l => l.startsWith("GROQ_API_KEY="));
    const clave = linea?.slice("GROQ_API_KEY=".length).trim();
    return clave?.startsWith("gsk_") ? clave : null;
  } catch { return null; }
}

export function crearAtenderTranscripcion({ pedir = globalThis.fetch, archivoClave = ARCHIVO_CLAVE, entorno = process.env } = {}) {
  return async function atenderTranscripcion({ req, ruta, url, responder }) {
    if (!(req.method === "POST" && ruta === "/pc/voz/transcribir")) return false;
    const trozos = []; let total = 0;
    for await (const t of req) { total += t.length; if (total > MAX_AUDIO) return responder(413, { error: "grande" }), true; trozos.push(t); }
    const audio = Buffer.concat(trozos), tipo = tipoAudio(audio);
    if (!tipo) return responder(400, { error: "datos" }), true;
    const clave = leerClave(archivoClave, entorno);
    if (!clave) return responder(503, { error: "sin_clave" }), true;
    const idioma = url?.searchParams?.get("idioma") === "es" ? "es" : "pt";
    const formulario = new FormData();
    formulario.append("file", new Blob([audio], { type: tipo.mime }), tipo.nombre);
    formulario.append("model", MODELO_TRANSCRIPCION);
    formulario.append("language", idioma);
    formulario.append("response_format", "json");
    formulario.append("temperature", "0");
    let r;
    try {
      r = await pedir(URL_TRANSCRIPCION, { method: "POST", headers: { Authorization: `Bearer ${clave}` }, body: formulario, signal: AbortSignal.timeout(ESPERA) });
    } catch { return responder(502, { error: "red" }), true; }
    if (r.status === 401 || r.status === 403) return responder(503, { error: "clave_invalida" }), true;
    if (r.status === 429) return responder(429, { error: "cota" }), true;
    if (!r.ok) return responder(502, { error: "servicio", estado: r.status }), true;
    let datos;
    try { datos = await r.json(); } catch { return responder(502, { error: "servicio" }), true; }
    // sin voz (silencio, ruido) el Whisper devuelve a veces solo «.» o «...»: eso no se escribe en el campo
    const texto = String(datos?.text ?? "").trim();
    return responder(200, { texto: /[\p{L}\p{N}]/u.test(texto) ? texto : "" }), true;
  };
}

export const atenderTranscripcion = crearAtenderTranscripcion();
