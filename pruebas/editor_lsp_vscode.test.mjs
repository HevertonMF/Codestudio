// Pruebas de la inteligencia de código como en VS Code (item 3 del pedido del editor): F12 definición,
// Shift+F12 referencias, F2 renombrar con previa y hover. La base ya traía casi todo (cliente LSP con
// Pyright + análisis Python local de reserva); este item cierra los huecos: trecho en la lista de
// referencias, aviso si la definición está fuera del proyecto, reserva local si el LSP no responde o
// no da resultado, hover sin markdown crudo y con letra grande en el programa, identificador válido
// antes de renombrar y F12/Shift+F12/F2 protegidas en Preferencias. Corre el código real de la
// pantalla (web/index.html, en node:vm) con un LSP falso; sin red, sin Pyright y sin navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ES = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

// una función de primer nivel del script (6 espacios de sangría) hasta su «}» de cierre
function funcion(nombre) {
  const inicio = HTML.search(new RegExp(`\\n      (async )?function ${nombre}\\(`));
  assert.ok(inicio >= 0, `no se encontró ${nombre} en web/index.html`);
  return HTML.slice(inicio, HTML.indexOf("\n      }\n", inicio) + 9);
}

const FUNCIONES = ["buscarSimboloIde", "trechoLugarLspIde", "navegarLspIde", "limpiarHoverLspIde",
  "renombrarLspIde"];
const TEXTO_LSP = HTML.match(/      const textoLspIde =[\s\S]*?valor\?\.value \|\| "";/)[0];

function cargar(extra = {}) {
  const avisos = [], saltos = [], dialogos = [];
  const contexto = {
    console,
    t: texto => texto,
    estadoIde: msg => { if (msg) avisos.push(msg); },
    irALineaIde: (ruta, linea, col) => saltos.push([ruta, linea, col]),
    rutaLspIde: (sesion, uri) => uri.startsWith("file:///proyecto/")
      ? uri.slice("file:///proyecto/".length) : null,
    rutaDelEditorIde: cm => cm.ruta,
    $: () => ({}),
    textoFaseIde: (etiqueta, texto, clase) => ({
      etiqueta, texto, clase, hijos: [],
      append(...hijos) { this.hijos.push(...hijos); },
      get firstElementChild() { return this.hijos[0] || null; }
    }),
    botonFaseIde: (texto, accion) => ({ texto, accion, foco: false, focus() { this.foco = true; } }),
    dialogoFaseIde: titulo => {
      const dialogo = { titulo, hijos: [], abierto: false, cerrado: false,
        append(...hijos) { this.hijos.push(...hijos); },
        showModal() { this.abierto = true; }, close() { this.cerrado = true; } };
      dialogos.push(dialogo);
      return dialogo;
    },
    ...extra
  };
  contexto.ide = extra.ide || null;
  vm.createContext(contexto);
  const api = vm.runInContext(
    TEXTO_LSP + "\n" + FUNCIONES.map(funcion).join("\n") + `\n;({ ${FUNCIONES.join(", ")}, textoLspIde })`,
    contexto);
  return { api, contexto, avisos, saltos, dialogos };
}

const ARCHIVOS = [
  { ruta: "app.py", contenido: "def saludar(nombre):\n    return 'hola ' + nombre\n\nprint(saludar('Ana'))\n" },
  { ruta: "otro.py", contenido: "from app import saludar\nsaludar('Luis')\n" }
];
const estado = () => ({ archivos: ARCHIVOS, docs: new Map() });
const consultaFalsa = (pedir, capacidades = { definitionProvider: true, referencesProvider: true }) => ({
  est: estado(), sesion: { capacidades }, vigente: () => true, pedir
});
const lugar = (ruta, linea, caracter = 4) => ({
  uri: "file:///proyecto/" + ruta,
  range: { start: { line: linea, character: caracter }, end: { line: linea, character: caracter + 7 } }
});

