// Ayudante local de Codestudio: recibe el vídeo que grabó la pestaña Admin y lo deja pulido con OpenScreen
// (fondo, marco, zoom suave en los clics, 1080p a 60 fps). Escucha solo en 127.0.0.1 y solo atiende al propio Codestudio.
//
//   node scripts/ayudante_openscreen.mjs            (lo arranca el servicio de usuario codestudio-openscreen)
//
// Rutas: GET /estado (abierta: solo booleanos)  ·  POST /pulir  (cuerpo: «<n>\n», n bytes de JSON con titulo y focos, y después el vídeo)
//        GET /archivo?n=  ·  /pulir y /archivo piden además la cabecera X-Codestudio-Token, como /pc/*
//        /pc/…  puente del editor con el PC (terminal, Git, tareas, IAs): ver scripts/puente_pc.mjs
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { atenderPuente, precalentarEscritorio, tokenValido, actualizandoCodestudio } from "./puente_pc.mjs";   // terminal, Git, tareas e IAs del PC para el editor (/pc/…)
import { narrarEscenas } from "./voz_local.mjs";   // narración con la voz de la persona (Chatterbox, en el PC)
import { fileURLToPath } from "node:url";
import { hayAgentesTrabajando } from "./puente_claude.mjs";
import { asegurarDuracion } from "./arreglar_video.mjs";   // los .webm de MediaRecorder no traen duración y OpenScreen no los abre
import { apiLocal } from "./api_local.mjs";   // /api/* de las telas del programa: el worker.js del sitio corriendo aquí, sin internet

// Se actualiza solo: como servicio (node, no dentro del programa), cuando cambia algún archivo de scripts/
// sale con un código de error y systemd lo vuelve a arrancar con el código nuevo (Restart=on-failure)
if (!process.versions.electron) {
  const carpeta = path.dirname(fileURLToPath(import.meta.url));
  let reloj = null;
  try {
    fs.watch(carpeta, (_e, nombre) => {
      if (!/\.(mjs|py)$/.test(String(nombre || ""))) return;
      clearTimeout(reloj);
      const reiniciar = () => {   // espera a que no haya un vídeo ni un pedido del Claude en curso
        if (ocupado || hayAgentesTrabajando() || actualizandoCodestudio()) { reloj = setTimeout(reiniciar, 10_000); return; }
        console.log("scripts cambiados: reiniciando con el código nuevo"); process.exit(75);
      };
      reloj = setTimeout(reiniciar, 3000);
    });
  } catch (e) { console.error("vigilar scripts:", e.message); }
}

const PUERTO = 8790;
const OPENSCREEN = process.env.OPENSCREEN_EXE || "/usr/bin/openscreen";
const ORIGENES = new Set(["https://treino-entrevista.hmfapps.workers.dev", "http://127.0.0.1:8787", "http://localhost:8787"]);
// el programa de Linux sin acceso al sitio sirve las telas guardadas en http://127.0.0.1:<puerta libre> y lo anota en
// ~/.config/codestudio/telas_locales.json (escritorio/telas_locales.mjs). Se acepta solo esa forma exacta, solo mientras
// el programa que la anotó (pid) sigue vivo, y nunca la puerta del propio ayudante. Vale también para el servicio aparte.
const ARCHIVO_TELAS = path.join(os.homedir(), ".config", "codestudio", "telas_locales.json");
let telasCache = { marca: null, origen: null, pid: 0, clave: null };
function origenTelasLocales(archivo = ARCHIVO_TELAS) {
  let st; try { st = fs.statSync(archivo); } catch { return null; }
  const marca = `${st.mtimeMs}:${st.size}`;
  if (telasCache.marca !== marca) {
    telasCache = { marca, origen: null, pid: 0, clave: null };
    try {
      const d = JSON.parse(fs.readFileSync(archivo, "utf8")), m = /^http:\/\/127\.0\.0\.1:(\d{1,5})$/.exec(String(d.origen || ""));
      if (m && Number(m[1]) > 0 && Number(m[1]) < 65536 && Number(m[1]) !== PUERTO && Number.isInteger(d.pid) && d.pid > 0)
        telasCache = { marca, origen: d.origen, pid: d.pid, clave: /^[A-Za-z0-9_-]{32,100}$/.test(String(d.clave || "")) ? d.clave : null };
    } catch {}
  }
  if (!telasCache.origen) return null;
  try { process.kill(telasCache.pid, 0); } catch (e) { if (e.code !== "EPERM") return null; }
  return telasCache.origen;
}
// la clave que las telas mandan en X-Codestudio-Telas al pasar /api/* (solo con la origen anotada y el programa vivo)
function claveTelasLocales(archivo = ARCHIVO_TELAS) { return origenTelasLocales(archivo) ? telasCache.clave : null; }
const origenAceptado = o => !!o && (ORIGENES.has(o) || o === origenTelasLocales());
const MAX_VIDEO = 600_000_000;
const CARPETA = path.join(os.homedir(), "Vídeos", "codestudio");
fs.mkdirSync(CARPETA, { recursive: true });

