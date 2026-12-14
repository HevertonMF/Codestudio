// Pruebas de los varios cursores como en VS Code (item 2 del pedido del editor): Alt+clic añade un
// cursor (ya estaba, configureMouse en los dos editores), Ctrl+D selecciona la siguiente coincidencia,
// Ctrl+Shift+L todas, Ctrl+Alt+↑/↓ añade cursor en la línea de arriba/abajo y Esc vuelve a un solo
// cursor. Corre el código real de la pantalla (las funciones *Ide de web/index.html, en node:vm) contra
// un CodeMirror mínimo imitado, y comprueba en el HTML que todo va solo en el programa de Linux, que
// la web sigue con el keymap sublime y que los atajos de siempre no cambiaron. Sin red ni navegador.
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

const FUNCIONES = ["esCaracterPalabraIde", "objetivoOcurrenciasIde", "ocurrenciasIde",
  "seleccionarSiguienteOcurrenciaIde", "seleccionarTodasOcurrenciasIde", "anadirCursorLineaIde",
  "unSoloCursorIde", "atajosVsCodeIde"];

function cargar(nativo) {
  const contexto = { console, window: { codestudioNativo: nativo } };
  vm.createContext(contexto);
  return vm.runInContext(
    FUNCIONES.map(funcion).join("\n") + `\n;({ ${FUNCIONES.join(", ")} })`, contexto);
}

// CodeMirror mínimo: líneas, selecciones con principal y conversiones posición↔índice como el de verdad
class EditorFalso {
  constructor(texto, selecciones, principal = 0) {
    this.lineas = texto.split("\n");
    this.selecciones = selecciones.map(([anchor, head]) => ({ anchor, head: head || anchor }));
    this.principal = principal;
  }
  getValue() { return this.lineas.join("\n"); }
  getLine(n) { return this.lineas[n]; }
  firstLine() { return 0; }
  lastLine() { return this.lineas.length - 1; }
  scrollIntoView() {}
  indexFromPos(pos) {
    let indice = pos.ch;
    for (let linea = 0; linea < pos.line; linea++) indice += this.lineas[linea].length + 1;
    return indice;
  }
  posFromIndex(indice) {
    let linea = 0;
    while (linea < this.lastLine() && indice > this.lineas[linea].length) {
      indice -= this.lineas[linea].length + 1;
      linea++;
    }
    return { line: linea, ch: indice };
  }
  getRange(desde, hasta) {
    return this.getValue().slice(this.indexFromPos(desde), this.indexFromPos(hasta));
  }
  getCursor(que) {
    const rango = this.selecciones[this.principal];
    const ordenado = [rango.anchor, rango.head].sort((a, b) => a.line - b.line || a.ch - b.ch);
    return que === "anchor" ? rango.anchor : que === "head" ? rango.head
      : que === "from" ? ordenado[0] : ordenado[1];
  }
  listSelections() {
    return this.selecciones.map(({ anchor, head }) => ({
      anchor, head,
      from: () => (anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch) ? anchor : head),
      to: () => (anchor.line < head.line || (anchor.line === head.line && anchor.ch <= head.ch) ? head : anchor)
    }));
  }
  setSelection(anchor, head) { this.selecciones = [{ anchor, head: head || anchor }]; this.principal = 0; }
  setSelections(nuevas, principal = 0) { this.selecciones = nuevas; this.principal = principal; }
  addSelection(anchor, head) {
    this.selecciones.push({ anchor, head });
    this.principal = this.selecciones.length - 1;
  }
  // JSON: los objetos {line, ch} nacen dentro del vm y deepStrictEqual mira el prototipo
  get cursores() {
    return JSON.parse(JSON.stringify(this.selecciones.map(s => [s.anchor, s.head])));
  }
}

const ide = cargar(true);
const pos = (line, ch) => ({ line, ch });

test("Ctrl+D: el primero selecciona la palabra y los siguientes añaden coincidencias", () => {
  const cm = new EditorFalso("sol sol sol", [[pos(0, 1)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 0), pos(0, 3)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 0), pos(0, 3)], [pos(0, 4), pos(0, 7)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.equal(cm.cursores.length, 3);
  ide.seleccionarSiguienteOcurrenciaIde(cm);   // ya están todas: no añade nada
  assert.equal(cm.cursores.length, 3);
});

test("Ctrl+D vuelve al principio cuando se acaban las coincidencias de abajo", () => {
  const cm = new EditorFalso("sol\nsol\nsol", [[pos(2, 1)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(2, 0), pos(2, 3)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(2, 0), pos(2, 3)], [pos(0, 0), pos(0, 3)]]);
});

test("Ctrl+D con la palabra entera no caza trozos de otra palabra", () => {
  const cm = new EditorFalso("sol solar sol", [[pos(0, 1)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 0), pos(0, 3)], [pos(0, 10), pos(0, 13)]]);
});

