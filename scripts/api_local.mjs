// /api/* del programa de Linux SIN internet: el propio worker.js del sitio corre aquí, dentro del ayudante (Node 22 del
// servicio o el Node del programa), con todo lo que en Cloudflare viene de fuera cambiado por algo del PC:
//  - entorno.DB: un adaptador de la API de D1 sobre node:sqlite, en ~/.local/share/codestudio/offline.db, con las
//    migraciones de migrations/ aplicadas en orden (las que falten, anotadas en d1_migrations como hace wrangler);
//  - usuario local automático: en la primera vez se crea «local» (sin contraseña que sirva) y, si el pedido no trae una
//    sesión válida, se abre una y la cookie va en la respuesta: la tela entra directo, sin login. Lo mismo la cookie de
//    admin (Publicações) para ese usuario, firmada con una clave al azar de este proceso;
//  - IA: el worker llama a Groq con fetch(GROQ_URL); aquí ese fetch (solo esa URL, solo en este proceso) se responde en el
//    formato chat.completions de OpenAI con el Claude del PC (claude_local.mjs) o, sin él, con el Ollama local (solo
//    modelos locales, como crm_ia.mjs). GROQ_API_KEY = "local" para que el worker no diga sin_clave;
//  - limitadores ([[ratelimits]] de wrangler.toml) simples, en memoria;
//  - nada sale a internet: el worker no tiene otro fetch, y el de Groq nunca llega a la red.
// La puente (ayudante_openscreen.mjs) solo pasa aquí lo que llega de las telas del programa (origen y clave anotadas).
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath, pathToFileURL } from "node:url";
import { claudeDisponible, pedirClaude, MODELO_RAPIDO, MODELO_NORMAL } from "./claude_local.mjs";
import { modeloLocalOllama, pedirOllama } from "./crm_ia.mjs";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
export const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";   // la misma de worker.js
export const ARCHIVO_DB = path.join(os.homedir(), ".local", "share", "codestudio", "offline.db");
export const EMAIL_LOCAL = "local@codestudio.local", NOMBRE_LOCAL = "local";
export const MODELO_LOCAL = "local-normal", MODELO_LOCAL_RAPIDO = "local-rapido";
export const MAX_CUERPO = 8 * 1024 * 1024;   // el pedido más grande del sitio: un pedazo de 1 MB o un proyecto (~1 MB)
const SESION_SEG = 30 * 24 * 3600, ADMIN_SEG = 12 * 3600;   // los mismos de worker.js
const ESPERA_OLLAMA = 120_000;

// Los [[ratelimits]] de wrangler.toml (mismos nombres, límite por minuto)
export const LIMITES = {
  LIMITE: 8, LIMITE_LOGIN: 10, LIMITE_EMAIL: 5, LIMITE_EXPLICAR: 5, LIMITE_COMPLETAR: 5, LIMITE_ASISTENTE: 6,
  LIMITE_PUBLICO: 3, LIMITE_ESCRITURA: 120, LIMITE_PEDAZOS: 1200, LIMITE_LECTURA: 60,
};

// ---- dónde está el worker: en el programa empaquetado, ayudante/sitio/worker.mjs (copiar_scripts.mjs); en el repositorio,
// la raíz (worker.js, con "type": "module" en package.json) → { carpeta, worker } o null
export function carpetaSitio(aqui = AQUI, existe = fs.existsSync) {
  for (const [carpeta, nombre] of [[path.join(aqui, "sitio"), "worker.mjs"], [path.join(aqui, ".."), "worker.js"]])
    if (existe(path.join(carpeta, nombre)) && existe(path.join(carpeta, "migrations"))) return { carpeta, worker: path.join(carpeta, nombre) };
  return null;
}

// ---- D1 sobre node:sqlite ----
// D1 acepta booleanos, undefined y ArrayBuffer; node:sqlite no
function valorSqlite(v) {
  if (v === undefined) return null;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (ArrayBuffer.isView(v) && !(v instanceof Uint8Array)) return new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
  return v;
}
const fila = f => (f ? { ...f } : null);   // node:sqlite da objetos sin prototipo

