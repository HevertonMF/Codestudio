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

test("El editor usa un plano SVG con los seis nodos y cinco conexiones", () => {
  assert.match(panel, /<svg class="orq-conexiones"/);
  assert.match(panel, /\[\["inicio", "code"\], \.\.\.trabajadores.map\(id => \["code", id\]\)\]/);
  assert.match(panel, /const trabajadores = \["claude", "codex", "gemini", "ollama"\]/);
  assert.match(panel, /M \$\{x1\} \$\{y1\} C /);
  assert.match(panel, /toggleAttribute\("data-activa", porAgente\(destino\)\?\.estado === "trabajando"\)/);
  assert.doesNotMatch(panel, /marco-orbita|orq-esfera|<canvas|React/);
});

test("El lienzo se encuadra, admite zoom y pan y dibuja el minimapa", () => {
  assert.match(html, /#app #orquestacion\.view \{[^}]*height:100%; overflow:hidden/);
  assert.match(html, /background-image:radial-gradient\(circle,#9eb7ed50/);
  assert.match(panel, /addEventListener\("wheel"[^]*?\{ passive: false \}/);
  assert.match(panel, /if \(punteros.size === 2\) \{[^}]*zoom\(distancia/s);
  assert.match(panel, /camara\.x = arrastre\.camaraX \+ dx/);
  assert.match(panel, /rectangulo\(ventanaMapa, vx, vy, ancho, alto\)/);
  assert.match(panel, /mapa.onclick = evento => \{[^]*?centrar\(/);
});

test("El arrastre y las flechas guardan coordenadas del plano en el puente", () => {
  assert.match(panel, /arrastre.original.x \+ dx \/ camara.escala/);
  assert.match(panel, /boton.onkeydown[^]*?guardarPosicion\(id, \{ x: x \+ dx, y: y \+ dy \}\)/);
  assert.match(panel, /accion: "posiciones", posiciones: \{ \.\.\.datos.posiciones, \[id\]: nueva \}/);
  assert.match(panel, /guardada.x >= 0 && guardada.x <= 1 && guardada.y >= 0 && guardada.y <= 1/);
  assert.match(panel, /if \(bloqueado \|\| operando \|\| !datos/);
});

test("Los paneles permiten buscar agentes, soltar un agente y filtrar tareas por fase", () => {
  assert.match(panel, /type="search" data-orq-busqueda/);
  assert.match(panel, /boton.ondragstart[^]*?escena.ondrop[^]*?abrirCreacion\(id, control\("agregar"\)\)/);
  assert.match(panel, /formulario.elements.agente.value = id/);
  assert.match(panel, /actuar\(\{ accion: "crear", titulo, agente \}\)/);
  assert.match(panel, /\(!filtroFase \|\| tarea.fase === filtroFase\)/);
  assert.match(panel, /actuales.slice\(0, 3\)/);
  assert.match(panel, /actuales.length - 3/);
});

test("Los valores del puente se insertan como texto", () => {
  assert.match(html, /function textoFaseIde\([^)]*\) \{\s+const nodo = document\.createElement\(etiqueta\);\s+nodo\.className = clase;\s+nodo\.textContent = texto;/);
  assert.match(panel, /nodo\("strong", tarea.titulo\)/);
  assert.match(panel, /nodo\("span", tarea.titulo\)/);
  assert.match(panel, /nodo\("p", tarea.detalle,/);
  assert.match(panel, /nodo\("p", entrada.texto,/);
  assert.match(panel, /nodo\(clase \? "span" : "small", papel,/);
  assert.equal((panel.match(/innerHTML/g) || []).length, 1);
});

test("El puente se consulta cada cinco segundos y conserva las acciones de tareas", () => {
  assert.match(panel, /clearInterval\(reloj\);\s+if \(!visible\(\)\) return;/);
  assert.match(panel, /setInterval\(consultar, 5000\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion"\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion", \{ datos: cambio \}\)/);
  assert.match(panel, /if \(tarea.origen === "manual"\) acciones.append[^]*?accion: "borrar", id: tarea.id/);
  assert.match(panel, /actuar\(\{ accion: "crear", titulo: tarea.titulo, agente \}, tarea.id\)/);
  assert.match(panel, /accion: "mover", id: idAnterior, fase: "resuelto"/);
  assert.match(panel, /navigator.clipboard.writeText\(\[prompt, tarea.detalle\]/);
});

test("El vidrio tiene reflejos y las aristas respetan el movimiento reducido", () => {
  assert.match(html, /backdrop-filter:blur\(20px\) saturate\(170%\)/);
  assert.match(html, /#orquestacion \.orq-vidrio::before \{[^}]*linear-gradient/);
  assert.match(html, /#orquestacion :focus-visible \{[^}]*outline:2px solid/);
  assert.match(html, /@media \(prefers-reduced-motion:reduce\) \{\s+#orquestacion \.orq-curva\[data-activa\] \{ animation:none/);
});