test("F12: una definición salta al archivo y la línea", async () => {
  const { api, saltos } = cargar();
  const hecho = await api.navegarLspIde(consultaFalsa(async () => [lugar("app.py", 0)]), "definicion");
  assert.equal(hecho, 1);
  assert.deepEqual(saltos, [["app.py", 1, 4]]);
});

test("Shift+F12: lista clicable con archivo:línea y trecho, foco en la primera, clic salta", async () => {
  const { api, saltos, dialogos } = cargar();
  const hecho = await api.navegarLspIde(
    consultaFalsa(async () => [lugar("app.py", 3), lugar("otro.py", 1)]), "referencias");
  assert.equal(hecho, 1);
  assert.equal(dialogos.length, 1);
  const lista = dialogos[0].hijos[0];
  assert.deepEqual(lista.hijos.map(b => b.texto), [
    "app.py:4  print(saludar('Ana'))",
    "otro.py:2  saludar('Luis')"
  ]);
  assert.equal(lista.hijos[0].foco, true);
  lista.hijos[1].accion();
  assert.deepEqual(saltos, [["otro.py", 2, 4]]);
  assert.equal(dialogos[0].cerrado, true);
});

test("definición fuera del proyecto: aviso claro, sin saltar", async () => {
  const { api, avisos, saltos } = cargar();
  const fuera = { uri: "file:///usr/lib/python3.12/os.py",
    range: { start: { line: 10, character: 0 }, end: { line: 10, character: 3 } } };
  const hecho = await api.navegarLspIde(consultaFalsa(async () => [fuera]), "definicion");
  assert.equal(hecho, 1);
  assert.deepEqual(avisos, ["A definição está fora da pasta do projeto."]);
  assert.deepEqual(saltos, []);
});

test("LSP sin resultado devuelve 0 y sin respuesta o sin proveedor devuelve -1", async () => {
  const { api } = cargar();
  assert.equal(await api.navegarLspIde(consultaFalsa(async () => null), "definicion"), 0);
  assert.equal(await api.navegarLspIde(consultaFalsa(async () => { throw new Error("timeout"); }),
    "referencias"), -1);
  assert.equal(await api.navegarLspIde(consultaFalsa(async () => [], {}), "definicion"), -1);
});

test("trecho: línea recortada, espacios juntados y corte a 90 caracteres", () => {
  const { api } = cargar();
  const est = { archivos: [{ ruta: "a.py", contenido: "x = 1\n    return   saludar( nombre )\n" + "y".repeat(120) }],
    docs: new Map() };
  assert.equal(api.trechoLugarLspIde(est, "a.py", 1), "return saludar( nombre )");
  assert.equal(api.trechoLugarLspIde(est, "a.py", 2).length, 91);
  assert.equal(api.trechoLugarLspIde(est, "no-existe.py", 0), "");
});

test("hover: fuera fences, negrita, código y enlaces del markdown", () => {
  const { api } = cargar();
  const crudo = "```python\ndef saludar(nombre: str) -> str\n```\n\n**Saluda** a `nombre`.\nVer [docs](https://x.y).";
  assert.equal(api.limpiarHoverLspIde(api.textoLspIde({ kind: "markdown", value: crudo })),
    "def saludar(nombre: str) -> str\n\nSaluda a nombre.\nVer docs.");
  assert.equal(api.limpiarHoverLspIde(""), "");
});

