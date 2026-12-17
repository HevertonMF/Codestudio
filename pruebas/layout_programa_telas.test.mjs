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

test("las pantallas del programa comparten encuadre a ancho completo, controles y cifras", () => {
  const estilos = bloque("    .es-programa {\r\n      --programa-accion", "    .es-programa .boton-programa.fantasma");
  // Estado actual aprobado: sin el ancho fijo de antes (--programa-ancho); cada
  // vista ocupa todo el ancho y solo respira por el margen del Inicio.
  assert.doesNotMatch(estilos, /--programa-ancho/);
  assert.match(estilos, /\.es-programa #app > main \{ padding:0; max-width:none; \}/);
  assert.match(estilos, /\.es-programa #app > main > \.view:not\(#editor:has\(#ide\),#orquestacion,#inicio\) \{\s*width:100%; max-width:none; margin-inline:0;\s*padding:var\(--programa-relleno\) var\(--margen-inicio-programa\);/);
  assert.match(estilos, /\.es-programa #app > main > #orquestacion\.view \{\s*width:calc\(100% - 2 \* var\(--margen-inicio-programa\)\); margin-inline:var\(--margen-inicio-programa\);/);
  assert.match(html, /\.es-programa \{ --margen-inicio-programa:32px; \}/);
  assert.match(html, /@media \(max-width:1200px\) \{\s*\.es-programa \{ --margen-inicio-programa:24px; \}/);
  assert.match(html, /@media \(max-width:640px\) \{\s*\.es-programa \{ --margen-inicio-programa:16px; \}/);
  // El Inicio también va a ancho completo, con su propio encuadre (ver la prueba siguiente).
  assert.match(html, /\.es-programa #app > main > #inicio\.view \{\s*width:100%; max-width:none; margin-inline:0; padding:24px var\(--margen-inicio-programa,32px\);/);
  // Editor con el diseño v3: franjas de trabajo y pestaña activa señaladas.
  assert.match(html, /\/\* Muse v3: franjas de trabajo y jerarquía del editor de escritorio\. \*\//);
  assert.match(html, /:root:not\(\[data-theme="light"\],\[data-theme="contrast"\]\) \.es-programa #editor \{\s*& \.ide-barra, & \.ide-rodape, & \.ide-panel-pestanas \{ background:var\(--ds-panel-elevado\); \}/);
  assert.match(html, /& \.ide-pestana\.active \{\s*background:var\(--ds-fondo\);\s*box-shadow:inset 0 4px var\(--ds-violeta\), inset 1px 0 var\(--ds-violeta\), inset -1px 0 var\(--ds-violeta\);/);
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
  // Estructura actual del Inicio nativo: dos columnas con el visual del sitio
  // (tarjetas «metro»/«card»), calendarios desplegables y el estudio del programa.
  assert.match(inicio, /const panel = textoFaseIde\("div", "", "inicio-programa"\);/);
  assert.match(inicio, /panel\.append\(principal, lateral\);/);
  assert.match(inicio, /tarjeta\(principal, "metro inicio-proyectos", "Projetos"\)/);
  assert.match(inicio, /tarjeta\(lateral, "card", "Orquestração"\)/);
  assert.match(inicio, /desplegarCalendario\("Prazos da assessoria"\)/);
  assert.match(inicio, /botonInicioPrograma\("Retomar trabalho",\s*\(\) => cambiarVista\("editor", \{ retomarTrabajo: true \}\), "inicio-atajo-calendario"\)/);
  assert.match(inicio, /desplegarCalendario\("Publicações planejadas"\)/);
  assert.match(inicio, /estudio\.id = "metroInicio";\s*estudio\.innerHTML = htmlEstudioPrograma\(\);/);
  assert.match(inicio, /detalles\.append\(textoFaseIde\("summary", t\("Modos de treino"\)\), entrenamiento\);/);
  assert.match(inicio, /void pintarOficinaInicio\(proyectos, estado, detalles\);/);
  assert.match(html, /\.es-programa #inicio \.inicio-programa \.card \{\s*background:var\(--surface\); border-color:var\(--line\);/);
  assert.match(html, /\.es-programa #inicio \.inicio-programa \.metro \{ max-width:none; padding:20px 24px 16px; \}/);
  assert.match(html, /\.es-programa #inicio \.inicio-programa \.stat-value \{\s*display:inline-block; margin:0; color:var\(--primary-2\);/);
  // «Ayer» se pinta ahora dentro del bloque de entrenamiento, con los recientes y cómo abrir.
  assert.match(inicio, /pintarAyerOficinaIde\(entrenamiento, ayer, recientes, abrir\)/);
  assert.match(inicio, /resumenTiempoProyectoIde\(primero\.id\)/);
  assert.match(inicio, /destacado\.append\(datos, botonInicioPrograma\("Abrir no editor", \(\) => abrir\(primero\), "primario"\)\)/);
  assert.match(inicio, /adm\.calendarioDesdeInicio = true/);
  assert.match(html, /\[\["inicio", "Início",/);
  for (const accion of ["abrirNuevoProyectoIde", "publicarDesdeInicioPrograma", "abrirCarpetasPcIde"]) {
    assert.ok(bloque('accionesInicio.id = "accionesInicioPrograma"', "acciones.prepend(accionesInicio").includes(accion));
  }
});
