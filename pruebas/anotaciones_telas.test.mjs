import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const archivo = ruta => readFileSync(new URL(ruta, import.meta.url), "utf8");
const html = archivo("../web/index.html");
const interfaz = JSON.parse(archivo("../datos/interfaz_es.json"));
const pantalla = html.slice(html.indexOf("      function montarAnotacionesPantalla("),
  html.indexOf("      function iniciarEntornoEscritorio("));

const pantallaSelector = html.slice(html.indexOf("      function selectorAnotacion("), html.indexOf("      function montarAnotacionesPantalla("));

test("monta los controles y el comando solamente en el programa nativo y con el modo activado", () => {
  // El modo anotación se activa o desactiva con «Modo de anotação da tela» en Configurações del editor (solo programa).
  assert.match(html, /const anotacionesActivas = \(\) => preferenciasIde\(\)\.anotacionesActivas !== false;/);
  assert.match(html, /campo\(seccion\(t\("Programa"\)\), "anotacionesActivas", t\("Modo de anotação da tela"\), "checkbox"\);/);
  assert.match(pantalla, /if \(!window\.codestudioNativo \|\| !anotacionesActivas\(\)\) return;/);
  assert.match(html, /if \(window\.codestudioNativo\) iniciarEntornoEscritorio\(\)/);
  assert.match(html, /anotacionesPantalla = montarAnotacionesPantalla\(acciones\)/);
  assert.match(html, /\.\.\.\(window\.codestudioNativo \? \[\s*\.\.\.destinosPrograma\(\)\.flat\(\)\.map\(\(\[vista, rotulo\]\) => \[t\(rotulo\), "", \(\) => abrirDestinoPrograma\(vista\)\]\),\s*\.\.\.\(anotacionesActivas\(\) \? \[\s*\[t\("Anotar tela"\), "Ctrl\+Shift\+A", \(\) => anotacionesPantalla\?\.alternar\(\)\]/);
  assert.match(pantalla, /#orquestacion\.active \.orq-barra-acciones/);
});

test("separa la selección de los clics del programa y permite recorrer los ancestros", () => {
  assert.match(pantalla, /escudo\.onclick/);
  assert.match(pantalla, /elementsFromPoint\(evento\.clientX, evento\.clientY\)/);
  assert.match(pantalla, /!capa\.contains\(elemento\)/);
  assert.match(pantalla, /escudo\.addEventListener\("wheel", evento => \{\s*evento\.preventDefault/);
  assert.match(pantalla, /subir\(evento\.key === "ArrowUp" \? 1 : -1\)/);
  assert.match(pantalla, /evento\.key === "Escape"/);
  assert.match(pantalla, /evento\.ctrlKey && evento\.key === "Enter"/);
});

test("prioriza selectores únicos y conserva las coordenadas CSS del elemento", () => {
  assert.match(html, /coincidencias\.length === 1 && coincidencias\[0\] === objetivo/);
  assert.match(pantallaSelector, /nodo\.id \? \["#" \+ CSS\.escape\(nodo\.id\)\][^\n]*\n[^\n]*atributos\.map[^\n]*\n.*clases\.map/);
  assert.match(html, /:nth-of-type\(/);
  assert.match(pantalla, /ventana: \{ width: innerWidth, height: innerHeight \}/);
  assert.match(pantalla, /selector, etiqueta: etiquetaElemento\(objetivo\)/);
  assert.match(pantalla, /texto\.maxLength = 4000/);
});

test("integra la captura opcional y las cinco acciones con el puente", () => {
  assert.match(pantalla, /Math\.floor\(rect\.x - 12\)/);
  assert.match(pantalla, /Math\.ceil\(rect\.y \+ rect\.height \+ 12\)/);
  assert.match(pantalla, /typeof window\.codestudioNativo\.capturarArea !== "function"\) return null/);
  assert.match(pantalla, /capturarArea\(\{ x, y, width, height \}\)/);
  assert.match(pantalla, /imagen\.length <= 6_000_000/);
  assert.match(pantalla, /datos: imagen \? \{ \.\.\.datos, imagen_base64: imagen \} : datos/);
  for (const accion of ["crear", "editar", "borrar", "estado", "limpiar_hechas"]) {
    assert.ok(pantalla.includes(`accion: "${accion}"`), accion);
  }
  assert.match(pantalla, /solicitarPuenteIde\("\/anotaciones"\)/);
  assert.match(pantalla, /error\.estado === 404 \? "Anotações ainda não disponíveis\."/);
});

test("actualiza alfileres, filtra la lista y carga recortes autenticados sin HTML de las notas", () => {
  assert.match(pantalla, /elemento \? elemento\.getBoundingClientRect\(\) : nota\.rect/);
  assert.match(pantalla, /toggle\("sin-elemento", !elemento\)/);
  assert.match(pantalla, /addEventListener\("scroll", programarGeometria, true\)/);
  assert.match(pantalla, /addEventListener\("resize", programarGeometria\)/);
  assert.match(pantalla, /nota\.vista === filtroVista\.value/);
  assert.match(pantalla, /nota\.estado === filtroEstado\.value/);
  assert.match(pantalla, /"\/pc\/anotaciones\/imagen\?id=" \+ encodeURIComponent\(id\)/);
  assert.match(pantalla, /headers: \{ "X-Codestudio-Token": token \}/);
  assert.match(pantalla, /fila\.append\(nodo\("p", nota\.texto\)/);
  assert.doesNotMatch(pantalla, /innerHTML\s*=(?!\s*iconoLucide)/);
  assert.match(html, /\.alfiler-anotacion:focus-visible/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{\s*\.es-programa :is\(\.controles-anotacion/);
});

test("incluye las traducciones del modo y mantiene CRLF al editar el HTML en CRLF", () => {
  for (const [, rotulo] of pantalla.matchAll(/\b(?:t|control|filtro)\("([^"]+)"/g)) {
    assert.ok(Object.hasOwn(interfaz, rotulo), rotulo);
  }
  if (html.includes("\r\n")) assert.doesNotMatch(html, /(?<!\r)\n/);
});
