import { leerClave } from "./voz_transcribir.mjs";
import { claudeConSesion } from "./claude_local.mjs";   // Claude instalado pero sin sesión no recibe pasos
// Puente con el PC, parte del «Painel de Orquestração»: quién trabaja ahora (Code, Claude, Codex, Gemini, Ollama) y en qué.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el Host y el token (X-Codestudio-Token), como las demás /pc/*.
//
//   GET  /pc/orquestacion → { agentes: [{ id, nombre, estado: "espera"|"trabajando"|"inactivo", detalle }],
//                             tareas: [{ id, titulo, agente, fase: "fila"|"delegando"|"ejecutando"|"resuelto", origen: "tareas_md"|"orca"|"manual", detalle? }],
//                             posiciones: { <agenteId>: { x, y } } | {}, registro: [{ t, texto }] (últimos 50), actualizado: ms }
//   POST /pc/orquestacion/proyectos/abrir {} → abre ~/Codestudio/projetos en el explorador del sistema
//   POST /pc/orquestacion/proyectos/descargar { proyecto?, ruta? } → { nombre, b64 } con el .zip sin secretos
//   POST /pc/orquestacion { accion: "crear", titulo, agente } | { accion: "mover", id, fase } | { accion: "borrar", id } (solo manuales)
//                         | { accion: "posiciones", posiciones } | { accion: "reponer" }  → la misma vista que el GET
//
// Fuentes reales (todas opcionales: si una falla, se ignora y el resto sigue):
//   - TAREFAS.md del repositorio (la carpeta padre de scripts/): «- [ ]» = fila; «- [x]» = resuelto (las 15 más recientes).
//   - Orca: `~/.config/orca/linux-orca-cli-shim/orca agent list --json` → los agentes «working» son tareas «ejecutando»;
//     los «done» más recientes (hasta 10), «resuelto».
//   - Ollama: GET http://127.0.0.1:11434/api/tags → «espera» si responde, «inactivo» si no.
// Nada de red fuera de 127.0.0.1.
//
// Lo que la persona cambia (tareas manuales, fases movidas a mano, posiciones y el registro de eventos) se guarda en
// ~/.config/codestudio/orquestacion.json (permiso 0600, escritura atómica).
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { atenderEjecuciones, ejecucionesParaPanel, normalizarEjecutar, reanudar } from "./orquestracion_ejecutar.mjs";   // ejecuciones, chat y flujos
import { atenderProyectosLocales } from "./proyectos_local.mjs";   // «Meus projetos» y «Baixar projeto»

import { bloqueoCuota, cuotasAgentes } from "./orquestracion_cuotas.mjs";

export const AGENTES = ["code", "claude", "codex", "gemini", "ollama", "muse", "groq"];
export const FASES = ["fila", "delegando", "ejecutando", "resuelto"];
export const NOMBRES_AGENTES = { code: "Code", claude: "Claude", codex: "Codex", gemini: "Gemini", ollama: "Ollama", muse: "Muse", groq: "Groq" };
const MAX_TITULO = 140, MAX_DETALLE = 300, MAX_REGISTRO = 50, MAX_MANUALES = 100, MAX_MOVIDAS = 300;
const MAX_RESUELTAS_MD = 15, MAX_PENDIENTES_MD = 150, MAX_ORCA_HECHAS = 10, MAX_TAREAS_MD_BYTES = 4_000_000;
const ESPERA_ORCA = 4000, ESPERA_OLLAMA = 1500, CACHE_MS = 2000;

// ---- rutas (se calculan en cada llamada: las pruebas cambian el HOME) ----
export const rutaOrquestacion = () => path.join(os.homedir(), ".config", "codestudio", "orquestacion.json");
export const rutaOrca = () => path.join(os.homedir(), ".config", "orca", "linux-orca-cli-shim", "orca");
// raíz del repositorio = carpeta padre de scripts/ (dentro del programa empaquetado no hay TAREFAS.md: se ignora)
const rutaTareasMd = () => process.env.CODESTUDIO_ORQ_TAREAS   // solo para las pruebas
  || path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), "TAREFAS.md");
