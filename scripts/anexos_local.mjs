// Anexos del pedido del orquestador (archivos de texto y PDF, hasta 300 MB por pedido).
//  - POST /pc/anexos?nombre=<archivo>   (cuerpo = el archivo, sin JSON) -> { id, nombre, tam, texto, extracto }
//      Se graba en ~/.local/share/codestudio/anexos/<id>/<nombre> (carpeta privada 0700). El cuerpo se lee en trozos
//      directo al disco: no pasa por el límite de 6 MB de las otras rutas. Un PDF (cabecera %PDF-) pasa por pdftotext y
//      el texto queda al lado (<nombre>.txt, hasta 5 MB). extracto: los primeros 1500 caracteres de texto, para el pedido.
//      Protegida por el token como todas las /pc/* (puente_pc.mjs comprueba x-codestudio-token antes de llamar aquí).
//  - En el pedido cada anexo va como «[Anexo: <nombre> · <tamaño> · <id>]». copiarAnexosA(worktree, texto) copia los
//    anexos citados a <worktree>/.codestudio/anexos/ para las IAs que trabajan en carpeta (Codex, Claude, Gemini).
//  - Los anexos con más de 30 días se borran solos (al iniciar y una vez al día).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";

export const MAX_ANEXO = 300 * 1024 * 1024;
export const MAX_TEXTO_PDF = 5 * 1024 * 1024;
export const MAX_EXTRACTO = 1500;
export const DIAS_ANEXO = 30;
export const TIPOS_ANEXO = /\.(txt|md|json|csv|html?|css|js|mjs|ts|php|py|java|sql|xml|ya?ml|pdf)$/i;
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

export function limpiarAnexos(base = carpetaAnexos(), ahora = Date.now()) {
  let borrados = 0;
  for (const id of (() => { try { return fs.readdirSync(base); } catch { return []; } })()) {
    if (!ID.test(id)) continue;
    const dir = path.join(base, id);
    try { if (ahora - fs.statSync(dir).mtimeMs > DIAS_ANEXO * 86_400_000) { fs.rmSync(dir, { recursive: true, force: true }); borrados++; } } catch {}
  }
  return borrados;
}

export function crearAtenderAnexos({ base = carpetaAnexos(), ejecutar } = {}) {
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
      if (pdf && !inicio.subarray(0, 5).equals(Buffer.from("%PDF-"))) throw falla("tipo", 400);
      if (!pdf && inicio.includes(0)) throw falla("tipo", 400);   // binario disfrazado de texto
      let texto = !pdf;
      if (pdf) texto = await extraerTextoPdf(archivo, archivo + ".txt", { ejecutar });
      return responder(200, { id, nombre, tam: total, texto, extracto: texto ? extracto(pdf ? archivo + ".txt" : archivo) : "" }), true;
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
    for (const a of archivos) {
      if (a.startsWith(".")) continue;
      fs.copyFileSync(path.join(origen, a), path.join(destino, a));
      copiados.push(a);
    }
  }
  return copiados;
}

// Una vez al día, y ahora: lo viejo se va
export function iniciarLimpiezaAnexos(base = carpetaAnexos()) {
  limpiarAnexos(base);
  setInterval(() => limpiarAnexos(base), 86_400_000).unref?.();
}
