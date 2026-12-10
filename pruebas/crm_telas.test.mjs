// Pruebas { todo: "bug: ..." } de la Revisión Muse 6 (CRM leva 2)
// para los bugs solo de pantalla (dueño: GPT). No hay DOM en la
// suite, así que se comprueba el código de la pantalla en
// web/index.html: cada test falla hoy y debe pasar cuando la
// pantalla use los datos que la puente ya devuelve.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const html = fs.readFileSync(path.join(raiz, "web", "index.html"), "utf8");

// Cuerpo de una función de la pantalla: desde su «function nombre»
// hasta la siguiente «function » al mismo nivel.
function cuerpo(nombre) {
  const inicio = html.indexOf(`function ${nombre}(`);
  assert.notEqual(inicio, -1, `${nombre} no está en web/index.html`);
  const fin = html.indexOf("\n      function ", inicio + 1);
  return html.slice(inicio, fin === -1 ? undefined : fin);
}

test("R6-5: la ficha de factura emitida muestra motivo, rectificativa y pago", { todo: "bug: mostrarFacturaEmitidaCrm (web/index.html:26240) ignora factura.motivo, factura.rectificativa y factura.pago, que facturas:obtener ya devuelve; una factura anulada no muestra por qué ni su rectificativa" }, () => {
  const c = cuerpo("mostrarFacturaEmitidaCrm");
  assert.ok(c.includes("factura.motivo"), "la pantalla debe mostrar factura.motivo");
  assert.ok(c.includes("factura.rectificativa"), "la pantalla debe mostrar factura.rectificativa");
  assert.ok(c.includes("factura.pago"), "la pantalla debe mostrar factura.pago");
});

test("R6-6: el historial muestra el detalle del evento", { todo: "bug: mostrarHistorialCrm (web/index.html:27122) solo usa evento.resumen y evento.texto; evento.detalle (p. ej. 'IA: resumen' o el cambio de estado) nunca se ve, así que la auditoría de la IA es invisible" }, () => {
  const c = cuerpo("mostrarHistorialCrm");
  assert.ok(c.includes("evento.detalle"), "la pantalla debe mostrar evento.detalle");
});

test("R6-7: los errores de la IA tienen mensaje propio en la pantalla", { todo: "bug: avisoCrm (web/index.html:25595) traduce sin_consentimiento pero ia_no_disponible (503), ia_tiempo (504), ia_respuesta_grande (502) y sin_modelo_local (503) caen en el genérico 'Não foi possível concluir a operação no CRM.'" }, () => {
  const c = cuerpo("avisoCrm");
  assert.ok(c.includes("ia_no_disponible"), "la pantalla debe traducir ia_no_disponible");
  assert.ok(c.includes("ia_tiempo"), "la pantalla debe traducir ia_tiempo");
  assert.ok(c.includes("sin_modelo_local"), "la pantalla debe traducir sin_modelo_local");
});

test("R6-9: la lista de copias tiene botón para borrar una copia", { todo: "bug: mostrarCopiasCrm (web/index.html:27147) solo ofrece 'Restaurar cópia…' por copia; la puente ya tiene copia:borrar (crm_local.mjs:1055, exige confirmado:true) y el coordinador confirmó que la falta del botón no es intencional" }, () => {
  const c = cuerpo("mostrarCopiasCrm");
  assert.ok(c.includes("borrar"), "la pantalla debe llamar a copia:borrar para borrar una copia");
});
