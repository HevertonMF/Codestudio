// Puente con el PC, parte del «modo anotación» del programa de Linux: la persona marca una parte del editor y escribe
// lo que quiere cambiar; el Claude lee las notas después. Lo usa scripts/puente_pc.mjs, que ya comprobó el Host y el token
// (X-Codestudio-Token), como las demás /pc/*.
//
//   GET  /pc/anotaciones → { anotaciones: [{ id, vista, selector, etiqueta, texto, rect: { x, y, width, height },
//                            ventana: { width, height }, imagen: true|false, estado: "abierta"|"hecha", creada, actualizada }] }
//                          (las más recientes primero)
//   POST /pc/anotaciones { accion: "crear", vista (≤ 40), selector (≤ 600), etiqueta (≤ 200), texto (1–4000), rect, ventana,
//                          imagen_base64? (data URL PNG, ≤ 6 MB) } → { id }
//                        { accion: "editar", id, texto } | { accion: "borrar", id } | { accion: "estado", id, estado }
//                        | { accion: "limpiar_hechas" } → { ok: true, … }
//   GET  /pc/anotaciones/imagen?id= → image/png (nosniff, sin caché)
//
// Lo guardado: ~/.config/codestudio/anotaciones.json (0600, escritura atómica) y las imágenes en
// ~/.local/share/codestudio/anotaciones/<id>.png (0600). Como mucho 300 notas.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const MAX_NOTAS = 300, MAX_VISTA = 40, MAX_SELECTOR = 600, MAX_ETIQUETA = 200, MAX_TEXTO = 4000;
export const MAX_DATA_URL = 6 * 1024 * 1024;           // la data URL entera (prefijo + base64)
const MAX_CUERPO = MAX_DATA_URL + 64 * 1024;           // la imagen y el resto de los campos
const PREFIJO_PNG = "data:image/png;base64,";
const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const ESTADOS = ["abierta", "hecha"];
const ID = /^an-[0-9a-f]{16}$/;

// ---- rutas (se calculan en cada llamada: las pruebas cambian el HOME) ----
export const rutaAnotaciones = () => path.join(os.homedir(), ".config", "codestudio", "anotaciones.json");
export const carpetaImagenes = () => path.join(os.homedir(), ".local", "share", "codestudio", "anotaciones");
const rutaImagen = id => path.join(carpetaImagenes(), `${id}.png`);   // solo con ids ya validados

const error = (mensaje, status, detalle) => Object.assign(new Error(mensaje), { status, detalle });

// ---- textos ----
// sin caracteres de control (el texto de la nota conserva los saltos de línea y los tabuladores)
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
const linea = (v, max) => (typeof v === "string" ? v.replace(CONTROL, "").replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
const parrafo = v => (typeof v === "string" ? v.replace(/\r\n?/g, "\n").replace(CONTROL, "").trim() : "");
function campoLinea(c, campo, max, obligatorio = false) {
  const v = c[campo];
  if (v === undefined || v === null) { if (obligatorio) throw error("datos", 400, campo); return ""; }
  if (typeof v !== "string" || v.length > max * 4) throw error("datos", 400, campo);
  const t = linea(v, Infinity);
  if (t.length > max || (obligatorio && !t)) throw error("datos", 400, campo);
  return t;
}
function textoNota(v) {
  if (typeof v !== "string") throw error("datos", 400, "texto");
  const t = parrafo(v);
  if (!t || t.length > MAX_TEXTO) throw error("datos", 400, "texto");
  return t;
}

// ---- geometría ----
const LIMITE = 1e6;
const numero = (v, min = -LIMITE, max = LIMITE) => (typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 100) / 100 : null);
function rectValido(r) {
  if (!r || typeof r !== "object" || Array.isArray(r)) return null;
  const x = numero(r.x), y = numero(r.y), width = numero(r.width, 0), height = numero(r.height, 0);
  return [x, y, width, height].includes(null) ? null : { x, y, width, height };
}
function ventanaValida(v) {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const width = numero(v.width, 1, 100_000), height = numero(v.height, 1, 100_000);
  return width === null || height === null ? null : { width, height };
}

