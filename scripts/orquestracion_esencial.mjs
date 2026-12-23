// Orquestación esencial: decisiones puras y comprobables que se añaden por encima del ejecutor existente.
// No lanza agentes ni toca archivos: el ejecutor sigue siendo quien actúa, y solo cuando estas reglas lo permiten.

export const CAPACIDADES_AGENTE = Object.freeze({
  claude: ["puente", "programa", "editar", "verificar"],
  codex: ["pantallas", "editar", "verificar"],
  gemini: ["segunda_opinion", "verificar"],
  groq: ["texto", "revisar", "testes", "resumir", "verificar", "planear"],
  ollama: ["local", "privado", "verificar"],
  muse: ["orquestar", "verificar"],
});
const ORDEN_POR_TRABAJO = {
  texto: ["groq"], revisar: ["groq"], testes: ["groq"], resumir: ["groq"], planear: ["groq"],
  puente: ["claude", "codex", "gemini"],
  programa: ["claude", "codex", "gemini"],
  pantallas: ["codex", "claude", "gemini"],
  segunda_opinion: ["gemini", "muse", "ollama"],
  local: ["ollama"],
  privado: ["ollama"],
  orquestar: ["muse"],
  editar: ["claude", "codex", "gemini"],
  verificar: ["muse", "gemini", "claude", "codex", "ollama"],
};
const numero = v => Number.isFinite(v) ? v : null;
const texto = (v, max = 500) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";

// La cuota conocida manda: 0 nunca trabaja; menos del 15 % solo edita o verifica;
// desconocida no cuenta como libre para despachos automáticos.
export function estadoCuota(agente, cuotas = {}, bloqueado = false) {
  if (bloqueado) return { agente, estado: "agotada", restante: 0, puede: [] };
  if (agente === "groq") return { agente, estado: "gratis", restante: null, puede: [...CAPACIDADES_AGENTE.groq] };
  if (agente === "ollama") return { agente, estado: "local", restante: null, puede: [...CAPACIDADES_AGENTE.ollama] };
  const ventanas = Array.isArray(cuotas?.[agente]) ? cuotas[agente] : [];
  const restantes = ventanas.map(v => numero(v?.restante)).filter(v => v !== null);
  if (!restantes.length) return { agente, estado: "desconocida", restante: null, puede: [] };
  const restante = Math.min(...restantes);
  if (restante <= 0) return { agente, estado: "agotada", restante: 0, puede: [] };
  if (restante < 15) return { agente, estado: "reserva", restante, puede: ["editar", "verificar"] };
  return { agente, estado: "disponible", restante, puede: [...(CAPACIDADES_AGENTE[agente] || [])] };
}

export function elegirAgente({ trabajo = "editar", cuotas = {}, bloqueados = {}, candidatos, excluir = [] } = {}) {
  const orden = (Array.isArray(candidatos) && candidatos.length ? candidatos : ORDEN_POR_TRABAJO[trabajo] || [])
    .filter(a => CAPACIDADES_AGENTE[a] && !excluir.includes(a));
  const evaluados = orden.map(agente => estadoCuota(agente, cuotas, Boolean(bloqueados?.[agente])));
  const apto = e => e.puede.includes(trabajo) || (["puente", "programa", "pantallas"].includes(trabajo) && e.puede.includes("editar"));
  const elegido = evaluados.find(apto);
  return elegido
    ? { agente: elegido.agente, estado: elegido.estado, restante: elegido.restante, motivo: "capacidad_y_cuota", evaluados }
    : { agente: null, estado: "sin_agente", restante: null, motivo: "ninguno_con_capacidad_y_cuota_conocida", evaluados };
}

export function esConsultaRegistro(pedido) {
  const frase = texto(pedido, 1000).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  return /\b(?:o que|que|lo que|que)\b.*\b(?:disse|dise|dijo|respondeu|respondio|entregou|entrego)\b/.test(frase)
    || /\b(?:registro|historico|historial)\b/.test(frase);
}

export function responderDesdeRegistro(pedido, ejecuciones = []) {
  if (!esConsultaRegistro(pedido)) return null;
  const frase = texto(pedido, 1000).toLowerCase();
  const agente = Object.keys(CAPACIDADES_AGENTE).find(a => frase.includes(a));
  const lista = (Array.isArray(ejecuciones) ? ejecuciones : [])
    .filter(e => !agente || e?.agente === agente)
    .filter(e => texto(e?.resumen || e?.texto || e?.error, 600))
    .sort((a, b) => (b?.fin || b?.inicio || 0) - (a?.fin || a?.inicio || 0));
  const ultima = lista[0];
  return ultima
    ? { desde_registro: true, agente: ultima.agente, estado: ultima.estado || null,
        respuesta: texto(ultima.resumen || ultima.texto || ultima.error, 600), ejecucion: ultima.id || null }
    : { desde_registro: true, agente: agente || null, estado: null, respuesta: "", ejecucion: null };
}

