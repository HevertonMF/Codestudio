// Ayudante local de Codestudio: recibe el vídeo que grabó la pestaña Admin y lo deja pulido con OpenScreen
// (fondo, marco, zoom suave en los clics, 1080p a 60 fps). Escucha solo en 127.0.0.1 y solo atiende al propio Codestudio.
//
//   node scripts/ayudante_openscreen.mjs            (lo arranca el servicio de usuario codestudio-openscreen)
//
// Rutas: GET /estado  ·  POST /pulir  (cuerpo: «<n>\n», n bytes de JSON con titulo y focos, y después el vídeo)
import http from "node:http";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PUERTO = 8790;
const OPENSCREEN = process.env.OPENSCREEN_EXE || "/usr/bin/openscreen";
const ORIGENES = new Set(["https://treino-entrevista.hmfapps.workers.dev", "http://127.0.0.1:8787", "http://localhost:8787"]);
const MAX_VIDEO = 600_000_000;
const CARPETA = path.join(os.homedir(), "Vídeos", "codestudio");
fs.mkdirSync(CARPETA, { recursive: true });

const version = (() => { try { return execFileSync(OPENSCREEN, ["help"], { timeout: 20000 }).toString().includes("mcp") ? "ok" : null; } catch { return null; } })();
let ocupado = false;

// Cliente MCP por stdio: todas las llamadas de un vídeo en UN proceso (los checkpoints viven en su memoria)
async function conOpenScreen(trabajo) {
  const srv = spawn(OPENSCREEN, ["mcp"], { stdio: ["pipe", "pipe", "pipe"] });
  let buf = "", id = 0; const esperando = new Map();
  srv.stdout.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (!l) continue; try { const m = JSON.parse(l); if (m.id != null && esperando.has(m.id)) { esperando.get(m.id)(m); esperando.delete(m.id); } } catch {} } });
  const pedir = (method, params) => new Promise(ok => { const i = ++id; esperando.set(i, ok); srv.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n"); });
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

async function pulir(rutaCrudo, datos) {
  const salida = rutaCrudo.replace(/-crudo\.\w+$/, "-linkedin.mp4");
  await conOpenScreen(async h => {
    const { projectId } = await h("createProject", { title: `Codestudio · ${datos.titulo || "demo"}`, videoPath: rutaCrudo });
    const eventos = eventosDe(datos.focos);
    if (eventos.length) await h("setPointerTrack", { projectId, events: eventos, recordingStartedAt: 0 });   // OpenScreen dibuja el cursor y planea zooms en los clics
    await h("setAspectRatio", { projectId, aspectRatio: "16:9" });
    await h("setEditorSettings", { projectId, cursor: { show: false } });   // el vídeo ya trae el cursor de la app; OpenScreen solo usa los clics para los zooms
    await h("exportVideo", { projectId, path: salida, quality: "good", fps: 60 });
  });
  return salida;
}

function cabeceras(req) {
  const origen = req.headers.origin;
  const h = { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Expose-Headers": "X-Archivo", "Access-Control-Allow-Private-Network": "true", "Vary": "Origin" };
  if (origen && ORIGENES.has(origen)) h["Access-Control-Allow-Origin"] = origen;
  return h;
}

http.createServer(async (req, res) => {
  const h = cabeceras(req), origenOk = !req.headers.origin || ORIGENES.has(req.headers.origin);
  const responder = (codigo, cuerpo, tipo = "application/json") => { res.writeHead(codigo, { ...h, "Content-Type": tipo }); res.end(tipo === "application/json" ? JSON.stringify(cuerpo) : cuerpo); };
  if (req.method === "OPTIONS") return responder(origenOk ? 204 : 403, origenOk ? "" : { error: "origen" }, origenOk ? "text/plain" : "application/json");
  if (!origenOk || !req.headers.origin) return responder(403, { error: "origen" });   // solo el propio Codestudio, desde el navegador
  if (req.method === "GET" && req.url === "/estado") return responder(200, { ok: true, openscreen: !!version, ocupado });
  if (req.method === "POST" && req.url === "/pulir") {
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
      const salida = await pulir(crudo, datos);
      res.writeHead(200, { ...h, "Content-Type": "video/mp4", "Content-Length": fs.statSync(salida).size, "X-Archivo": encodeURIComponent(path.basename(salida)) });
      fs.createReadStream(salida).pipe(res);
    } catch (e) {
      console.error(new Date().toISOString(), "pulir:", e.message);
      try { fs.rmSync(temporal, { force: true }); } catch {}
      responder(e.codigo || 500, { error: e.codigo === 413 ? "grande" : e.codigo === 400 ? "datos" : "openscreen", detalle: String(e.message).slice(0, 200) });
    } finally { ocupado = false; }
    return;
  }
  responder(404, { error: "ruta" });
}).listen(PUERTO, "127.0.0.1", () => console.log(`Ayudante de OpenScreen en http://127.0.0.1:${PUERTO} (OpenScreen: ${version ? "sí" : "no"})`));
