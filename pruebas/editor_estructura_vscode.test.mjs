// Pruebas de la estructura del archivo (item 5 del pedido del editor): Ctrl+Shift+O lista
// funciones, clases y rutas del archivo actual con búsqueda, Enter salta a la línea y Esc cierra
// devolviendo el foco al editor. Corre el código real de la pantalla (las funciones *Ide de
// web/index.html, en node:vm, con un DOM y un editor imitados) y comprueba en el HTML que todo
// va solo en el programa de Linux, con letra grande, y que la web no cambia.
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

const FUNCIONES = ["lenguajeEstructuraIde", "simbolosEstructuraIde", "filtrarEstructuraIde",
  "saltarAEstructuraIde", "abrirEstructuraIde"];

// elemento de DOM imitado: lo justo que usa abrirEstructuraIde
function elemento(etiqueta) {
  const nodo = {
    etiqueta, hijos: [], atributos: {}, estilo: {}, className: "", textContent: "",
    id: "", type: "", placeholder: "", value: "", open: false, oyentes: {},
    setAttribute(nombre, valor) { this.atributos[nombre] = valor; },
    removeAttribute(nombre) { delete this.atributos[nombre]; },
    append(...hijos) { this.hijos.push(...hijos); },
    replaceChildren() { this.hijos = []; },
    addEventListener(tipo, fn) { (this.oyentes[tipo] ??= []).push(fn); },
    querySelectorAll() { return this.hijos.filter(h => h.atributos.role === "option"); },
    scrollIntoView() { this.desplazado = true; },
    focus() { this.enfocado = true; },
    showModal() { this.open = true; },
    close() { this.open = false; (this.oyentes.close || []).forEach(fn => fn()); },
    click() { this.onclick?.(); }
  };
  nodo.style = nodo.estilo;
  return nodo;
}

function cargar(nativo) {
  const contexto = {
    console,
    window: { codestudioNativo: nativo },
    document: { createElement: elemento },
    ext: ruta => (String(ruta).split(".").pop() || "").toLowerCase(),
    t: (texto, vars) => vars ? texto.replace("{n}", vars.n) : texto,
    avisos: [],
    estadoIde(mensaje) { contexto.avisos.push(mensaje); },
    rutaDelEditorIde: cm => cm?.ruta || null,
    editorActivoLspIde: () => contexto.cmActivo || null,
    cmActivo: null,
    dialogoFaseIde(titulo, clase) {
      const dialogo = elemento("dialog");
      dialogo.titulo = titulo; dialogo.className = "ide-fase-dialogo " + clase;
      contexto.ultimoDialogo = dialogo;
      return dialogo;
    },
    textoFaseIde(etiqueta, texto, clase = "") {
      const nodo = elemento(etiqueta);
      nodo.className = clase; nodo.textContent = texto;
      return nodo;
    }
  };
  vm.createContext(contexto);
  const normalizar = HTML.match(/const normalizarBusqueda = .*;/)[0];   // el de verdad, de la paleta
  const api = vm.runInContext(
    normalizar + "\n" + FUNCIONES.map(funcion).join("\n") + `\n;({ ${FUNCIONES.join(", ")} })`, contexto);
  api.contexto = contexto;
  return api;
}

// editor imitado con el texto dado
function editor(ruta, texto, cursorLinea = 0) {
  const lineas = texto.split("\n");
  return {
    ruta, saltos: [], enfocado: 0,
    getValue: () => texto,
    getCursor() { return this.cursor || { line: cursorLinea, ch: 0 }; },
    lineCount: () => lineas.length,
    getLine: n => lineas[n],
    setCursor(pos) { this.cursor = pos; },
    scrollIntoView() { this.saltos.push(this.cursor); },
    focus() { this.enfocado++; }
  };
}

// los arrays nacen dentro del vm y deepStrictEqual mira el prototipo: se comparan por JSON
const lista = valor => JSON.parse(JSON.stringify(valor));
const nombres = resultado => lista(resultado.simbolos).map(s => [s.nombre, s.tipo, s.linea, s.nivel]);

