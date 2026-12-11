import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function funcion(nombre, entorno) {
  const codigo = html.match(new RegExp(`^      ((?:async )?function ${nombre}\\([\\s\\S]*?^      })`, "m"));
  assert.ok(codigo, `Falta la función ${nombre}`);
  return runInNewContext(`(${codigo[1]})`, entorno);
}

test("El panel alcanza un 40 % en Linux y restaura la altura y el estado al salir con Esc", () => {
  const estilos = new Map(), clases = new Map();
  const atributos = new Map();
  const raiz = {
    dataset: {}, clientHeight: 1000, closest: () => ({}), querySelectorAll: () => [],
    classList: { toggle: (clase, valor) => clases.set(clase, valor) },
    style: { setProperty: (clave, valor) => estilos.set(clave, valor) }
  };
  const panel = {}, divisor = { setAttribute: (clave, valor) => atributos.set(clave, valor) };
  const boton = { setAttribute() {} };
  const elementos = {
    "#ide": raiz, ".ide-panel": panel, "#ideDivisor": divisor, "#idePublicacionModo": {},
    "#idePublicar": boton, "#ideAlternarPanel": boton
  };
  const entorno = {
    window: {}, ide: { panelAbierto: false, altoPanelComun: 220 },
    $: selector => elementos[selector], innerHeight: 1000,
    document: { documentElement: { classList: { toggle() {} } } },
    aplicarAnchoLateralIde() {}, ajustarPreviaFaseIde() {}, guardarModoIde() {}
  };
  for (const nombre of ["ajustarAlturasIde", "alternarPanelInferiorIde", "abrirPanelEjecucionIde", "alternarMaximoPanelIde", "salirVistaIde"]) {
    entorno[nombre] = funcion(nombre, entorno);
  }

  entorno.abrirPanelEjecucionIde();
  entorno.alternarMaximoPanelIde();
  assert.equal(clases.get("panel-maximizado"), false);
  assert.equal(estilos.get("--alto-panel-editor"), "220px");
  assert.equal(entorno.salirVistaIde(), false);

  entorno.window.codestudioNativo = {};
  entorno.alternarPanelInferiorIde(false);
  entorno.alternarMaximoPanelIde();
  assert.equal(panel.hidden, false);
  assert.equal(divisor.hidden, true);
  assert.equal(entorno.salirVistaIde(), true);
  assert.equal(panel.hidden, true);

  entorno.abrirPanelEjecucionIde();
  assert.equal(panel.hidden, false);
  assert.equal(atributos.get("aria-valuenow"), "400");
  assert.equal(entorno.ide.altoPanelComun, 220);
  entorno.alternarMaximoPanelIde();
  assert.equal(clases.get("panel-maximizado"), true);
  entorno.salirVistaIde();
  assert.equal(panel.hidden, false);
  assert.equal(divisor.hidden, false);
  assert.equal(estilos.get("--alto-panel-editor"), "400px");
});

test("El marcado, el comando de la paleta y el tamaño de letra tienen un gate nativo", () => {
  assert.match(html, /\$\{window\.codestudioNativo\s*\? `<div class="between ide-panel-barra"[\s\S]*?id="ideEntradasListas"[\s\S]*?id="ideEntrada" hidden[\s\S]*?: TERMINAL_EN_VIVO/);
  assert.match(html, /window\.codestudioNativo \? \[\["maximizarPanel", t\("Maximizar painel"\)/);
  assert.match(html, /\.ide\.panel-nativo :is\(#ideSalida,#ideEntrada\) \{ font:var\(--ide-letra,19px\)/);
  assert.match(html, /if \(window\.codestudioNativo\) \{\s*raiz\.classList\.add\("panel-nativo"\);\s*\$\("\.ide-panel-barra"\)\.ondblclick/);
});

test("Enter usa la ruta de entrada del PC solo en el terminal nativo", async () => {
  const proceso = { id: "1", token: "prueba" };
  const ide = { procesoSalidaPc: proceso, esperandoEntrada: true, historialEntradas: [] };
  const peticiones = [], respuestas = [];
  const entorno = {
    window: { codestudioNativo: {} }, ide, eventosEjecucion: {},
    $: () => ({ querySelector: () => ({ remove() {} }) }),
    terminalEscribir() {},
    solicitarPuenteIde: async (ruta, opciones) => {
      peticiones.push([ruta, opciones.datos.id, opciones.datos.texto, opciones.datos.finEntrada]);
    },
    enviarEntrada: linea => respuestas.push(linea)
  };
  entorno.responderTerminalPcIde = funcion("responderTerminalPcIde", entorno);
  const responder = funcion("responderTerminal", entorno);
  await responder(ide, "Ana");
  assert.deepEqual(peticiones, [["/entrada", "1", "Ana", false]]);
  assert.deepEqual(respuestas, []);
  assert.equal(ide.esperandoEntrada, false);

  entorno.window.codestudioNativo = undefined;
  ide.esperandoEntrada = true;
  await responder(ide, "Bia");
  assert.equal(peticiones.length, 1);
  assert.deepEqual(respuestas, ["Bia"]);
});
