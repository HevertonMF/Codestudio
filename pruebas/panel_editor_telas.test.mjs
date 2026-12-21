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

test("archivo cambiado fuera: avisa una vez y el diálogo deja mantener lo mío", () => {
  const avisos = [];
  const entorno = {
    t: (texto, valores = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? ""),
    espacioPcVisible: () => true,
    estadoIde: texto => avisos.push(texto),
    pintarPestanasIde() {},
  };
  const registrar = funcion("registrarConflictoPcIde", entorno);
  const est = { sucios: new Set(["a.py"]), pc: { conflictos: new Set() } };
  for (let vez = 0; vez < 2; vez++) registrar(est, "a.py", 123);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /mudou no disco/);
  registrar(est, "a.py", 124);
  assert.equal(avisos.length, 2);
  assert.match(html, /botonFaseIde\(t\("Manter o meu"\)/);
  assert.match(html, /botonFaseIde\(t\("Recarregar do disco"\)/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Manter o meu"], "Mantener lo mío");
});

test("editor rápido: .py nativo executa no PC sem carregar o projeto; Ctrl+Enter fica", () => {
  const inicio = html.indexOf("async function ejecutarIde(");
  const trecho = html.slice(inicio, inicio + 3000);
  assert.ok(trecho.indexOf('ext(rutaEjecutar) === "py"') < trecho.indexOf("cargarTextosPcIde"),
    "o .py nativo tem de sair para o PC antes da carga em massa");
  assert.match(trecho, /window\.codestudioNativo && est\.pc && !comprobar && !depuracion/);
  assert.match(html, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
});

test("editor rápido: huella distingue conteúdo e binário; payload Pyodide é incremental", () => {
  const entorno = { TextEncoder };
  entorno.huellaArchivoIde = funcion("huellaArchivoIde", entorno);
  const a = { ruta: "a.py", contenido: "print('olá')\n" };
  assert.equal(entorno.huellaArchivoIde(a), entorno.huellaArchivoIde({ ...a }));
  assert.notEqual(entorno.huellaArchivoIde(a), entorno.huellaArchivoIde({ ...a, contenido: "print('adeus')\n" }));
  assert.notEqual(entorno.huellaArchivoIde(a), entorno.huellaArchivoIde({ ...a, binario: true }));
  assert.match(html, /huellasPyodide\.get\(a\.ruta\) !== huellasEnviadas\.get\(a\.ruta\)/);
  assert.match(html, /if "rutas" in _d:/);
  assert.match(html, /sin cambios: no vuelve/);
});

test("editor rápido: pintar ativo duas vezes em DOM falso não duplica ponto sujo", () => {
  class Falso {
    constructor(classe = "") { this.className = classe; this.filhos = []; this.dataset = {};
      this.classList = { toggle: (c, v) => { this[c] = !!v; }, contains: c => this.className.split(" ").includes(c) }; }
    querySelector(sel) { return this.filhos.find(f => sel.split(",").some(x => f.className === x.trim().slice(1))) || null; }
    append(...nodos) { this.filhos.push(...nodos); }
    remove() { this.removido = true; }
    setAttribute() {}
  }
  const fila = new Falso("ide-fila"), boton = new Falso("ide-arch");
  boton.dataset.ideArch = "a.py"; boton.closest = sel => sel === ".ide-fila" ? fila : null;
  const el = { querySelectorAll: () => [boton] };
  const entorno = { document: { createElement: () => new Falso(), createTextNode: t => ({ texto: t }) },
    t: x => x, ide: { activo: "a.py", derecha: null, sucios: new Set(["a.py"]) }, espaciosPcIde: new Map() };
  entorno.puntoSucioIde = funcion("puntoSucioIde", entorno);
  entorno.actualizarActivoArbolIde = funcion("actualizarActivoArbolIde", entorno);
  entorno.actualizarActivoArbolIde(el);
  entorno.actualizarActivoArbolIde(el);
  assert.equal(fila.active, true);
  assert.equal(boton.filhos.filter(f => f.className === "ide-arch-sucio").length, 1);
  entorno.ide.sucios.clear(); entorno.ide.activo = "b.py";
  entorno.actualizarActivoArbolIde(el);
  assert.equal(fila.active, false);
  assert.equal(boton.filhos.find(f => f.className === "ide-arch-sucio").removido, true);
  assert.match(html, /el\._firmaArbolIde === firma/);
  assert.match(html, /el\._firmaPestanasIde === firma/);
});

test("editor rápido: luz com rAF e pausa, scroll sem fundo fixo, minimapa com debounce", () => {
  assert.match(html, /requestAnimationFrame\(pintarLuzCursor\)/);
  assert.match(html, /luz-pausada/);
  assert.doesNotMatch(html, /background-attachment:fixed/);
  assert.doesNotMatch(html, /box-shadow:0 30px 80px/);
  assert.match(html, /pausaEdicion = setTimeout\(invalidar, 140\)/);   // debounce do minimapa já na main (GPT)
  assert.match(html, /relojPosicion = setTimeout\(registrar, 250\)/);
});

test("editor rápido: fechar liberta Doc e manda didClose; sujo fica", () => {
  const enviados = [];
  const documento = { uri: "file:///a.py" };
  const sesion = { documentos: new Map([["a.py", documento]]) };
  const est = { abiertos: ["b.py"], activo: "b.py", derecha: null, sucios: new Set(),
    docs: new Map([["a.py", {}], ["b.py", {}]]), problemas: new Map(), textoAnalizado: new Map(),
    pc: { lsp: { sesiones: new Map([["python", sesion]]) } } };
  const entorno = { soltarDocumentoLspIde() {}, cerrarLspIde() {},
    enviarLspIde: (s, m) => { enviados.push(m); return Promise.resolve(); } };
  entorno.soltarArchivoCerradoIde = funcion("soltarArchivoCerradoIde", entorno);
  entorno.soltarArchivoCerradoIde(est, "a.py");
  entorno.soltarArchivoCerradoIde(est, "a.py");
  assert.equal(est.docs.has("a.py"), false);
  assert.equal(enviados.length, 1);
  assert.equal(enviados[0].method, "textDocument/didClose");
  est.sucios.add("b.py"); est.abiertos = []; est.activo = null;
  entorno.soltarArchivoCerradoIde(est, "b.py");
  assert.equal(est.docs.has("b.py"), true);
  assert.match(html, /programarSesionIde\(est\);\n            pintarPestanasIde\(\);/);
});

test("fechar abas em massa: outras/direita/salvas sem fechar as não salvas", () => {
  const entorno = {};
  entorno.cerrarPestanasIde = funcion("cerrarPestanasIde", entorno);
  const est = { abiertos: ["a.js", "b.js", "c.js", "d.js"], activo: "c.js", derecha: "d.js",
    sucios: new Set(["b.js"]) };
  assert.deepEqual({ ...entorno.cerrarPestanasIde(est, "c.js", "otras") }, { cerradas: 2, quedaron: 1 });
  assert.deepEqual(est.abiertos, ["b.js", "c.js"]);
  assert.equal(est.activo, "c.js");
  assert.equal(est.derecha, null);
  // segunda vez: já não há nada para fechar e a não salva continua
  assert.deepEqual({ ...entorno.cerrarPestanasIde(est, "c.js", "otras") }, { cerradas: 0, quedaron: 1 });
  const derecha = { abiertos: ["a.js", "b.js", "c.js"], activo: "a.js", sucios: new Set() };
  entorno.cerrarPestanasIde(derecha, "a.js", "derecha");
  assert.deepEqual(derecha.abiertos, ["a.js"]);
  const guardadas = { abiertos: ["a.js", "b.js", "c.js"], activo: "a.js", sucios: new Set(["c.js"]) };
  entorno.cerrarPestanasIde(guardadas, "a.js", "guardadas");
  assert.deepEqual(guardadas.abiertos, ["a.js", "c.js"]);
  assert.match(html, /oncontextmenu = evento => menuPestanaIde/);
  assert.match(html, /Fechar as outras abas/);
});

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
    aplicarAnchoLateralIde() {}, ajustarPreviaFaseIde() {}, guardarModoIde() {}, programarMedidasEditorIde() {}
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

test("una sola carpeta muestra su nombre y varias carpetas usan un selector", () => {
  const uno = { id: "uno", ruta: "/proyectos/uno", nombre: "Uno" };
  const dos = { id: "dos", ruta: "/proyectos/dos", nombre: "Dos" };
  const espaciosPcIde = new Map([[uno.id, { e: { pc: uno } }]]);
  const barra = { replaceChildren: (...hijos) => { barra.hijos = hijos; } };
  const selector = { setAttribute() {}, append: opcion => selector.opciones.push(opcion), opciones: [] };
  let abierto = false, elegido;
  const pintar = funcion("pintarProyectosAbiertosIde", {
    $: () => barra, ide: { pc: {}, ej: { pc: uno } }, espaciosPcIde,
    textoFaseIde: (tag, texto) => ({ tag, texto }),
    botonFaseIde: (texto, onclick) => ({ texto, onclick }),
    elegirCarpetaTrabajoIde: () => { abierto = true; },
    activarProyectoEspacioIde: id => { elegido = id; },
    rotuloProyectoEspacioIde: pc => pc.nombre, t: texto => texto,
    document: { createElement: () => selector }, Option: function (texto, valor) { this.texto = texto; this.value = valor; },
  });
  pintar();
  assert.equal(barra.hijos[1].texto, "Uno");
  barra.hijos[0].onclick();
  assert.equal(abierto, true);
  espaciosPcIde.set(dos.id, { e: { pc: dos } });
  pintar();
  assert.equal(barra.hijos[1], selector);
  assert.deepEqual(selector.opciones.map(p => p.value), ["uno", "dos"]);
  selector.value = "dos";
  selector.onchange();
  assert.equal(elegido, "dos");
});

test("selos por linguagem têm cor própria e a aba ganha PHP", () => {
  const bloque = html.match(/const SELLOS_TIPO_IDE[\s\S]*?(?=const LENGUAJE_POR_EXT)/)[0];
  const f = runInNewContext(`const escaparHtml = v => String(v); ${bloque} ({ datosSelloArchivoIde })`);
  const extensiones = ["py", "js", "java", "php", "html", "css", "ts", "sql", "md", "json"];
  const colores = extensiones.map(ext => f.datosSelloArchivoIde("arquivo." + ext).color);
  assert.equal(new Set(colores).size, extensiones.length, colores.join(","));
  const pestana = funcion("contenidoPestanaIde", {
    ext: ruta => ruta.split(".").pop().toLowerCase(), escaparHtml: v => String(v), t: texto => texto,
    ICONOS_LENGUAJE_IDE: { php: "<svg></svg>", json: "<svg></svg>" },
    iconoArchivo: () => '<span class="icono-archivo icono-lenguaje"><svg></svg></span>' });
  assert.match(pestana("index.php", "index.php", false), /data-lenguaje="php"><span class="icono-archivo icono-lenguaje">/);
  assert.match(pestana("dados.json", "dados.json", false), /data-lenguaje="json"><span class="icono-archivo icono-lenguaje">/);
  for (const ext of extensiones)
    assert.match(html, new RegExp(`data-selo-color="${ext}"|data-selo-tipo="${ext.toUpperCase()}"`), ext);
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

test("El cambio de panel agrupa el refresco y respeta las medidas del editor", () => {
  const marco = { clientWidth: 800, clientHeight: 600 }, cuadros = [];
  let refrescos = 0;
  const est = { cm: { getWrapperElement: () => marco, refresh: () => refrescos++ }, posiciones: new Map() };
  const entorno = {
    ide: est, medidasCodeMirrorIde: new WeakMap(), cuadrosMedidasEditorIde: new WeakSet(),
    requestAnimationFrame: pintar => cuadros.push(pintar), restaurarPosicionIde() {}
  };
  entorno.actualizarMedidasCodeMirrorIde = funcion("actualizarMedidasCodeMirrorIde", entorno);
  const programar = funcion("programarMedidasEditorIde", entorno);
  const cuadro = () => cuadros.shift()();
  programar(est);
  programar(est);
  assert.equal(cuadros.length, 1);
  cuadro();
  assert.equal(refrescos, 1);
  programar(est);
  cuadro();
  assert.equal(refrescos, 1);
  marco.clientWidth = 640;
  programar(est);
  cuadro();
  assert.equal(refrescos, 2);
  marco.clientHeight = 0;
  programar(est);
  cuadro();
  assert.equal(refrescos, 2);
  marco.clientHeight = 600;
  programar(est);
  cuadro();
  assert.equal(refrescos, 3);
  programar(est);
  entorno.ide = null;
  cuadro();
  assert.equal(refrescos, 3);
});