// el puerto se puede cambiar (solo para las pruebas), la máquina no: siempre 127.0.0.1
const urlOllama = () => `http://127.0.0.1:${Number(process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO) || 11434}/api/tags`;

// ---- lo guardado ----
// ejecuciones, flujos y flujos_ejec son de orquestracion_ejecutar.mjs (que también los valida)
const vacio = () => ({ manuales: [], movidas: {}, posiciones: {}, registro: [], ejecuciones: [], flujos: [], flujos_ejec: [], revisiones_equipo: [], cola_pedidos: [] });
const texto = (v, max) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
function posicionesValidas(v) {
  const r = {};
  if (!v || typeof v !== "object" || Array.isArray(v)) return r;
  for (const id of AGENTES) {
    const p = v[id];
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) r[id] = { x: Math.max(-1e6, Math.min(1e6, p.x)), y: Math.max(-1e6, Math.min(1e6, p.y)) };
  }
  return r;
}
function normalizar(d) {
  const e = vacio();
  if (!d || typeof d !== "object") return e;
  e.manuales = (Array.isArray(d.manuales) ? d.manuales : [])
    .filter(t => t && typeof t.id === "string" && t.id.startsWith("man-") && texto(t.titulo, MAX_TITULO))
    .map(t => ({ id: t.id.slice(0, 40), titulo: texto(t.titulo, MAX_TITULO), agente: AGENTES.includes(t.agente) ? t.agente : "code",
      fase: FASES.includes(t.fase) ? t.fase : "fila", creada: Number(t.creada) || 0 }))
    .slice(0, MAX_MANUALES);
  if (d.movidas && typeof d.movidas === "object")
    for (const [id, fase] of Object.entries(d.movidas).slice(-MAX_MOVIDAS)) if (FASES.includes(fase) && id.length <= 80) e.movidas[id] = fase;
  e.posiciones = posicionesValidas(d.posiciones);
  e.registro = (Array.isArray(d.registro) ? d.registro : [])
    .filter(r => r && Number.isFinite(r.t) && typeof r.texto === "string").map(r => ({ t: r.t, texto: texto(r.texto, 300) })).slice(-MAX_REGISTRO);
  Object.assign(e, normalizarEjecutar(d));
  return e;
}
// si el archivo está roto, se guarda una copia (.corrompido) y se empieza de cero, sin error
export function leerGuardado() {
  const archivo = rutaOrquestacion();
  let crudo; try { crudo = fs.readFileSync(archivo, "utf8"); } catch { return vacio(); }
  try { return normalizar(JSON.parse(crudo)); }
  catch { try { if (!fs.existsSync(archivo + ".corrompido")) fs.copyFileSync(archivo, archivo + ".corrompido"); } catch {} return vacio(); }
}
export function guardarOrquestacion(e) {
  const archivo = rutaOrquestacion();
  fs.mkdirSync(path.dirname(archivo), { recursive: true, mode: 0o700 });
  const tmp = `${archivo}.tmp-${process.pid}-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  fs.writeFileSync(tmp, JSON.stringify(e, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, archivo);
  try { fs.chmodSync(archivo, 0o600); } catch {}
}
export function anotarOrquestacion(e, mensaje) {
  e.registro.push({ t: Date.now(), texto: texto(mensaje, 300) });
  e.registro = e.registro.slice(-MAX_REGISTRO);
}

// ---- TAREFAS.md ----
// quita el markdown que se ve feo en una tarjeta: negritas, código, enlaces, tachado
export function sinMarkdown(t) {
  return String(t)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|~~|`/g, "")
    .replace(/(^|\s)\*(\S[^*]*\S|\S)\*(?=\s|$|[.,;:])/g, "$1$2")
    .replace(/\s+/g, " ").trim();
}
const corto = (t, max) => (t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t);
// el dono escrito después del « — » (o el «@Nombre:» de los pedidos de ayuda) → id del agente
export function agenteDeDono(dono) {
  const d = String(dono || "").toLowerCase();
  if (/\bclaude\b/.test(d)) return "claude";
  if (/\b(gpt|codex)\b/.test(d)) return "codex";
  if (/\bgemini\b/.test(d)) return "gemini";
  if (/\bgroq\b/.test(d)) return "groq";
  if (/\b(local|ollama)\b/.test(d)) return "ollama";
  return "code";   // Muse, usuário o sin dono: lo coordina el Code
}
const ES_DONO = /^(claude|gpt|codex|gemini|local|ollama|groq|muse|usu[aá]rio)\b/i;
const idDe = (prefijo, base) => prefijo + crypto.createHash("sha1").update(base).digest("hex").slice(0, 12);

