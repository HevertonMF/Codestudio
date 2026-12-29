import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Botones solo de icono en todo el programa: se marcan con data-solo-icono (también los que aparecen después) y el CSS
// les quita el margen de 6 px de «icono + texto», que empujaba el icono 3 px a la izquierda.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const css = readFileSync(new URL("../web/anotacoes-ajustes.css", import.meta.url), "utf8").replaceAll("\r", "");
const fuente = nombre => html.match(new RegExp("      function " + nombre + "\\([^]*?\\n      }"))[0];

// DOM mínimo: elementos con hijos, texto, atributos, closest y getElementsByTagName
function el(tag, { clase = "", hijos = [] } = {}) {
  const n = { nodeType: 1, tagName: tag.toUpperCase(), clase, hijos: [], padre: null, attrs: {},
    get textContent() { return this.hijos.map(h => h.nodeType === 3 ? h.texto : h.tagName === "SVG" ? "" : h.textContent).join(""); },
    hasAttribute(k) { return k in this.attrs; },
    toggleAttribute(k, v) { if (v) this.attrs[k] = ""; else delete this.attrs[k]; },
    querySelector(sel) { return sel === ":scope > svg.icono-linea" ? this.hijos.find(h => h.tagName === "SVG" && h.clase === "icono-linea") || null : null; },
    closest(sel) { for (let x = this; x; x = x.padre) { if (sel === "button" && x.tagName === "BUTTON") return x; if (sel === ".CodeMirror" && x.clase === "CodeMirror") return x; } return null; },
    getElementsByTagName(tag) { const out = []; const ir = x => x.hijos.forEach(h => { if (h.nodeType === 1) { if (h.tagName === tag.toUpperCase()) out.push(h); ir(h); } }); ir(this); return out; },
    append(...hs) { for (const h of hs) { h.padre = this; this.hijos.push(h); } } };
  n.append(...hijos);
  return n;
}
const texto = t => ({ nodeType: 3, texto: t });
const icono = () => el("svg", { clase: "icono-linea" });

function entorno() {
  const body = el("body");
  let observador = null;
  const c = { document: { body }, MutationObserver: class { constructor(f) { observador = f; } observe() {} } };
  runInNewContext(fuente("marcarSoloIconoIde") + fuente("vigilarBotonesSoloIconoIde"), c);
  return { c, body, avisar: cambios => observador(cambios) };
}

test("marca solo los botones que tienen solo el icono y se pone al día cuando cambian", () => {
  const { c, body, avisar } = entorno();
  const cerrar = el("button", { hijos: [icono()] });
  const conTexto = el("button", { hijos: [icono(), texto(" Salvar")] });
  const sinIcono = el("button", { hijos: [texto("A+")] });
  const otroSvg = el("button", { hijos: [el("svg", { clase: "otro" })] });
  const enCodigo = el("button", { hijos: [icono()] });
  body.append(cerrar, conTexto, sinIcono, otroSvg, el("div", { clase: "CodeMirror", hijos: [enCodigo] }));
  c.vigilarBotonesSoloIconoIde();
  assert.deepEqual([cerrar, conTexto, sinIcono, otroSvg].map(b => b.hasAttribute("data-solo-icono")), [true, false, false, false]);
  // dos veces seguidas: nada cambia
  c.vigilarBotonesSoloIconoIde();
  assert.equal(cerrar.hasAttribute("data-solo-icono"), true);
  // botón nuevo (diálogo que se abre después) y botón cuyo contenido cambia
  const dialogo = el("dialog", { hijos: [el("div", { hijos: [el("button", { hijos: [icono()] })] })] });
  body.append(dialogo);
  conTexto.hijos.splice(1, 1);
  avisar([{ target: body, addedNodes: [dialogo] }, { target: conTexto, addedNodes: [] }]);
  assert.equal(dialogo.getElementsByTagName("button")[0].hasAttribute("data-solo-icono"), true);
  assert.equal(conTexto.hasAttribute("data-solo-icono"), true);
  cerrar.append(texto("Fechar"));
  avisar([{ target: cerrar, addedNodes: [] }]);
  assert.equal(cerrar.hasAttribute("data-solo-icono"), false);
  // dentro del editor de código no se toca nada
  avisar([{ target: body, addedNodes: [enCodigo] }]);
  assert.equal(enCodigo.hasAttribute("data-solo-icono"), false);
});

test("solo en el programa y el CSS centra el icono, el X de los diálogos y el espacio de Executar", () => {
  assert.match(html, /document\.body\.classList\.add\("escritorio-nativo", "es-programa"\);\n\s*vigilarBotonesSoloIconoIde\(\);/);
  assert.match(css, /\.es-programa button\[data-solo-icono\] > svg\.icono-linea \{ margin-inline: 0 !important; vertical-align: middle; \}/);
  assert.match(css, /\.es-programa :is\(#accionesEditorPrograma \.boton-programa, #actividadAvisos\) > svg\.icono-linea \{ margin-inline: 0 !important; \}/);
  const x = css.match(/\.es-programa \.ide-fase-dialogo \.ide-fase-cabecera > button\[data-solo-icono\] \{([^}]*)\}/)[1];
  assert.match(x, /width: 44px; height: 44px;/);
  assert.match(x, /border-radius: 50% !important;/);
  assert.match(css, /\.es-programa \.ide-comando-oficial \{ padding-inline: 16px; \}/);
  assert.match(css, /\.es-programa #admFiltroLimpar:not\(\[hidden\]\) \{ display: inline-flex; align-items: center; justify-content: center; \}/);
});

test("el X de la pestaña seleccionada también es un círculo (el vidrio pone un brillo después del X)", () => {
  const bloque = css.match(/\.es-programa \.ide-pestana > \.ide-mini:last-of-type \{([^}]*)\}/)[1];
  const viejo = css.match(/\.es-programa \.ide-pestana > \.ide-mini:last-child \{([^}]*)\}/)[1];
  assert.equal(bloque.trim(), viejo.trim(), "las mismas declaraciones del círculo de las otras pestañas");
  assert.match(css, /\.es-programa \.ide-pestana > \.ide-mini:last-of-type > svg \{\s*width: 12px !important;\s*height: 12px !important;\s*\}/);
});
