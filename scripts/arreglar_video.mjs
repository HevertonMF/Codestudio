// Arregla los vídeos que OpenScreen no puede abrir porque no traen la duración en el cabecero.
// El .webm que graba MediaRecorder (Chrome/Electron) se escribe en vivo y nunca vuelve atrás a poner la
// duración: ffprobe dice «format=duration N/A» y createProject de OpenScreen falla con «Could not read the
// duration of …». Antes de crear el proyecto se comprueba y, si falta, se rehace el contenedor con ffmpeg:
//   1) remux sin recodificar (-c copy -fflags +genpts): rápido, misma imagen;
//   2) si aun así no hay duración, se convierte a mp4 H.264 (yuv420p, +faststart).
// Devuelve { ruta, temporal }: la ruta que hay que usar y si es un archivo nuevo (quien llama lo borra al terminar).
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const correr = (exe, args) => new Promise((ok, mal) => {
  const p = spawn(exe, args, { stdio: ["ignore", "pipe", "pipe"] }); let salida = "", error = "";
  p.stdout.on("data", d => salida += d); p.stderr.on("data", d => error = (error + d).slice(-3000));
  p.on("error", mal);
  p.on("close", c => c === 0 ? ok(salida) : mal(new Error(`${path.basename(exe)}: ${error.slice(-600)}`)));
});

// duración en segundos según el cabecero del contenedor, o null si ffprobe no la sabe (N/A, 0 o error)
export async function duracionDeCabecero(ruta) {
  try {
    const t = (await correr("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", ruta])).trim();
    const n = Number(t);
    return t && Number.isFinite(n) && n > 0 ? n : null;
  } catch { return null; }
}

export async function asegurarDuracion(ruta) {
  if (await duracionDeCabecero(ruta)) return { ruta, temporal: false };
  const base = ruta.replace(/\.\w+$/, "");
  const remux = `${base}-arreglado${path.extname(ruta) || ".webm"}`;
  try {
    await correr("ffmpeg", ["-v", "error", "-y", "-fflags", "+genpts", "-i", ruta, "-map", "0", "-c", "copy", remux]);
    if (await duracionDeCabecero(remux)) return { ruta: remux, temporal: true };
  } catch (e) { console.error("arreglar vídeo (remux):", e.message); }
  fs.rmSync(remux, { force: true });
  const mp4 = `${base}-arreglado.mp4`;
  await correr("ffmpeg", ["-v", "error", "-y", "-fflags", "+genpts", "-i", ruta, "-c:v", "libx264", "-preset", "veryfast", "-crf", "18",
    "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", mp4]);
  if (!(await duracionDeCabecero(mp4))) { fs.rmSync(mp4, { force: true }); throw new Error("no se pudo leer la duración del vídeo ni después de convertirlo"); }
  return { ruta: mp4, temporal: true };
}
