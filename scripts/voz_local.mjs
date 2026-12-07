// Narración con la voz de la persona, en este PC y gratis (Chatterbox Multilingual en CPU; nada sale del ordenador).
// Solo la voz propia: la muestra la graba la persona en Publicaciones (25 s leyendo un texto).
//  - GET  /pc/voz/estado   -> { motor, muestra }
//  - POST /pc/voz/muestra  (cuerpo: el WAV) -> guarda la muestra
//  - narrarEscenas(): la usa el vídeo de Publicaciones (ayudante_openscreen.mjs) con las leyendas y su segundo
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CARPETA = path.join(os.homedir(), ".local", "share", "codestudio-voz");
const PYTHON = path.join(CARPETA, "entorno", "bin", "python");
export const MUESTRA = path.join(CARPETA, "mi-voz.wav");
const NARRADOR = path.join(path.dirname(fileURLToPath(import.meta.url)), "narrar_voz.py");
const MAX_MUESTRA = 12_000_000, MAX_ESCENAS = 30, ESPERA = 15 * 60_000;

export const motorVoz = () => fs.existsSync(PYTHON);
export const estadoVoz = () => ({ motor: motorVoz(), muestra: fs.existsSync(MUESTRA) });

// El narrador va dentro del programa (asar): python no lo lee de ahí, así que se copia a una carpeta normal
function rutaNarrador() {
  const destino = path.join(CARPETA, "narrar_voz.py");
  try { fs.writeFileSync(destino, fs.readFileSync(NARRADOR)); } catch {}
  return destino;
}

// escenas: [{ t: segundos, texto }] -> WAV con cada frase en su segundo
export function narrarEscenas(escenas, idioma, salida) {
  if (!motorVoz() || !fs.existsSync(MUESTRA)) return Promise.reject(new Error("sin_voz"));
  const lista = (Array.isArray(escenas) ? escenas : []).filter(e => e && Number.isFinite(e.t) && String(e.texto || "").trim())
    .slice(0, MAX_ESCENAS).map(e => ({ t: Math.max(0, e.t), texto: String(e.texto).trim().slice(0, 300) }));
  if (!lista.length) return Promise.reject(new Error("sin_texto"));
  const guion = salida.replace(/\.wav$/, "") + "-escenas.json";
  fs.writeFileSync(guion, JSON.stringify(lista));
  return new Promise((ok, mal) => {
    const p = spawn(PYTHON, [rutaNarrador(), "--guion", guion, "--idioma", ["es", "pt", "en"].includes(idioma) ? idioma : "pt", "--salida", salida],
      { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, HF_HUB_OFFLINE: "1" } });   // el modelo ya está bajado: sin red
    let err = "";
    p.stderr.on("data", d => { err = (err + d).slice(-1500); });
    const reloj = setTimeout(() => p.kill("SIGKILL"), ESPERA);
    p.on("exit", codigo => {
      clearTimeout(reloj); fs.rmSync(guion, { force: true });
      codigo === 0 && fs.existsSync(salida) ? ok(salida) : mal(new Error("narrar: " + err.trim().split("\n").slice(-3).join(" ")));
    });
  });
}

export async function atenderVoz({ req, ruta, responder }) {
  if (!ruta.startsWith("/pc/voz/")) return false;
  if (req.method === "GET" && ruta === "/pc/voz/estado") return responder(200, estadoVoz()), true;
  if (req.method === "POST" && ruta === "/pc/voz/muestra") {
    const trozos = []; let total = 0;
    for await (const t of req) { total += t.length; if (total > MAX_MUESTRA) return responder(413, { error: "grande" }), true; trozos.push(t); }
    const wav = Buffer.concat(trozos);
    if (wav.length < 44 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") return responder(400, { error: "datos" }), true;
    fs.mkdirSync(CARPETA, { recursive: true });
    fs.writeFileSync(MUESTRA, wav, { mode: 0o600 });
    return responder(200, estadoVoz()), true;
  }
  return false;
}
