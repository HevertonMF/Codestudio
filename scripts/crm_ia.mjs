// CRM leva 2 — asistente con IA, SOLO local (Ollama en este PC) y solo con el consentimiento del cliente.
//
// · Destino fijo: http://127.0.0.1:11434 (host y puerto escritos aquí; no hay configuración ni variable que los cambie,
//   y no se siguen redirecciones). Nada sale del PC.
// · Solo modelos LOCALES: Ollama puede tener modelos «cloud» que reenvía a la nube (nombre «…-cloud»/«…:cloud», o campos
//   remote_host/remote_model en /api/tags o /api/show). Esos se descartan siempre, y antes de usar un modelo se confirma con
//   /api/show que no es remoto. Sin modelo local: estado {disponible:false, motivo:"sin_modelo_local"} y pedir -> 503.
// · Consentimiento: el cliente tiene que tener «consentimientoIa» (clientes:guardar); si no, 403 «sin_consentimiento»
//   y no se hace ninguna petición.
// · Seudonimización: el nombre y los apellidos (completos y cada palabra, también las de 1–2 letras, menos partículas como «de»), el documento, el teléfono, el e-mail, la dirección
//   y el expediente se sustituyen por [CLIENTE], [DOC], [TELEFONO], [EMAIL], [DIRECCION] y [EXPEDIENTE] en TODO el texto que
//   se envía (también en las notas, nombres de documentos y en la indicación que escribe la persona), sin distinguir
//   mayúsculas ni acentos y con separadores variables en números. La fecha de nacimiento y las observaciones no van en el
//   contexto, y si la fecha aparece escrita en las notas o en la indicación se cambia por [NACIMIENTO] en los formatos comunes
//   (1990-03-07, 1990/3/7, 07/03/1990, 07-03-1990, 07.03.1990, 7/3/90, «7 de marzo de 1990», «7 de março de 1990», «7 mar 1990»).
//   Límite: un dato de otra persona escrito en las notas (otro nombre, otro teléfono, otra fecha) no se reconoce.
// · La respuesta llega con los marcadores y la puente los cambia por los datos reales solo en la respuesta a la pantalla.
// · Límites: 1,5 s para ver si Ollama está; 120 s por respuesta; 256 KB de respuesta como mucho; 24 000 caracteres de contexto.
// · Nunca se registra el contenido (ni en consola ni en el historial): el historial anota «Asistente de IA usado» y, cifrado en
//   «detalle», «IA: <tarea>» (la tarea, p. ej. «requerimiento», diría algo del caso).
import http from "node:http";

const HOST = "127.0.0.1";
let puerto = 11434;   // solo las pruebas lo cambian (con un servidor falso), nunca la configuración
const TAREAS = ["resumen", "faltantes", "correo", "requerimiento"], IDIOMAS = ["pt", "es"];
const MAX_RESPUESTA = 256 * 1024, MAX_CONTEXTO = 24_000, MAX_TEXTO = 20_000;
const TIEMPO_ESTADO = 1500, TIEMPO_RESPUESTA = 120_000;
// modelos preferidos para redactar (si están instalados); si no, el primero que no sea de solo autocompletar
const PREFERIDOS = ["qwen2.5:7b", "qwen2.5:14b", "llama3.1:8b", "mistral", "gemma2", "qwen2.5-coder:7b", "qwen2.5"];