export function crearPlan({ tarea = "", pasos = [], cuotas = {}, bloqueados = {}, presupuesto } = {}) {
  const lista = (Array.isArray(pasos) ? pasos : []).slice(0, 12).map((p, i) => {
    const agente = CAPACIDADES_AGENTE[p?.agente] ? p.agente : null;
    const cuota = agente ? estadoCuota(agente, cuotas, Boolean(bloqueados?.[agente])) : null;
    return {
      numero: i + 1, agente, trabajo: texto(p?.trabajo, 40) || null,
      instruccion: texto(p?.instruccion, 1000),
      archivos_previstos: (Array.isArray(p?.archivos_previstos) ? p.archivos_previstos : [])
        .filter(a => typeof a === "string" && a && !a.includes("..")).slice(0, 50),
      cuota: cuota && { estado: cuota.estado, restante: cuota.restante },
    };
  });
  return {
    tarea: texto(tarea, 1000), pasos: lista,
    agentes: [...new Set(lista.map(p => p.agente).filter(Boolean))],
    presupuesto: normalizarPresupuesto(presupuesto),
    requiere_confirmacion: true,
  };
}

export function puedeArrancar(plan, { confirmar_plan = false, plan_confirmado = false } = {}) {
  if (!confirmar_plan) return { puede: true, requiere_confirmacion: false, plan };
  return plan_confirmado === true
    ? { puede: true, requiere_confirmacion: false, plan }
    : { puede: false, requiere_confirmacion: true, plan, motivo: "esperando_confirmacion_del_plan" };
}

export function normalizarPresupuesto(p = {}) {
  const limite = (v, min, max, defecto) => Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : defecto;
  return {
    tiempo_ms: limite(p?.tiempo_ms, 60_000, 12 * 3600_000, 2 * 3600_000),
    max_intentos: limite(p?.max_intentos, 1, 20, 6),
    max_agentes: limite(p?.max_agentes, 1, 6, 4),
  };
}

export function evaluarPresupuesto({ inicio, ahora = Date.now(), intentos = 0, agentes = [] } = {}, presupuesto) {
  const limite = normalizarPresupuesto(presupuesto);
  const usados = [...new Set((Array.isArray(agentes) ? agentes : []).filter(Boolean))];
  const motivos = [];
  if (Number.isFinite(inicio) && ahora - inicio > limite.tiempo_ms) motivos.push("tiempo");
  if (intentos > limite.max_intentos) motivos.push("intentos");
  if (usados.length > limite.max_agentes) motivos.push("agentes");
  return {
    dentro: motivos.length === 0, motivos, presupuesto: limite,
    usado: { tiempo_ms: Number.isFinite(inicio) ? Math.max(0, ahora - inicio) : null, intentos, agentes: usados },
    decision_necesaria: motivos.length > 0,
  };
}

// Vigía: informa y ofrece salidas; nunca mata ni releva por su cuenta.
export function vigiaEjecucion(ej, { ahora = Date.now(), umbral_ms = 10 * 60_000 } = {}) {
  if (!ej || !["iniciando", "trabajando"].includes(ej.estado)) {
    return { estado: ej?.estado || "desconocida", sin_respuesta_ms: null, acciones: [] };
  }
  const ultima = numero(ej.ultima_senal) ?? numero(ej.inicio) ?? ahora;
  const sinRespuesta = Math.max(0, ahora - ultima);
  const tardia = sinRespuesta >= umbral_ms;
  return {
    estado: tardia ? "sin_respuesta" : "trabajando", sin_respuesta_ms: sinRespuesta,
    ultima_senal: ultima, acciones: tardia ? ["esperar", "retomar", "relevar", "cancelar"] : ["esperar", "cancelar"],
  };
}

