import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
const bloque = (inicio, fin) => html.slice(html.indexOf(inicio), html.indexOf(fin));

test("la base y la barra única se activan solo con el puente nativo", () => {
  assert.doesNotMatch(html, /(?<!\r)\n/);
  assert.match(html, /function iniciarEntornoEscritorio\(\) \{\s*if \(!window\.codestudioNativo\) return;\s*document\.body\.classList\.add\("escritorio-nativo", "es-programa"\)/);
  assert.match(html, /\.es-programa #app > aside \{ display:none; \}/);
  assert.match(html, /--ancho-actividad:56px/);
  assert.match(html, /grid-template:minmax\(0,1fr\) auto \/ var\(--ancho-actividad\) minmax\(0,1fr\)/);
  assert.match(html, /guardarAjusteIde\("codestudioActividadAmpliada", ampliada/);
  assert.match(html, /leerAjusteIde\("codestudioActividadAmpliada", false\)/);
});

test("todas las vistas tienen acceso y comparten destinos con la paleta", () => {
  const destinos = bloque("      function destinosPrograma()", "      function abrirDestinoPrograma(");
  const vistas = [...html.matchAll(/<section class="view(?: active)?" id="([^"]+)"/g)].map(([, vista]) => vista);
  for (const vista of [...vistas.filter(vista => vista !== "cuenta"), "crm", "orquestacion"]) {
    assert.ok(destinos.includes(`["${vista}",`), vista);
  }
  assert.match(html, /of destinosPrograma\(\)\[grupo\]/);
  assert.match(html, /destinosPrograma\(\)\.flat\(\)\.map\(\(\[vista, rotulo\]\)/);
  assert.match(html, /tecla === "Ctrl\+K" \|\| tecla === "Ctrl\+Shift\+P"/);
  assert.match(html, /menu\.append\(miCuenta, \$\("#langBtn"\), \$\("#themeBtn"\), salir\)/);
  assert.match(html, /boton\.setAttribute\("aria-current", "page"\)/);
});

test("la cabecera de las vistas y la del lienzo usan el mismo componente", () => {
  assert.match(html, /cabecera\.classList\.add\("cabecera-programa"\)/);
  assert.match(html, /<header class="orq-barra cabecera-programa">/);
  assert.match(html, /\.es-programa #app:has\(#orquestacion\.active\) > main > \.barra-seccion \{ display:none; \}/);
  assert.match(html, /\.es-programa :focus-visible \{ outline:2px solid var\(--programa-acento\)/);
});