const version = (() => { try { return execFileSync(OPENSCREEN, ["help"], { timeout: 20000 }).toString().includes("mcp") ? "ok" : null; } catch { return null; } })();
let ocupado = false;

// Cliente MCP por stdio: todas las llamadas de un vídeo en UN proceso (los checkpoints viven en su memoria)
async function conOpenScreen(trabajo) {
  const srv = spawn(OPENSCREEN, ["mcp"], { stdio: ["pipe", "pipe", "pipe"] });
  let buf = "", id = 0; const esperando = new Map();
  srv.stdout.setEncoding("utf8");   // un carácter de varios bytes partido entre dos trozos no se corrompe
  srv.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; try { const m = JSON.parse(l); if (m.id != null && esperando.has(m.id)) { esperando.get(m.id)(m); esperando.delete(m.id); } } catch {} } });
  // cada llamada tiene tiempo máximo y, si OpenScreen se cierra o falla, las que esperan terminan con error (no se quedan colgadas)
  const pedir = (method, params) => new Promise((ok, mal) => {
    const i = ++id;
    const reloj = setTimeout(() => { esperando.delete(i); mal(new Error(`${method}: sin respuesta de OpenScreen`)); }, 10 * 60_000);
    esperando.set(i, m => { clearTimeout(reloj); ok(m); });
    esperando.get(i).mal = e => { clearTimeout(reloj); mal(e); };
    srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n");
  });
  const fallarTodo = motivo => { for (const [i, f] of esperando) { esperando.delete(i); f.mal?.(new Error(motivo)); } };
  srv.on("close", () => fallarTodo("OpenScreen se cerró"));
  srv.on("error", e => fallarTodo("OpenScreen: " + e.message));
  const herramienta = async (name, args) => {
    const r = await pedir("tools/call", { name, arguments: args });
    const texto = (r.result?.content || []).filter(c => c.type === "text").map(c => c.text).join("\n");
    if (r.error || r.result?.isError) throw new Error(`${name}: ${texto || JSON.stringify(r.error)}`.slice(0, 400));
    try { return JSON.parse(texto); } catch { return { texto }; }
  };
  try {
    await pedir("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "codestudio-ayudante", version: "1" } });
    srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    return await trabajo(herramienta);
  } finally { srv.kill(); }
}

// focos (de la grabación de la app) -> eventos del puntero para OpenScreen, en milisegundos dentro del vídeo
function eventosDe(focos) {
  const w = focos?.w || 1, h = focos?.h || 1;
  return (focos?.puntos || []).filter(p => !p.todo).map(p => ({ at: Math.max(0, Math.round(p.t)), x: Math.min(1, Math.max(0, p.x / w)), y: Math.min(1, Math.max(0, p.y / h)), ...(p.clic ? { click: true } : {}) }));
}

