import assert from "node:assert/strict";
import { test } from "node:test";
import {
  crearPlan, puedeArrancar, estadoCuota, elegirAgente, responderDesdeRegistro,
  evaluarPresupuesto, vigiaEjecucion, checkpointFlujo, decisionReanudacion,
  evaluarPortones, puedePublicar, decisionCorreccion, informeFinal,
} from "../scripts/orquestracion_esencial.mjs";

test("el plan muestra pasos, agente, archivos y cuota, y solo arranca confirmado si se pide", () => {
  const plan = crearPlan({ tarea: "Mejorar el editor", pasos: [
    { agente: "codex", instruccion: "Pantalla", archivos_previstos: ["web/index.html"] },
    { agente: "claude", instruccion: "Puente", archivos_previstos: ["scripts/puente_pc.mjs"] },
  ], cuotas: { codex: [{ restante: 40 }], claude: [{ restante: 10 }] } });
  assert.equal(plan.pasos[0].cuota.restante, 40);
  assert.deepEqual(plan.pasos[1].archivos_previstos, ["scripts/puente_pc.mjs"]);
  assert.equal(puedeArrancar(plan, { confirmar_plan: true }).puede, false);
  assert.equal(puedeArrancar(plan, { confirmar_plan: true, plan_confirmado: true }).puede, true);
  assert.equal(puedeArrancar(plan, {}).puede, true); // flujos actuales sin confirmación no se rompen
});

test("cuota 0 no trabaja, reserva solo edita/verifica y desconocida no es libre", () => {
  assert.equal(estadoCuota("codex", { codex: [{ restante: 0 }] }).estado, "agotada");
  assert.deepEqual(estadoCuota("claude", { claude: [{ restante: 14 }] }).puede, ["editar", "verificar"]);
  assert.equal(estadoCuota("gemini", {}).estado, "desconocida");
  assert.equal(elegirAgente({ trabajo: "pantallas", cuotas: { codex: [{ restante: 0 }], claude: [{ restante: 50 }] } }).agente, "claude");
  assert.equal(elegirAgente({ trabajo: "puente", cuotas: { claude: [{ restante: 10 }] } }).agente, "claude");
  assert.equal(elegirAgente({ trabajo: "segunda_opinion", cuotas: {} }).agente, null);
  assert.equal(elegirAgente({ trabajo: "privado", cuotas: {} }).agente, "ollama");
});

test("qué dijo un agente se responde desde el registro sin agente pago", () => {
  const r = responderDesdeRegistro("o que o codex disse?", [
    { id: "ej-1", agente: "codex", estado: "terminado", resumen: "Entregué la pantalla.", fin: 2 },
  ]);
  assert.equal(r.desde_registro, true);
  assert.match(r.respuesta, /Entregué/);
  assert.equal(responderDesdeRegistro("corrige el editor", []), null);
});

test("el presupuesto para por tiempo, intentos o agentes y pide decisión", () => {
  const p = { tiempo_ms: 60_000, max_intentos: 2, max_agentes: 2 };
  assert.equal(evaluarPresupuesto({ inicio: 0, ahora: 61_000, intentos: 1, agentes: ["codex"] }, p).decision_necesaria, true);
  assert.deepEqual(evaluarPresupuesto({ inicio: 0, ahora: 1, intentos: 3, agentes: ["a", "b", "c"] }, p).motivos, ["intentos", "agentes"]);
  assert.equal(evaluarPresupuesto({ inicio: 0, ahora: 1, intentos: 1, agentes: ["codex"] }, p).dentro, true);
});

test("la vigía marca sin respuesta y ofrece salidas sin matar", () => {
  const v = vigiaEjecucion({ estado: "trabajando", inicio: 0, ultima_senal: 0 }, { ahora: 11 * 60_000 });
  assert.equal(v.estado, "sin_respuesta");
  assert.deepEqual(v.acciones, ["esperar", "retomar", "relevar", "cancelar"]);
});

test("el checkpoint reanuda sin repetir pasos completados y manda conferir git", () => {
  const flujo = { definicion: [{ agente: "codex" }, { agente: "claude" }], pasos: ["ej-1", "ej-2"] };
  const cp = checkpointFlujo(flujo, [{ id: "ej-1", estado: "terminado" }, { id: "ej-2", estado: "error" }],
    { sha: "abc", archivos: ["web/index.html"] });
  assert.equal(cp.paso_completado, 1);
  assert.equal(cp.siguiente_paso, 1);
  const d = decisionReanudacion(cp, { archivos: ["web/index.html"] });
  assert.equal(d.repetir_completados, false);
  assert.equal(d.trabajo_sin_confirmar, true);
});

test("verificación reprobada no corrige sola; publicar exige verde o autorización explícita", () => {
  const portones = evaluarPortones({ pruebas: "fallaron", archivos: ["web/index.html"],
    literales: { comentario: 4, script: 11, cierre_script: 0 }, pintar_dos_veces: true, suite_verde: false });
  assert.equal(portones.verde, false);
  assert.equal(puedePublicar(portones).puede, false);
  assert.equal(puedePublicar(portones, { autorizacion_explicita: true }).puede, true);
  const d = decisionCorreccion({ verificacion: { pruebas: "fallaron" }, agente: "codex", instruccion: "Corregir" });
  assert.equal(d.accion, "esperar_confirmacion");
  assert.equal(decisionCorreccion({ verificacion: { pruebas: "fallaron" }, confirmada: true, agente: "codex" }).accion, "corregir");
});

test("el informe final trae pruebas, pendientes y cómo deshacer", () => {
  const informe = informeFinal({ tarea: "Editor", pasos: [{ agente: "codex", estado: "terminado", resumen: "Hecho" }],
    archivos: ["web/index.html"], pendientes: ["revisar"], rama: "orq-abc", base_sha: "123" });
  assert.equal(informe.pasos[0].resumen, "Hecho");
  assert.deepEqual(informe.pendientes, ["revisar"]);
  assert.match(informe.deshacer, /orq-abc/);
});