test("Python: rutas, clase, métodos con sangría, async y función anidada; docstring no cuenta", () => {
  const api = cargar(true);
  const texto = [
    "from flask import Flask",
    "app = Flask(__name__)",
    "",
    '@app.route("/")',
    "def inicio():",
    '    """def falsa():"""',
    '    return "oi"',
    "",
    '@bp.get("/clientes")',
    "async def clientes():",
    "    pass",
    "",
    "class Servico:",
    "    def __init__(self):",
    "        pass",
    "    async def buscar(self, nome):",
    "        def ajuda():",
    "            return nome",
    "        return ajuda()",
    "# def comentada():"
  ].join("\n");
  const resultado = api.simbolosEstructuraIde(texto, "py");
  assert.equal(resultado.truncado, false);
  assert.deepEqual(nombres(resultado), [
    ["/", "ruta", 4, 0],
    ["inicio", "funcion", 5, 0],
    ["GET /clientes", "ruta", 9, 0],
    ["clientes", "funcion", 10, 0],
    ["Servico", "clase", 13, 0],
    ["__init__", "metodo", 14, 1],
    ["buscar", "metodo", 16, 1],
    ["ajuda", "funcion", 17, 2]
  ]);
});

test("JavaScript: function, clase y método, flecha y asignada; if/for y comentario no cuentan", () => {
  const api = cargar(true);
  const texto = [
    "export function guardar(datos) {",
    "  if (datos) { return true; }",
    "}",
    "const duplicar = (n) => n * 2;",
    "export const cargar = async () => {};",
    "let viejo = function() {};",
    "class Panel {",
    "  constructor() {}",
    "  async pintar() {",
    "    for (let i = 0; i < 3; i++) {}",
    "  }",
    "}",
    "/* function escondida() {} */",
    "// function comentada() {}"
  ].join("\n");
  assert.deepEqual(nombres(api.simbolosEstructuraIde(texto, "js")), [
    ["guardar", "funcion", 1, 0],
    ["duplicar", "funcion", 4, 0],
    ["cargar", "funcion", 5, 0],
    ["viejo", "funcion", 6, 0],
    ["Panel", "clase", 7, 0],
    ["constructor", "metodo", 8, 1],
    ["pintar", "metodo", 9, 1]
  ]);
});

test("HTML: títulos con nivel e ids; lo comentado no cuenta", () => {
  const api = cargar(true);
  const texto = [
    '<h1 id="titulo">Meu <em>projeto</em></h1>',
    '<section id="clientes">',
    "  <h2>Clientes</h2>",
    '  <div id="listaClientes"></div>',
    "</section>",
    '<!-- <h2>Escondido</h2> <div id="nada"></div> -->'
  ].join("\n");
  assert.deepEqual(nombres(api.simbolosEstructuraIde(texto, "html")), [
    ["Meu projeto", "titulo", 1, 0],
    ["#titulo", "id", 1, 0],
    ["#clientes", "id", 2, 0],
    ["Clientes", "titulo", 3, 1],
    ["#listaClientes", "id", 4, 0]
  ]);
});

test("CSS: selectores, @media anida, pseudo-clase y lista en varias líneas; keyframes no", () => {
  const api = cargar(true);
  const texto = [
    ".tarjeta,",
    ".panel { color: red; }",
    "a:hover { color: blue; }",
    "@media (max-width: 600px) {",
    "  .tarjeta { padding: 4px; }",
    "}",
    "@keyframes girar {",
    "  from { transform: rotate(0); }",
    "  to { transform: rotate(360deg); }",
    "}",
    "/* .escondida { } */"
  ].join("\n");
  assert.deepEqual(nombres(api.simbolosEstructuraIde(texto, "css")), [
    [".tarjeta", "selector", 1, 0],
    [".panel", "selector", 2, 0],
    ["a:hover", "selector", 3, 0],
    ["@media (max-width: 600px)", "selector", 4, 0],
    [".tarjeta", "selector", 5, 1],
    ["@keyframes girar", "selector", 7, 0]
  ]);
});

test("la búsqueda filtra sin acento ni mayúsculas, por varias palabras y por línea", () => {
  const api = cargar(true);
  const { simbolos } = api.simbolosEstructuraIde("def função_clientes():\n    pass\n\ndef guardar():\n    pass", "py");
  assert.deepEqual(lista(api.filtrarEstructuraIde(simbolos, "funcao")).map(s => s.nombre), ["função_clientes"]);
  assert.deepEqual(lista(api.filtrarEstructuraIde(simbolos, "GUARDAR")).map(s => s.nombre), ["guardar"]);
  assert.deepEqual(lista(api.filtrarEstructuraIde(simbolos, "clientes 1")).map(s => s.nombre), ["função_clientes"]);
  assert.deepEqual(lista(api.filtrarEstructuraIde(simbolos, "")).length, 2);
  assert.deepEqual(lista(api.filtrarEstructuraIde(simbolos, "nada")), []);
});