export function pedirOllama(ruta, cuerpo, tiempo, fallo, max = MAX_RESPUESTA) {
  return new Promise((ok, mal) => {
    const datos = cuerpo ? Buffer.from(JSON.stringify(cuerpo)) : null;
    let terminado = false;
    const fin = (f, v) => { if (!terminado) { terminado = true; clearTimeout(reloj); f(v); } };
    const req = http.request({ host: HOST, port: puerto, path: ruta, method: datos ? "POST" : "GET", agent: false,
      headers: datos ? { "content-type": "application/json", "content-length": datos.length } : {} }, res => {
      let total = 0; const trozos = [];
      res.on("data", t => {
        total += t.length;
        if (total > max) { req.destroy(); fin(mal, fallo("ia_respuesta_grande", 502)); } else trozos.push(t);
      });
      res.on("end", () => {
        if (res.statusCode !== 200) return fin(mal, fallo("ia_error", 502));   // también 3xx: no se siguen redirecciones
        try { fin(ok, JSON.parse(Buffer.concat(trozos).toString("utf8"))); } catch { fin(mal, fallo("ia_error", 502)); }
      });
      res.on("error", () => fin(mal, fallo("ia_error", 502)));
    });
    const reloj = setTimeout(() => { req.destroy(); fin(mal, fallo("ia_tiempo", 504)); }, tiempo);
    req.on("error", () => fin(mal, fallo("ia_no_disponible", 503)));
    req.end(datos ?? undefined);
  });
}
// un modelo es remoto si el nombre acaba en -cloud/:cloud o si lleva cualquier campo remote_* (en la raíz o en «details»)
const CAMPO_REMOTO = /^remote_/i;
function tieneRemoto(o) {
  if (!o || typeof o !== "object") return false;
  return [o, o.details].some(x => x && typeof x === "object" && Object.keys(x).some(k => CAMPO_REMOTO.test(k) && x[k] != null && x[k] !== ""));
}
export const esModeloRemoto = m => /[-:]cloud$/i.test(String(m?.name ?? m?.model ?? "")) || /[-:]cloud$/i.test(String(m?.model ?? "")) || tieneRemoto(m);
// candidatos en orden de preferencia: solo locales; los «-base» (solo autocompletar) y los de embeddings no sirven para redactar
function candidatos(tags) {
  const nombres = (Array.isArray(tags?.models) ? tags.models : []).filter(m => m && typeof m === "object" && !esModeloRemoto(m))
    .map(m => String(m.name ?? "")).filter(x => x && !/-base\b|embed/.test(x));
  const orden = [];
  for (const p of PREFERIDOS) for (const x of nombres) if (x.startsWith(p) && !orden.includes(x)) orden.push(x);
  return [...orden, ...nombres.filter(x => !orden.includes(x))];
}

// ---- seudonimización ----
const VARIANTES = { a: "aáàâãäå", e: "eéèêë", i: "iíìîï", o: "oóòôõö", u: "uúùûü", n: "nñ", c: "cç" };
const escaparRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sinAcentos = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
// patrón de un texto que ignora mayúsculas y acentos y acepta cualquier espacio entre palabras
function patronTexto(valor) {
  return [...sinAcentos(valor).trim()].map(ch => {
    if (/\s/.test(ch)) return "\\s+";
    const v = VARIANTES[ch.toLowerCase()];
    return v ? `[${v}${v.toUpperCase()}]` : escaparRe(ch);
  }).join("").replace(/(\\s\+)+/g, "\\s+");
}
// números (documento, teléfono): las cifras/letras en orden, con espacios, puntos o guiones opcionales entre ellas
const patronNumero = valor => [...valor.replace(/[\s.()-]/g, "")].map(escaparRe).join("[\\s.()-]*");
const borde = p => `(?<![\\p{L}\\p{N}])(?:${p})(?![\\p{L}\\p{N}])`;
// fecha de nacimiento (AAAA-MM-DD) en los formatos habituales en España y Brasil, con o sin ceros y con - / . como separador
const MESES = [["enero", "janeiro"], ["febrero", "fevereiro"], ["marzo", "março"], ["abril"], ["mayo", "maio"], ["junio", "junho"],
  ["julio", "julho"], ["agosto"], ["septiembre", "setiembre", "setembro"], ["octubre", "outubro"], ["noviembre", "novembro"], ["diciembre", "dezembro"]];
