import { setTimeout as esperar } from "node:timers/promises";
import { leerClave } from "./voz_transcribir.mjs";

// modelos con acceso en la cuenta (GET /openai/v1/models, 23/12/2026): gpt-oss-120b, gpt-oss-20b, qwen3.8-27b
const principal = "openai/gpt-oss-120b", reserva = "openai/gpt-oss-20b";
const falla = (codigo, status) => Object.assign(new Error(codigo), { codigo, status });

export async function pedirGroq({ mensajes, modelo = principal, max_tokens = 4096, temperatura = 0.2, senal,
  pedir = globalThis.fetch, archivoClave, entorno, tiempo = 90000 }) {
  const clave = leerClave(archivoClave, entorno);
  if (!clave) throw falla("sin_clave", 503);
  if (typeof modelo !== "string" || modelo.includes(clave) || !/^[a-zA-Z0-9._/-]{1,120}$/.test(modelo)) throw falla("modelo", 400);
  if (!Array.isArray(mensajes) || !mensajes.length || mensajes.length > 40 ||
      mensajes.some(m => !["system", "user", "assistant"].includes(m?.role) || typeof m.content !== "string") ||
      mensajes.reduce((n, m) => n + m.content.length, 0) > 40000) throw falla("mensajes", 400);
  const inicio = Date.now(), plazo = AbortSignal.timeout(tiempo);
  const signal = senal ? AbortSignal.any([senal, plazo]) : plazo;
  let repetido = false, ampliado = false;
  // gpt-oss razona antes de responder: con pocos tokens la respuesta sale vacía (finish_reason «length»)
  const razona = m => m.startsWith("openai/gpt-oss");
  for (;;) {
    let r;
    try {
      r = await pedir("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST", redirect: "error", signal,
        headers: { Authorization: "Bearer " + clave, "Content-Type": "application/json" },
        body: JSON.stringify({ model: modelo, messages: mensajes.map(({ role, content }) => ({ role, content })),
          max_tokens: razona(modelo) ? Math.max(max_tokens, 1024) : max_tokens, temperature: temperatura,
          ...(razona(modelo) ? { reasoning_effort: "low" } : {}) }),
      });
    } catch { throw falla("red", 502); }
    if ([401, 403].includes(r.status)) throw falla("clave_invalida", 503);
    if (r.status === 429) {
      const valor = r.headers?.get?.("retry-after") ?? r.headers?.["retry-after"];
      const ms = !valor ? NaN : /^\d+(\.\d+)?$/.test(valor) ? Number(valor) * 1000 : Date.parse(valor) - Date.now();
      if (repetido || !(ms >= 0 && ms <= 20000)) throw falla("cota", 429);
      repetido = true;
      try { await esperar(ms, undefined, { signal }); } catch { throw falla("red", 502); }
      continue;
    }
    let datos;
    try { datos = await r.json(); } catch { if (signal.aborted) throw falla("red", 502); }
    if (modelo === principal && (r.status === 404 || (r.status === 400 && /model/i.test(JSON.stringify(datos?.error))))) {
      modelo = reserva;
      continue;
    }
    const texto = datos?.choices?.[0]?.message?.content;
    if (r.ok && !ampliado && datos?.choices?.[0]?.finish_reason === "length" && !String(texto ?? "").trim()) {
      ampliado = true;
      max_tokens = Math.min(8192, Math.max(max_tokens, 1024) * 2);
      continue;
    }
    // el código HTTP (o «vacío») va en el error para saber por qué falló, sin el texto del servicio
    if (!r.ok || typeof texto !== "string" || !texto.trim()) throw Object.assign(falla("servicio", 502), { detalle: r.ok ? "vacio" : "http_" + r.status });
    return { texto: texto.trim().replaceAll(clave, "[omitido]"), modelo, ms: Date.now() - inicio };
  }
}
