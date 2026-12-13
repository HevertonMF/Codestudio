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

test("las pantallas del programa comparten encuadre, controles y cifras", () => {
  const estilos = bloque("    .es-programa {\r\n      --programa-accion", "    .es-programa .boton-programa.fantasma");
  assert.match(estilos, /--programa-ancho:1280px/);
  assert.match(estilos, /\.view:not\(#editor:has\(#ide\),#orquestacion\)/);
  assert.match(estilos, /max-width:var\(--programa-ancho\)/);
  assert.match(estilos, /--programa-accion:var\(--programa-texto\)/);
  assert.match(estilos, /\.stat-value,\.adm-indicador strong,\.crm-cifras strong,\.progreso-numeros dd/);
  assert.match(estilos, /\.ide-fase-dialogo,#cuentaDialog/);
  assert.match(estilos, /#admin .adm-navegacion/);
  assert.match(estilos, /#editor :is\([^\r\n]+\.ide-lateral/);
  assert.match(html, /prefers-reduced-motion:reduce[\s\S]*?\.es-programa [^\r\n]+transition-duration:\.01ms/);
});

test("Inicio nativo organiza el trabajo y conserva el entrenamiento del navegador", () => {
  const inicio = bloque("      function montarInicioPrograma()", "      function pintarAyerOficinaIde(");
  assert.match(inicio, /if \(window\.codestudioNativo\) montarInicioPrograma\(\)/);
  assert.match(inicio, /window\.codestudioNativo \? "" : .*htmlMetroInicio\(\)/);
  assert.match(inicio, /refrescarDiaCrm/);
  assert.match(inicio, /leerPlanAdmin\(\)\.agenda\.filter/);
  assert.match(inicio, /solicitarPuenteIde\("\/orquestacion"\)/);
  assert.match(inicio, /solicitarPuenteIde\("\/orquestacion\/ejecuciones"\)/);
  assert.match(inicio, /\["iniciando", "trabajando"\]\.includes/);
  assert.match(inicio, /pintarAyerOficinaIde\(seccion, ayer/);
  assert.match(inicio, /resumenTiempoProyectoIde\(primero\.id\)/);
  assert.match(inicio, /datos, botonInicioPrograma\("Abrir no editor"/);
  assert.match(inicio, /adm\.calendarioDesdeInicio = true/);
  assert.match(html, /\[\["inicio", "Início",/);
  for (const accion of ["abrirNuevoProyectoIde", "publicarDesdeInicioPrograma", "abrirCarpetasPcIde"]) {
    assert.ok(bloque('accionesInicio.id = "accionesInicioPrograma"', "acciones.prepend(accionesInicio").includes(accion));
  }
});
