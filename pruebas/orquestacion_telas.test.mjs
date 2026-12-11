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
  assert.match(panel, /etiqueta\.replaceChildren\(nodo\("strong", nombre, "orq-nombre"\), \.\.\.tarjeta\)/);
  assert.equal((panel.match(/innerHTML/g) || []).length, 1);
  assert.doesNotMatch(panel.match(/seccion\.innerHTML = `[\s\S]*?`;/)[0], /\$\{\s*(?:datos|tarea|agente|entrada)\./);
});

test("El panel consulta el puente cada cinco segundos y solo borra tareas manuales", () => {
  assert.match(panel, /const visible = \(\) => seccion\.classList\.contains\("active"\) && !document\.hidden/);
  assert.match(panel, /if \(!visible\(\) \|\| consulta \|\| operando\) return;/);
  assert.match(panel, /clearInterval\(reloj\);\s+if \(!visible\(\)\) \{\s+cancelAnimationFrame\(cuadroOrbita\);\s+cuadroOrbita = 0;\s+return;/);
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

test("El canvas JARVIS sigue los nodos HTML y respeta el movimiento reducido", () => {
  assert.match(panel, /<canvas class="orq-lienzo" aria-hidden="true"><\/canvas>\s+<div class="orq-plano"/);
  assert.match(html, /#orquestacion \.orq-lienzo \{[^}]*pointer-events:none/);
  assert.match(panel, /agente\.actual = \{ x, y \};[\s\S]*?agente\.boton\.style\.top[\s\S]*?solicitarDibujoOrbita\(\)/);
  assert.match(panel, /marco\.width \* agente\.actual\.x/);
  assert.match(panel, /fondo\.addColorStop\(0, "#22243b"\);\s+fondo\.addColorStop\(1, "#101520"\)/);
  assert.match(panel, /i < 145; i\+\+/);
  assert.match(panel, /matchMedia\("\(prefers-reduced-motion: reduce\)"\)/);
  assert.match(panel, /const animarLinea = boton\.hasAttribute\("data-en-accion"\) && !movimientoReducido\.matches;/);
  assert.match(panel, /if \(animarLinea\) \{[\s\S]*?j < 3; j\+\+/);
  assert.match(panel, /const enlace = contexto\.createLinearGradient\(cx, cy, x, y\)/);
  assert.match(panel, /if \(moverParticulas\) solicitarDibujoOrbita\(\)/);
  assert.doesNotMatch(panel, /animateMotion|orq-trayectorias/);
});

test("La órbita reproduce la captura y muestra los totales reales por agente", () => {
  assert.match(panel, /Orquestrador orbital[\s\S]*?data-orq-reponer[\s\S]*?data-orq-estado[\s\S]*?Arrasta as bolas/);
  assert.match(panel, /contexto\.setLineDash\(\[9, 16\]\);\s+contexto\.strokeRect/);
  assert.match(panel, /boton\.append\(satelites\)/);
  assert.match(html, /width:clamp\(54px,15\.25cqi,180px\)/);
  assert.match(panel, /contarTareas\(datos\.tareas\.filter\(tarea => tarea\.agente === id\)\)/);
  assert.match(panel, /\{total\} tarefas minhas · \{activas\} em ação/);
  assert.match(panel, /Todas as tarefas[\s\S]*?data-orq-progreso-total[\s\S]*?data-orq-tareas/);
});

test("El acabado anima los agentes activos y desactiva el movimiento según la preferencia del usuario", () => {
  assert.match(panel, /boton\.toggleAttribute\("data-en-accion", !boton\.hidden && animacion === "trabajando"\s+&& \(estado === "trabajando" \|\| \(animacionManual && estado === "espera"\)\)/);
  assert.match(html, /#orquestacion \.orq-esfera \{[\s\S]*?conic-gradient/);
  assert.match(html, /#orquestacion \.orq-nodo\[data-en-accion\] \.orq-satelites \{[^}]*animation:orquestacion-giro/);
  assert.match(html, /@media \(prefers-reduced-motion: reduce\) \{\s+#orquestacion \.orq-nodo\[data-en-accion\] \.orq-esfera::after,\s+#orquestacion \.orq-nodo\[data-en-accion\] \.orq-satelites \{ animation:none;/);
  assert.match(html, /#orquestacion \.orq-etiqueta \{[^}]*backdrop-filter:blur\(12px\)/);
});
