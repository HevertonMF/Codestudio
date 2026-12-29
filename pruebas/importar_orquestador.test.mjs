import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// «Importar do orquestrador» (Meus projetos): la ventana se monta dos veces seguidas en un DOM falso, el filtro deja
// fuera lo privado/binario y reimportar actualiza el mismo proyecto por el slug.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const bloque = html.slice(html.indexOf("      const ARCHIVO_FUERA_ORQ"), html.indexOf("      async function exportarTodo()"));

function nodo(etiqueta, texto = "", clase = "") {
  return { etiqueta, textContent: texto, className: clase, hijos: [], atributos: {}, checked: false, disabled: false,
    setAttribute(k, v) { this.atributos[k] = v; }, append(...h) { this.hijos.push(...h); },
    showModal() { this.abierto = true; }, close() { this.abierto = false; } };
}
const todos = n => [n, ...(n.hijos || []).flatMap(todos)];
const textos = n => todos(n).map(h => h.textContent).join(" | ");

function entorno({ proyectos, arboles, contenidos, existentes = [] }) {
  const llamadas = [], estado = nodo("p");
  const contexto = {
    URLSearchParams, setInterval() {}, llamadas, dialogos: [], comoLista: v => Array.isArray(v) ? v : [],
    t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ""), ext: c => (c.split(".").pop() || "").toLowerCase(),
    errorApi: e => "erro " + e.status, apartarGrandes: async a => a, cargarLista: async () => { contexto.recargado = true; },
    $: sel => sel === "#ejStatus" ? estado : null, estado,
    document: { createElement: etiqueta => nodo(etiqueta) },
    textoFaseIde: (etiqueta, texto, clase) => nodo(etiqueta, texto, clase),
    botonFaseIde: (texto, accion) => Object.assign(nodo("button", texto), { onclick: accion }),
    dialogoFaseIde: titulo => { const d = nodo("dialog", titulo); contexto.dialogos.push(d); return d; },
    solicitarPuenteIde: async (ruta, opciones = {}) => {
      llamadas.push({ ruta, datos: opciones.datos });
      if (ruta === "/proyectos") return { proyectos };
      if (ruta.startsWith("/fs/arbol?")) return { archivos: arboles[new URLSearchParams(ruta.split("?")[1]).get("proyecto")] };
      if (ruta === "/fs/leer-varios") return { archivos: Object.fromEntries(opciones.datos.rutas.map(r => [r, contenidos[r]])) };
      throw new Error("ruta " + ruta);
    },
    api: async (ruta, opciones = {}) => {
      llamadas.push({ api: ruta, metodo: opciones.method || "GET", cuerpo: opciones.body && JSON.parse(opciones.body) });
      if (ruta === "/api/ejercicios?slugs=1") return { ejercicios: existentes };
      return { ok: true };
    },
  };
  runInNewContext(bloque + "\n;this.esProyectoOrquestador = esProyectoOrquestador;", contexto);
  return contexto;
}

const PROYECTOS = [
  { id: "a1", nombre: "teste-imc", ruta: "/home/x/Codestudio/projetos/teste-imc" },
  { id: "b2", nombre: "Meu repo", ruta: "/home/x/SSD/repos/outro" },
];
const ARBOLES = { a1: [
  { ruta: "README.md", tam: 90 }, { ruta: "index.html", tam: 400 }, { ruta: "app.js", tam: 300 },
  { ruta: ".env", tam: 30 }, { ruta: "storage/datos.json", tam: 50 }, { ruta: "logo.png", tam: 900, binario: true },
  { ruta: "dados.sqlite", tam: 2000 }, { ruta: "grande.txt", tam: 2_000_000 }, { ruta: "config.js", tam: 80 },
] };
const CONTENIDOS = {
  "README.md": { texto: "# Calculadora IMC\n\nCalcula o IMC e mostra a faixa de peso.\n\n## Como usar" },
  "index.html": { texto: "<!doctype html><title>IMC</title>" }, "app.js": { texto: "export const imc = (p, a) => p / a ** 2;" },
  "config.js": { texto: "const clave = 'gsk_" + "a".repeat(30) + "';" },
};