export function crearD1(db) {
  const cache = new Map();
  const sentencia = sql => { let s = cache.get(sql); if (!s) { s = db.prepare(sql); cache.set(sql, s); } return s; };
  const crear = (sql, args = []) => ({
    sql, args,
    bind: (...a) => crear(sql, a.map(valorSqlite)),
    async first(columna) { const f = fila(sentencia(sql).get(...args)); return f && columna ? (f[columna] ?? null) : f; },
    async all() { return { results: sentencia(sql).all(...args).map(fila), success: true, meta: {} }; },
    async raw() { return sentencia(sql).all(...args).map(f => Object.values(f)); },
    async run() { return correr(sql, args); },
  });
  const correr = (sql, args) => {
    const s = sentencia(sql);
    // con RETURNING, run() de D1 también devuelve las filas
    if (/\breturning\b/i.test(sql)) return { results: s.all(...args).map(fila), success: true, meta: { changes: 1 } };
    const r = s.run(...args);
    return { results: [], success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  };
  return {
    prepare: sql => crear(sql),
    async batch(lista) {   // todo o nada, como en D1
      db.exec("BEGIN");
      try { const r = lista.map(st => correr(st.sql, st.args)); db.exec("COMMIT"); return r; }
      catch (e) { db.exec("ROLLBACK"); throw e; }
    },
    async exec(sql) { db.exec(sql); return { count: 1, duration: 0 }; },
  };
}

// Aplica en orden las migraciones que falten (anotadas en d1_migrations, la misma tabla de wrangler) → nombres aplicados
export function aplicarMigraciones(db, carpeta) {
  db.exec(`CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
    applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP)`);
  const hechas = new Set(db.prepare("SELECT name FROM d1_migrations").all().map(f => f.name));
  const nuevas = [];
  for (const nombre of fs.readdirSync(carpeta).filter(n => /^\d+_.+\.sql$/.test(n)).sort()) {
    if (hechas.has(nombre)) continue;
    db.exec("BEGIN");
    try {
      db.exec(fs.readFileSync(path.join(carpeta, nombre), "utf8"));
      db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(nombre);
      db.exec("COMMIT");
    } catch (e) { db.exec("ROLLBACK"); throw new Error(`migración ${nombre}: ${e.message}`); }
    nuevas.push(nombre);
  }
  return nuevas;
}

// ---- limitadores en memoria: ventana fija de 60 s por clave ----
export function crearLimitador(limite, periodo = 60_000, reloj = Date.now) {
  const cubos = new Map();
  return {
    async limit({ key } = {}) {
      const t = reloj();
      if (cubos.size > 10_000) for (const [k, c] of cubos) if (t - c.inicio >= periodo) cubos.delete(k);
      let c = cubos.get(key);
      if (!c || t - c.inicio >= periodo) { c = { inicio: t, n: 0 }; cubos.set(key, c); }
      c.n++;
      return { success: c.n <= limite };
    },
  };
}

// ---- IA local en el formato de Groq (chat.completions de OpenAI) ----
const respuestaJson = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } });
export function comoChatCompletions(texto, modelo) {
  return respuestaJson({ id: "local-" + crypto.randomBytes(6).toString("hex"), object: "chat.completion", created: Math.floor(Date.now() / 1000),
    model: modelo, choices: [{ index: 0, message: { role: "assistant", content: texto }, finish_reason: "stop" }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 } });
}

// cuerpo: el JSON que el worker manda a Groq → Response. Primero el Claude del PC; si no está o falla, el Ollama local.
export async function responderIaLocal(cuerpo, { claude = { claudeDisponible, pedirClaude }, ollama = { modeloLocalOllama, pedirOllama },
  registrar = console.error } = {}) {
  let c; try { c = JSON.parse(String(cuerpo || "")); } catch { return respuestaJson({ error: { message: "json" } }, 400); }
  const mensajes = (Array.isArray(c?.messages) ? c.messages : []).filter(m => m && typeof m.content === "string")
    .map(m => ({ role: m.role === "system" || m.role === "assistant" ? m.role : "user", content: m.content }));
  if (!mensajes.length) return respuestaJson({ error: { message: "sin_mensajes" } }, 400);
  const rapido = c.model === MODELO_LOCAL_RAPIDO, json = c.response_format?.type === "json_object";
  if (claude.claudeDisponible()) {
    try { return comoChatCompletions(await claude.pedirClaude({ mensajes, json, modelo: rapido ? MODELO_RAPIDO : MODELO_NORMAL }), "claude"); }
    catch (e) {
      if (e.status === 429) return respuestaJson({ error: { message: "ocupado" } }, 429);
      registrar("IA local: Claude falló (" + String(e.detalle || e.message).slice(0, 200) + "); se prueba el Ollama");
    }
  }
  const fallo = (codigo, estado) => Object.assign(new Error(codigo), { estado });
  const { modelo } = await ollama.modeloLocalOllama(fallo);
  if (!modelo) return respuestaJson({ error: { message: "sin_ia_local" } }, 503);
  try {
    const r = await ollama.pedirOllama("/api/chat", { model: modelo, messages: mensajes, stream: false, ...(json ? { format: "json" } : {}),
      options: { temperature: Number.isFinite(c.temperature) ? c.temperature : 0.6 } }, ESPERA_OLLAMA, fallo);
    const texto = String(r?.message?.content ?? "").trim();
    if (!texto) return respuestaJson({ error: { message: "vacio" } }, 502);
    return comoChatCompletions(texto, "ollama:" + modelo);
  } catch (e) { return respuestaJson({ error: { message: e.message } }, e.estado || 502); }
}