test("Ctrl+D con un trozo seleccionado busca el trozo tal cual", () => {
  const cm = new EditorFalso("solar sol", [[pos(0, 0), pos(0, 2)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 0), pos(0, 2)], [pos(0, 6), pos(0, 8)]]);
});

test("Ctrl+D sobre un espacio no selecciona nada", () => {
  const cm = new EditorFalso("sol  sol", [[pos(0, 4)]]);
  ide.seleccionarSiguienteOcurrenciaIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 4), pos(0, 4)]]);
});

test("Ctrl+Shift+L selecciona todas las coincidencias, principal donde estaba el cursor", () => {
  const cm = new EditorFalso("sol\nluna sol\nsol", [[pos(1, 6)]]);
  ide.seleccionarTodasOcurrenciasIde(cm);
  assert.deepEqual(cm.cursores, [
    [pos(0, 0), pos(0, 3)], [pos(1, 5), pos(1, 8)], [pos(2, 0), pos(2, 3)]
  ]);
  assert.equal(cm.principal, 1);
});

test("Ctrl+Alt+↓/↑ añade un cursor en la misma columna", () => {
  const cm = new EditorFalso("uno\ndos\ntres", [[pos(1, 2)]]);
  ide.anadirCursorLineaIde(cm, 1);
  assert.deepEqual(cm.cursores, [[pos(1, 2), pos(1, 2)], [{ line: 2, ch: 2, goalColumn: 2 }, { line: 2, ch: 2, goalColumn: 2 }]]);
  ide.anadirCursorLineaIde(cm, -1);   // cada cursor añade el de arriba; el de la línea 1 ya existe
  assert.equal(cm.cursores.length, 3);
  assert.ok(cm.cursores.some(([a]) => a.line === 0 && a.ch === 2));
});

test("Ctrl+Alt+↑ en la primera línea y Ctrl+Alt+↓ en la última no hacen nada", () => {
  const arriba = new EditorFalso("uno\ndos", [[pos(0, 1)]]);
  ide.anadirCursorLineaIde(arriba, -1);
  assert.equal(arriba.cursores.length, 1);
  const abajo = new EditorFalso("uno\ndos", [[pos(1, 1)]]);
  ide.anadirCursorLineaIde(abajo, 1);
  assert.equal(abajo.cursores.length, 1);
});

test("Ctrl+Alt+↓ en una línea corta recorta la columna pero la recuerda", () => {
  const cm = new EditorFalso("abcdef\nxy\nabcdef", [[pos(0, 5)]]);
  ide.anadirCursorLineaIde(cm, 1);
  assert.deepEqual(cm.cursores[1], [{ line: 1, ch: 2, goalColumn: 5 }, { line: 1, ch: 2, goalColumn: 5 }]);
  cm.selecciones = [cm.selecciones[1]];   // como si solo quedara el cursor de la línea corta
  ide.anadirCursorLineaIde(cm, 1);
  assert.equal(cm.cursores[1][0].ch, 5, "vuelve a la columna querida");
});

test("Esc vuelve a un solo cursor, el principal", () => {
  const cm = new EditorFalso("sol sol sol", [[pos(0, 0), pos(0, 3)], [pos(0, 4), pos(0, 7)]], 1);
  ide.unSoloCursorIde(cm);
  assert.deepEqual(cm.cursores, [[pos(0, 4), pos(0, 7)]]);
  ide.unSoloCursorIde(cm);   // con uno solo no toca nada
  assert.deepEqual(cm.cursores, [[pos(0, 4), pos(0, 7)]]);
});

