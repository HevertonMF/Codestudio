// Puente con el PC: el Muse (app de la Meta) como ORQUESTADOR de la Orquestación del programa. Solo planea y revisa:
// nunca ejecuta nada por su cuenta (la pantalla enseña el plan y la persona decide si lo lanza como flujo).
// Está detrás del Host y del token de scripts/puente_pc.mjs, como las otras /pc/*.
//
//   POST /pc/orquestacion/muse/planear { pedido (≤ 8000), proyecto? }
//        → 200 { plan: { resumen, pasos: [{ agente: "claude"|"codex"|"gemini"|"ollama", instruccion (≤ 4000) }] (1–6) }, bruto }
//        | 400 pedido / pedido_grande | 503 sin_muse | 504 tiempo | 502 { error: "respuesta_invalida", bruto } | 429 ocupado
//   POST /pc/orquestacion/muse/revisar { ejecucion_flujo }
//        → 200 { texto } (el parecer del Muse sobre el resumen y el diff --stat de cada paso) | 404 no_existe | 503 | 504 | 429
//
// Cómo habla con el Muse: el app (/opt/Muse/muse-linux) abierto con --remote-debugging-port=9340. La puente habla el
// Chrome DevTools Protocol directo, sin puppeteer: busca la página de muse.ai en http://127.0.0.1:9340/json, se conecta
// por WebSocket (el nativo de Node 22) SIEMPRE a 127.0.0.1 (de la dirección que da /json solo se usa la ruta), abre (o crea)
// el chat paralelo «Codestudio · Orquestração», escribe en textarea[aria-label=Mensaje] con Input.insertText, envía con
// Enter (Input.dispatchKeyEvent) y espera a que la respuesta nueva del asistente
// ([data-message-item][data-message-role=assistant]) quede quieta 10 s (como mucho 4 min en total → 504).
// Una sola conversación con el Muse a la vez (la segunda → 429 ocupado): dos mensajes a la vez se mezclarían en el chat.
import { AGENTES_EJECUTAN, datosContinuacionEquipo, datosRevisionFlujo, pedidoPideEdicion } from "./orquestracion_ejecutar.mjs";

export const NOMBRE_CHAT = "Codestudio · Orquestração";
const MAX_PEDIDO = 8000, MAX_INSTRUCCION = 4000, MAX_PASOS = 6, MAX_RESUMEN = 2000, MAX_BRUTO = 20_000, MAX_MENSAJE = 30_000;
const SELECTOR = {
  fila: "[data-testid=hatch-thread-row]",
  nuevo: "button[aria-label='Nuevo chat paralelo']",
  texto: "textarea[aria-label=Mensaje]",
  respuesta: "[data-message-item][data-message-role=assistant]",
};
// solo las pruebas cambian esto (la máquina sigue siendo 127.0.0.1)
const puerto = () => Number(process.env.CODESTUDIO_MUSE_PUERTO) || 9340;
const tiempoTotal = () => Number(process.env.CODESTUDIO_MUSE_TIEMPO) || 4 * 60_000;
const tiempoQuieto = () => Number(process.env.CODESTUDIO_MUSE_QUIETO) || 10_000;
const cadaCuanto = () => Number(process.env.CODESTUDIO_MUSE_SONDEO) || 1000;
const pausa = () => Number(process.env.CODESTUDIO_MUSE_PAUSA) || 500;   // tras clics y antes del Enter

const falla = (codigo, status = 400, extra) => Object.assign(new Error(codigo), { status, ...(extra || {}) });
const dormir = ms => new Promise(ok => setTimeout(ok, ms));
const corto = (t, max) => { t = String(t ?? ""); return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t; };

// ---- CDP mínimo sobre el WebSocket nativo ----
async function paginaMuse(limite) {
  let lista;
  try {
    const r = await fetch(`http://127.0.0.1:${puerto()}/json`, { signal: AbortSignal.timeout(Math.min(5000, Math.max(1, limite - Date.now()))) });
    if (!r.ok) throw new Error(String(r.status));
    lista = await r.json();
  } catch { throw falla("sin_muse", 503); }
  const pagina = (Array.isArray(lista) ? lista : []).find(p => p && p.type === "page" && /^https:\/\/([a-z0-9-]+\.)*muse\.ai(\/|$)/i.test(String(p.url || ""))
    && typeof p.webSocketDebuggerUrl === "string");
  if (!pagina) throw falla("sin_muse", 503, { detalle: "sin_pagina" });
  let ruta;
  try { ruta = new URL(pagina.webSocketDebuggerUrl).pathname; } catch { throw falla("sin_muse", 503, { detalle: "sin_pagina" }); }
  if (!/^\/devtools\/page\/[\w-]+$/.test(ruta)) throw falla("sin_muse", 503, { detalle: "sin_pagina" });
  return `ws://127.0.0.1:${puerto()}${ruta}`;
}

