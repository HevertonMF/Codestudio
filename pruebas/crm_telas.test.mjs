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

test("R6-5: la ficha de factura emitida muestra motivo, rectificativa y pago", () => {
  const c = cuerpo("mostrarFacturaEmitidaCrm");
  assert.ok(c.includes("factura.motivo"), "la pantalla debe mostrar factura.motivo");
  assert.ok(c.includes("factura.rectificativa"), "la pantalla debe mostrar factura.rectificativa");
  assert.ok(c.includes("factura.pago"), "la pantalla debe mostrar factura.pago");
});

test("R6-6: el historial muestra el detalle del evento", () => {
  const c = cuerpo("mostrarHistorialCrm");
  assert.ok(c.includes("evento.detalle"), "la pantalla debe mostrar evento.detalle");
});

test("el historial localiza todos los resúmenes de la puente", () => {
  const puente = fs.readFileSync(path.join(raiz, "scripts", "crm_local.mjs"), "utf8");
  const resumenes = puente.match(/const RESUMENES = \{([\s\S]*?)^\};/m)[1];
  const titulos = html.match(/const titulosHistorialCrm = (\{[\s\S]*?^      \});/m)[1];
  const interfaz = JSON.parse(fs.readFileSync(path.join(raiz, "datos", "interfaz_es.json"), "utf8"));
  const porEvento = JSON.parse(titulos.replace(/,\s*}$/, "}"));
  const eventos = [...resumenes.matchAll(/"([^"]+)": "([^"]+)"/g)];
  assert.ok(eventos.length > 0);
  for (const [, clave, resumen] of eventos) {
    assert.ok(Object.hasOwn(porEvento, clave), `falta el título para ${clave}`);
    assert.equal(interfaz[porEvento[clave]], resumen, clave);
  }
});

test("R6-7: los errores de la IA tienen mensaje propio en la pantalla", () => {
  const c = cuerpo("avisoCrm");
  assert.ok(c.includes("ia_no_disponible"), "la pantalla debe traducir ia_no_disponible");
  assert.ok(c.includes("ia_tiempo"), "la pantalla debe traducir ia_tiempo");
  assert.ok(c.includes("sin_modelo_local"), "la pantalla debe traducir sin_modelo_local");
});

test("R6-9: la lista de copias tiene botón para borrar una copia", () => {
  const c = cuerpo("mostrarCopiasCrm");
  assert.ok(c.includes("borrar"), "la pantalla debe llamar a copia:borrar para borrar una copia");
});
