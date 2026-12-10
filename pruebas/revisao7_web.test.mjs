// Pruebas de la Revisión Muse 7 para web/index.html.
// La suite comprueba el código de la pantalla sin un DOM.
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

test("R7-24: htmlBusquedaIa escapa la pregunta antes de interpolarla en innerHTML", () => {
  const codigo = cuerpo("htmlBusquedaIa");
  assert.ok(codigo.includes("texto: escaparHtml(pregunta"), "el texto del botón debe escapar la pregunta");
});

test("R7-25: los scripts y las hojas de estilo de cdnjs llevan SRI y crossorigin", () => {
  const scripts = html.match(/<script[^>]*src="https:\/\/cdnjs\.cloudflare\.com\/[^"]*"[^>]*>/g) || [];
  const estilos = html.match(/<link[^>]*href="https:\/\/cdnjs\.cloudflare\.com\/[^"]*\.css"[^>]*>/g) || [];
  assert.ok(scripts.length > 0, "se esperaban scripts de cdnjs en web/index.html");
  assert.ok(estilos.length > 0, "se esperaban hojas de estilo de cdnjs en web/index.html");
  for (const etiqueta of [...scripts, ...estilos]) {
    assert.match(etiqueta, / integrity="sha384-[A-Za-z0-9+/]{64}"/);
    assert.match(etiqueta, / crossorigin="anonymous"/);
  }
});
