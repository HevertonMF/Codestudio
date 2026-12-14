// Pruebas de los atajos de edición como en VS Code (item 1 del pedido del editor): Ctrl+Shift+P (paleta),
// Ctrl+/ comentar, Alt+↑/↓ mover, Shift+Alt+↑/↓ duplicar, Ctrl+Shift+K borrar, Ctrl+Shift+Enter insertar
// línea encima y Ctrl+]/Ctrl+[ indentar. Corre el código real de la pantalla (duplicarLineasIde y
// atajosVsCodeIde de web/index.html, en node:vm) contra un CodeMirror mínimo imitado, y comprueba en el
// HTML que los dos editores los cargan solo en el programa de Linux, que Ctrl+Enter sigue siendo
// «Ejecutar» y que el panel de atajos y las traducciones están al día. Sin red ni navegador.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ES = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

// una función de primer nivel del script (6 espacios de sangría) hasta su «}» de cierre
function funcion(nombre) {
  const inicio = HTML.search(new RegExp(`\n      (async )?function ${nombre}\\(`));
  assert.ok(inicio >= 0, `no se encontró ${nombre} en web/index.html`);
  return HTML.slice(inicio, HTML.indexOf("\n      }\n", inicio) + 9);
}

function cargar(nativo) {
  const contexto = { console, window: { codestudioNativo: nativo } };
  vm.createContext(contexto);
  return vm.runInContext(
    funcion("duplicarLineasIde") + "\n" + funcion("atajosVsCodeIde") +
    "\n;({ duplicarLineasIde, atajosVsCodeIde })", contexto);
}

// CodeMirror mínimo: líneas, selecciones y replaceRange como el de verdad
class EditorFalso {
  constructor(texto, selecciones, soloLectura = false) {
    this.lineas = texto.split("\n");
    this.soloLectura = soloLectura;
    this.selecciones = selecciones.map(([anchor, head]) => ({ anchor, head: head || anchor }));
  }
  getOption(clave) { return clave === "readOnly" ? this.soloLectura : undefined; }
  operation(f) { f(); }
  scrollIntoView() {}
  lastLine() { return this.lineas.length - 1; }
  getLine(n) { return this.lineas[n]; }
  listSelections() {
    return this.selecciones.map(({ anchor, head }) => ({
      anchor, head,
      from: () => (anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch) ? anchor : head),
      to: () => (anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch) ? head : anchor)
    }));
  }
  setSelections(nuevas) { this.selecciones = nuevas; }
  replaceRange(texto, desde, hasta) {
    const fin = hasta || desde;
    const antes = this.lineas[desde.line].slice(0, desde.ch);
    const despues = this.lineas[fin.line].slice(fin.ch);
    this.lineas.splice(desde.line, fin.line - desde.line + 1, ...(antes + texto + despues).split("\n"));
  }
  get texto() { return this.lineas.join("\n"); }
  // JSON: los objetos {line, ch} nacen dentro del vm y deepStrictEqual mira el prototipo
  get cursores() { return JSON.parse(JSON.stringify(this.selecciones.map(s => [s.anchor, s.head]))); }
}

const { duplicarLineasIde, atajosVsCodeIde } = cargar(true);

test("duplicar hacia abajo: copia la línea y el cursor acaba en la copia", () => {
  const cm = new EditorFalso("uno\ndos\ntres", [[{ line: 1, ch: 2 }]]);
  duplicarLineasIde(cm, 1);
  assert.equal(cm.texto, "uno\ndos\ndos\ntres");
  assert.deepEqual(cm.cursores, [[{ line: 2, ch: 2 }, { line: 2, ch: 2 }]]);
});

test("duplicar hacia arriba: copia encima y el cursor sigue con el original", () => {
  const cm = new EditorFalso("uno\ndos\ntres", [[{ line: 1, ch: 2 }]]);
  duplicarLineasIde(cm, -1);
  assert.equal(cm.texto, "uno\ndos\ndos\ntres");
  assert.deepEqual(cm.cursores, [[{ line: 2, ch: 2 }, { line: 2, ch: 2 }]]);
});

test("duplicar la última línea hacia abajo y la primera hacia arriba", () => {
  const abajo = new EditorFalso("uno\ndos", [[{ line: 1, ch: 0 }]]);
  duplicarLineasIde(abajo, 1);
  assert.equal(abajo.texto, "uno\ndos\ndos");
  assert.deepEqual(abajo.cursores, [[{ line: 2, ch: 0 }, { line: 2, ch: 0 }]]);
  const arriba = new EditorFalso("uno\ndos", [[{ line: 0, ch: 1 }]]);
  duplicarLineasIde(arriba, -1);
  assert.equal(arriba.texto, "uno\nuno\ndos");
  assert.deepEqual(arriba.cursores, [[{ line: 1, ch: 1 }, { line: 1, ch: 1 }]]);
});

test("duplicar con selección de varias líneas copia el bloque entero", () => {
  const cm = new EditorFalso("a\nb\nc\nd", [[{ line: 1, ch: 0 }, { line: 2, ch: 1 }]]);
  duplicarLineasIde(cm, 1);
  assert.equal(cm.texto, "a\nb\nc\nb\nc\nd");
  assert.deepEqual(cm.cursores, [[{ line: 3, ch: 0 }, { line: 4, ch: 1 }]]);
});

