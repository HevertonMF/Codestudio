// Bloco 5: ajuste pequeño en las pantallas (confianza 409, MySQL 428 y bilhete SSE con recurso).
// Ejecuta las funciones reales de web/index.html en un DOM falso (node:vm), sin red: fetch es de mentira.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function scriptGrande() {
  let mejor = "";
  for (const m of html.matchAll(/<script(?![^>]*text\/plain)[^>]*>/g)) {
    const fin = html.indexOf("</script>", m.index + m[0].length);
    const cuerpo = html.slice(m.index + m[0].length, fin);
    if (cuerpo.length > mejor.length) mejor = cuerpo;
  }
  return mejor;
}
function funcion(nombre) {
  const codigo = html.match(new RegExp(`^      ((?:async )?function ${nombre}\\([\\s\\S]*?^      })`, "m"));
  assert.ok(codigo, `Falta la función ${nombre}`);
  return codigo[1];
}
function trozo(desde, hasta) {
  const i = html.indexOf(desde), j = html.indexOf(hasta, i);
  assert.ok(i > 0 && j > i, `No se encontró el trozo ${desde}`);
  return html.slice(i, j);
}

// Entorno falso: diálogo de confirmación que acepta o cancela según `aceptar`, fetch con respuestas en cola.
function entorno({ respuestas = [], aceptar = true } = {}) {
  const pedidos = [], dialogos = [], fuentes = [];
  const oyentes = new Set();
  const dialogo = {
    addEventListener: (evento, fn) => { if (evento === "close") oyentes.add(fn); },
    cerrar() { for (const fn of [...oyentes]) { oyentes.delete(fn); fn(); } }
  };
  const cola = [...respuestas];
  const env = {
    window: {}, AYUDANTE: "http://127.0.0.1:8790",
    AbortController, URLSearchParams, setTimeout, clearTimeout,
    t: texto => texto,
    $: () => dialogo,
    tokenPuenteIde: () => "tok",
    olvidarPuenteIde() {},
    comoLista: v => Array.isArray(v) ? v : [],
    leerCuerposTareasIde: async () => [],
    confirm(titulo, texto, fn) {
      dialogos.push(titulo);
      queueMicrotask(() => { if (aceptar) fn(); dialogo.cerrar(); });
    },
    fetch: async (url, opciones = {}) => {
      pedidos.push({ url, cuerpo: opciones.body ? JSON.parse(opciones.body) : undefined });
      const siguiente = cola.shift();
      assert.ok(siguiente, `fetch sin respuesta preparada: ${url}`);
      const [estado, cuerpo] = siguiente;
      return { status: estado, ok: estado >= 200 && estado < 300,
        json: async () => cuerpo, text: async () => JSON.stringify(cuerpo) };
    },
    EventSource: class { constructor(url) { this.url = url; fuentes.push(url); } },
    document: { createDocumentFragment: () => ({ hijos: [], append(...h) { this.hijos.push(...h); } }) },
    textoFaseIde: (etiqueta, texto, clase) => ({ etiqueta, texto, clase, hijos: [],
      append(...h) { this.hijos.push(...h); } }),
    botonFaseIde: (texto, fn) => ({ texto, fn, hijos: [], append(...h) { this.hijos.push(...h); } }),
    irALineaIde() {}
  };
  const codigo = [
    funcion("confirmarDisenoIde"),
    funcion("confirmarMysqlIde"),
    trozo("      let confirmacionMysqlEnCursoIde", "\n      async function gestionarSqlIde"),
    trozo("      let confianzaEnCursoIde", "\n      function abrirPuenteIde"),
    funcion("flujoPcIde"),
    funcion("pintarResultadosPcIde"),
    ";({ solicitarPuenteIde, flujoPcIde, pintarResultadosPcIde })"
  ].join("\n");
  return { api: runInNewContext(codigo, env), pedidos, dialogos, fuentes };
}
const rutas = pedidos => pedidos.map(p => p.url.replace("http://127.0.0.1:8790/pc", ""));