test("el filtro deja fuera binarios, .env, storage/, SQLite y lo grande", () => {
  const c = entorno({ proyectos: [], arboles: {}, contenidos: {} });
  assert.deepEqual(c.archivosImportablesOrq(ARBOLES.a1).map(a => a.ruta), ["app.js", "config.js", "index.html", "README.md"]);
  assert.equal(c.esProyectoOrquestador(PROYECTOS[0]), true);
  assert.equal(c.esProyectoOrquestador(PROYECTOS[1]), false);
  assert.equal(c.esProyectoOrquestador({ ruta: "C:\\Users\\x\\Codestudio\\projetos\\p" }), true);
  assert.equal(c.resumenDeReadmeOrq(CONTENIDOS["README.md"].texto), "Calcula o IMC e mostra a faixa de peso.");
});

test("la ventana se monta dos veces, solo con los proyectos del orquestador, e importa sin el archivo con clave", async () => {
  const c = entorno({ proyectos: PROYECTOS, arboles: ARBOLES, contenidos: CONTENIDOS });
  for (let vez = 0; vez < 2; vez++) {
    await c.abrirImportarOrquestador();
    await new Promise(r => setImmediate(r));
    const d = c.dialogos.at(-1);
    assert.equal(d.abierto, true);
    const texto = textos(d);
    assert.match(texto, /Importar do orquestrador/);
    assert.match(texto, /teste-imc \| 4 arquivos/);
    assert.doesNotMatch(texto, /Meu repo/);
  }
  const d = c.dialogos.at(-1), boton = todos(d).find(n => n.etiqueta === "button" && n.textContent === "Importar");
  await boton.onclick();
  const envio = c.llamadas.find(l => l.metodo === "POST");
  assert.equal(envio.api, "/api/ejercicios");
  assert.equal(envio.cuerpo.slug, "orquestrador-a1");
  assert.equal(envio.cuerpo.titulo, "teste-imc");
  assert.equal(envio.cuerpo.archivo_principal, "index.html");
  assert.deepEqual(envio.cuerpo.archivos.map(a => a.ruta), ["app.js", "index.html", "README.md"]);
  assert.deepEqual(envio.cuerpo.etiquetas, ["orquestrador", "javascript", "html"]);
  assert.equal(d.abierto, false);
  assert.equal(c.recargado, true);
  assert.equal(c.estado.textContent, "1 importados, 0 atualizados.");
});

test("reimportar actualiza el mismo proyecto por el slug y sin proyectos lo dice", async () => {
  const c = entorno({ proyectos: PROYECTOS, arboles: ARBOLES, contenidos: CONTENIDOS, existentes: [{ slug: "orquestrador-a1", id: 77 }] });
  await c.abrirImportarOrquestador();
  await new Promise(r => setImmediate(r));
  await todos(c.dialogos.at(-1)).find(n => n.textContent === "Importar" && n.etiqueta === "button").onclick();
  const envio = c.llamadas.find(l => l.metodo === "PUT");
  assert.equal(envio.api, "/api/ejercicios/77");
  assert.equal(c.estado.textContent, "0 importados, 1 atualizados.");
  const vacio = entorno({ proyectos: [PROYECTOS[1]], arboles: {}, contenidos: {} });
  await vacio.abrirImportarOrquestador();
  assert.match(textos(vacio.dialogos[0]), /Nenhum projeto do orquestrador/);
});

test("el botón solo aparece en el programa, al lado de «Importar (.json)»", () => {
  assert.match(html, /id="ejImportar">\$\{t\("Importar \(\.json\)"\)\}<\/button>\$\{window\.codestudioNativo \? `<button class="btn" id="ejImportarOrq">/);
  assert.match(html, /\$\("#ejImportarOrq"\)\.onclick = abrirImportarOrquestador/);
});