test("selección que acaba al principio de una línea no incluye esa línea", () => {
  const cm = new EditorFalso("a\nb\nc", [[{ line: 0, ch: 0 }, { line: 2, ch: 0 }]]);
  duplicarLineasIde(cm, 1);
  assert.equal(cm.texto, "a\nb\na\nb\nc");
});

test("dos cursores duplican sus líneas y quedan en las copias", () => {
  const cm = new EditorFalso("a\nb\nc\nd", [[{ line: 0, ch: 0 }], [{ line: 2, ch: 1 }]]);
  duplicarLineasIde(cm, 1);
  assert.equal(cm.texto, "a\na\nb\nc\nc\nd");
  assert.deepEqual(cm.cursores, [
    [{ line: 1, ch: 0 }, { line: 1, ch: 0 }],
    [{ line: 4, ch: 1 }, { line: 4, ch: 1 }]
  ]);
});

test("en solo lectura no duplica nada", () => {
  const cm = new EditorFalso("a\nb", [[{ line: 0, ch: 0 }]], true);
  duplicarLineasIde(cm, 1);
  assert.equal(cm.texto, "a\nb");
});

test("atajosVsCodeIde: en la web no añade nada; en el programa trae los del item 1", () => {
  assert.deepEqual({ ...cargar(false).atajosVsCodeIde() }, {});
  const atajos = atajosVsCodeIde();
  assert.equal(atajos["Ctrl-/"], "toggleCommentIndented");
  assert.equal(atajos["Ctrl-Shift-K"], "deleteLine");
  assert.equal(atajos["Ctrl-]"], "indentMore");
  assert.equal(atajos["Ctrl-["], "indentLess");
  assert.equal(atajos["Ctrl-Shift-Enter"], "insertLineBefore");
  const cm = new EditorFalso("a\nb", [[{ line: 0, ch: 0 }]]);
  atajos["Shift-Alt-Down"](cm);
  assert.equal(cm.texto, "a\na\nb");
  atajos["Shift-Alt-Up"](cm);
  assert.equal(cm.texto, "a\na\na\nb");
});

test("los dos editores cargan los atajos y Ctrl+Enter sigue siendo «Ejecutar»", () => {
  assert.equal(HTML.match(/\.\.\.atajosVsCodeIde\(\), "Ctrl-S"/g).length, 2, "editor principal y editor dividido");
  assert.ok(HTML.includes('"Ctrl-Enter": () => ejecutarIde()'), "Ctrl+Enter ejecuta en el editor principal");
  assert.ok(HTML.includes('"Ctrl-Enter": () => ejecutarIde(ide.derecha)'), "Ctrl+Enter ejecuta en el dividido");
  assert.ok(HTML.includes('["ejecutar", t("Executar"), ["F5", "Ctrl+Enter"]'), "la paleta sigue anunciando Ctrl+Enter como Ejecutar");
  // mover línea ya estaba en los extraKeys de siempre y no se toca
  assert.equal(HTML.match(/"Alt-Up": "swapLineUp", "Alt-Down": "swapLineDown"/g).length, 2);
  // comentar necesita el addon comment y los comandos insertLineBefore/deleteLine el keymap sublime
  assert.ok(HTML.includes("codemirror/5.65.16/addon/comment/comment.min.js"));
  assert.ok(HTML.includes("codemirror/5.65.16/keymap/sublime.min.js"));
});

test("insertar línea debajo/arriba en la paleta, solo en el programa", () => {
  const bloque = HTML.match(/\.\.\.\(window\.codestudioNativo \? \[\n\s+\["insertarLineaAbajo"[\s\S]*?\n\s+\] : \[\]\),/);
  assert.ok(bloque, "comandos de insertar línea atados a window.codestudioNativo");
  assert.ok(bloque[0].includes('execCommand("insertLineAfter")'));
  assert.ok(bloque[0].includes('execCommand("insertLineBefore")'));
});

test("panel de atajos, teclas reservadas y traducciones al día", () => {
  for (const entrada of ['["Ctrl+Shift+P", "Paleta de comandos"]', '["Shift+Alt+↑/↓", "Duplicar a linha"]',
                         '["Ctrl+Shift+Enter", "Inserir linha acima"]', '["Ctrl+] · Ctrl+[", "Indentar / desindentar"]',
                         '["Alt+↑/↓", "Mover a linha"]', '["Ctrl+Shift+K", "Apagar a linha"]', '["Ctrl+/", "Comentar / descomentar"]'])
    assert.ok(HTML.includes(entrada), `falta en el panel de atajos: ${entrada}`);
  for (const tecla of ['"Ctrl+]"', '"Ctrl+["', '"Ctrl+Shift+Enter"', '"Shift+Alt+ArrowUp"', '"Shift+Alt+ArrowDown"'])
    assert.ok(HTML.includes(tecla), `falta en TECLAS_RESERVADAS_IDE: ${tecla}`);
  for (const texto of ["Inserir linha abaixo", "Inserir linha acima", "Indentar / desindentar"])
    assert.ok(ES[texto], `falta la traducción al español de «${texto}»`);
});
