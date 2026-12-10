// En el programa de Linux la IA de Codestudio es el Claude del PC (Claude Code con la cuenta de la persona), no Groq.
// Se intercepta aquí, sin tocar la página: las mismas rutas /api/ responden igual, pero el texto lo escribe Claude.
//  - autocompletar (/api/completar): todo en el PC, con el modelo rápido (no pasa por el servidor);
//  - el resto: el Worker prepara el pedido (sesión, límites, datos), Claude responde aquí y el Worker termina
//    con esa respuesta (lo que guarda, el formato…). Ver llamarGroq en worker.js.
// Si Claude no está instalado o falla, el pedido sigue a la web como siempre (Groq).
import { claudeDisponible, pedirClaude, precalentar, MODELO_RAPIDO, MODELO_NORMAL } from "./ayudante/claude_local.mjs";
import { SISTEMA_COMPLETAR, pedidoCompletar, limpiarCompletado } from "./ayudante/ia_completar.mjs";

const RUTAS_IA = new Set(["/api/entrevistador", "/api/explicar", "/api/presentacion", "/api/asistente", "/api/code-publico",
  "/api/buscar", "/api/buscar-proyectos", "/api/admin/linkedin"]);
const MAX_CABECERA = 24_000;   // la respuesta viaja en una cabecera: Cloudflare acepta ~32 KB
// Tamaño máximo del cuerpo de un pedido de IA (R7-11): se corta antes de leerlo entero, para que un script de la página
// no haga reservar cientos de MB al proceso principal. El Worker es más estricto (30 000–60 000 caracteres por ruta).
export const LIMITE_CUERPO = 2_000_000, LIMITE_CUERPO_COMPLETAR = 256_000;

const json = (cuerpo, estado = 200) => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } });
const base64 = texto => Buffer.from(texto, "utf8").toString("base64");

export function iniciarIaLocal() { precalentar(); return claudeDisponible(); }

// Lee el cuerpo como mucho hasta «limite» bytes: null si es mayor (por la cabecera Content-Length, o al pasarse leyendo).
export async function leerCuerpoLimitado(req, limite = LIMITE_CUERPO) {
  const largo = Number(req.headers.get("content-length"));
  if (Number.isFinite(largo) && largo > limite) return null;
  if (!req.body) return Buffer.alloc(0);
  const lector = req.body.getReader(), trozos = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > limite) { lector.cancel().catch(() => {}); return null; }
    trozos.push(value);
  }
  return Buffer.concat(trozos);
}
const muyGrande = () => json({ error: "grande" }, 413);

// Devuelve la respuesta o null si este pedido no es de IA (o si hay que dejarlo seguir a la web)
export async function atenderIaLocal(req, pasar, origenSitio) {
  const u = new URL(req.url);
  if (req.method !== "POST" || u.origin !== origenSitio || !claudeDisponible()) return null;
  if (u.pathname === "/api/completar") {
    const bruto = await leerCuerpoLimitado(req, LIMITE_CUERPO_COMPLETAR);
    if (!bruto) return muyGrande();
    let valor; try { valor = JSON.parse(bruto.toString("utf8")); } catch { return json({ error: "json" }, 400); }
    const { prefijo, sufijo, mensaje } = pedidoCompletar(valor || {});
    if (!prefijo.trim()) return json({ texto: "" });
    try {
      const texto = await pedirClaude({ modelo: MODELO_RAPIDO, senal: req.signal,
        mensajes: [{ role: "system", content: SISTEMA_COMPLETAR }, { role: "user", content: mensaje }] });
      return json({ texto: limpiarCompletado(texto, prefijo, sufijo), ia: "claude" });
    } catch (e) {
      return json({ error: e.status === 429 ? "limite" : "claude" }, e.status === 429 ? 429 : 502);
    }
  }
  if (!RUTAS_IA.has(u.pathname)) return null;

  const cuerpo = await leerCuerpoLimitado(req, LIMITE_CUERPO);
  if (!cuerpo) return muyGrande();
  const repetir = extra => {
    const cab = new Headers(req.headers);
    cab.set("Origin", origenSitio);   // el pedido rehecho aquí no lleva el Origin de la página y el Worker lo exige
    for (const [k, v] of Object.entries(extra)) cab.set(k, v);
    return pasar(new Request(req.url, { method: "POST", headers: cab, body: cuerpo }));
  };
  // 1. el Worker prepara el pedido (si algo falla aquí: sin sesión, límite, datos malos… esa respuesta es la final)
  const r1 = await repetir({ "X-Codestudio-Ia": "preparar" });
  let preparado = null;
  if (r1.status === 200) { try { preparado = (await r1.clone().json())?.preparado; } catch {} }
  if (!preparado) return r1;
  // 2. Claude responde y 3. el Worker termina con esa respuesta
  let texto;
  try {
    texto = await pedirClaude({ mensajes: preparado.mensajes, json: !!preparado.json, senal: req.signal,
      modelo: preparado.rapido ? MODELO_RAPIDO : MODELO_NORMAL });
  } catch (e) {
    if (e.status === 499) return json({ error: "cancelado" }, 499);
    console.error("Claude:", e.detalle || e.message);
    return repetir({});   // sin Claude: Groq, como en la web
  }
  const codificado = base64(texto);
  if (codificado.length > MAX_CABECERA) return json({ error: "grande" }, 413);
  return repetir({ "X-Codestudio-Respuesta-Local": codificado });
}
