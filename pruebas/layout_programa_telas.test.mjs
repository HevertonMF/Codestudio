import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { runInNewContext } from "node:vm";

const htmlCrudo = readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
const html = htmlCrudo.replace(/\r\n/g, "\n");
const bloque = (inicio, fin) => html.slice(html.indexOf(inicio), html.indexOf(fin));

test("la apertura solo aparece en el Editor al cargar, con el Code de cuerpo entero", () => {
  // al abrir la app no hay tarjeta ni pasos: #entrada vuelve al simbolo minimo
  // y la tarjeta nace dentro de la vista Editor (htmlAperturaEditor)
  assert.match(html, /<div id="entrada"[^>]*><p class="cargando">⌘<\/p><\/div>/);
  assert.doesNotMatch(html, /#entrada:has\(\.apertura\)/);
  assert.match(html, /function htmlAperturaEditor\(\)/);
  assert.match(html, /id="editorApertura"[^>]*hidden/);
  assert.match(html, /class="apertura-tarjeta luz-cursor"/);
  // el robotito es el Code: cabeza de terminal con > violeta y _ ciano,
  // cuerpo negro pequeno con brazos y piernas (dibujo a partir de codi.svg)
  assert.match(html, /class="apertura-code"[^>]*aria-label="Code"/);
  assert.match(html, /M80 92l26 20-26 20"[^>]*stroke="#A78BFA"/);
  assert.match(html, /M140 132h36"[^>]*stroke="#22D3EE"/);
  assert.match(html, /class="apertura-cuerpo"/);
  assert.match(html, /class="apertura-brazo"/);
  assert.match(html, /class="apertura-pierna"/);
  for (const paso of ["puente", "proyecto", "editor"]) {
    assert.match(html, new RegExp(`data-paso-apertura="${paso}"`));
  }
  assert.match(html, /t\("A ligar à ponte…"\)/);
  assert.match(html, /t\("A abrir o projeto…"\)/);
  assert.match(html, /t\("Editor pronto"\)/);
  // fondo con rejilla, brillo y ondas del Inicio; tarjeta de vidrio, solo Editor
  const apertura = bloque("    /* Apertura (Heverton", "    /* Vidrio violeta");
  assert.match(apertura, /#editor \.apertura \{/);
  assert.match(apertura, /url\(ondas\.svg\)/);
  assert.match(apertura, /\.apertura-tarjeta \{[^}]*border-radius:24px/);
  assert.match(apertura, /prefers-reduced-motion: reduce/);
  assert.match(html, /SELECTOR_LUZ = "[^"]*\.apertura-tarjeta/);
  // pasos ligados a marcos reales, sin porcentaje inventado, y la cuenta ya
  // no enciende pasos ni vigila la apertura al arrancar la app
  assert.match(html, /pasoApertura\("puente"\)/);
  assert.match(html, /pasoApertura\("proyecto"\)/);
  assert.match(html, /pasoApertura\("editor"\)/);
  assert.doesNotMatch(html, /data-paso-apertura[^<]*<span[^>]*>[^<]*%/);
  const cuenta = bloque("      async function iniciarCuenta()", "      function avisoSinRedIde()");
  assert.doesNotMatch(cuenta, /vigilarApertura|pasoApertura/);
  // pintar dos veces en DOM falso: fuera del Editor no aparece; dentro si,
  // marca hecho sin duplicar, avisa a los 8 s y se oculta al terminar
  const [codigo] = html.match(/      let relojApertura[\s\S]*?\n      function mostrarEntrada/);
  const pasos = ["puente", "proyecto", "editor"].map(nombre => ({
    nombre, clases: new Set(), dataset: {},
    classList: { add(c) { this.dueno.clases.add(c); }, remove(c) { this.dueno.clases.delete(c); }, contains(c) { return this.dueno.clases.has(c); } },
    setAttribute() {}, querySelector: () => ({ textContent: nombre }),
  }));
  pasos.forEach(paso => { paso.classList.dueno = paso; });
  const aviso = { hidden: true, textContent: "" };
  const caja = { hidden: true };
  const vistaEditor = { activa: false, classList: { contains: () => vistaEditor.activa } };
  let temporizador = null;
  const f = runInNewContext(`
    const $ = s => s === "#aperturaEspera" ? aviso : s === "#editorApertura" ? caja : s === "#editor" ? vistaEditor : null;
    const document = { querySelector: s => { const paso = pasos.find(p => s.includes('"' + p.nombre + '"')) || pasos.find(p => !p.clases.has("hecho")) || null; return paso && s.endsWith("span") ? { textContent: paso.nombre } : paso; },
      querySelectorAll: () => pasos };
    const t = (texto, v = {}) => texto.replace("{paso}", v.paso ?? "");
    const tokenPuenteIde = () => "token";
    const setTimeout = fn => { temporizador = fn; return 1; };
    const clearTimeout = () => {};
    ${codigo.replace(/\n      function mostrarEntrada$/, "")}
    ({ pasoApertura, vigilarApertura, mostrarAperturaEditor, ocultarAperturaEditor })`,
    { pasos, aviso, caja, vistaEditor, set temporizador(v) { temporizador = v; } });
  for (let vez = 0; vez < 2; vez++) {
    f.mostrarAperturaEditor();
    assert.equal(caja.hidden, true, "fuera del Editor no aparece");
  }
  vistaEditor.activa = true;
  for (let vez = 0; vez < 2; vez++) {
    f.mostrarAperturaEditor();
    assert.equal(caja.hidden, false, "en el Editor cargando si aparece");
    assert.equal(pasos.filter(p => p.clases.has("hecho")).length, 1, "puente hecho una sola vez");
  }
  assert.ok(temporizador, "aviso de espera programado a los 8 s");
  temporizador();
  assert.equal(aviso.hidden, false);
  assert.match(aviso.textContent, /Ainda a preparar: proyecto/);
  f.ocultarAperturaEditor();
  assert.equal(caja.hidden, true);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["A ligar à ponte…"], "Conectando con el puente…");
  assert.equal(local["A abrir o projeto…"], "Abriendo el proyecto…");
  assert.equal(local["Editor pronto"], "Editor listo");
});
test("la base y la barra única se activan solo con el puente nativo", () => {
  // el repo puede llegar en LF (CI) o CRLF (PC de Heverton): nunca mezclados
  assert.ok(!htmlCrudo.includes("\r") || !/(?<!\r)\n/.test(htmlCrudo), "saltos de línea mezclados");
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
  const estilos = bloque("    .es-programa {\n      --programa-accion", "    .es-programa .boton-programa.fantasma");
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

test("colores del DESIGN: Ejecutar violeta y Publicar verde agua, tamaños de hoy", () => {
  // decisión de Heverton (2026-12-17): colores del DESIGN, tamaños actuales sin tocar
  assert.match(html, /#ideEjecutar:not\(:disabled\) \{ background:var\(--ed-violeta\); color:var\(--ed-sobre-violeta\); border-color:var\(--ed-violeta\); font-weight:700; \}/);
  assert.match(html, /#ideEjecutar:not\(:disabled\):hover \{ background:var\(--ed-violeta\); border-color:var\(--ed-sobre-violeta\); outline:2px solid var\(--ed-sobre-violeta\); outline-offset:-4px; \}/);
  assert.match(html, /#ideEjecutar:not\(:disabled\) svg \{ color:var\(--ed-sobre-violeta\); \}/);
  assert.match(html, /#idePublicar:not\(:disabled,\[aria-pressed="true"\]\) \{ background:var\(--ed-verde-agua\); color:var\(--ed-sobre-verde\); border-color:var\(--ed-verde-agua\); font-weight:700; \}/);
  assert.match(html, /#idePublicar:not\(:disabled,\[aria-pressed="true"\]\):hover \{ outline:2px solid var\(--ed-sobre-verde\); outline-offset:-4px; \}/);
  // la inversión anterior no vuelve: Ejecutar nunca verde agua, Publicar nunca violeta
  assert.doesNotMatch(html, /#ideEjecutar:not\(:disabled\)[^}]*--ed-verde-agua/);
  assert.doesNotMatch(html, /#idePublicar:not\(:disabled,\[aria-pressed="true"\]\)[^}]*--ed-violeta/);
  // tamaños de hoy intactos: Ejecutar 30px en la barra, Publicar 22px en el pie
  assert.match(html, /#editor #ide \.ide-barra \.btn\.small \{ min-height:30px; padding:3px 7px; white-space:nowrap; \}/);
  assert.match(html, /#editor \.ide-rodape #idePublicar \{ flex:none; box-sizing:border-box; height:22px; min-height:22px; margin:0; padding:0 9px;/);
});

test("estilo vidrio violeta: solo acabado en tema oscuro, sin tocar función ni tamaños", () => {
  // Heverton (2026-12-18): estilo de la referencia (vidrio oscuro, borde fino,
  // brillo violeta) en todo lo que se pueda; claro y contraste quedan fuera.
  const vidrio = bloque("    /* Vidrio violeta", "  </style>");
  assert.ok(vidrio.length > 500, "bloque de vidrio presente");
  assert.match(vidrio, /:root:not\(\[data-theme="light"\],\[data-theme="contrast"\]\)/);
  assert.doesNotMatch(vidrio, /data-theme="light"\] [^{]*\{[^}]*backdrop-filter/);
  // fondo con profundidad, rejilla fina y brillo violeta contenido
  assert.match(vidrio, /body:has\(#editor\.active, #admin\.active\) \{[^}]*radial-gradient\(900px 520px at 50% -10%, rgba\(107, 94, 255, \.22\), transparent 70%\)/);
  assert.match(vidrio, /linear-gradient\(rgba\(180, 200, 255, \.045\) 1px, transparent 1px\)/);
  // paneles y tarjetas de vidrio: borde fino claro y esquinas redondeadas
  assert.match(vidrio, /:is\(#editor, #admin\) :is\(\.card, \.adm-paso, \.adm-previa, \.adm-proyecto\) \{[^}]*border:1px solid rgba\(180, 200, 255, \.16\); border-radius:18px;/);
  // botones: píldora, primario violeta con brillo, secundario de vidrio
  assert.match(vidrio, /:is\(#editor, #admin\) \.btn \{ border-radius:999px; \}/);
  assert.match(vidrio, /:is\(#editor, #admin\) \.btn\.primary:not\(:disabled\) \{[^}]*linear-gradient\(135deg, #7c3aed, #6b5eff\);[^}]*box-shadow:0 8px 28px rgba\(107, 94, 255, \.45\)/);
  assert.match(vidrio, /:is\(#editor, #admin\) \.btn:not\(\.primary, \.danger, \.ghost\):not\(:disabled\) \{[^}]*rgba\(20, 33, 60, \.55\)/);
  // Ejecutar violeta con brillo y Publicar verde agua con brillo, colores de siempre
  assert.match(vidrio, /#ideEjecutar:not\(:disabled\) \{ box-shadow:0 6px 24px rgba\(107, 94, 255, \.5\); \}/);
  assert.match(vidrio, /#idePublicar:not\(:disabled,\[aria-pressed="true"\]\) \{ box-shadow:0 6px 24px rgba\(61, 255, 192, \.35\); \}/);
  // el código sigue legible: sin brillo ni transparencia sobre el texto
  assert.doesNotMatch(vidrio, /CodeMirror[^}]*backdrop-filter/);
  // rendimiento: blur solo en diálogos y menús, nunca en paneles grandes
  assert.match(vidrio, /body:has\(#editor\.active, #admin\.active\) dialog,\s*:root[^{]*:is\(#editor, #admin\) \.ide-menu-lista \{ backdrop-filter:blur\(14px\) saturate\(1\.2\); \}/);
  assert.doesNotMatch(vidrio, /\.card[^}]*backdrop-filter/);
  // refuerzo solo del Editor (2026-12-18): en su PC el vidrio no se veia;
  // fondo propio con rejilla y brillo, paneles separados y activo violeta claro
  assert.match(vidrio, /\.es-programa #editor\.active \{[^}]*radial-gradient\(1100px 620px at 50% -12%, rgba\(107, 94, 255, \.34\)/);
  assert.match(vidrio, /#editor :is\(\.ide-actividad, \.ide-lateral, \.ide-barra, \.ide-zoom, \.ide-pestanas, \.ide-panel, \.ide-panel-barra, \.ide-rodape, \.ide-chat\) \{[^}]*linear-gradient\(165deg, rgba\(62, 80, 140, \.62\), rgba\(18, 28, 54, \.88\)\)/);
  assert.match(vidrio, /#editor \.ide-pestana\.active \{[^}]*linear-gradient\(135deg, rgba\(124, 58, 237, \.55\), rgba\(107, 94, 255, \.34\)\)/);
  assert.match(vidrio, /#editor \.ide-fila\.active \{[^}]*box-shadow:inset 3px 0 0 #a78bfa/);
  assert.match(vidrio, /#editor :is\(\.btn:not\(\.primary, \.danger, \.ghost\), \.boton-programa:not\(\.primario, \.fantasma\)\):not\(:disabled\) \{[^}]*rgba\(64, 82, 140, \.72\)/);
  // como esta hoy (Heverton): ni una propiedad de disposicion en el bloque
  // solo Editor y Publicaciones: la Orquestracion y el resto quedan como hoy
  assert.doesNotMatch(vidrio, /#orquestacion|#inicio|#entrada|\.nav-btn|\.problem-card|\.mode\b/);
  // efectos del Inicio reutilizados: luz que sigue el raton y borde que gira
  assert.match(html, /const SELECTOR_LUZ = "[^"]*#editor \.ide, #admin \.adm-paso, #admin \.adm-previa, #admin \.adm-proyecto, #orquestacion \.orq-nodo, #orquestacion \.orq-panel, \.apertura-tarjeta";/);
  assert.match(html, /\.luz-cursor:hover::after \{ opacity: 1; animation: girarBorde 4s linear infinite; \}/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{ \.luz-cursor:hover::after \{ animation: none; \} \}/);
  assert.doesNotMatch(vidrio, /(?:^|[;{]\s*)(?:width|height|min-height|min-width|max-width|padding|margin|display|position|top|left|right|bottom|font-size|font|gap|grid|flex|transform|inset)[\w-]*\s*:/m);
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