test("archivo enorme: se corta con aviso y no se enseñan más de 1.000 símbolos", () => {
  const api = cargar(true);
  const muchasLineas = Array.from({ length: 20001 }, (_, i) => "x = " + i).join("\n");
  assert.equal(api.simbolosEstructuraIde(muchasLineas, "py").truncado, true);
  const muchasFunciones = Array.from({ length: 1500 }, (_, i) => `def f${i}(): pass`).join("\n");
  const resultado = api.simbolosEstructuraIde(muchasFunciones, "py");
  assert.equal(resultado.simbolos.length, 1000);
  assert.equal(resultado.truncado, true);
  assert.deepEqual(lista(api.simbolosEstructuraIde("", "py").simbolos), []);
});

test("saltar pone el cursor en la línea (primer carácter), desplaza y enfoca; se recorta al archivo", () => {
  const api = cargar(true);
  const cm = editor("app.py", "def a():\n    pass\n\ndef b():\n    pass");
  assert.equal(api.saltarAEstructuraIde(cm, { nombre: "b", tipo: "funcion", linea: 4, nivel: 0 }), true);
  assert.deepEqual(lista(cm.cursor), { line: 3, ch: 0 });
  assert.equal(cm.saltos.length, 1);
  assert.equal(cm.enfocado, 1);
  api.saltarAEstructuraIde(cm, { nombre: "x", tipo: "funcion", linea: 999, nivel: 0 });
  assert.equal(cm.cursor.line, 4);   // última línea, no más allá
  assert.equal(api.saltarAEstructuraIde(null, { linea: 1 }), false);
});

test("abrir: lista grande con búsqueda, flechas y Enter salta; Esc cierra sin saltar y enfoca", () => {
  const api = cargar(true);
  const cm = editor("app.py", "def inicio():\n    pass\n\ndef clientes():\n    pass", 3);
  assert.equal(api.abrirEstructuraIde(cm), true);
  const dialogo = api.contexto.ultimoDialogo;
  assert.equal(dialogo.titulo, "Estrutura do arquivo");
  assert.match(dialogo.className, /ide-estructura/);
  const [campo, listaNodo] = dialogo.hijos;
  assert.equal(campo.enfocado, true);
  let opciones = listaNodo.querySelectorAll();
  assert.equal(opciones.length, 2);
  // arranca marcada la función donde está el cursor (clientes, línea 4)
  assert.equal(opciones[1].atributos["aria-selected"], "true");
  assert.match(opciones[1].atributos["aria-label"], /clientes · função · linha 4/);
  // buscar filtra; Enter salta a la línea y cierra
  campo.value = "ini"; campo.oninput();
  opciones = listaNodo.querySelectorAll();
  assert.equal(opciones.length, 1);
  campo.onkeydown({ key: "Enter", preventDefault() {} });
  assert.equal(dialogo.open, false);
  assert.deepEqual(lista(cm.cursor), { line: 0, ch: 0 });
  // otra vez: flecha abajo cambia la marca y Esc (close) no salta, pero devuelve el foco
  const enfocos = cm.enfocado;
  api.abrirEstructuraIde(cm);
  const dialogo2 = api.contexto.ultimoDialogo;
  const [campo2, lista2] = dialogo2.hijos;
  campo2.onkeydown({ key: "ArrowDown", preventDefault() {} });
  assert.equal(lista2.querySelectorAll()[1].atributos["aria-selected"], "true");
  dialogo2.close();   // lo que hace Esc en un <dialog>
  assert.deepEqual(lista(cm.cursor), { line: 0, ch: 0 });   // no saltó
  assert.ok(cm.enfocado > enfocos);
  // clic en una fila también salta
  api.abrirEstructuraIde(cm);
  const dialogo3 = api.contexto.ultimoDialogo;
  dialogo3.hijos[1].querySelectorAll()[1].click();
  assert.deepEqual(lista(cm.cursor), { line: 3, ch: 0 });
});

