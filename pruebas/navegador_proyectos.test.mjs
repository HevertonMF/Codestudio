import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Projetos tiene el mismo navegador del Editor: botón «Navegador» en su barra (solo en el programa) y el panel
// cubre la zona de código y usa la fila de pestañas del editor visible (Editor o Projetos).
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const fuente = nombre => html.match(new RegExp("      function " + nombre + "\\([^]*?\\n      }"))[0];

test("el botón «Navegador» va después de los modos, solo en Projetos del programa, y abre el navegador", () => {
  assert.match(html, /\$\{htmlModosIde\(\)\}\n\s*\$\{proyectoPrograma \? `<button class="btn small ghost ide-navegador-proyecto" type="button" id="ideNavegadorProyecto"/);
  assert.match(html, /const proyectoPrograma = c\.id === "ejCuerpo" && !!window\.codestudioNativo;/);
  assert.match(html, /if \(navegadorProyecto\) navegadorProyecto\.onclick = \(\) => abrirNavegadorIde\(\);/);
  // el Editor principal sigue con su botón de siempre
  assert.match(html, /accionEditor\("globe", "Navegador", \(\) => abrirNavegadorIde\(\)\), \{ id: "navwebAbrir" \}/);
});

function zona(vista, { migas = false } = {}) {
  const rect = (top, bottom, left = 300, width = 900) => ({ top, bottom, left, width, height: bottom - top });
  const panel = { style: {}, inert: true, classList: { visible: false, toggle(_, v) { this.visible = v; } } };
  const pedidos = [];
  const $ = sel => {
    pedidos.push(sel);
    const activa = sel.includes(":is(#editor, #ejercicios).active") && ["editor", "ejercicios"].includes(vista);
    if (activa && sel.endsWith(".ide-editores")) return { getBoundingClientRect: () => rect(200, 640) };
    if (activa && sel.includes("#ideMigasEspacio") && migas) return { getBoundingClientRect: () => rect(176, 200) };
    return null;
  };
  const contexto = { $, navweb: { panel, encima: true }, pestanaNavweb: () => ({ id: 1 }), engancharPestanasNavweb() {} };
  runInNewContext(fuente("colocarNavweb"), contexto);
  return { contexto, panel, pedidos };
}

test("el panel cubre el código del editor visible, en Editor y en Projetos, dos veces seguidas", () => {
  for (const vista of ["editor", "ejercicios"]) {
    const { contexto, panel } = zona(vista, { migas: vista === "editor" });
    for (let vez = 0; vez < 2; vez++) {
      contexto.colocarNavweb();
      assert.equal(panel.classList.visible, true, vista);
      assert.equal(panel.inert, false);
      assert.deepEqual(panel.style, vista === "editor"
        ? { left: "300px", top: "176px", width: "900px", height: "464px" }
        : { left: "300px", top: "200px", width: "900px", height: "440px" });
    }
  }
  const fuera = zona("cuenta");
  fuera.contexto.colocarNavweb();
  assert.equal(fuera.panel.classList.visible, false);
  assert.equal(fuera.panel.inert, true);
});

test("las pestañas del navegador entran en la fila del editor visible", () => {
  assert.match(fuente("engancharPestanasNavweb"), /\$\(":is\(#editor, #ejercicios\) #idePestanas"\)/);
});

test("pulsar una pestaña de archivo o el árbol, en Editor o Projetos, devuelve el código al frente", () => {
  assert.match(html, /evento\.target\.closest\?\.\(":is\(#editor, #ejercicios\) #idePestanas \.ide-pestana:not\(\.navweb-pestana\), :is\(#editor, #ejercicios\) \.ide-arch"\)\) mostrarEditorNavweb\(\);/);
});

test("el panel sigue al código cuando la página de Projetos rueda", () => {
  assert.match(html, /addEventListener\("resize", colocarNavweb\);\n\s*\/\/[^\n]*\n\s*addEventListener\("scroll", colocarNavweb, \{ capture: true, passive: true \}\);/);
});
