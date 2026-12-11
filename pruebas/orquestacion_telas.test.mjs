import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const panel = html.slice(html.indexOf("      function crearOrquestacion("), html.indexOf("      let sincronizarOrquestacion;"));

test("Orquestación se instala en la barra y la paleta del programa", () => {
  assert.match(html, /if \(window\.codestudioNativo\) iniciarEntornoEscritorio\(\)/);
  assert.match(html, /\["orquestacion", "orquestacion", "Orquestração"\]/);
  assert.match(html, /vista === "orquestacion"\) && !window\.codestudioNativo\) return/);
  assert.match(html, /window\.codestudioNativo \? \[\[t\("Orquestração"\), "", \(\) => cambiarVista\("orquestacion"\)\]\]/);
  assert.doesNotMatch(html, /<section[^>]*id="orquestacion"/);
});

test("El panel inserta los datos de la tarea y la actividad como texto", () => {
  assert.match(html, /function textoFaseIde\([^)]*\) \{\s+const nodo = document\.createElement\(etiqueta\);\s+nodo\.className = clase;\s+nodo\.textContent = texto;/);
  assert.match(panel, /const nodo = textoFaseIde;/);
  assert.match(panel, /nodo\("strong", tarea\.titulo\)/);
  assert.match(panel, /nodo\("p", tarea\.detalle,/);
  assert.match(panel, /nodo\("p", entrada\.texto,/);
  assert.match(panel, /identificacion\.append\(nodo\("strong", nombre, "orq-nombre"\), nodo\("span", descripcion, "orq-papel"\)\)/);
  assert.equal((panel.match(/innerHTML/g) || []).length, 1);
  assert.doesNotMatch(panel.match(/seccion\.innerHTML = `[\s\S]*?`;/)[0], /\$\{\s*(?:datos|tarea|agente|entrada)\./);
});

test("El panel consulta el puente cada cinco segundos y solo borra tareas manuales", () => {
  assert.match(panel, /const visible = \(\) => seccion\.classList\.contains\("active"\) && !document\.hidden/);
  assert.match(panel, /if \(!visible\(\) \|\| consulta \|\| operando\) return;/);
  assert.match(panel, /clearInterval\(reloj\);\s+if \(!visible\(\)\) \{\s+cancelAnimationFrame\(cuadroOrbita\);\s+cuadroOrbita = 0;\s+conexiones\.pauseAnimations\(\);\s+return;/);
  assert.match(panel, /setInterval\(consultar, 5000\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion"\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion", \{ datos: cambio \}\)/);
  assert.match(panel, /if \(tarea\.origen === "manual"\)[\s\S]*?accion: "borrar", id: tarea\.id/);
  assert.match(panel, /confirm\(t\("Apagar esta tarefa\?"\), tarea\.titulo, \(\) => actuar/);
  assert.doesNotMatch(panel, /localStorage|EXAMPLE_TASKS/);
});

test("El panel muestra las tareas, la órbita, los contadores y la actividad de Muse", () => {
  assert.match(panel, /<h1>CODE<span>STUDIO<\/span>[\s\S]*?id="marco-orbita"[\s\S]*?class="filtros"[\s\S]*?id="lista-tareas"[\s\S]*?class="contadores"[\s\S]*?id="actividad"/);
  assert.match(panel, /porcentajes = \{ fila: 0, delegando: 25, ejecutando: 50, resuelto: 100 \}/);
  assert.match(panel, /relleno\.style\.width = `\$\{porcentaje\}%`/);
  assert.match(panel, /navigator\.clipboard\.writeText\(\[prompt, tarea\.detalle\]/);
});

test("El selector parte del estado real y el cambio manual solo ajusta la animación", () => {
  assert.match(panel, /conocidos\.some\(id => porAgente\(id\)\.estado === "trabajando"\)/);
  assert.match(panel, /if \(real !== estadoReal\) \{\s+estadoReal = animacion = real;\s+selectorEstado\.value = real;/);
  assert.match(panel, /selectorEstado\.onchange = \(\) => \{\s+animacion = selectorEstado\.value;\s+animacionManual = true;\s+actualizarAnimacionOrbita\(\);\s+\};/);
  assert.match(panel, /boton\.onpointerup[\s\S]*?boton\.onkeydown[\s\S]*?accion: "posiciones"/);
  assert.match(panel, /accion: "reponer"/);
});

test("El traspaso de tareas manuales crea en el destino y luego resuelve la anterior", () => {
  assert.match(panel, /if \(tarea\.origen === "manual"\) \{[\s\S]*?actuar\(\{ accion: "crear", titulo: tarea\.titulo, agente \}, tarea\.id\)/);
  assert.match(panel, /await solicitarPuenteIde\("\/orquestacion", \{ datos: cambio \}\);[\s\S]*?if \(idAnterior\)[\s\S]*?accion: "mover", id: idAnterior, fase: "resuelto"/);
});

test("Las curvas SVG siguen los nodos y animan las partículas solo cuando corresponde", () => {
  assert.match(panel, /<canvas class="orq-lienzo" aria-hidden="true"><\/canvas>\s+<svg class="orq-conexiones" aria-hidden="true" focusable="false">/);
  assert.match(html, /#orquestacion \.orq-lienzo, #orquestacion \.orq-conexiones \{[^}]*pointer-events:none/);
  assert.match(panel, /agente\.actual = \{ x, y \};[\s\S]*?agente\.boton\.style\.top[\s\S]*?solicitarDibujoOrbita\(\)/);
  assert.match(panel, /marco\.width \* agente\.actual\.x/);
  assert.match(panel, /const trazado = `M \$\{x1\} \$\{y1\} C /);
  assert.match(panel, /salida\.setAttribute\("cx", x1\);[\s\S]*?entrada\.setAttribute\("cx", x2\)/);
  assert.match(panel, /"linearGradient", \{ id: idGradiente, gradientUnits: "userSpaceOnUse" \}/);
  assert.match(panel, /const enAccion = visible && agente\.boton\.hasAttribute\("data-en-accion"\) && !movimientoReducido\.matches;/);
  assert.match(panel, /if \(enAccion\) movimiento\.beginElement\(\);\s+else movimiento\.endElement\(\);/);
  assert.match(html, /@keyframes orquestacion-trazo \{ to \{ stroke-dashoffset:-100;/);
});

test("La órbita reproduce la captura y muestra los totales reales por agente", () => {
  assert.match(panel, /Orquestrador orbital[\s\S]*?data-orq-reponer[\s\S]*?data-orq-estado[\s\S]*?Arrasta as bolas/);
  assert.match(html, /radial-gradient\(circle,#9eb7ed35 .85px,transparent 1.15px\) center \/ 22px 22px/);
  assert.match(panel, /i < 145; i\+\+/);
  assert.match(panel, /cabecera\.append\(icono, identificacion\);[\s\S]*?etiqueta\.replaceChildren\(cabecera, campos, nodo\("strong", estado, "orq-estado"\)\)/);
  assert.match(panel, /boton\.append\(satelites\)/);
  assert.match(html, /width:min\(clamp\(120px,16vmin,180px\),17cqh,24cqi\)/);
  assert.match(panel, /contarTareas\(datos\.tareas\.filter\(tarea => tarea\.agente === id\)\)/);
  assert.match(panel, /\{total\} tarefas minhas · \{activas\} em ação/);
  assert.match(panel, /Todas as tarefas[\s\S]*?data-orq-progreso-total[\s\S]*?data-orq-tareas/);
});

test("El acabado anima los agentes activos y desactiva el movimiento según la preferencia del usuario", () => {
  assert.match(panel, /boton\.toggleAttribute\("data-en-accion", !boton\.hidden && animacion === "trabajando"\s+&& \(estado === "trabajando" \|\| \(animacionManual && estado === "espera"\)\)/);
  assert.match(html, /#orquestacion \.orq-esfera \{[\s\S]*?conic-gradient/);
  assert.match(html, /#orquestacion \.orq-nodo\[data-en-accion\] \.orq-satelites \{[^}]*animation:orquestacion-giro/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{\s+#orquestacion \.orq-nodo\[data-en-accion\] \.orq-esfera::after,\s+#orquestacion \.orq-nodo\[data-en-accion\] \.orq-satelites,\s+#orquestacion \.orq-conexion\[data-en-accion\] \.orq-curva-pulso \{ animation:none;/);
});

test("El vidrio líquido cubre las tarjetas y los controles con alternativa opaca", () => {
  assert.match(panel, /class="controles orq-barra-vidrio orq-vidrio"[\s\S]*?data-orq-reponer[\s\S]*?data-orq-estado[\s\S]*?data-orq-letra/);
  assert.match(panel, /agente\.etiqueta = nodo\("span", "", "orq-etiqueta orq-vidrio"\)/);
  assert.match(panel, /nodo\("li", "", "tarea orq-vidrio"\)/);
  assert.match(panel, /botonPanel\(nombre, \(\) => seleccionarAgente\(id\), "orq-vidrio"\)/);
  assert.match(html, /#orquestacion \.orq-vidrio \{[^}]*border-color:#ffffff57 #ffffff30 #ffffff20;[^}]*background:#172437;/);
  assert.match(html, /#orquestacion \.orq-vidrio::before \{[^}]*linear-gradient\(180deg/);
  assert.match(html, /@supports \(backdrop-filter:blur\(20px\)\) \{\s+#orquestacion \.orq-vidrio \{[^}]*backdrop-filter:blur\(20px\) saturate\(170%\)/);
  assert.match(html, /#orquestacion button\.orq-vidrio:active:not\(:disabled\)[\s\S]*?scale:\.98;/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{\s+#orquestacion \.orq-vidrio,[\s\S]*?scale:1;/);
});

test("El estado tiene un sello propio con texto indivisible", () => {
  const sello = html.match(/#orquestacion \.orq-estado \{([^}]+)\}/)[1];
  assert.match(sello, /border-radius:999px/);
  assert.match(sello, /white-space:nowrap/);
  assert.doesNotMatch(sello, /overflow-wrap|word-break/);
  assert.match(html, /data-estado="espera"\] \.orq-estado \{ --color-estado:var\(--codex\);/);
  assert.match(html, /data-estado="trabajando"\] \.orq-estado \{ --color-estado:var\(--tinte-vidrio\);/);
});

test("El escenario se ajusta al espacio visible y reserva los bordes para el arrastre", () => {
  assert.match(html, /height:clamp\(520px,calc\(100dvh - var\(--alto-cabecera-orq, 200px\)\),760px\)/);
  assert.match(panel, /orbita\.getBoundingClientRect\(\)\.top \+ principal\.scrollTop/);
  assert.match(panel, /const halo = radio \* 1\.3 \+ 8/);
  assert.match(panel, /const tarjeta = radio \+ 12 \+ etiqueta\.offsetHeight/);
  assert.match(panel, /lateral = Math.max\(lateral, halo, etiqueta\.offsetWidth \/ 2 \+ 8\)/);
  assert.match(panel, /inferior = Math.max\(inferior, halo, id === "code" \? 0 : tarjeta \+ 8\)/);
  assert.match(panel, /x: limite\(arrastre\.inicial\.x \+ dx \/ plano\.clientWidth\), y: limite\(arrastre\.inicial\.y \+ dy \/ plano\.clientHeight\)/);
  assert.match(panel, /x: limite\(x \+ paso\[0\]\), y: limite\(y \+ paso\[1\]\)/);
  assert.match(panel, /posiciones: \{ \.\.\.datos\.posiciones, \[id\]: nueva \}/);
});
