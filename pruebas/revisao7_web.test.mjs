// Pruebas { todo: "bug: ..." } de la Revisión Muse 7 (web/index.html)
// para los bugs solo de pantalla (dueño: Codex). No hay DOM en la
// suite, así que se comprueba el código de la pantalla en
// web/index.html: cada test falla hoy y debe pasar cuando la
// pantalla corrija el problema.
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

test("R7-24: htmlBusquedaIa escapa la pregunta antes de interpolarla en innerHTML", { todo: "bug: la pregunta de la búsqueda va en crudo a innerHTML (self-XSS)" }, () => {
  const c = cuerpo("htmlBusquedaIa");
  // t() no escapa (web/index.html:4996), así que la pregunta debe
  // pasar por escaparHtml antes de interpolarse en el botón; hoy va
  // en crudo y pegar `<img src=x onerror=...>` en la búsqueda
  // dispara el handler al insertarse con innerHTML.
  assert.ok(c.includes("escaparHtml(pregunta"), "htmlBusquedaIa debe escapar pregunta con escaparHtml antes de interpolarla");
});

test("R7-25: todos los scripts de cdnjs llevan integrity (SRI)", { todo: "bug: los 8 scripts de CodeMirror via CDN no tienen integrity" }, () => {
  // Las etiquetas <script src="https://cdnjs.cloudflare.com/...">
  // sin integrity ejecutan JavaScript de terceros sin comprobarlo;
  // el propio archivo ya exige SRI en cargarScript y en las demás
  // librerías. Si CodeMirror se embute localmente, tampoco queda
  // ninguna etiqueta cdnjs sin integrity y el test pasa igual.
  const etiquetas = html.match(/<script[^>]*src="https:\/\/cdnjs\.cloudflare\.com[^"]*"[^>]*>/g) || [];
  assert.ok(etiquetas.length > 0, "se esperaban etiquetas de script de cdnjs en web/index.html");
  const sinIntegridad = etiquetas.filter((e) => !/integrity="sha(384|512)-/.test(e));
  assert.deepEqual(sinIntegridad, [], `scripts de cdnjs sin integrity: ${sinIntegridad.join(", ")}`);
});