test("atajosVsCodeIde: en la web no añade nada; en el programa trae los varios cursores", () => {
  assert.deepEqual({ ...cargar(false).atajosVsCodeIde() }, {});
  const atajos = ide.atajosVsCodeIde();
  for (const tecla of ["Ctrl-D", "Ctrl-Shift-L", "Ctrl-Alt-Up", "Ctrl-Alt-Down"])
    assert.equal(typeof atajos[tecla], "function", `falta ${tecla}`);
  // y los del item 1 siguen ahí
  assert.equal(atajos["Ctrl-/"], "toggleCommentIndented");
  assert.equal(atajos["Ctrl-Shift-K"], "deleteLine");
  const cm = new EditorFalso("sol sol", [[pos(0, 1)]]);
  atajos["Ctrl-D"](cm);
  atajos["Ctrl-D"](cm);
  assert.equal(cm.cursores.length, 2);
  atajos["Ctrl-Shift-L"](cm);
  assert.equal(cm.cursores.length, 2);
});

test("los dos editores: Alt+clic, Ctrl+D/Ctrl+Shift+L de siempre y Esc solo en el programa", () => {
  // Alt+clic añade cursor (y Shift+Alt+arrastrar selecciona en columna) en principal y dividido
  assert.equal(HTML.match(/addNew: ev\.altKey && !ev\.shiftKey/g).length, 2);
  assert.equal(HTML.match(/unit: ev\.altKey && ev\.shiftKey \? "rectangle"/g).length, 2);
  // los extraKeys de siempre siguen (son los que usa la web); el programa los pisa con atajosVsCodeIde,
  // que se extiende después en los dos editores
  assert.equal(HTML.match(/"Ctrl-D": "selectNextOccurrence", "Ctrl-Shift-L": "findAllUnder"/g).length, 2);
  assert.equal(HTML.match(/\.\.\.atajosVsCodeIde\(\), "Ctrl-S"/g).length, 2);
  // Esc colapsa los cursores en el programa y en la web sigue pasando al keymap sublime
  assert.ok(HTML.includes("if (window.codestudioNativo) unSoloCursorIde(cm); else return CodeMirror.Pass;"));
  assert.ok(HTML.includes("window.codestudioNativo && cm.listSelections().length > 1 ? unSoloCursorIde(cm) : CodeMirror.Pass"));
  // Ctrl+Enter sigue siendo «Ejecutar» y mover línea no se tocó
  assert.ok(HTML.includes('"Ctrl-Enter": () => ejecutarIde()'));
  assert.ok(HTML.includes('"Ctrl-Enter": () => ejecutarIde(ide.derecha)'));
  assert.equal(HTML.match(/"Alt-Up": "swapLineUp", "Alt-Down": "swapLineDown"/g).length, 2);
});

test("comandos de varios cursores en la paleta, solo en el programa y sin robar teclas", () => {
  const bloque = HTML.match(/\.\.\.\(window\.codestudioNativo \? \[\n\s+\["insertarLineaAbajo"[\s\S]*?\n\s+\] : \[\]\),/);
  assert.ok(bloque, "bloque de comandos solo del programa");
  for (const id of ["siguienteOcurrencia", "todasOcurrencias", "cursorArriba", "cursorAbajo", "unSoloCursor"])
    assert.ok(bloque[0].includes(`["${id}",`), `falta el comando ${id} en la paleta`);
  assert.ok(!/\["(siguienteOcurrencia|todasOcurrencias|cursorArriba|cursorAbajo|unSoloCursor)", t\("[^"]+"\), \["/.test(bloque[0]),
    "sin tecla propia: Ctrl+D y compañía son del editor, no del atajo global");
});

test("panel de atajos, teclas reservadas y traducciones al día", () => {
  for (const entrada of ['["Ctrl+D", "Selecionar a próxima ocorrência"]',
                         '["Ctrl+Shift+L", "Selecionar todas as ocorrências"]',
                         '["Alt+clique · Ctrl+Alt+↑/↓", "Mais de um cursor"]',
                         '["Esc", "Voltar a um cursor / fechar a busca / sair da tela cheia"]'])
    assert.ok(HTML.includes(entrada), `falta en el panel de atajos: ${entrada}`);
  for (const tecla of ['"Ctrl+D"', '"Ctrl+Shift+L"', '"Ctrl+Alt+ArrowUp"', '"Ctrl+Alt+ArrowDown"'])
    assert.ok(HTML.includes(tecla), `falta en TECLAS_RESERVADAS_IDE: ${tecla}`);
  for (const texto of ["Selecionar todas as ocorrências", "Adicionar cursor acima", "Adicionar cursor abaixo",
                       "Voltar a um cursor só", "Voltar a um cursor / fechar a busca / sair da tela cheia"])
    assert.ok(ES[texto], `falta la traducción al español de «${texto}»`);
});