export function tareasDeMarkdown(contenido) {
  const secciones = [];   // [{ resueltas: [...] }] en el orden del archivo
  const pendientes = [], vistos = new Map();
  let seccion = { resueltas: [] }; secciones.push(seccion);
  for (const linea of String(contenido).split(/\r?\n/)) {
    if (/^##\s/.test(linea)) { seccion = { resueltas: [] }; secciones.push(seccion); continue; }
    const m = linea.match(/^- \[( |x|X)\] (.+)$/);
    if (!m) continue;
    const partes = m[2].split(" — ");
    let titulo = sinMarkdown(partes[0]);
    // el dono es el primer trozo corto que empieza por un nombre conocido («Título — subtítulo — Claude — obs.» también vale)
    let iDono = partes.findIndex((p, i) => i > 0 && p.length <= 40 && ES_DONO.test(sinMarkdown(p)));
    let dono = iDono > 0 ? sinMarkdown(partes[iDono]) : "";
    const pedido = titulo.match(/^@(\w+):\s*(.*)$/);   // «- [ ] @GPT: revisar X — de Claude»: quien lo hace es el de la @
    if (pedido) { dono = pedido[1]; titulo = pedido[2]; iDono = -1; }
    if (!titulo) continue;
    // el mismo texto dos veces no puede repetir id
    const n = (vistos.get(m[2]) || 0) + 1; vistos.set(m[2], n);
    const restante = sinMarkdown(partes.filter((_, i) => i > 0 && i !== iDono).join(" — "));
    const tarea = { id: idDe("md-", n > 1 ? `${m[2]}#${n}` : m[2]), titulo: corto(titulo, MAX_TITULO), agente: agenteDeDono(dono),
      fase: m[1] === " " ? "fila" : "resuelto", origen: "tareas_md" };
    if (restante) tarea.detalle = corto(restante, MAX_DETALLE);
    if (tarea.fase === "fila") { if (pendientes.length < MAX_PENDIENTES_MD) pendientes.push(tarea); }
    else seccion.resueltas.push(tarea);
  }
  // las resueltas más recientes son las de arriba de cada sección: se toman alternando entre secciones
  const resueltas = [];
  for (let i = 0; resueltas.length < MAX_RESUELTAS_MD; i++) {
    const ronda = secciones.filter(s => s.resueltas.length > i);
    if (!ronda.length) break;
    for (const s of ronda) if (resueltas.length < MAX_RESUELTAS_MD) resueltas.push(s.resueltas[i]);
  }
  return [...pendientes, ...resueltas];
}
function leerTareasMd() {
  try {
    const archivo = rutaTareasMd(), st = fs.statSync(archivo);
    if (!st.isFile() || st.size > MAX_TAREAS_MD_BYTES) return [];
    return tareasDeMarkdown(fs.readFileSync(archivo, "utf8"));
  } catch { return []; }
}

// ---- Orca ----
const agenteDeOrca = a => (a === "claude" || a === "codex" || a === "gemini" ? a : "code");
export function tareasDeOrca(json) {
  const lista = json?.result?.agents ?? json?.agents;
  if (!Array.isArray(lista)) return [];
  const tarea = (a, fase) => {
    const t = { id: "orca-" + texto(String(a.orcaSessionId || a.paneKey || ""), 60), titulo: corto(sinMarkdown(texto(a.title, 400)) || "(sem título)", MAX_TITULO),
      agente: agenteDeOrca(a.agent), fase, origen: "orca" };
    const detalle = [texto(a.workspace, 80), corto(sinMarkdown(texto(a.lastAssistantMessage, 600)), 200)].filter(Boolean).join(" · ");
    if (detalle) t.detalle = corto(detalle, MAX_DETALLE);
    return t;
  };
  const validos = lista.filter(a => a && typeof a === "object" && (a.orcaSessionId || a.paneKey));
  const trabajando = validos.filter(a => a.state === "working").map(a => tarea(a, "ejecutando"));
  const hechos = validos.filter(a => a.state === "done").sort((a, b) => (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0))
    .slice(0, MAX_ORCA_HECHAS).map(a => tarea(a, "resuelto"));
  return [...trabajando, ...hechos];
}
function leerOrca() {
  const exe = rutaOrca();
  try { fs.accessSync(exe, fs.constants.X_OK); } catch { return Promise.resolve([]); }
  return new Promise(ok => {
    execFile(exe, ["agent", "list", "--json"], { timeout: ESPERA_ORCA, maxBuffer: 8_000_000, windowsHide: true }, (e, stdout) => {
      if (e) return ok([]);
      try { ok(tareasDeOrca(JSON.parse(String(stdout)))); } catch { ok([]); }
    });
  });
}

// ---- Ollama y las CLIs instaladas ----
async function leerOllama() {
  try {
    const r = await fetch(urlOllama(), { signal: AbortSignal.timeout(ESPERA_OLLAMA) });
    if (!r.ok) return null;
    const d = await r.json().catch(() => ({}));
    return { modelos: Array.isArray(d?.models) ? d.models.length : 0 };
  } catch { return null; }
}
// busca el ejecutable en el PATH y en las carpetas de siempre, sin abrir ningún proceso
function rutaEjecutable(nombre) {
  const casa = os.homedir();
  const carpetas = [...String(process.env.PATH || "").split(path.delimiter), path.join(casa, ".local/bin"), path.join(casa, ".npm-global/bin"), "/usr/local/bin"];
  if (nombre === "claude") carpetas.push(path.join(casa, ".claude/local"));
  for (const carpeta of carpetas.filter(Boolean)) {
    const ruta = path.resolve(carpeta, nombre);
    try { fs.accessSync(ruta, fs.constants.X_OK); if (fs.statSync(ruta).isFile()) return ruta; } catch {}
  }
  return null;
}

// lo que viene de fuera se pide como mucho una vez cada 2 s (el panel lo consulta seguido)
let cache = null;
async function fuentesExternas() {
  if (cache && Date.now() - cache.t < CACHE_MS) return cache.datos;
  const [orca, ollama] = await Promise.all([leerOrca(), leerOllama()]);
  cache = { t: Date.now(), datos: { orca, ollama } };
  return cache.datos;
}
export function olvidarCache() { cache = null; }

// ---- la vista que recibe la página ----
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export async function vistaOrquestacion() {
  const e = leerGuardado(), { orca, ollama } = await fuentesExternas();
  const manuales = e.manuales.map(({ id, titulo, agente, fase }) => ({ id, titulo, agente, fase, origen: "manual" }));
  // las fases movidas a mano valen también para las tareas de TAREFAS.md y del Orca (la fuente no se toca)
  const ajenas = [...orca, ...leerTareasMd()].map(t => (e.movidas[t.id] ? { ...t, fase: e.movidas[t.id] } : t));
  // las ejecuciones lanzadas desde el panel: su agente del Orca no se repite como tarea «orca-»
  const ejec = ejecucionesParaPanel(e);
  const tareas = [...manuales, ...ejec.tareas, ...ajenas.filter(t => !(t.origen === "orca" && ejec.sesiones.has(t.id.slice(5))))];
  const activas = id => tareas.filter(t => t.agente === id && (t.fase === "ejecutando" || t.fase === "delegando"));
  const enFila = id => tareas.filter(t => t.agente === id && t.fase === "fila").length;

  const codex = rutaEjecutable("codex");
  const cuotas = cuotasAgentes(codex);
  const claudeSesion = rutaEjecutable("claude") ? await claudeConSesion().catch(() => true) : false;
  const agentes = AGENTES.filter(id => id !== "code").map(id => {
    const ocupadas = activas(id), fila = enFila(id);
    let estado, detalle;
    if (id === "groq") {
      estado = leerClave() ? "espera" : "inactivo";
      detalle = estado === "espera" ? "Grátis · textos, revisão e testes" : "sem chave";
    } else if (id === "muse") {
      estado = "espera";
      detalle = "Muse";
    } else if (id === "ollama") {
      estado = ollama ? "espera" : "inactivo";
      detalle = ollama ? `${plural(ollama.modelos, "modelo local", "modelos locais")}` : "Ollama não responde em 127.0.0.1:11434";
    } else {
      const cli = id === "claude" ? "claude" : id;
      estado = (id === "codex" ? codex : rutaEjecutable(cli)) ? "espera" : "inactivo";
      detalle = estado === "espera" ? "pronto" : `CLI «${cli}» não encontrada`;
      if (id === "claude" && estado === "espera" && !claudeSesion) { estado = "inactivo"; detalle = "sem login (claude auth login)"; }
    }
    if (ocupadas.length && (estado !== "inactivo" || ejec.agentes.has(id) || ocupadas.some(t => t.origen === "orca" || t.origen === "ejecucion"))) {
      estado = "trabajando";
      detalle = ocupadas.length === 1 ? ocupadas[0].titulo : `${plural(ocupadas.length, "tarefa", "tarefas")} em execução`;
    }
    if (fila && estado !== "inactivo") detalle += ` · ${fila} na fila`;
    return { id, nombre: NOMBRES_AGENTES[id], estado, detalle: corto(detalle, 200), ...(bloqueoCuota(id) ? { cuotas: [bloqueoCuota(id)] } : cuotas[id]?.length ? { cuotas: cuotas[id] } : {}) };
  });
  // el Code, en el centro, coordina: trabaja si algún otro trabaja
  const quienes = agentes.filter(a => a.estado === "trabajando").map(a => a.nombre);
  const propias = activas("code"), filaCode = enFila("code");
  const code = { id: "code", nombre: NOMBRES_AGENTES.code, estado: quienes.length || propias.length ? "trabajando" : "espera",
    detalle: quienes.length ? `coordenando ${quienes.join(", ")}` : propias.length ? `${plural(propias.length, "tarefa", "tarefas")} em execução` : "orquestrador" };
  if (filaCode) code.detalle += ` · ${filaCode} na fila`;
  return { agentes: [code, ...agentes], tareas, posiciones: e.posiciones, registro: e.registro.slice(-MAX_REGISTRO), actualizado: Date.now() };
}

// ---- acciones (POST /pc/orquestacion) ----
const falla = (codigo, status = 400) => Object.assign(new Error(codigo), { status });
export async function accionOrquestacion(c) {
  // lo de fuera se pide antes de leer lo guardado: entre leer y guardar no hay ningún «await» (otra escritura no se pierde)
  const externas = c?.accion === "mover" ? await fuentesExternas() : null;
  const e = leerGuardado();
  switch (c?.accion) {
    case "crear": {
      const titulo = corto(sinMarkdown(texto(c.titulo, 1000)), MAX_TITULO);
      if (!titulo) throw falla("titulo");
      if (!AGENTES.includes(c.agente)) throw falla("agente");
      if (e.manuales.length >= MAX_MANUALES) throw falla("lleno", 409);
      const t = { id: "man-" + crypto.randomBytes(6).toString("hex"), titulo, agente: c.agente, fase: "fila", creada: Date.now() };
      e.manuales.push(t);
      anotarOrquestacion(e, `Tarefa criada para ${NOMBRES_AGENTES[c.agente]}: ${titulo}`);
      break;
    }
    case "mover": {
      if (!FASES.includes(c.fase)) throw falla("fase");
      const id = typeof c.id === "string" ? c.id : "";
      const manual = e.manuales.find(t => t.id === id);
      if (manual) { manual.fase = c.fase; anotarOrquestacion(e, `«${manual.titulo}» → ${c.fase}`); break; }
      // las de TAREFAS.md y del Orca: solo si existen ahora; se guarda la fase elegida
      const ajena = [...externas.orca, ...leerTareasMd()].find(t => t.id === id);
      if (!ajena) throw falla("no_existe", 404);
      delete e.movidas[id];
      if (ajena.fase !== c.fase) e.movidas[id] = c.fase;
      const ids = Object.keys(e.movidas);
      if (ids.length > MAX_MOVIDAS) for (const viejo of ids.slice(0, ids.length - MAX_MOVIDAS)) delete e.movidas[viejo];
      anotarOrquestacion(e, `«${ajena.titulo}» → ${c.fase}`);
      break;
    }
    case "borrar": {
      const i = e.manuales.findIndex(t => t.id === c.id);
      if (i < 0) throw falla(typeof c.id === "string" && /^(md|orca)-/.test(c.id) ? "no_manual" : "no_existe", typeof c.id === "string" && /^(md|orca)-/.test(c.id) ? 403 : 404);
      const [t] = e.manuales.splice(i, 1);
      anotarOrquestacion(e, `Tarefa apagada: ${t.titulo}`);
      break;
    }
    case "posiciones":
      if (!c.posiciones || typeof c.posiciones !== "object" || Array.isArray(c.posiciones)) throw falla("posiciones");
      e.posiciones = posicionesValidas(c.posiciones);   // sin entrada en el registro: se arrastra a menudo
      break;
    case "reponer":
      // vuelve al dibujo y a las fases de las fuentes; las tareas manuales se quedan
      e.posiciones = {}; e.movidas = {};
      anotarOrquestacion(e, "Painel reposto");
      break;
    default: throw falla("accion");
  }
  guardarOrquestacion(e);
  return vistaOrquestacion();
}

// Worktree del flujo más reciente de un proyecto si su trabajo todavía no se integró en la carpeta del proyecto.
// Solo carpetas de trabajo del orquestador (directo u Orca), resueltas sin enlaces simbólicos.
export function worktreeEnCurso(rutaProyecto, flujos = leerGuardado().flujos_ejec, basesPermitidas) {
  const real = p => { try { return fs.realpathSync(p); } catch { return null; } };
  const raiz = real(rutaProyecto);
  if (!raiz || !Array.isArray(flujos)) return null;
  const bases = (basesPermitidas || [path.join(os.homedir(), ".local", "share", "codestudio", "orq-worktrees"), path.join(os.homedir(), "orca", "workspaces")])
    .map(real).filter(Boolean);
  const ultimo = flujos.filter(f => f && typeof f.ruta === "string" && real(f.ruta) === raiz)
    .sort((a, b) => (b.inicio || 0) - (a.inicio || 0))[0];
  if (!ultimo || ultimo.integracion === "integrada" || typeof ultimo.worktree !== "string") return null;
  const wt = real(ultimo.worktree);
  if (!wt || !bases.some(b => wt.startsWith(b + path.sep))) return null;
  try { return fs.statSync(wt).isDirectory() ? wt : null; } catch { return null; }
}

// ---- rutas ----
export async function atenderOrquestacion({ req, ruta, url, responder, leerCuerpo, proyectos, vincular, confiable }) {
  if (ruta.startsWith("/pc/orquestacion/proyectos/"))
    return atenderProyectosLocales({ req, ruta, responder, leerCuerpo, proyectos, enCurso: r => worktreeEnCurso(r) });
  if (ruta.startsWith("/pc/orquestacion/")) return atenderEjecuciones({ req, ruta, url, responder, leerCuerpo, proyectos, vincular, confiable });
  if (ruta !== "/pc/orquestacion") return false;
  try {
    reanudar();   // sigue las ejecuciones que quedaron activas antes de reiniciar la puente
    if (req.method === "GET") responder(200, await vistaOrquestacion());
    else if (req.method === "POST") responder(200, await accionOrquestacion(await leerCuerpo(req)));
    else responder(405, { error: "metodo" });
  } catch (err) {
    responder(err.status || 500, { error: err.status ? err.message : "error" });
  }
  return true;
}