// Un formato = un proyecto de OpenScreen sobre el mismo vídeo; los dos se exportan a la vez
async function exportarFormato(rutaCrudo, datos, formato, salida) {
  await conOpenScreen(async h => {
    const { projectId, durationSec } = await h("createProject", { title: `Codestudio · ${datos.titulo || "demo"} · ${formato}`, videoPath: rutaCrudo });
    const eventos = eventosDe(datos.focos);
    if (eventos.length) await h("setPointerTrack", { projectId, events: eventos, recordingStartedAt: 0 });   // OpenScreen planea zooms en los clics
    await h("setAspectRatio", { projectId, aspectRatio: formato });
    // el vídeo ya trae el cursor de la app; en vertical el encuadre sigue al puntero
    await h("setEditorSettings", { projectId, cursor: { show: false }, ...(formato === "9:16" ? { formatFollowCursor: true } : {}) });
    if (formato === "9:16" && durationSec) {   // Reels: el nombre arriba y «Enlace en la bio» abajo, todo el vídeo
      const texto = (t, y, tam) => h("addAnnotation", { projectId, startSec: 0, endSec: durationSec, type: "text", text: t, x: 50, y, fontSize: tam, color: "#ffffff", background: "#5b3fd9", bold: true, animation: "none" });
      await texto(String(datos.titulo || "Codestudio").slice(0, 60), 7, 56);
      await texto(datos.pie || "Enlace en la bio", 93, 44);
    }
    await h("exportVideo", { projectId, path: salida, quality: "good", fps: formato === "9:16" ? 30 : 60 });
  });
  return salida;
}
// ---- Vertical para Instagram (1080×1920), montado aquí con ffmpeg y no con el 9:16 de OpenScreen ----
// El 9:16 de OpenScreen era una tira estrecha de la pantalla ancha que seguía al ratón: caía en zonas vacías, cortaba las
// leyendas y el texto quedaba diminuto. Aquí: fondo azul marino, título arriba, en el medio un recorte grande de la pantalla
// que sigue la acción (los focos de la app) y, abajo, la leyenda de cada escena y el pie, en letra grande.
const FUENTE = "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf", FUENTE_N = "/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf";
const ANCHO = 1080, ALTO = 1920, ARRIBA = 330, MEDIO = 1200, FPS = 30;   // el recorte del medio: 1080×1200 (9:10)
const ejecutar = (exe, args) => new Promise((ok, mal) => { const p = spawn(exe, args, { stdio: ["ignore", "pipe", "pipe"] }); let err = "", out = "";
  p.stdout.on("data", d => out += d); p.stderr.on("data", d => err = (err + d).slice(-3000)); p.on("close", c => c === 0 ? ok(out) : mal(new Error(`${path.basename(exe)}: ${err.slice(-600)}`))); });

// parte un texto en líneas de como mucho «max» letras
function lineas(texto, max) {
  const out = []; let l = "";
  for (const p of String(texto).split(/\s+/).filter(Boolean)) { if ((l + " " + p).trim().length > max && l) { out.push(l); l = p; } else l = (l + " " + p).trim(); }
  if (l) out.push(l); return out;
}