test("F2: nombre Python inválido no llega al servidor; válido pide el rename", async () => {
  let analizarCapturado, pedidos = [];
  const { api } = cargar({
    renombrarSimboloIde: (nombre, est, consulta, analizar) => { analizarCapturado = analizar; },
    planWorkspaceLspIde: async () => ({ pasos: [{ ruta: "app.py" }] }),
    aplicarWorkspaceLspIde: async () => {}
  });
  const consulta = {
    est: estado(), sesion: { capacidades: { renameProvider: { prepareProvider: false } } },
    vigente: () => true,
    pedir: async (metodo, extra) => { pedidos.push([metodo, extra]); return { changes: {} }; }
  };
  const cm = { findWordAt: () => ({ anchor: { line: 0, ch: 4 }, head: { line: 0, ch: 11 } }),
    getRange: () => "saludar" };
  await api.renombrarLspIde(consulta, cm, { line: 0, ch: 5 }, "app.py");
  assert.equal((await analizarCapturado({ nuevo: "123abc" })).invalido, true);
  assert.equal((await analizarCapturado({ nuevo: "con espacio" })).invalido, true);
  assert.deepEqual(pedidos, []);
  const res = await analizarCapturado({ nuevo: "despedir" });
  assert.equal(JSON.stringify(pedidos), JSON.stringify([["rename", { newName: "despedir" }]]));
  assert.equal(res.pasos.length, 1);
});

test("F12 con LSP mudo en Python cae al análisis local y navega", async () => {
  const est = estado();
  const { api, contexto, saltos } = cargar({
    ide: est,
    consultaLspIde: () => consultaFalsa(async () => { throw new Error("timeout"); }),
    archivosSimbolosIde: () => ARCHIVOS,
    llamarAyudantePy: async () => JSON.stringify(
      { definicion: { ruta: "app.py", linea: 1, col: 4 }, nombre: "saludar", referencias: [] })
  });
  contexto.ide = est;
  await api.buscarSimboloIde("definicion", { ruta: "otro.py" }, { line: 1, ch: 2 });
  assert.deepEqual(saltos, [["app.py", 1, 4]]);
});

test("LSP mudo fuera de Python: aviso corto y nada más", async () => {
  const est = estado();
  const { api, contexto, avisos, saltos } = cargar({
    ide: est,
    consultaLspIde: () => consultaFalsa(async () => { throw new Error("timeout"); })
  });
  contexto.ide = est;
  await api.buscarSimboloIde("definicion", { ruta: "app.js" }, { line: 0, ch: 1 });
  assert.deepEqual(avisos, ["O servidor de linguagem não respondeu."]);
  assert.deepEqual(saltos, []);
});

test("sin LSP y archivo no Python: aviso de que no hay servidor para ese archivo", async () => {
  const est = estado();
  const { api, contexto, avisos } = cargar({ ide: est, consultaLspIde: () => null });
  contexto.ide = est;
  await api.buscarSimboloIde("referencias", { ruta: "estilo.css" }, { line: 0, ch: 1 });
  assert.deepEqual(avisos, ["Sem servidor de linguagem para este arquivo."]);
});

test("en el HTML: atajos en los dos editores, panel, reservadas, hover grande solo en el programa", () => {
  assert.equal(HTML.match(/"F12": cm => buscarSimboloIde\("definicion", cm\)/g).length, 2);
  assert.equal(HTML.match(/"Shift-F12": cm => buscarSimboloIde\("referencias", cm\)/g).length, 2);
  assert.equal(HTML.match(/"F2": cm => renombrarDesdeEditorIde\(cm\)/g).length, 2);
  assert.match(HTML, /\["F12", "Ir para definição"\]/);
  assert.match(HTML, /\["Shift\+F12", "Referências do símbolo"\]/);
  assert.match(HTML, /\["F2", "Renomear símbolo"\]/);
  assert.match(HTML, /"F12", "Shift\+F12", "F2"\];/);
  assert.match(HTML, /\.es-programa \.ide-lsp-globo \{ font-size:16px;/);
  // los atajos de siempre no cambiaron: Ctrl+Enter sigue siendo Ejecutar
  assert.match(HTML, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
});

test("textos nuevos con traducción al español", () => {
  for (const texto of ["Sem servidor de linguagem para este arquivo.",
    "A definição está fora da pasta do projeto.",
    "As referências estão fora da pasta do projeto."]) {
    assert.ok(ES[texto], `falta traducción ES de: ${texto}`);
  }
});
