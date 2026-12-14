// Pruebas de las pestañas como en VS Code (item 4 del pedido del editor): un clic en el árbol abre
// pestaña de vista previa (cursiva, sustituida por la siguiente), doble clic o editar la fija, el ●
// de «sin guardar» ocupa el sitio de la ×, menú de la pestaña (cerrar, cerrar las demás, cerrar las
// de la derecha, cerrar las guardadas) sin cerrar sucias en silencio, y arrastrar / Alt+←/→ para
// reordenar. Corre el código real de la pantalla (las funciones *Ide de web/index.html, en node:vm)
// y comprueba en el HTML que todo va solo en el programa de Linux y que la web no cambia.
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

const FUNCIONES = ["previaIde", "fijarPestanaIde", "abrirEnPestanasIde", "rutasCerrarPestanasIde",
  "cerrarPestanasIde", "cerrarPestanasConConfirmacionIde", "reordenarPestanaIde",
  "enfocarPestanaIde", "moverPestanaIde", "contenidoCerrarPestanaIde"];

function cargar(nativo) {
  const contexto = {
    console,
    window: { codestudioNativo: nativo },
    ide: null,
    t: (texto, vars) => vars ? texto.replace("{nome}", vars.nome) : texto,
    pintarPestanasIde() {}, pintarArbolIde() {}, mostrarArchivoIde() {},
    programarAutoguardadoIde() {}, guardarSesionIde() {},
    $: selector => selector === "#confirmDialog" ? contexto.dialogo : null,
    dialogo: null,
    confirmaciones: [],
    confirm(titulo, texto, fn) { contexto.confirmaciones.push({ titulo, texto, fn }); }
  };
  // diálogo de confirmación imitado: guarda los oyentes de «close» para dispararlos al responder
  const oyentes = new Set();
  contexto.dialogo = {
    addEventListener: (tipo, fn) => { if (tipo === "close") oyentes.add(fn); },
    removeEventListener: (tipo, fn) => oyentes.delete(fn),
    dispararCierre: () => [...oyentes].forEach(fn => fn())
  };
  vm.createContext(contexto);
  const api = vm.runInContext(
    FUNCIONES.map(funcion).join("\n") + `\n;({ ${FUNCIONES.join(", ")} })`, contexto);
  // responder a la confirmación pendiente: aceptar llama a fn y luego llega el «close» del diálogo
  api.responder = acepta => {
    const pendiente = contexto.confirmaciones.shift();
    assert.ok(pendiente, "no había confirmación pendiente");
    if (acepta) pendiente.fn();
    contexto.dialogo.dispararCierre();
    return pendiente;
  };
  api.contexto = contexto;
  return api;
}

const estado = (abiertos, extra = {}) => ({
  ej: { id: "proyecto-1" }, abiertos: [...abiertos], activo: abiertos.at(-1) || null,
  sucios: new Set(), previa: null, derecha: null, ...extra
});
// los arrays nacen dentro del vm y deepStrictEqual mira el prototipo: se comparan por JSON
const lista = valor => JSON.parse(JSON.stringify(valor));

test("vista previa: la siguiente sustituye a la anterior en su sitio, una sola por proyecto", () => {
  const api = cargar(true);
  const est = estado(["a.py"]);
  api.abrirEnPestanasIde(est, "b.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py"]);
  assert.equal(api.previaIde(est), "b.py");
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "c.py"]);   // b.py sale, c.py ocupa su sitio
  assert.equal(api.previaIde(est), "c.py");
  // clic en el árbol sobre una pestaña ya fija: no se vuelve vista previa
  api.abrirEnPestanasIde(est, "a.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "c.py"]);
  assert.equal(api.previaIde(est), "c.py");
  // clic sobre la propia vista previa: sigue siendo vista previa
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.equal(api.previaIde(est), "c.py");
});

test("fijar: doble clic, abrir «en serio» y abrir desde paleta/búsqueda/F12 fijan la vista previa", () => {
  const api = cargar(true);
  const est = estado(["a.py"]);
  api.abrirEnPestanasIde(est, "b.py", true);
  assert.equal(api.fijarPestanaIde(est, "b.py"), true);        // doble clic
  assert.equal(api.previaIde(est), null);
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py"]);   // b.py ya fija: no se sustituye
  api.abrirEnPestanasIde(est, "c.py", false);                  // paleta/F12 sobre la vista previa: la fija
  assert.equal(api.previaIde(est), null);
  api.abrirEnPestanasIde(est, "d.py", false);                  // abrir fijo añade pestaña fija
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py", "d.py"]);
  assert.equal(api.previaIde(est), null);
});

test("vista previa sucia nunca se sustituye: se fija y la nueva entra detrás", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py"], { previa: "b.py" });
  est.sucios.add("b.py");   // aunque algo la dejara sucia sin fijar (editar ya la fija en el editor)
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py"]);
  assert.equal(api.previaIde(est), "c.py");
  assert.ok(est.sucios.has("b.py"));   // los cambios siguen ahí
});