test("sin estructura o lenguaje no soportado: aviso corto en portugués y nada se abre", () => {
  const api = cargar(true);
  assert.equal(api.abrirEstructuraIde(editor("notas.txt", "hola")), false);
  assert.equal(api.abrirEstructuraIde(editor("vacio.py", "x = 1\n")), false);
  assert.equal(api.abrirEstructuraIde(null), false);
  assert.deepEqual(api.contexto.avisos, [
    "Estrutura não disponível para este tipo de arquivo.",
    "Nada encontrado na estrutura deste arquivo.",
    "Abra um arquivo para ver a estrutura."
  ]);
  assert.equal(api.contexto.ultimoDialogo, undefined);
  assert.equal(api.lenguajeEstructuraIde("a/b/app.py"), "py");
  assert.equal(api.lenguajeEstructuraIde("web/index.html"), "html");
  assert.equal(api.lenguajeEstructuraIde("estilo.css"), "css");
  assert.equal(api.lenguajeEstructuraIde("main.mjs"), "js");
  assert.equal(api.lenguajeEstructuraIde("foto.png"), null);
});

test("en la web no abre nada: ni diálogo ni aviso", () => {
  const api = cargar(false);
  const cm = editor("app.py", "def inicio():\n    pass");
  assert.equal(api.abrirEstructuraIde(cm), false);
  assert.deepEqual(api.contexto.avisos, []);
  assert.equal(api.contexto.ultimoDialogo, undefined);
});

test("solo el programa: comando con Ctrl+Shift+O, tecla reservada, panel de atajos y letra grande", () => {
  // comando dentro del bloque del programa de comandosConAtajoIde, con su tecla (rebindable)
  assert.match(HTML, /\["estructura", t\("Estrutura do arquivo"\), \["Ctrl\+Shift\+O"\], \(\) => abrirEstructuraIde\(\)\]/);
  const bloquePrograma = HTML.slice(HTML.indexOf("...(window.codestudioNativo ? [\n            [\"insertarLineaAbajo\""),
    HTML.indexOf("[\"depurar\""));
  assert.ok(bloquePrograma.includes('"estructura"'), "el comando estructura va en el bloque del programa");
  // tecla protegida en Preferencias y documentada en el panel ⌨ solo en el programa
  assert.match(HTML, /"Ctrl\+Shift\+Enter", "Ctrl\+Shift\+O",/);
  assert.match(HTML, /\.\.\.\(window\.codestudioNativo \? \[\["Ctrl\+Shift\+O", "Estrutura do arquivo"\]\] : \[\]\)/);
  // lista grande y con foco visible, solo bajo .es-programa
  assert.match(HTML, /\.es-programa \.ide-estructura-lista > \[role="option"\] \{ min-height:54px;[^}]*font-size:18px;/);
  assert.match(HTML, /\.es-programa \.ide-estructura input\[type="search"\] \{ font-size:19px;/);
  assert.match(HTML, /\.es-programa \.ide-estructura-lista > \[aria-selected="true"\] \{[^}]*outline:3px/);
  // la apertura va con codestudioNativo y Esc devuelve el foco
  assert.match(HTML, /function abrirEstructuraIde\(cm = editorActivoLspIde\(\)\) \{\n        if \(!window\.codestudioNativo\) return false;/);
  assert.match(HTML, /dialogo\.addEventListener\("close", \(\) => cm\.focus\(\)\);/);
  // traducciones al español de los textos nuevos
  for (const clave of ["Estrutura do arquivo", "Buscar na estrutura do arquivo", "rota", "título",
    "seletor", "linha {n}", "Abra um arquivo para ver a estrutura.",
    "Estrutura não disponível para este tipo de arquivo.", "Nada encontrado na estrutura deste arquivo.",
    "Nenhum item encontrado na estrutura.", "Arquivo grande: mostrando só o começo da estrutura."])
    assert.ok(ES[clave], `falta la traducción de «${clave}»`);
});

test("lo de siempre no cambia: Ctrl+Enter sigue Ejecutar y Ctrl+Shift+O no pisa otro atajo", () => {
  assert.match(HTML, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
  assert.match(HTML, /\["ejecutar", t\("Executar"\), \["F5", "Ctrl\+Enter"\]/);
  // Ctrl+Shift+O solo aparece en el comando nuevo, la tecla reservada, el panel de atajos y el comentario
  assert.equal((HTML.match(/Ctrl\+Shift\+O/g) || []).length, 4);
  assert.doesNotMatch(HTML, /Ctrl-Shift-O/);
});