export function checkpointFlujo(flujo, ejecuciones = [], git = {}) {
  const porId = new Map((Array.isArray(ejecuciones) ? ejecuciones : []).map(e => [e?.id, e]));
  const pasos = Array.isArray(flujo?.definicion) ? flujo.definicion : [];
  let completados = 0;
  while (completados < pasos.length && porId.get(flujo?.pasos?.[completados])?.estado === "terminado") completados++;
  return {
    paso_completado: completados, siguiente_paso: completados < pasos.length ? completados : null,
    sha: typeof git.sha === "string" ? git.sha : null,
    archivos_sin_confirmar: (Array.isArray(git.archivos) ? git.archivos : []).filter(a => typeof a === "string").slice(0, 100),
    repetir_completados: false,
  };
}

export function decisionReanudacion(checkpoint, git = {}) {
  const sucio = Array.isArray(git.archivos) && git.archivos.length > 0;
  return {
    puede: checkpoint?.siguiente_paso !== null && checkpoint?.siguiente_paso !== undefined,
    desde_paso: checkpoint?.siguiente_paso ?? null, repetir_completados: false,
    conferir_git: true, trabajo_sin_confirmar: sucio,
    motivo: sucio ? "hay_cambios_sin_confirmar_para_conferir_antes_de_seguir" : "seguir_desde_el_checkpoint",
  };
}

export function evaluarPortones({
  pruebas = "no_ejecutadas", secretos = [], archivos = [], literales = null,
  pintar_dos_veces = null, suite_verde = null,
} = {}) {
  const tocaPantalla = archivos.some(a => /(?:^|\/)web\/index\.html$|\.(?:html|css)$/.test(String(a)));
  const portones = [
    { nombre: "pruebas", estado: pruebas === "aprobadas" ? "aprobado" : pruebas === "no_ejecutadas" ? "pendiente" : "fallo" },
    { nombre: "secretos", estado: Array.isArray(secretos) && secretos.length ? "fallo" : "aprobado",
      detalle: Array.isArray(secretos) ? secretos.slice(0, 20) : [] },
  ];
  if (archivos.includes("web/index.html")) {
    const ok = literales && literales.comentario <= 4 && literales.script <= 11 && literales.cierre_script === 0;
    portones.push({ nombre: "literales_script", estado: literales ? (ok ? "aprobado" : "fallo") : "pendiente", detalle: literales });
  }
  if (tocaPantalla) {
    portones.push({ nombre: "pintar_dos_veces", estado: pintar_dos_veces === true ? "aprobado" : pintar_dos_veces === false ? "fallo" : "pendiente" });
  }
  if (suite_verde !== null) portones.push({ nombre: "suite", estado: suite_verde ? "aprobado" : "fallo" });
  return { portones, verde: portones.every(p => p.estado === "aprobado") };
}

export function puedePublicar(portones, { autorizacion_explicita = false } = {}) {
  if (portones?.verde) return { puede: true, motivo: "verificacion_verde" };
  return autorizacion_explicita === true
    ? { puede: true, motivo: "autorizacion_explicita_con_verificacion_no_verde" }
    : { puede: false, motivo: "verificacion_no_verde_sin_autorizacion" };
}

export function decisionCorreccion({ verificacion, confirmada = false, agente = null, instruccion = "" } = {}) {
  const necesita = ["fallaron", "tiempo", "modificadas"].includes(verificacion?.pruebas) || Boolean(verificacion?.conflicto);
  if (!necesita) return { accion: "ninguna", requiere_confirmacion: false };
  if (!confirmada) {
    return { accion: "esperar_confirmacion", requiere_confirmacion: true,
      propuesta: { agente, instruccion: texto(instruccion, 1600) } };
  }
  return { accion: "corregir", requiere_confirmacion: false, agente, instruccion: texto(instruccion, 1600) };
}

export function informeFinal({ tarea = "", pasos = [], archivos = [], portones = null, pendientes = [], rama = null, base_sha = null } = {}) {
  return {
    tarea: texto(tarea, 1000),
    pasos: (Array.isArray(pasos) ? pasos : []).map((p, i) => ({
      numero: i + 1, agente: p?.agente || null, estado: p?.estado || "pendiente",
      resumen: texto(p?.resumen || p?.entrega || p?.error, 600),
    })),
    archivos: [...new Set((Array.isArray(archivos) ? archivos : []).filter(a => typeof a === "string"))].slice(0, 100),
    verificacion: portones,
    pendientes: (Array.isArray(pendientes) ? pendientes : []).map(p => texto(p, 500)).filter(Boolean),
    deshacer: rama
      ? `No integrar la rama ${rama}; para descartarla, borrar esa rama y su worktree. Base: ${base_sha || "sin registrar"}.`
      : "No integrar los cambios; descartar la rama/worktree de la tarea si existe.",
  };
}