test("vista previa en el lado dividido no se sustituye", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py"], { previa: "b.py", derecha: "b.py" });
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py"]);
  assert.equal(api.previaIde(est), "c.py");
});

test("en la web no hay vista previa: abrir añade pestaña como siempre y nada se fija", () => {
  const api = cargar(false);
  const est = estado(["a.py"], { previa: "a.py" });
  api.abrirEnPestanasIde(est, "b.py", true);
  api.abrirEnPestanasIde(est, "c.py", true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py"]);   // ninguna sustituye a otra
  assert.equal(api.previaIde(est), null);
  assert.equal(api.fijarPestanaIde(est, "a.py"), false);
  assert.equal(api.contenidoCerrarPestanaIde(true), null);   // la × de siempre, con el ● en el nombre
});

test("el ● ocupa el sitio de la × solo en el programa y solo si hay cambios sin guardar", () => {
  const api = cargar(true);
  const sucia = api.contenidoCerrarPestanaIde(true);
  assert.match(sucia, /ide-punto-sucia[^>]*>●</);
  assert.match(sucia, /ide-x-cerrar[^>]*>×</);   // la × está, sale al pasar el ratón o con el foco (CSS)
  assert.equal(api.contenidoCerrarPestanaIde(false), null);
  // en el programa el ● ya no va también dentro del nombre; en la web sí, como siempre
  assert.match(HTML, /contenidoPestanaIde\(r, r\.split\("\/"\)\.pop\(\), !window\.codestudioNativo && ide\.sucios\.has\(r\)\)/);
  assert.match(HTML, /!window\.codestudioNativo && est\.sucios\.has\(ruta\)/);
  assert.match(HTML, /\.es-programa \.ide-pestana:hover \.ide-punto-sucia[^{]*\{ display:none; \}/);
  assert.match(HTML, /\.es-programa \.ide-pestana:focus-within \.ide-x-cerrar \{ display:inline; \}/);
});

test("los cuatro cierres del menú eligen las rutas de VS Code", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py", "c.py", "d.py"]);
  est.sucios.add("c.py");
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "b.py", "una")), ["b.py"]);
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "b.py", "otras")), ["a.py", "c.py", "d.py"]);
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "b.py", "derecha")), ["c.py", "d.py"]);
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "d.py", "derecha")), []);
  // «cerrar las guardadas» nunca toca una sucia, ni siquiera la de referencia
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "c.py", "guardadas")), ["a.py", "b.py", "d.py"]);
  assert.deepEqual(lista(api.rutasCerrarPestanasIde(est, "no-esta.py", "otras")), []);
});

test("cerrar en bloque deja activo, lado dividido y vista previa coherentes", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py", "c.py"], { activo: "b.py", derecha: "c.py", previa: "c.py" });
  api.contexto.ide = est;
  assert.equal(api.cerrarPestanasIde(est, ["b.py", "c.py"]), true);
  assert.deepEqual(lista(est.abiertos), ["a.py"]);
  assert.equal(est.activo, "a.py");
  assert.equal(est.derecha, null);
  assert.equal(est.previa, null);
  assert.equal(api.cerrarPestanasIde(est, ["no-esta.py"]), false);
  assert.deepEqual(lista(est.abiertos), ["a.py"]);
});

test("cerrar las otras: cada sucia pide confirmación y cancelar solo salva esa", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py", "c.py", "d.py"], { activo: "a.py" });
  est.sucios.add("b.py"); est.sucios.add("d.py");
  api.contexto.ide = est;
  api.cerrarPestanasConConfirmacionIde(est, api.rutasCerrarPestanasIde(est, "a.py", "otras"));
  const primera = api.responder(true);    // b.py sucia: se acepta cerrar sin guardar
  assert.match(primera.texto, /b\.py/);
  const segunda = api.responder(false);   // d.py sucia: se cancela, se queda
  assert.match(segunda.texto, /d\.py/);
  assert.deepEqual(lista(est.abiertos), ["a.py", "d.py"]);   // c.py limpia cerró sin preguntar
  assert.ok(est.sucios.has("d.py"));
});

test("cerrar las guardadas no pregunta nada y deja las sucias abiertas", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py", "c.py"], { activo: "b.py" });
  est.sucios.add("b.py");
  api.contexto.ide = est;
  api.cerrarPestanasConConfirmacionIde(est, api.rutasCerrarPestanasIde(est, "b.py", "guardadas"));
  assert.equal(api.contexto.confirmaciones.length, 0);
  assert.deepEqual(lista(est.abiertos), ["b.py"]);
  assert.equal(est.activo, "b.py");
});

test("reordenar arrastrando: antes, después, misma pestaña y ruta que no está", () => {
  const api = cargar(true);
  const abiertas = ["a.py", "b.py", "c.py", "d.py"];
  assert.deepEqual(lista(api.reordenarPestanaIde(abiertas, "a.py", "c.py", false)), ["b.py", "a.py", "c.py", "d.py"]);
  assert.deepEqual(lista(api.reordenarPestanaIde(abiertas, "a.py", "c.py", true)), ["b.py", "c.py", "a.py", "d.py"]);
  assert.deepEqual(lista(api.reordenarPestanaIde(abiertas, "d.py", "a.py", false)), ["d.py", "a.py", "b.py", "c.py"]);
  assert.deepEqual(lista(api.reordenarPestanaIde(abiertas, "b.py", "b.py", true)), abiertas);
  assert.deepEqual(lista(api.reordenarPestanaIde(abiertas, "x.py", "a.py", true)), abiertas);
  assert.deepEqual(abiertas, ["a.py", "b.py", "c.py", "d.py"]);   // no toca el array original
});