// fetch global de ESTE proceso: solo lo que va a Groq se responde aquí (nunca sale); lo demás sigue igual
let fetchOriginal = null, iaActual = null;
export function interceptarGroq(opcionesIa = {}) {
  iaActual = opcionesIa;
  if (fetchOriginal) return;
  fetchOriginal = globalThis.fetch;
  globalThis.fetch = async function (entrada, init) {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada?.url;
    if (typeof url === "string" && url.startsWith("https://api.groq.com/")) {
      const cuerpo = init?.body ?? (entrada instanceof Request ? await entrada.text() : "");
      return responderIaLocal(typeof cuerpo === "string" ? cuerpo : await new Response(cuerpo).text(), iaActual);
    }
    return fetchOriginal(entrada, init);
  };
}

// ---- cookies y sesión local ----
const sha256b64 = t => crypto.createHash("sha256").update(t).digest("base64");
const b64url = b => Buffer.from(b).toString("base64url");
export function leerCookies(texto) {
  const c = {};
  for (const par of String(texto || "").split(";")) { const i = par.indexOf("="); if (i > 0) c[par.slice(0, i).trim()] = par.slice(i + 1).trim(); }
  return c;
}

// ---- la API local: { atender(Request) → Response, atenderNode(req, res, origen), usuarioLocal, cerrar } ----
export async function crearApiLocal({ archivoDb = ARCHIVO_DB, sitio = carpetaSitio(), ia = {}, registrar = console.log, sqlite = null } = {}) {
  if (!sitio) throw new Error("no se encuentra worker.js ni migrations/");
  const { DatabaseSync } = sqlite || await import("node:sqlite");
  fs.mkdirSync(path.dirname(archivoDb), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(archivoDb);
  try { fs.chmodSync(archivoDb, 0o600); } catch {}
  db.exec("PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON;");
  const nuevas = aplicarMigraciones(db, path.join(sitio.carpeta, "migrations"));
  if (nuevas.length) registrar("api local: migraciones aplicadas: " + nuevas.join(", "));

  // el usuario local (una sola vez); su contraseña es un hash al azar: nadie entra con contraseña en esta cuenta
  let u = db.prepare("SELECT id FROM usuarios WHERE email = ?").get(EMAIL_LOCAL);
  if (!u) {
    const r = db.prepare("INSERT INTO usuarios (email, contrasena_hash, sal, iteraciones, creado_en, nombre) VALUES (?, ?, ?, ?, ?, ?)")
      .run(EMAIL_LOCAL, crypto.randomBytes(32).toString("base64"), crypto.randomBytes(16).toString("base64"), 100000, Math.floor(Date.now() / 1000), NOMBRE_LOCAL);
    u = { id: Number(r.lastInsertRowid) };
    registrar("api local: usuario local creado");
  }
  const usuarioLocal = Number(u.id);

  // admin (Publicações) para el usuario local: clave al azar de este proceso y sesión revocable en la base local
  const claveAdmin = `pbkdf2$100000$${crypto.randomBytes(16).toString("base64")}$${crypto.randomBytes(32).toString("base64")}`;
  const adminValido = v => !!v && v.length <= 100 && !!db.prepare("SELECT 1 FROM sesiones_admin WHERE token_hash = ? AND expira_en > ?")
    .get(sha256b64(v), Math.floor(Date.now() / 1000));

  const limitadores = Object.fromEntries(Object.entries(LIMITES).map(([n, l]) => [n, crearLimitador(l)]));
  const entorno = {
    DB: crearD1(db), ...limitadores,
    ENTORNO: "desarrollo",   // IA local: sin tope de Groq en el PC (nunca sale a la red)
    ASSETS: { fetch: async () => new Response("no encontrado", { status: 404 }) },   // las telas las sirve el programa
    GROQ_API_KEY: "local", MODELO: MODELO_LOCAL, MODELO_RAPIDO: MODELO_LOCAL_RAPIDO,
    ADMIN_EMAIL: EMAIL_LOCAL, ADMIN_USUARIO: NOMBRE_LOCAL, ADMIN_CLAVE: claveAdmin,
  };
  interceptarGroq({ registrar: m => registrar(m), ...ia });
  const worker = (await import(pathToFileURL(sitio.worker).href)).default;

  const usuarioDeToken = token => {
    if (!token || token.length > 100) return null;
    const f = db.prepare("SELECT usuario_id FROM sesiones WHERE token_hash = ? AND expira_en > ?").get(sha256b64(token), Math.floor(Date.now() / 1000));
    return f ? Number(f.usuario_id) : null;
  };

  // pedido (Request con la URL y el Origin de las telas) → respuesta del worker, con la sesión local si no hay otra
  async function atender(pedido) {
    const cookies = leerCookies(pedido.headers.get("Cookie"));
    let usuario = usuarioDeToken(cookies.sesion);
    const nuevas = [];
    if (!usuario) {
      const token = b64url(crypto.randomBytes(32));
      db.prepare("INSERT INTO sesiones (token_hash, usuario_id, expira_en) VALUES (?, ?, ?)").run(sha256b64(token), usuarioLocal, Math.floor(Date.now() / 1000) + SESION_SEG);
      cookies.sesion = token; usuario = usuarioLocal;
      nuevas.push(`sesion=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESION_SEG}`);
    }
    if (usuario === usuarioLocal && !adminValido(cookies.admin)) {
      cookies.admin = b64url(crypto.randomBytes(32));
      db.prepare("DELETE FROM sesiones_admin WHERE expira_en <= ?").run(Math.floor(Date.now() / 1000));
      db.prepare("INSERT INTO sesiones_admin (token_hash, creado_en, expira_en) VALUES (?, ?, ?)")
        .run(sha256b64(cookies.admin), Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000) + ADMIN_SEG);
      nuevas.push(`admin=${cookies.admin}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${ADMIN_SEG}`);
    }
    let solicitud = pedido;
    if (nuevas.length) {
      const cab = new Headers(pedido.headers);
      cab.set("Cookie", Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join("; "));
      const conCuerpo = pedido.method !== "GET" && pedido.method !== "HEAD";
      solicitud = new Request(pedido.url, { method: pedido.method, headers: cab, ...(conCuerpo ? { body: await pedido.arrayBuffer() } : {}) });
    }
    const r = await worker.fetch(solicitud, entorno);
    if (!nuevas.length) return r;
    const cab = new Headers();
    r.headers.forEach((v, k) => { if (k !== "set-cookie") cab.append(k, v); });
    for (const c of nuevas) cab.append("Set-Cookie", c);
    for (const c of r.headers.getSetCookie()) cab.append("Set-Cookie", c);   // las del worker (p. ej. salir) van después y ganan
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: cab });
  }

  // desde el servidor http del ayudante: la ruta /api/... con la origen de las telas (ya verificada por quien llama)
  async function atenderNode(req, res, origen) {
    const json = (estado, cuerpo) => { res.writeHead(estado, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }); res.end(JSON.stringify(cuerpo)); };
    try {
      const largo = Number(req.headers["content-length"]);
      if (Number.isFinite(largo) && largo > MAX_CUERPO) return json(413, { error: "grande" });
      let cuerpo;
      if (req.method !== "GET" && req.method !== "HEAD") {
        const trozos = []; let total = 0;
        for await (const t of req) { total += t.length; if (total > MAX_CUERPO) return json(413, { error: "grande" }); trozos.push(t); }
        cuerpo = Buffer.concat(trozos);
      }
      const cab = new Headers();
      for (const [n, v] of Object.entries(req.headers)) {
        if (["host", "connection", "content-length", "transfer-encoding", "x-codestudio-telas"].includes(n)) continue;
        for (const valor of Array.isArray(v) ? v : [v]) cab.append(n, valor);
      }
      cab.set("Origin", origen);
      const r = await atender(new Request(new URL(req.url, origen), { method: req.method, headers: cab, ...(cuerpo ? { body: cuerpo } : {}) }));
      const salida = {};
      r.headers.forEach((v, k) => { if (k !== "set-cookie" && k !== "content-length") salida[k] = v; });
      const galletas = r.headers.getSetCookie();
      if (galletas.length) salida["set-cookie"] = galletas;
      res.writeHead(r.status, salida);
      if (!r.body || req.method === "HEAD") return res.end();
      Readable.fromWeb(r.body).on("error", () => res.destroy()).pipe(res);
    } catch (e) { registrar("api local: " + (e?.message || e)); if (!res.headersSent) json(500, { error: "interno" }); else res.destroy(); }
  }

  return { atender, atenderNode, usuarioLocal, entorno, cerrar: () => { try { db.close(); } catch {} } };
}

// Una sola API por proceso, creada en el primer pedido. Sin node:sqlite (Node viejo), un error claro.
let unica = null;
export function apiLocal(opciones) {
  if (!unica) unica = crearApiLocal(opciones).catch(e => { unica = null; throw e; });
  return unica;
}
