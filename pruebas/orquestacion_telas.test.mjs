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
  assert.match(panel, /etiqueta\.textContent = nombre;/);
  assert.equal((panel.match(/innerHTML/g) || []).length, 1);
  assert.doesNotMatch(panel.match(/seccion\.innerHTML = `[\s\S]*?`;/)[0], /\b(?:datos|tarea|agente|entrada)\./);
});

test("El panel consulta el puente cada cinco segundos y solo borra tareas manuales", () => {
  assert.match(panel, /const visible = \(\) => seccion\.classList\.contains\("active"\) && !document\.hidden/);
  assert.match(panel, /if \(!visible\(\) \|\| consulta \|\| operando\) return;/);
  assert.match(panel, /clearInterval\(reloj\);\s+if \(!visible\(\)\) return;/);
  assert.match(panel, /setInterval\(consultar, 5000\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion"\)/);
  assert.match(panel, /solicitarPuenteIde\("\/orquestacion", \{ datos: cambio \}\)/);
  assert.match(panel, /if \(tarea\.origen === "manual"\)[\s\S]*?accion: "borrar", id: tarea\.id/);
  assert.match(panel, /confirm\(t\("Apagar esta tarefa\?"\), tarea\.titulo, \(\) => actuar/);
  assert.doesNotMatch(panel, /localStorage|EXAMPLE_TASKS/);
});