test("Alt+←/→ mueve la pestaña un sitio y en los bordes no pasa nada", () => {
  const api = cargar(true);
  const est = estado(["a.py", "b.py", "c.py"]);
  assert.equal(api.moverPestanaIde(est, "b.py", 1), true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "c.py", "b.py"]);
  assert.equal(api.moverPestanaIde(est, "b.py", 1), false);
  assert.equal(api.moverPestanaIde(est, "a.py", -1), false);
  assert.equal(api.moverPestanaIde(est, "b.py", -1), true);
  assert.deepEqual(lista(est.abiertos), ["a.py", "b.py", "c.py"]);
});

test("solo el programa: árbol, menú, arrastrar y paleta van con codestudioNativo y letra grande", () => {
  // un clic en el árbol abre vista previa; doble clic fija
  assert.match(HTML, /abrirArchivoIde\(r, true, \{ previa: true \}\)/);
  assert.match(HTML, /b\.ondblclick = \(\) => \{ activarRaiz\(b\); fijarPestanaIde\(ide, b\.dataset\.ideArch\); \}/);
  // editar fija la vista previa (en el change del documento)
  assert.match(HTML, /if \(est\.previa === ruta\) est\.previa = null;   \/\/ editar fija la vista previa/);
  // menú de la pestaña con los cuatro cierres y fijar, grande y con foco visible
  for (const rotulo of ["Fixar aba", "Fechar as outras", "Fechar à direita", "Fechar as salvas"])
    assert.ok(HTML.includes(`t("${rotulo}")`), `falta «${rotulo}» en el menú`);
  assert.match(HTML, /\.es-programa \.ide-menu-pestana button \{ min-height:50px;[^}]*font-size:17px;/);
  assert.match(HTML, /\.es-programa \.ide-menu-pestana button:focus-visible \{ outline:3px/);
  assert.match(HTML, /grupo\.oncontextmenu = ev => \{/);
  assert.match(HTML, /ev\.shiftKey && ev\.key === "F10"/);
  // vista previa en cursiva y pestañas con letra grande, solo en el programa
  assert.match(HTML, /\.es-programa \.ide-pestana\.ide-pestana-previa \.ide-nombre-pestana \{ font-style:italic; \}/);
  assert.match(HTML, /\.es-programa \.ide-pestanas \.ide-pestana-nombre \{ font-size:15px;/);
  // arrastrar para reordenar, con indicador y solo dentro del mismo proyecto
  assert.match(HTML, /application\/x-ide-pestana/);
  assert.match(HTML, /ide-soltar-antes/);
  assert.match(HTML, /origen\.proyecto !== String\(est\.ej\.id\)/);
  // conectarPestanaIde no hace nada en la web
  assert.match(HTML, /function conectarPestanaIde\(grupo, abrir, est, ruta\) \{\n        \/\/ solo el programa[^\n]*\n        if \(!window\.codestudioNativo\) return;/);
  // comandos en la paleta, dentro del bloque del programa
  for (const id of ["fijarPestana", "cerrarOtrasPestanas", "cerrarPestanasDerecha", "cerrarPestanasGuardadas"])
    assert.ok(HTML.includes(`["${id}",`), `falta el comando ${id} en la paleta`);
  // traducciones al español de los textos nuevos
  for (const clave of ["Fixar aba", "Fechar as outras", "Fechar à direita", "Fechar as salvas",
    "Fechar sem salvar?", "Menu da aba", "prévia, duplo clique fixa a aba", "Mover a aba"])
    assert.ok(ES[clave], `falta la traducción de «${clave}»`);
});

test("lo de siempre no cambia: Ctrl+Enter sigue Ejecutar y la web cierra como antes", () => {
  assert.match(HTML, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
  assert.match(HTML, /\["ejecutar", t\("Executar"\), \["F5", "Ctrl\+Enter"\]/);
  // en la web, cerrar una pestaña sigue el camino de siempre (sin confirmación nueva)
  assert.match(HTML, /if \(window\.codestudioNativo\) \{ cerrarPestanasConConfirmacionIde\(ide, \[b\.dataset\.ideCerrar\]\); return; \}/);
  assert.match(HTML, /if \(window\.codestudioNativo\) \{ cerrarPestanasConConfirmacionIde\(est, \[ruta\]\); return; \}/);
  // abrir sin opciones (paleta, búsqueda, F12) abre pestaña fija
  assert.match(HTML, /function abrirArchivoIde\(ruta, enfocar = true, opciones = \{\}\)/);
  assert.match(HTML, /abrirEnPestanasIde\(ide, ruta, !!opciones\.previa\)/);
});