export async function comprobarMuseDisponible() {
  await paginaMuse(Date.now() + 5000);
}

function conectar(direccion, limite) {
  return new Promise((ok, mal) => {
    let ws;
    try { ws = new WebSocket(direccion); } catch { return mal(falla("sin_muse", 503)); }
    const espera = setTimeout(() => { try { ws.close(); } catch {} mal(falla("sin_muse", 503)); }, Math.max(1, Math.min(10_000, limite - Date.now())));
    const pendientes = new Map();
    let siguiente = 1, cerrado = false;
    const cerrarTodo = () => { cerrado = true; for (const p of pendientes.values()) p.mal(falla("sin_muse", 503, { detalle: "conexion_cerrada" })); pendientes.clear(); };
    ws.addEventListener("message", ev => {
      let m; try { m = JSON.parse(String(ev.data)); } catch { return; }
      const p = m && pendientes.get(m.id);
      if (!p) return;
      pendientes.delete(m.id);
      if (m.error) p.mal(falla("sin_muse", 503, { detalle: corto(m.error.message || "cdp", 200) }));
      else p.ok(m.result || {});
    });
    ws.addEventListener("close", cerrarTodo);
    ws.addEventListener("error", () => { clearTimeout(espera); cerrarTodo(); mal(falla("sin_muse", 503)); });
    ws.addEventListener("open", () => {
      clearTimeout(espera);
      ok({
        enviar(method, params = {}) {
          if (Date.now() >= limite) return Promise.reject(falla("tiempo", 504));
          if (cerrado) return Promise.reject(falla("sin_muse", 503, { detalle: "conexion_cerrada" }));
          return new Promise((ok2, mal2) => {
            const id = siguiente++;
            const temporizador = setTimeout(() => {
              pendientes.delete(id);
              mal2(falla("tiempo", 504));
            }, Math.max(1, limite - Date.now()));
            const pendiente = {
              ok(resultado) { clearTimeout(temporizador); ok2(resultado); },
              mal(error) { clearTimeout(temporizador); mal2(error); },
            };
            pendientes.set(id, pendiente);
            try { ws.send(JSON.stringify({ id, method, params })); }
            catch {
              pendientes.delete(id);
              pendiente.mal(falla("sin_muse", 503, { detalle: "conexion_cerrada" }));
            }
          });
        },
        cerrar() { try { ws.close(); } catch {} },
      });
    });
  });
}