// ---- PNG ----
// de verdad PNG: la firma de 8 bytes y, enseguida, el bloque IHDR de 13 bytes con ancho y alto > 0
export function esPng(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(FIRMA_PNG)) return false;
  if (buf.readUInt32BE(8) !== 13 || buf.toString("latin1", 12, 16) !== "IHDR") return false;
  return buf.readUInt32BE(16) > 0 && buf.readUInt32BE(20) > 0;
}
function pngDeDataUrl(v) {
  if (typeof v !== "string" || v.length > MAX_DATA_URL || !v.startsWith(PREFIJO_PNG)) throw error("imagen", 400);
  const b64 = v.slice(PREFIJO_PNG.length);
  if (!b64 || b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) throw error("imagen", 400);
  const buf = Buffer.from(b64, "base64");
  if (!esPng(buf)) throw error("imagen", 400);
  return buf;
}

// ---- lo guardado ----
function normalizarNota(n) {
  if (!n || typeof n !== "object" || typeof n.id !== "string" || !ID.test(n.id)) return null;
  const texto = parrafo(n.texto).slice(0, MAX_TEXTO), rect = rectValido(n.rect), ventana = ventanaValida(n.ventana);
  const creada = numero(n.creada, 0, 1e14), actualizada = numero(n.actualizada, 0, 1e14);
  if (!texto || !rect || !ventana || creada === null) return null;
  return {
    id: n.id, vista: linea(n.vista, MAX_VISTA), selector: linea(n.selector, MAX_SELECTOR), etiqueta: linea(n.etiqueta, MAX_ETIQUETA),
    texto, rect, ventana, imagen: n.imagen === true, estado: ESTADOS.includes(n.estado) ? n.estado : "abierta",
    creada, actualizada: actualizada ?? creada,
  };
}
// si el archivo está roto, se guarda una copia (.corrompido) antes de que la próxima escritura lo reemplace
export function leerAnotaciones() {
  let texto; try { texto = fs.readFileSync(rutaAnotaciones(), "utf8"); } catch { return []; }
  try {
    const d = JSON.parse(texto), lista = Array.isArray(d?.anotaciones) ? d.anotaciones : [], vistos = new Set();
    return lista.map(normalizarNota).filter(n => n && !vistos.has(n.id) && vistos.add(n.id)).slice(0, MAX_NOTAS);
  } catch {
    try { if (!fs.existsSync(rutaAnotaciones() + ".corrompido")) fs.copyFileSync(rutaAnotaciones(), rutaAnotaciones() + ".corrompido"); } catch {}
    return [];
  }
}
// escritura atómica: primero un temporal (0600) y después rename
function escribirAtomico(destino, datos) {
  fs.mkdirSync(path.dirname(destino), { recursive: true, mode: 0o700 });
  const tmp = `${destino}.tmp-${process.pid}-${crypto.randomBytes(6).toString("hex")}`;
  try {
    fs.writeFileSync(tmp, datos, { mode: 0o600, flag: "wx" });
    fs.renameSync(tmp, destino);
  } catch (e) { try { fs.unlinkSync(tmp); } catch {} throw e; }
}
const guardarAnotaciones = lista => escribirAtomico(rutaAnotaciones(), JSON.stringify({ anotaciones: lista }, null, 1));
const borrarImagen = id => { try { fs.unlinkSync(rutaImagen(id)); } catch {} };
// Las más recientes primero. En el empate de milisegundo se conserva el orden
// guardado (crear pone la nota nueva delante): desempatar por el id, que es
// aleatorio, reordenaba notas creadas en el mismo milisegundo al azar.
// Array.prototype.sort es estable, así que basta comparar «creada».
const ordenadas = lista => [...lista].sort((a, b) => b.creada - a.creada);