async function verticalPropio(rutaCrudo, datos, salida) {
  const info = JSON.parse(await ejecutar("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", rutaCrudo]));
  const vw = info.streams[0].width, vh = info.streams[0].height;
  let dur = Number(info.format.duration);
  if (!Number.isFinite(dur) || dur <= 0) {   // los .webm de MediaRecorder no traen duración: se cuenta leyendo el archivo
    const r = await ejecutar("ffprobe", ["-v", "error", "-count_packets", "-select_streams", "v:0", "-show_entries", "packet=pts_time", "-of", "csv=p=0", rutaCrudo]);
    dur = Math.max(...r.split("\n").map(Number).filter(Number.isFinite));
  }
  const focos = datos.focos || {}, esc = focos.w ? vw / focos.w : 1, puntos = (focos.puntos || []).slice().sort((a, b) => a.t - b.t);
  // tamaño del recorte: 80 % del alto del vídeo, en 9:10 (más cerca = texto más grande)
  let ch = Math.round(vh * 0.8), cw = Math.round(ch * ANCHO / MEDIO); if (cw > vw) { cw = vw; ch = Math.round(cw * MEDIO / ANCHO); }
  cw -= cw % 2; ch -= ch % 2;
  // cámara: 30 veces por segundo va hacia el foco de 0,3 s después (se anticipa un poco) con un movimiento suave
  const pasos = Math.ceil(dur * FPS), comandos = [];
  let cx = vw / 2, cy = vh / 2, i = 0, actual = puntos[0] || { x: vw / 2 / esc, y: vh / 2 / esc, todo: true };
  for (let k = 0; k <= pasos; k++) {
    const t = k / FPS, ms = t * 1000 + 300;
    while (i < puntos.length && puntos[i].t <= ms) actual = puntos[i++];
    // tarjetas del principio y del final (están en el centro de la pantalla): la cámara salta al centro y se ven grandes
    const entero = !!actual.todo, tx = entero ? vw / 2 : actual.x * esc, ty = entero ? vh / 2 : actual.y * esc, f = entero ? 1 : 1 - Math.exp(-1 / FPS / 0.35);
    cx += (tx - cx) * f; cy += (ty - cy) * f;
    const x = Math.round(Math.min(vw - cw, Math.max(0, cx - cw / 2))), y = Math.round(Math.min(vh - ch, Math.max(0, cy - ch / 2)));
    comandos.push(`${t.toFixed(3)} crop@cam x ${x}, crop@cam y ${y};`);
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vertical-")), escribir = (n, txt) => { const r = path.join(tmp, n); fs.writeFileSync(r, txt); return r; };
  const cmd = escribir("camara.txt", comandos.join("\n"));
  const ruta = r => r.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
  // textos: título arriba; leyenda de cada escena y pie abajo
  const textos = []; let nTexto = 0;
  // cada línea es su propio drawtext, centrada (el salto de línea dentro de un drawtext salía como un cuadradito)
  const bloque = (ls, fuente, tam, color, y, extra = "") => ls.forEach((l, k) =>
    textos.push(`drawtext=fontfile=${fuente}:textfile='${ruta(escribir(`t${nTexto++}.txt`, l))}':fontsize=${tam}:fontcolor=${color}:x=(w-text_w)/2:y=${Math.round(y + k * tam * 1.25)}${extra}`));
  const tit = lineas(datos.titulo || "Codestudio", 22).slice(0, 2);
  bloque(["Codestudio"], FUENTE_N, 34, "0xA9B4C8", tit.length > 1 ? 70 : 100);
  bloque(tit, FUENTE, 64, "white", tit.length > 1 ? 130 : 160);
  const leyendas = (focos.leyendas || []).filter(l => typeof l.t === "number").sort((a, b) => a.t - b.t);
  leyendas.forEach((l, n) => {
    const desde = l.t / 1000 + 0.3, hasta = n + 1 < leyendas.length ? leyendas[n + 1].t / 1000 + 0.3 : dur + 1;
    if (!l.texto || hasta <= desde) return;
    const ls = lineas(l.texto, 28).slice(0, 2);
    bloque(ls, FUENTE, 52, "white", ARRIBA + MEDIO + (ls.length > 1 ? 50 : 80), `:enable='between(t,${desde.toFixed(2)},${hasta.toFixed(2)})'`);
  });
  bloque([datos.pie || "Enlace en la bio"], FUENTE_N, 38, "0xF5B700", ALTO - 130);
  const filtro = [
    `[0:v]fps=${FPS},sendcmd=f='${ruta(cmd)}',crop@cam=${cw}:${ch}:${Math.round((vw - cw) / 2)}:${Math.round((vh - ch) / 2)},scale=${ANCHO}:${MEDIO}:flags=lanczos,setsar=1[medio]`,
    `color=c=0x18233A:s=${ANCHO}x${ALTO}:r=${FPS}:d=${(dur + 0.5).toFixed(2)}[fondo]`,
    `[fondo][medio]overlay=0:${ARRIBA}:shortest=1,${textos.join(",")},format=yuv420p[sal]`,
  ].join(";");
  try {
    await ejecutar("ffmpeg", ["-v", "error", "-y", "-i", rutaCrudo, "-filter_complex", filtro, "-map", "[sal]", "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-tune", "animation", "-r", String(FPS), "-movflags", "+faststart", salida]);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return salida;
}

// Pone la narración (WAV) como sonido del vídeo, sin volver a codificar la imagen; la voz se completa con silencio hasta el final
async function ponerVoz(video, wav) {
  const tmp = video.replace(/\.mp4$/, "-voz.mp4");
  await ejecutar("ffmpeg", ["-v", "error", "-y", "-i", video, "-i", wav, "-filter_complex", "[1:a]apad[a]", "-map", "0:v", "-map", "[a]",
    "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", tmp]);
  fs.renameSync(tmp, video);
}

async function pulir(rutaOriginal, datos) {
  const base = rutaOriginal.replace(/-crudo\.\w+$/, "");
  // OpenScreen (createProject) falla con «Could not read the duration» si el cabecero no trae la duración:
  // se rehace el contenedor (o se convierte a mp4) y se usa esa copia; el crudo original queda igual
  const { ruta: rutaCrudo, temporal } = await asegurarDuracion(rutaOriginal);
  try { return await pulirArchivo(rutaCrudo, datos, base); }
  finally { if (temporal) fs.rmSync(rutaCrudo, { force: true }); }
}

async function pulirArchivo(rutaCrudo, datos, base) {
  // la narración se hace a la vez que los vídeos: cada leyenda de la grabación se dice en su segundo
  const voz = datos.narrar ? narrarEscenas((datos.focos?.leyendas || []).map(l => ({ t: Number(l.t) / 1000 + 0.3, texto: l.texto })), datos.idioma, base + "-narracion.wav")
    .catch(e => { console.error("voz:", e.message); return null; }) : null;
  const [linkedin, instagram] = await Promise.all([
    exportarFormato(rutaCrudo, datos, "16:9", base + "-linkedin.mp4"),
    datos.vertical === false ? null : verticalPropio(rutaCrudo, datos, base + "-instagram.mp4").catch(e => { console.error("vertical:", e.message); return null; }),
  ]);
  const wav = await voz;
  let narrado = false;
  if (wav) {
    try { for (const v of [linkedin, instagram]) if (v) await ponerVoz(v, wav); narrado = true; }
    catch (e) { console.error("voz:", e.message); }
    fs.rmSync(wav, { force: true });
  }
  return { linkedin, instagram, narrado };
}

function cabeceras(req) {
  const origen = req.headers.origin;
  const h = { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type, X-Codestudio-Token", "Access-Control-Expose-Headers": "X-Archivo", "Access-Control-Allow-Private-Network": "true", "Vary": "Origin" };
  if (origenAceptado(origen)) h["Access-Control-Allow-Origin"] = origen;
  return h;
}

// /api/* de las telas del programa (escritorio/telas_locales.mjs): solo con Host exacto, la origen anotada en
// telas_locales.json (programa vivo) y su clave en X-Codestudio-Telas. Lo atiende el worker.js local (api_local.mjs).
function igualesSeguro(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}
async function atenderApi(req, res) {
  const no = (codigo, error) => { res.writeHead(codigo, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify({ error })); };
  const origen = origenTelasLocales();
  if (req.headers.host !== `127.0.0.1:${PUERTO}`) return no(403, "host");
  if (!origen || req.headers.origin !== origen || !igualesSeguro(req.headers["x-codestudio-telas"], claveTelasLocales())) return no(403, "origen");
  let api;
  try { api = await apiLocal(); }
  catch (e) { console.error("api local:", e.message); return no(503, "sin_api_local"); }
  return api.atenderNode(req, res, origen);
}

http.createServer(async (req, res) => {
  const h = cabeceras(req), origenOk = !req.headers.origin || origenAceptado(req.headers.origin);
  const responder = (codigo, cuerpo, tipo = "application/json") => { res.writeHead(codigo, { ...h, "Content-Type": tipo }); res.end(tipo === "application/json" ? JSON.stringify(cuerpo) : cuerpo); };
  if (req.method === "OPTIONS") return responder(origenOk ? 204 : 403, origenOk ? "" : { error: "origen" }, origenOk ? "text/plain" : "application/json");
  if (!origenOk || !req.headers.origin) return responder(403, { error: "origen" });   // solo el propio Codestudio, desde el navegador
  if (req.url.startsWith("/pc/")) return atenderPuente(req, res, h);
  if (req.url.startsWith("/api/")) return atenderApi(req, res);
  if (req.method === "GET" && req.url === "/estado") return responder(200, { ok: true, openscreen: !!version, ocupado, formatos: ["16:9", "9:16"] });
  // /pulir y /archivo: el Origin solo frena a los navegadores; además piden el token de la puente (R7-5)
  const conToken = () => tokenValido(req.headers["x-codestudio-token"]);
  if (req.method === "GET" && req.url.startsWith("/archivo?n=")) {   // solo un .mp4 de la carpeta de vídeos del ayudante
    if (!conToken()) return responder(401, { error: "token" });
    const n = path.basename(decodeURIComponent(req.url.slice(11))), ruta = path.join(CARPETA, n);
    if (!/^[a-z0-9-]+-(linkedin|instagram)\.mp4$/.test(n) || !fs.existsSync(ruta)) return responder(404, { error: "archivo" });
    res.writeHead(200, { ...h, "Content-Type": "video/mp4", "Content-Length": fs.statSync(ruta).size });
    return fs.createReadStream(ruta).pipe(res);
  }
  if (req.method === "POST" && req.url === "/pulir") {
    if (!conToken()) return responder(401, { error: "token" });   // cabecera X-Codestudio-Token, la misma validación que /pc/*
    if (!version) return responder(503, { error: "sin_openscreen" });
    if (ocupado) return responder(409, { error: "ocupado" });
    ocupado = true;
    const ext = /mp4/.test(String(req.headers["content-type"])) ? "mp4" : "webm";
    const temporal = path.join(CARPETA, `recibiendo-${Date.now()}.${ext}`);
    try {
      // primero los datos (longitud + salto de línea + JSON), después el vídeo tal cual
      let total = 0, cabeza = Buffer.alloc(0), datos = null; const archivo = fs.createWriteStream(temporal);
      for await (const trozo of req) {
        total += trozo.length; if (total > MAX_VIDEO) { archivo.destroy(); throw Object.assign(new Error("grande"), { codigo: 413 }); }
        if (datos) { archivo.write(trozo); continue; }
        cabeza = Buffer.concat([cabeza, trozo]);
        const salto = cabeza.indexOf(10); if (salto < 0) { if (cabeza.length > 20) throw Object.assign(new Error("datos"), { codigo: 400 }); continue; }
        const largo = Number(cabeza.subarray(0, salto).toString()); if (!Number.isSafeInteger(largo) || largo > 5_000_000) throw Object.assign(new Error("datos"), { codigo: 400 });
        if (cabeza.length < salto + 1 + largo) continue;
        datos = JSON.parse(cabeza.subarray(salto + 1, salto + 1 + largo).toString("utf8"));
        archivo.write(cabeza.subarray(salto + 1 + largo));
      }
      await new Promise(ok => archivo.end(ok));
      if (!datos) throw Object.assign(new Error("datos"), { codigo: 400 });
      const nombre = String(datos.titulo || "demo").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50) || "demo";
      const crudo = path.join(CARPETA, `${nombre}-${Date.now()}-crudo.${ext}`); fs.renameSync(temporal, crudo);
      const r = await pulir(crudo, datos);
      responder(200, { linkedin: path.basename(r.linkedin), instagram: r.instagram ? path.basename(r.instagram) : null, narrado: r.narrado });
    } catch (e) {
      console.error(new Date().toISOString(), "pulir:", e.message);
      try { fs.rmSync(temporal, { force: true }); } catch {}
      responder(e.codigo || 500, { error: e.codigo === 413 ? "grande" : e.codigo === 400 ? "datos" : "openscreen", detalle: String(e.message).slice(0, 200) });
    } finally { ocupado = false; }
    return;
  }
  responder(404, { error: "ruta" });
}).on("error", e => {   // puerto ocupado (otro ayudante ya corre) u otro fallo: avisar sin tumbar el programa que lo importó
  console.error("ayudante:", e.code === "EADDRINUSE" ? `el puerto ${PUERTO} ya está en uso` : e.message);
  if (!process.versions.electron) process.exit(1);
}).listen(PUERTO, "127.0.0.1", () => {
  console.log(`Ayudante de OpenScreen en http://127.0.0.1:${PUERTO} (OpenScreen: ${version ? "sí" : "no"})`);
  void precalentarEscritorio();   // el resumen del Inicio, hecho antes de que el programa lo pida
});