test("el <script> grande sigue en los techos 4/11/0 y Ctrl+Enter sigue siendo Ejecutar", () => {
  const s = scriptGrande();
  assert.equal(s.split("<!--").length - 1, 4);
  assert.equal(s.split("<script").length - 1, 11);
  assert.equal(s.split("</script").length - 1, 0);
  assert.match(html, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
});

test("confianza: 409 fuera de la demo abre el diálogo existente y, al confirmar, repite una vez", async () => {
  const { api, pedidos, dialogos } = entorno({ aceptar: true, respuestas: [
    [409, { error: "no_confiable", detalle: "Confie no projeto" }],
    [200, { tareas: [{ comando: "npm test" }], huella: "h1" }],
    [200, { ok: true }],
    [200, { ok: true, resultados: [] }]
  ] });
  const r = await api.solicitarPuenteIde("/pytest", { datos: { proyecto: "p1" } });
  assert.equal(r.ok, true);
  assert.deepEqual(dialogos, ["Confiar neste projeto?"]);
  assert.deepEqual(rutas(pedidos), ["/pytest", "/tareas?proyecto=p1", "/tareas/confiar", "/pytest"]);
  assert.deepEqual(pedidos[2].cuerpo, { proyecto: "p1", huella: "h1" });
});

test("confianza: cancelar no ejecuta nada y conserva el error 409", async () => {
  const { api, pedidos, dialogos } = entorno({ aceptar: false, respuestas: [
    [409, { error: "no_confiable" }],
    [200, { tareas: [{ comando: "npm test" }], huella: "h1" }]
  ] });
  await assert.rejects(api.solicitarPuenteIde("/pytest", { datos: { proyecto: "p1" } }),
    e => e.estado === 409 && e.message === "no_confiable");
  assert.deepEqual(dialogos, ["Confiar neste projeto?"]);
  assert.deepEqual(rutas(pedidos), ["/pytest", "/tareas?proyecto=p1"]);
});

test("confianza: si al repetir vuelve 409, no hay bucle ni segundo diálogo", async () => {
  const { api, pedidos, dialogos } = entorno({ aceptar: true, respuestas: [
    [409, { error: "no_confiable" }],
    [200, { tareas: [], huella: "h1" }],
    [200, { ok: true }],
    [409, { error: "no_confiable" }]
  ] });
  await assert.rejects(api.solicitarPuenteIde("/venv", { datos: { proyecto: "p1", accion: "crear" } }),
    e => e.message === "no_confiable");
  assert.equal(dialogos.length, 1);
  assert.equal(rutas(pedidos).filter(r => r === "/venv").length, 2);
});

test("confianza: la demo conserva su flujo propio y el caso legítimo no abre diálogo", async () => {
  const demo = entorno({ respuestas: [[409, { error: "no_confiable" }]] });
  await assert.rejects(demo.api.solicitarPuenteIde("/demo/iniciar", { datos: { proyecto: "p1" } }),
    e => e.message === "no_confiable");
  assert.deepEqual(demo.dialogos, []);
  const bien = entorno({ respuestas: [[200, { ok: true }]] });
  assert.equal((await bien.api.solicitarPuenteIde("/pytest", { datos: { proyecto: "p1" } })).ok, true);
  assert.deepEqual(bien.dialogos, []);
});

test("MySQL: 428 muestra la confirmación existente y repite una vez con confirmado:true", async () => {
  const { api, pedidos, dialogos } = entorno({ aceptar: true, respuestas: [
    [428, { error: "confirmar", local: false }],
    [200, { bases: ["tienda"] }]
  ] });
  const r = await api.solicitarPuenteIde("/mysql/esquema", { datos: { host: "db.example", base: "tienda" } });
  assert.deepEqual(r.bases, ["tienda"]);
  assert.deepEqual(dialogos, ["Ligar a este servidor MySQL?"]);
  assert.equal(pedidos.length, 2);
  assert.equal(pedidos[0].cuerpo.confirmado, undefined);
  assert.equal(pedidos[1].cuerpo.confirmado, true);
});

test("MySQL: cancelar en el 428 no repite y conserva el error", async () => {
  const { api, pedidos, dialogos } = entorno({ aceptar: false, respuestas: [
    [428, { error: "confirmar", local: false }]
  ] });
  await assert.rejects(api.solicitarPuenteIde("/mysql/consulta",
    { datos: { host: "db.example", base: "tienda", sql: "SELECT 1", soloLectura: true } }),
    e => e.estado === 428 && e.message === "confirmar");
  assert.equal(dialogos.length, 1);
  assert.equal(pedidos.length, 1);
});

test("MySQL: la consulta ya confirmada en pantalla manda confirmado:true sin segundo diálogo", async () => {
  assert.match(html, /datos: \{ \.\.\.datos, sql, soloLectura, \.\.\.\(confirmado \? \{ confirmado: true \} : \{\}\) \}/);
  const { api, pedidos, dialogos } = entorno({ respuestas: [[200, { columnas: [], filas: [] }]] });
  await api.solicitarPuenteIde("/mysql/consulta",
    { datos: { host: "localhost", base: "tienda", sql: "DELETE FROM t", soloLectura: false, confirmado: true } });
  assert.equal(pedidos.length, 1);
  assert.deepEqual(dialogos, []);
});

test("SSE: el bilhete va ligado al recurso (id de proceso y proyecto)", async () => {
  const uno = entorno({ respuestas: [[200, { bilhete: "b1" }]] });
  await uno.api.flujoPcIde("/pty/salida", { id: "proc-1" });
  assert.deepEqual(uno.pedidos[0].cuerpo, { canal: "/pc/pty/salida", recurso: "proc-1" });
  assert.match(uno.fuentes[0], /id=proc-1&bilhete=b1/);
  const dos = entorno({ respuestas: [[200, { bilhete: "b2" }]] });
  await dos.api.flujoPcIde("/fs/vigilar", { proyecto: "p1" });
  assert.deepEqual(dos.pedidos[0].cuerpo, { canal: "/pc/fs/vigilar", recurso: "p1" });
  assert.match(dos.fuentes[0], /proyecto=p1&bilhete=b2/);
});

test("pintar dos veces seguidas en DOM falso no rompe ni duplica", () => {
  const { api } = entorno();
  const etiqueta = { id: "pendencias" };
  const caja = { etiqueta, hijos: null, replaceChildren(...h) { this.hijos = h; } };
  const encontrados = [{ ruta: "a.js", n: 3, texto: "hola" }];
  api.pintarResultadosPcIde(caja, encontrados, 1);
  const primera = caja.hijos;
  api.pintarResultadosPcIde(caja, encontrados, 1);
  assert.equal(caja.etiqueta, etiqueta);
  assert.equal(caja.hijos.length, primera.length);
  assert.equal(caja.hijos[0].hijos.length, 2);
});