// ---- acciones ----
function idDe(c) {
  if (typeof c.id !== "string" || !ID.test(c.id)) throw error("datos", 400, "id");
  return c.id;
}
function buscar(lista, c) {
  const id = idDe(c), i = lista.findIndex(n => n.id === id);
  if (i < 0) throw error("no_existe", 404);
  return i;
}
function crear(c) {
  const lista = leerAnotaciones();
  if (lista.length >= MAX_NOTAS) throw error("limite", 409);
  const rect = rectValido(c.rect), ventana = ventanaValida(c.ventana);
  if (!rect) throw error("datos", 400, "rect");
  if (!ventana) throw error("datos", 400, "ventana");
  // Un solo «ahora»: con dos Date.now() la nota podía nacer con
  // actualizada > creada si el milisegundo cambiaba entre ambas llamadas.
  const ahora = Date.now();
  const nota = {
    id: "an-" + crypto.randomBytes(8).toString("hex"),
    vista: campoLinea(c, "vista", MAX_VISTA), selector: campoLinea(c, "selector", MAX_SELECTOR), etiqueta: campoLinea(c, "etiqueta", MAX_ETIQUETA),
    texto: textoNota(c.texto), rect, ventana, imagen: false, estado: "abierta", creada: ahora, actualizada: ahora,
  };
  const png = c.imagen_base64 === undefined || c.imagen_base64 === null || c.imagen_base64 === "" ? null : pngDeDataUrl(c.imagen_base64);
  if (png) { escribirAtomico(rutaImagen(nota.id), png); nota.imagen = true; }
  try { guardarAnotaciones([nota, ...lista]); } catch (e) { if (png) borrarImagen(nota.id); throw e; }
  return { id: nota.id };
}
export function accionAnotaciones(c) {
  if (!c || typeof c !== "object" || Array.isArray(c)) throw error("datos", 400, "cuerpo");
  if (c.accion === "crear") return crear(c);
  if (c.accion === "limpiar_hechas") {
    const lista = leerAnotaciones(), quedan = lista.filter(n => n.estado !== "hecha"), borradas = lista.filter(n => n.estado === "hecha");
    guardarAnotaciones(quedan);
    for (const n of borradas) borrarImagen(n.id);
    return { ok: true, borradas: borradas.length };
  }
  const lista = leerAnotaciones();
  if (c.accion === "editar") {
    const i = buscar(lista, c), texto = textoNota(c.texto);
    lista[i] = { ...lista[i], texto, actualizada: Date.now() };
  } else if (c.accion === "estado") {
    const i = buscar(lista, c);
    if (!ESTADOS.includes(c.estado)) throw error("datos", 400, "estado");
    lista[i] = { ...lista[i], estado: c.estado, actualizada: Date.now() };
  } else if (c.accion === "borrar") {
    const i = buscar(lista, c), [nota] = lista.splice(i, 1);
    guardarAnotaciones(lista);
    borrarImagen(nota.id);
    return { ok: true, id: nota.id };
  } else throw error("datos", 400, "accion");
  guardarAnotaciones(lista);
  return { ok: true, id: c.id };
}

// el cuerpo se lee aquí: la imagen puede pasar del límite general de la puente
async function leerCuerpoAnotacion(req) {
  let total = 0; const trozos = [];
  for await (const t of req) { total += t.length; if (total > MAX_CUERPO) throw error("grande", 413); trozos.push(t); }
  if (!total) return {};
  try { return JSON.parse(Buffer.concat(trozos).toString("utf8")); } catch { throw error("json", 400); }
}

function enviarImagen(url, res, cabeceras) {
  const id = url.searchParams.get("id");
  if (!id || !ID.test(id)) throw error("datos", 400, "id");
  const nota = leerAnotaciones().find(n => n.id === id);
  if (!nota || !nota.imagen) throw error("no_existe", 404);
  let buf; try { buf = fs.readFileSync(rutaImagen(id)); } catch { throw error("no_existe", 404); }
  if (buf.length > MAX_DATA_URL || !esPng(buf)) throw error("no_existe", 404);
  res.writeHead(200, { ...cabeceras, "Content-Type": "image/png", "Content-Length": buf.length, "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'", "Content-Disposition": "inline" });
  res.end(buf);
}

export async function atenderAnotaciones({ req, res, cabeceras = {}, ruta, url, responder }) {
  if (ruta !== "/pc/anotaciones" && ruta !== "/pc/anotaciones/imagen") return false;
  try {
    if (ruta === "/pc/anotaciones/imagen") {
      if (req.method !== "GET") return responder(405, { error: "metodo" }), true;
      enviarImagen(url, res, cabeceras);
    } else if (req.method === "GET") responder(200, { anotaciones: ordenadas(leerAnotaciones()) });
    else if (req.method === "POST") responder(200, accionAnotaciones(await leerCuerpoAnotacion(req)));
    else responder(405, { error: "metodo" });
  } catch (e) {
    responder(e.status || 500, { error: e.status ? e.message : "error", ...(e.detalle ? { detalle: e.detalle } : {}) });
  }
  return true;
}