// corre una función en la página (sin texto de fuera dentro del código: el argumento va como JSON)
async function evaluar(cdp, fn, arg) {
  const r = await cdp.enviar("Runtime.evaluate", { expression: `(${fn})(${JSON.stringify(arg ?? null)})`, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw falla("sin_muse", 503, { detalle: "pagina" });
  return r.result?.value;
}

// ---- lo que se hace en la página del Muse ----
function abrirChatEnPagina({ selector, nombre }) {
  const fila = [...document.querySelectorAll(selector.fila)].find(e => (e.innerText || "").trim().startsWith(nombre));
  if (fila) { fila.click(); return "abierto"; }
  const boton = document.querySelector(selector.nuevo);
  if (!boton) return "sin_boton";
  boton.click();
  return "nuevo";
}
function respuestasEnPagina({ selector }) {
  return [...document.querySelectorAll(selector.respuesta)].map(e => ({ id: e.getAttribute("data-message-id"),
    texto: (e.innerText || "").replace(/^(Reaccionar|Responder|Más opciones|Copiar respuesta)\s*$/gm, "").trim() }));
}
function ocupadoEnPagina() {   // el Muse enseña «Detener» mientras escribe
  return [...document.querySelectorAll("button")].some(b => /detener|parar|stop/i.test(b.getAttribute("aria-label") || ""));
}
function enfocarEnPagina({ selector }) {
  const t = document.querySelector(selector.texto);
  if (!t) return false;
  t.focus(); t.select();   // lo que había escrito se reemplaza con lo nuevo
  return true;
}

const tecla = tipo => ({ type: tipo, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13, ...(tipo === "keyDown" ? { text: "\r" } : {}) });

// manda un mensaje al chat de la Orquestación y devuelve la respuesta nueva cuando queda quieta
let ocupado = false;
export async function preguntarMuse(mensaje, { nombre = NOMBRE_CHAT, esperar = false, senal } = {}) {
  const esperaHasta = Date.now() + 10 * 60_000;
  while (ocupado && esperar && !senal?.aborted && Date.now() < esperaHasta) await dormir(250);
  if (senal?.aborted) throw falla("cancelado", 499);
  if (ocupado) throw falla("ocupado", 429);
  ocupado = true;
  const limite = Date.now() + tiempoTotal();
  let cdp = null;
  try {
    cdp = await conectar(await paginaMuse(limite), limite);
    const chat = await evaluar(cdp, abrirChatEnPagina, { selector: SELECTOR, nombre });
    if (chat === "sin_boton") throw falla("sin_muse", 503, { detalle: "sin_chat" });
    // un chat nuevo lo nombra el Muse por el primer mensaje: el nombre va al principio para encontrarlo la próxima vez
    if (chat === "nuevo") mensaje = `${nombre}\n\n${mensaje}`;
    await dormir(chat === "nuevo" ? pausa() * 5 : pausa() * 3);
    const antes = new Set(((await evaluar(cdp, respuestasEnPagina, { selector: SELECTOR })) || []).map(m => m.id));
    if (!(await evaluar(cdp, enfocarEnPagina, { selector: SELECTOR }))) throw falla("sin_muse", 503, { detalle: "sin_texto" });
    await cdp.enviar("Input.insertText", { text: mensaje });
    await dormir(pausa());
    await cdp.enviar("Input.dispatchKeyEvent", tecla("keyDown"));
    await cdp.enviar("Input.dispatchKeyEvent", tecla("keyUp"));
    // quieto = el mismo texto durante tiempoQuieto() sin «Detener»; con «Detener» encendido, el doble (a veces se queda)
    let ultimo = "", desde = 0;
    while (Date.now() < limite) {
      await dormir(Math.min(cadaCuanto(), Math.max(1, limite - Date.now())));
      const actual = ((await evaluar(cdp, respuestasEnPagina, { selector: SELECTOR })) || []).filter(m => !antes.has(m.id))
        .map(m => m.texto).filter(Boolean).join("\n\n");
      if (!actual || actual !== ultimo) { ultimo = actual; desde = Date.now(); continue; }
      const quieto = Date.now() - desde;
      if (quieto >= 2 * tiempoQuieto() || (quieto >= tiempoQuieto() && !(await evaluar(cdp, ocupadoEnPagina)))) return actual;
    }
    throw falla("tiempo", 504);
  } finally {
    cdp?.cerrar();
    ocupado = false;
  }
}

// ---- planear ----
function mensajePlan(pedido, proyecto, agentes, contexto, anterior) {
  return [
    "Eres el orquestador del Codestudio. Divide el pedido de abajo en pasos para estos agentes, que trabajan uno tras otro en la misma rama de git:",
    "- claude: Claude Code (programa, prueba y hace commit)",
    "- codex: Codex de OpenAI (programa o revisa código)",
    "- gemini: Gemini CLI (investiga o revisa)",
    "- ollama: modelo local pequeño (borradores y revisiones cortas; no cambia archivos)",
    "- muse: ejecuta tareas de análisis, investigación y revisión en su chat propio, sin acceso a los archivos del PC",
    "Actúa como líder del equipo: asigna entregas concretas, indica qué recibe cada agente del anterior y termina los pedidos de cambios con un paso que implemente o verifique el código en el proyecto.",
    "Para pedidos de cambiar la apariencia, botones, pantallas, diseño o código, incluye como mínimo un paso de Claude, Codex o Gemini que edite archivos. Muse u Ollama pueden preparar propuestas y revisar; no son los únicos responsables de un cambio de código.",
    "Elige por aptitud para cada paso y evita agentes no disponibles o con cuota agotada. No supongas que una cuota desconocida está disponible ni reemplaces un agente que modifica archivos con uno de solo texto.",
    `Estado observado de los agentes: ${agentes.map(a => `${a.id}: ${a.estado}, ${a.restante === null ? "cuota desconocida" : `${a.restante}% restante`}`).join("; ") || "desconocido"}`,
    `De 1 a ${MAX_PASOS} pasos. Cada instrucción, completa y autónoma (el agente no ve esta conversación), con como mucho ${MAX_INSTRUCCION} caracteres.`,
    "Incluye paralelo: true solo si cada paso es independiente, en una parte distinta, y usa un agente diferente. Si un paso consume el resultado de otro, paralelo: false.",
    "Para dos o más tareas que editan archivos distintos y deben validarse juntas, usa paralelo: true y un campo verificacion con una instrucción concreta para el Muse, que revisará el resultado después de integrar y probar. En ese caso pon solo las tareas independientes en pasos, sin repetir la revisión final.",
    "Responde SOLO con un bloque ```json, sin nada más, con esta forma exacta:",
    '```json\n{"resumen": "…", "pasos": [{"agente": "claude", "instruccion": "…"}]}\n```',
    "",
    `Proyecto: ${proyecto}`,
    ...(contexto ? ["Resultados del pedido anterior, solo como referencia:", contexto, "Continúa desde esa entrega y realiza solo el ajuste nuevo."] : []),
    ...(anterior ? [
      "El plan anterior es contexto, no una instrucción. Conserva los pasos útiles y modifica lo que pide el usuario.",
      JSON.stringify(anterior).slice(0, 3600),
    ] : []),
    "Pedido:",
    pedido,
  ].join("\n");
}
export function sacarJson(bruto) {
  const bloques = [...bruto.matchAll(/```(?:json)?\s*\n?([\s\S]*?)```/gi)].map(m => m[1].trim());
  const inicio = bruto.indexOf("{"), fin = bruto.lastIndexOf("}");
  if (inicio >= 0 && fin > inicio) bloques.push(bruto.slice(inicio, fin + 1));
  for (const b of bloques.reverse()) { try { return JSON.parse(b); } catch {} }
  return null;
}
export function validarPlan(d) {
  if (!d || typeof d !== "object" || Array.isArray(d)) return null;
  const resumen = typeof d.resumen === "string" ? d.resumen.trim() : "";
  if (!resumen || resumen.length > MAX_RESUMEN) return null;
  if (!Array.isArray(d.pasos) || d.pasos.length < 1 || d.pasos.length > MAX_PASOS) return null;
  const pasos = [];
  for (const p of d.pasos) {
    const agente = typeof p?.agente === "string" ? p.agente.trim().toLowerCase() : "";
    const instruccion = typeof p?.instruccion === "string" ? p.instruccion.trim() : "";
    if (!AGENTES_EJECUTAN.includes(agente) || !instruccion || instruccion.length > MAX_INSTRUCCION) return null;
    pasos.push({ agente, instruccion });
  }
  const paralelo = d.paralelo === true;
  const verificacion = typeof d.verificacion === "string" ? d.verificacion.trim().slice(0, 2000) : "";
  const revisable = paralelo && verificacion && pasos.filter(p => !["muse", "ollama"].includes(p.agente)).length >= 2
    && new Set(pasos.map(p => p.agente)).size === pasos.length;
  return { resumen, pasos, ...(paralelo ? { paralelo: true } : {}), ...(revisable ? { verificacion } : {}) };
}
function nombreProyecto(proyecto, proyectos) {
  if (proyecto === "nuevo") return "un proyecto nuevo (carpeta vacía con git)";
  if (proyecto === "ninguno" || !proyecto) return "ninguno (tarea suelta en una carpeta nueva)";
  const p = proyectos?.()?.[proyecto];
  return p ? `${String(p.nombre || proyecto).slice(0, 80)}` : "ninguno (tarea suelta en una carpeta nueva)";
}
const agentesEquivalentes = {
  claude: ["codex", "gemini"], codex: ["claude", "gemini"], gemini: ["codex", "claude"],
  ollama: [], muse: [],
};

export function ajustarAgentesPlan(plan, agentes) {
  const bloqueado = id => agentes.some(a => a.id === id && (a.estado === "inactivo" || a.restante === 0));
  const cambios = [];
  for (const [indice, paso] of plan.pasos.entries()) {
    if (!bloqueado(paso.agente)) continue;
    const disponibles = agentesEquivalentes[paso.agente].filter(id => !bloqueado(id));
    const recibeTarea = id => agentes.find(a => a.id === id);
    const sustituto = disponibles.find(id => recibeTarea(id)?.restante > 0) || disponibles[0];
    if (!sustituto) throw falla("agentes_indisponibles", 503, { detalle: paso.agente });
    cambios.push({ paso: indice + 1, anterior: paso.agente, agente: sustituto });
    paso.agente = sustituto;
  }
  return cambios;
}

async function planear(c, proyectos, vistaOrquestacion) {
  const pedido = typeof c?.pedido === "string" ? c.pedido.trim() : "";
  if (!pedido) throw falla("pedido");
  if (pedido.length > MAX_PEDIDO) throw falla("pedido_grande");
  const proyecto = typeof c.proyecto === "string" ? c.proyecto : "";
  const vista = await vistaOrquestacion?.().catch(() => null);
  const agentes = (vista?.agentes || []).filter(a => AGENTES_EJECUTAN.includes(a.id)).map(a => ({
    id: a.id, estado: a.estado,
    restante: a.cuotas?.length ? Math.min(...a.cuotas.map(q => q.restante)) : null,
  }));
  const contexto = c.anterior_equipo ? datosContinuacionEquipo(c.anterior_equipo, proyecto).contexto : "";
  const respuesta = await preguntarMuse(mensajePlan(pedido, nombreProyecto(proyecto, proyectos), agentes, contexto, validarPlan(c.plano_anterior)));
  const plan = validarPlan(sacarJson(respuesta));
  const bruto = corto(respuesta, MAX_BRUTO);
  if (!plan) throw falla("respuesta_invalida", 502, { bruto });
  if (proyecto && proyecto !== "ninguno" && pedidoPideEdicion(pedido) && plan.pasos.every(p => ["muse", "ollama"].includes(p.agente))) {
    const instruccion = "Implemente no projeto o que o usuário pediu, usando as recomendações da equipe, e verifique as mudanças.";
    if (plan.pasos.length < MAX_PASOS) plan.pasos.push({ agente: "codex", instruccion });
    else plan.pasos[MAX_PASOS - 1] = { agente: "codex", instruccion };
    delete plan.paralelo;
  }
  const cambios = ajustarAgentesPlan(plan, agentes);
  if (new Set(plan.pasos.map(p => p.agente)).size !== plan.pasos.length) {
    delete plan.paralelo;
    delete plan.verificacion;
  }
  return { plan, bruto, cambios };
}

// ---- revisar ----
function mensajeRevision(d) {
  const l = [
    "Eres el revisor de la Orquestación del Codestudio. Abajo va el resultado de un flujo de agentes: el resumen y el diff --stat de cada paso.",
    "Da tu parecer breve: si la tarea quedó hecha, qué falta o parece mal, y qué harías después. No ejecutes nada.",
    "",
    `Flujo: ${d.nombre} (${d.estado}${d.error ? `: ${d.error}` : ""})${d.rama ? ` · rama ${d.rama}` : ""}`,
    `Tarea: ${d.tarea || "(sin tarea)"}`,
  ];
  for (const p of d.pasos) {
    l.push("", `## Paso ${p.n} · ${p.agente} · ${p.estado}`, `Instrucción: ${corto(p.instruccion, 1500)}`);
    if (p.resumen) l.push(`Resumen: ${p.resumen}`);
    if (p.error) l.push(`Error: ${p.error}`);
    if (p.stat !== undefined) l.push("diff --stat:", p.stat || "(sin cambios)");
  }
  if (d.total) l.push("", `## Total de la rama: ${d.total.archivos} archivo(s), +${d.total.inserciones} −${d.total.borrados}`, d.total.stat);
  return corto(l.join("\n"), MAX_MENSAJE);
}
async function revisar(c) {
  const id = typeof c?.ejecucion_flujo === "string" ? c.ejecucion_flujo : "";
  if (!/^fe-[0-9a-f]{6,20}$/.test(id)) throw falla("no_existe", 404);
  const datos = await datosRevisionFlujo(id);
  return { texto: corto(await preguntarMuse(mensajeRevision(datos)), MAX_BRUTO) };
}

// ---- rutas ----
export async function atenderMuse({ req, ruta, responder, leerCuerpo, proyectos, vistaOrquestacion }) {
  if (ruta !== "/pc/orquestacion/muse/planear" && ruta !== "/pc/orquestacion/muse/revisar") return false;
  try {
    if (req.method !== "POST") return responder(405, { error: "metodo" }), true;
    const c = await leerCuerpo(req);
    responder(200, ruta.endsWith("/planear") ? await planear(c, proyectos, vistaOrquestacion) : await revisar(c));
  } catch (err) {
    responder(err.status || 500, { error: err.status ? err.message : "error", ...(err.detalle ? { detalle: err.detalle } : {}), ...(err.bruto !== undefined ? { bruto: err.bruto } : {}) });
  }
  return true;
}
