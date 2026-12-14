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

test("Terminal y Salida alternan la pestaña elegida y solo Salida se maximiza", () => {
  const ide = { panel: "previa", previaAmpliada: true, panelAbierto: false };
  const entorno = {
    ide, window: {},
    mostrarPanelIde(panel) { ide.panel = panel; },
    ajustarAlturasIde() {}, guardarModoIde() {}
  };
  for (const nombre of ["mostrarPanelBarraIde", "alternarPanelInferiorIde"]) {
    entorno[nombre] = funcion(nombre, entorno);
  }

  entorno.mostrarPanelBarraIde("terminal");
  assert.equal(ide.panel, "previa");
  entorno.window.codestudioNativo = {};
  entorno.mostrarPanelBarraIde("terminal");
  assert.equal(ide.panel, "terminal");
  assert.equal(ide.panelAbierto, true);
  assert.equal(ide.panelMaximizado, false);
  assert.equal(ide.previaAmpliada, false);
  entorno.mostrarPanelBarraIde("salida");
  assert.equal(ide.panel, "salida");
  assert.equal(ide.panelMaximizado, true);
  entorno.mostrarPanelBarraIde("salida");
  assert.equal(ide.panelAbierto, false);
  assert.equal(ide.panelMaximizado, false);
});

test("El programa conserva los modos guardados y coloca el panel en la columna del código", () => {
  assert.match(html, /est\.panelAbierto = guardado\?\.panelAbierto \?\? \(!window\.codestudioNativo/);
  assert.match(html, /window\.codestudioNativo && c\.id === "editor"\) \{\s*\$\("#ide"\)\.classList\.add\("panel-en-columna"\);\s*\$\("#ide \.ide-centro"\)\.append\(\$\("#ideDivisor"\), \$\("#idePanel"\)\)/);
  assert.match(html, /"terminalAlternar"[^\n]*\["Ctrl\+`"\], alternarTerminalBarraIde/);
  assert.match(html, /const panel = window\.codestudioNativo \? "salida" : "terminal";\s*if \(ide\.panel !== panel\) mostrarPanelIde\(panel\);\s*abrirPanelEjecucionIde\(\)/);
  assert.match(html, /\.panel-en-columna \.ide-lateral \{ min-height:0; overflow:auto; \}/);
});

test("la fila de proyectos ya no se muestra: el selector vive en la cabecera de la lateral", () => {
  const uno = { id: "uno", ruta: "/proyectos/uno", nombre: "Uno" };
  const dos = { id: "dos", ruta: "/proyectos/dos", nombre: "Dos" };
  const espaciosPcIde = new Map([[uno.id, { e: { pc: uno } }]]);
  const barra = { hidden: false };
  const hueco = { replaceChildren: (...hijos) => { hueco.hijos = hijos; }, hijos: [] };
  let elegido;
  const pintar = funcion("pintarProyectosAbiertosIde", {
    $: selector => selector === "#ideProyectosAbiertos" ? barra : hueco,
    ide: { pc: {}, ej: { pc: uno } }, espaciosPcIde,
    activarProyectoEspacioIde: id => { elegido = id; },
    rotuloProyectoEspacioIde: pc => pc.nombre, t: texto => texto,
    document: { createElement: () => ({ setAttribute() {}, append(opcion) { (this.opciones ??= []).push(opcion); } }) },
    Option: function (texto, valor) { this.texto = texto; this.value = valor; },
  });
  pintar();
  assert.equal(barra.hidden, true);            // la fila encima de las pestañas no vuelve
  assert.deepEqual(hueco.hijos, []);           // una raíz: el nombre ya está en la identidad
  espaciosPcIde.set(dos.id, { e: { pc: dos } });
  pintar();
  const selector = hueco.hijos[0];
  assert.equal(selector.className, "ide-selector-proyecto");
  assert.deepEqual(selector.opciones.map(p => p.value), ["uno", "dos"]);
  assert.equal(selector.value, "uno");
  selector.value = "dos";
  selector.onchange();
  assert.equal(elegido, "dos");
});

test("el aviso separa la sincronización de cuenta del estado sin internet", () => {
  let aviso;
  const navigator = { onLine: true };
  const mostrar = funcion("avisoSinRedIde", {
    $: () => aviso,
    document: { createElement: () => ({ setAttribute() {}, style: {} }), body: { append: nodo => { aviso = nodo; } } },
    navigator, t: texto => texto,
  });
  mostrar();
  assert.match(aviso.textContent, /^Sincronização da conta indisponível/);
  navigator.onLine = false;
  mostrar();
  assert.match(aviso.textContent, /^Sem internet\./);
  assert.match(html, /popovertarget="ideMenuDispositivos">\$\{t\("Dispositivos"\)\}<\/button>/);
});