function patronNacimiento(iso) {
  const [a, m, d] = iso.split("-"), sep = "\\s*[-/.]\\s*";
  const D = `0?${Number(d)}`, M = `0?${Number(m)}`;
  const nombres = [...new Set(MESES[Number(m) - 1].flatMap(x => [x, x.slice(0, 3)]))].map(patronTexto).join("|");
  return [
    `${a}${sep}${M}${sep}${D}`,                                                          // 1990-03-07
    `${D}${sep}${M}${sep}(?:${a}|${a.slice(2)})`,                                       // 07/03/1990, 07-03-1990, 07.03.1990, 7/3/90
    `${D}[º°]?\\s*(?:de\\s+)?(?:${nombres})\\.?\\s*(?:,\\s*)?(?:(?:de|del)\\s+)?${a}`,   // 7 de marzo de 1990, 7 de março de 1990
  ].join("|");
}

const PARTICULAS = new Set(["de", "del", "la", "las", "los", "lo", "da", "das", "do", "dos", "di", "du", "y", "e", "i", "van", "von", "der", "den", "le", "el"]);

export function crearSeudonimos(cliente, proceso) {
  const reglas = [];   // [{re, marcador}]
  const agregar = (valor, marcador, patron = patronTexto, minimo = 2) => {
    valor = String(valor ?? "").trim();
    if (valor.length < minimo) return;
    reglas.push({ largo: valor.length, re: new RegExp(borde(patron(valor)), "giu"), marcador });
  };
  const nombreCompleto = `${cliente.nombre ?? ""} ${cliente.apellidos ?? ""}`.trim();
  agregar(nombreCompleto, "[CLIENTE]");
  // cada palabra del nombre, también las cortas («Li», «Wu», la inicial «J»), siempre como palabra entera (borde): «Li» no toca
  // «Lima» ni «limón». Las partículas de los apellidos (de, la, y…) no identifican a nadie y romperían el texto: se quedan.
  const palabras = nombreCompleto.split(/\s+/).flatMap(x => [x, ...x.split(/['’-]+/)]);   // «Cruz-Wu», «Cruz» y «Wu»
  for (const palabra of new Set(palabras)) if (!PARTICULAS.has(sinAcentos(palabra).toLowerCase())) agregar(palabra, "[CLIENTE]", patronTexto, 1);
  agregar(cliente.documento?.numero, "[DOC]", patronNumero);
  agregar(cliente.telefono, "[TELEFONO]", patronNumero);
  const tel = String(cliente.telefono ?? "").replace(/\D/g, "");
  if (tel.length > 9) agregar(tel.slice(-9), "[TELEFONO]", patronNumero);   // también sin el prefijo del país
  agregar(cliente.email, "[EMAIL]");
  agregar(cliente.direccion, "[DIRECCION]");
  agregar(proceso?.expediente, "[EXPEDIENTE]", v => `${patronTexto(v)}|${patronNumero(v)}`);
  const nacimiento = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(cliente.nacimiento ?? "") ? cliente.nacimiento : "";
  if (nacimiento) agregar(nacimiento, "[NACIMIENTO]", patronNacimiento);
  reglas.sort((a, b) => b.largo - a.largo);   // primero lo más largo (el nombre completo antes que cada palabra)
  const reales = { "[CLIENTE]": nombreCompleto, "[DOC]": cliente.documento?.numero ?? "", "[TELEFONO]": cliente.telefono ?? "",
    "[EMAIL]": cliente.email ?? "", "[DIRECCION]": cliente.direccion ?? "", "[EXPEDIENTE]": proceso?.expediente ?? "",
    "[NACIMIENTO]": nacimiento && nacimiento.split("-").reverse().join("/") };
  return {
    ocultar: t => reglas.reduce((s, r) => s.replace(r.re, r.marcador), String(t ?? "")),
    // en la respuesta, los marcadores vuelven a ser los datos reales (si los hay)
    restaurar: t => String(t).replace(/\[(CLIENTE|DOC|TELEFONO|EMAIL|DIRECCION|EXPEDIENTE|NACIMIENTO)\]/g, m => reales[m] || m),
  };
}

// ---- textos para el modelo ----
const SISTEMA = {
  es: "Eres el asistente de una asesoría de extranjería en España. Los datos personales están sustituidos por marcadores entre corchetes ([CLIENTE], [DOC], [TELEFONO], [EMAIL], [DIRECCION], [EXPEDIENTE], [NACIMIENTO]): escríbelos tal cual, sin inventar datos. Si falta información, dilo. Responde en español, con un tono profesional y claro.",
  pt: "Você é o assistente de uma assessoria de imigração na Espanha. Os dados pessoais foram trocados por marcadores entre colchetes ([CLIENTE], [DOC], [TELEFONO], [EMAIL], [DIRECCION], [EXPEDIENTE], [NACIMIENTO]): escreva-os exatamente assim, sem inventar dados. Se faltar informação, diga. Responda em português do Brasil, com tom profissional e claro.",
};
const PEDIDOS = {
  es: {
    resumen: "Resume la situación del caso en pocas líneas: en qué punto está, qué falta y cuáles son los próximos pasos y plazos.",
    faltantes: "Compara el checklist con los documentos adjuntos e indica qué documentos faltan o conviene revisar, y qué hay que pedir al cliente.",
    correo: "Redacta un correo para [CLIENTE] explicando en qué punto está su trámite y qué necesita aportar. Empieza con un saludo a [CLIENTE].",
    requerimiento: "Redacta un borrador de escrito de respuesta a un requerimiento de la Oficina de Extranjería para el expediente [EXPEDIENTE], aportando la documentación indicada.",
  },
  pt: {
    resumen: "Resuma a situação do caso em poucas linhas: em que ponto está, o que falta e quais são os próximos passos e prazos.",
    faltantes: "Compare o checklist com os documentos anexados e diga quais documentos faltam ou devem ser revistos, e o que pedir ao cliente.",
    correo: "Escreva um e-mail para [CLIENTE] explicando em que ponto está o processo e o que precisa entregar. Comece com uma saudação a [CLIENTE].",
    requerimiento: "Escreva um rascunho de resposta a um requerimiento da Oficina de Extranjería para o expediente [EXPEDIENTE] (o texto final em espanhol), juntando a documentação indicada.",
  },
};

// el primer candidato local que /api/show también confirma como local (sin remote_*)
export async function modeloLocalOllama(fallo) {
  let tags;
  try { tags = await pedirOllama("/api/tags", null, TIEMPO_ESTADO, fallo); } catch { return { modelo: null, motivo: "sin_ollama" }; }
  for (const nombre of candidatos(tags).slice(0, 10)) {
    let info;
    try { info = await pedirOllama("/api/show", { model: nombre, name: nombre }, TIEMPO_ESTADO * 2, fallo, 8 * 1024 * 1024); } catch { continue; }
    if (!esModeloRemoto({ ...info, name: nombre })) return { modelo: nombre, motivo: null };
  }
  return { modelo: null, motivo: "sin_modelo_local" };
}

export function crearIa(n) {
  async function estado() {
    const { modelo, motivo } = await modeloLocalOllama(n.fallo);
    return modelo ? { disponible: true, modelo } : { disponible: false, modelo: null, motivo };
  }
  function contexto(cliente, procesos, extra) {
    const l = [`Cliente: [CLIENTE]${cliente.nacionalidad ? `; nacionalidad: ${cliente.nacionalidad}` : ""}${cliente.idioma ? `; idioma: ${cliente.idioma}` : ""}`];
    if (cliente.documento?.tipo) l.push(`Documento: ${cliente.documento.tipo} [DOC]`);
    for (const { proceso: p, plazos, documentos, checklist } of procesos) {
      l.push("", `Proceso: ${p.tipo} — estado: ${p.estado}`);
      if (p.oficina) l.push(`Oficina: ${p.oficina}`);
      if (p.expediente) l.push("Expediente: [EXPEDIENTE]");
      const fechas = Object.entries(p.fechas).filter(([, v]) => v).map(([k, v]) => `${k} ${v}`);
      if (fechas.length) l.push(`Fechas: ${fechas.join(", ")}`);
      if (plazos.length) l.push("Plazos:", ...plazos.map(x => `- ${x.titulo} (${x.tipo}), vence ${x.vence}${x.hecho ? ", hecho" : ", pendiente"}`));
      if (checklist.length) l.push("Checklist de documentos:", ...checklist.map(x => `- ${x}`));
      l.push(documentos.length ? "Documentos adjuntos:" : "Documentos adjuntos: ninguno", ...documentos.map(x => `- ${x.nombre}`));
      if (p.notas) l.push(`Notas: ${p.notas}`);
    }
    if (extra) l.push("", `Indicación: ${extra}`);
    return l.join("\n");
  }
  async function pedir(c) {
    const cid = n.id(c.clienteId, "clienteId"), tarea = n.enumerado(c.tarea, "tarea", TAREAS), idioma = n.enumerado(c.idioma ?? "pt", "idioma", IDIOMAS);
    const indicacion = n.texto(c.indicacion, "indicacion", 2000);
    const { cliente } = n.obtenerCliente(cid);
    if (!cliente.consentimientoIa) throw n.fallo("sin_consentimiento", 403);
    let pids;
    if (c.procesoId) {
      const pid = n.id(c.procesoId, "procesoId");
      if (n.exigirProceso(pid) !== cid) throw n.fallo("datos", 400, { campo: "procesoId" });
      pids = [pid];
    } else pids = n.listarProcesos({ clienteId: cid }).procesos.map(p => p.id);
    const procesos = pids.map(pid => {
      const proceso = n.obtenerProceso(pid);
      return { proceso, plazos: n.listarPlazos({ procesoId: pid }).plazos, documentos: n.listarDocumentos(pid), checklist: proceso.tipo ? n.requisitos(proceso.tipo).items : [] };
    });
    // un juego de marcadores para el cliente y todos sus expedientes
    const seudo = [crearSeudonimos(cliente, null), ...procesos.map(p => crearSeudonimos({}, p.proceso))];
    const ocultar = t => seudo.reduce((s, x) => x.ocultar(s), t), restaurar = t => seudo.reduce((s, x) => x.restaurar(s), t);
    const prompt = ocultar(`${contexto(cliente, procesos, indicacion)}`).slice(0, MAX_CONTEXTO) + `\n\nTarea: ${PEDIDOS[idioma][tarea]}`;
    const { modelo, motivo } = await modeloLocalOllama(n.fallo);
    if (!modelo) throw n.fallo(motivo === "sin_modelo_local" ? "sin_modelo_local" : "ia_no_disponible", 503);
    const r = await pedirOllama("/api/generate", { model: modelo, system: SISTEMA[idioma], prompt, stream: false,
      options: { temperature: 0.3, num_predict: 1200 } }, TIEMPO_RESPUESTA, n.fallo);
    const texto = String(r?.response ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim().slice(0, MAX_TEXTO);
    if (!texto) throw n.fallo("ia_error", 502);
    // el historial anota solo que se usó y para qué tarea (cifrada en «detalle»), nunca el contenido
    n.transaccion(() => n.anotar(cid, "ia", c.procesoId ? pids[0] : cid, "pedir", { detalle: `IA: ${tarea}` }));
    return { texto: restaurar(texto), modelo };
  }
  return { acciones: { ia: { estado: () => estado(), pedir: c => pedir(c) } } };
}
// solo para las pruebas: un servidor falso en otro puerto de 127.0.0.1 (el host no se puede cambiar)
export const _puertoIa = p => { puerto = p; };
