// Pruebas de la carga de archivos del PC en el Editor (web/index.html), con el código real de la pantalla
// (pruebas/ayuda_editor_pc.mjs lo corre en node:vm) contra el puente de verdad (scripts/puente_disco.mjs) en una
// carpeta temporal. HOME falso; sin red, sin navegador.
// Comprueba: lo que se ve primero, como mucho 2 pedidos de la carga en masa a la vez entre proyectos, pausa con
// lecturas de la persona, lotes de 40, ayudante antiguo sin /pc/fs/leer-varios, «limite» y la prisa de quien espera.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { atenderDisco } from "../scripts/puente_disco.mjs";
import { dirTemporal } from "./ayuda.mjs";
import { cargarEditorPc, espacioPc } from "./ayuda_editor_pc.mjs";

let casa, casaAntes;
before(() => {
  casaAntes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-editor-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
});
after(() => {
  if (casaAntes.HOME === undefined) delete process.env.HOME; else process.env.HOME = casaAntes.HOME;
  if (casaAntes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = casaAntes.XDG_CONFIG_HOME;
  if (casa && casa.startsWith(os.tmpdir() + path.sep)) fs.rmSync(casa, { recursive: true, force: true });
});

const espera = ms => new Promise(ok => setTimeout(ok, ms));
function proyecto(t, n = 90) {
  const raiz = dirTemporal(t, "codestudio-editor-proyecto-");
  for (let i = 0; i < n; i++) {
    fs.mkdirSync(path.join(raiz, "src", "m" + (i % 5)), { recursive: true });
    fs.writeFileSync(path.join(raiz, "src", "m" + (i % 5), `a${i}.js`), `// archivo ${i}\n`);
  }
  fs.writeFileSync(path.join(raiz, "leeme.md"), "# Proyecto\n");
  fs.writeFileSync(path.join(raiz, "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]));
  return raiz;
}

// El puente de verdad, con un registro de cada pedido (inicio/fin) y un retraso opcional por pedido.
function puente(raices, { retraso = () => 3, sinLote = false, alterar } = {}) {
  const registro = [];
  let enCurso = 0;
  async function pedir(ruta, datos) {
    const p = { ruta, datos, inicio: performance.now(), fin: null };
    registro.push(p);
    enCurso++;
    try {
      await espera(retraso(p));
      const [camino, consulta] = ruta.split("?");
      const proyecto = datos?.proyecto ?? new URLSearchParams(consulta).get("proyecto");
      if (sinLote && camino === "/fs/leer-varios") throw Object.assign(new Error("ruta"), { estado: 404, rutaAusente: true });
      let respuesta;
      const url = new URL("http://127.0.0.1/pc" + ruta);
      await atenderDisco({ req: { method: datos === undefined ? "GET" : "POST", on() {} }, res: {}, ruta: "/pc" + camino, url,
        responder: (codigo, c) => { respuesta = c; }, leerCuerpo: async () => datos, carpetaDe: () => raices[proyecto], cabeceras: {} });
      return alterar ? alterar(camino, datos, respuesta) : respuesta;
    } finally { enCurso--; p.fin = performance.now(); }
  }
  const arbol = id => pedir("/fs/arbol?" + new URLSearchParams({ proyecto: id }));
  return { pedir, registro, arbol, enCurso: () => enCurso };
}
// cuántos pedidos de la carga en masa coincidieron en el tiempo como mucho
function maxSimultaneos(pedidos) {
  const eventos = pedidos.flatMap(p => [[p.inicio, 1], [p.fin, -1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let ahora = 0, max = 0;
  for (const [, d] of eventos) max = Math.max(max, ahora += d);
  return max;
}
const contenido = (raiz, a) => fs.readFileSync(path.join(raiz, a.ruta), "utf8");

test("al abrir: el archivo activo se lee antes de la carga en masa, que va en lotes de 40 y 2 a la vez entre proyectos", async (t) => {
  const raices = { p1: proyecto(t), p2: proyecto(t), p3: proyecto(t) };
  const ayudante = puente(raices, { retraso: p => p.ruta === "/fs/leer" ? 40 : 5 });
  const editor = cargarEditorPc({ pedir: ayudante.pedir });
  const espacios = {};
  for (const id of Object.keys(raices)) espacios[id] = espacioPc(editor, id, await ayudante.arbol(id), { activo: id === "p1" ? "src/m3/a8.js" : null });
  ayudante.registro.length = 0;
  await Promise.all(Object.values(espacios).map(est => editor.cargarTextosPcIde(est, false, { fondo: true })));

  const activo = ayudante.registro.find(p => p.ruta === "/fs/leer");
  const lotes = ayudante.registro.filter(p => p.ruta === "/fs/leer-varios");
  assert.equal(activo?.datos.ruta, "src/m3/a8.js", "el archivo activo se pide con /pc/fs/leer");
  assert.ok(lotes.length >= 9, `3 proyectos × 91 textos en lotes (${lotes.length} lotes)`);
  assert.ok(lotes.filter(l => l.datos.proyecto === "p1").every(l => l.inicio >= activo.fin), "la carga de p1 empieza después del archivo activo");
  assert.ok(lotes.every(l => l.datos.rutas.length <= 40), "como mucho 40 archivos por pedido");
  assert.ok(maxSimultaneos(lotes) <= 2, `como mucho 2 lotes a la vez entre proyectos (hubo ${maxSimultaneos(lotes)})`);
  for (const [id, est] of Object.entries(espacios)) {
    for (const a of est.archivos.filter(x => !x.binario)) {
      assert.equal(a.pendientePc, false, `${id}/${a.ruta} cargado`);
      assert.equal(a.contenido, contenido(raices[id], a));
    }
    assert.equal(est.archivos.find(x => x.binario).pendientePc, true, "los binarios no entran en la carga de textos");
  }
  assert.equal(ayudante.registro.filter(p => p.ruta === "/fs/leer").length, 1, "nada más se pide uno a uno");
});

test("la carga en masa se pausa mientras la persona espera un archivo", async (t) => {
  const raices = { p1: proyecto(t, 200) };
  const ayudante = puente(raices, { retraso: p => p.ruta === "/fs/leer" ? 120 : 15 });
  const editor = cargarEditorPc({ pedir: ayudante.pedir });
  const est = espacioPc(editor, "p1", await ayudante.arbol("p1"));
  ayudante.registro.length = 0;
  const carga = editor.cargarTextosPcIde(est, false, { fondo: true });
  await espera(40);
  const elegido = est.archivos.find(a => a.ruta === "src/m4/a199.js");
  assert.equal(elegido.pendientePc, true, "el archivo todavía no se había cargado");
  const clic = editor.leerArchivoPcIde(est, elegido);
  assert.equal(editor.lecturasInteractivasPcIde.size, 1, "la lectura de la persona cuenta como interactiva");
  await clic;
  await carga;
  const lectura = ayudante.registro.find(p => p.ruta === "/fs/leer");
  const durante = ayudante.registro.filter(p => p.ruta === "/fs/leer-varios" && p.inicio > lectura.inicio && p.inicio < lectura.fin);
  assert.deepEqual(durante, [], "ningún lote empieza mientras la lectura de la persona está pendiente");
  assert.equal(elegido.contenido, contenido(raices.p1, elegido));
  assert.ok(est.archivos.filter(a => !a.binario).every(a => !a.pendientePc), "y después la carga termina");
});

test("quien espera la carga (ejecutar, buscar) no espera al navegador ocioso", async (t) => {
  const raices = { p1: proyecto(t, 120) };
  const ayudante = puente(raices, { retraso: () => 2 });
  // un navegador ocupado: el requestIdleCallback solo llega al vencer su timeout (1,5 s)
  const editor = cargarEditorPc({ pedir: ayudante.pedir, requestIdleCallback: (fn, { timeout }) => setTimeout(fn, timeout) });
  const est = espacioPc(editor, "p1", await ayudante.arbol("p1"));
  const fondo = editor.cargarTextosPcIde(est, false, { fondo: true });
  await espera(20);
  const t0 = performance.now();
  await editor.cargarTextosPcIde(est);
  const ms = performance.now() - t0;
  assert.ok(ms < 600, `la carga con prisa terminó en ${ms.toFixed(0)} ms (sin esperar las pausas de 1,5 s)`);
  assert.ok(est.archivos.filter(a => !a.binario).every(a => !a.pendientePc));
  await fondo;
});

test("ayudante antiguo sin /pc/fs/leer-varios: se lee uno a uno y no se vuelve a intentar el lote", async (t) => {
  const raices = { p1: proyecto(t, 50) };
  const ayudante = puente(raices, { sinLote: true, retraso: () => 1 });
  const editor = cargarEditorPc({ pedir: ayudante.pedir });
  const est = espacioPc(editor, "p1", await ayudante.arbol("p1"));
  ayudante.registro.length = 0;
  await editor.cargarTextosPcIde(est);
  // los 2 pedidos de la carga pueden salir antes de que vuelva el primer 404; después, ninguno más
  assert.ok(ayudante.registro.filter(p => p.ruta === "/fs/leer-varios").length <= 2, "como mucho 2 intentos de lote");
  assert.equal(ayudante.registro.filter(p => p.ruta === "/fs/leer").length, 51);
  assert.ok(maxSimultaneos(ayudante.registro) <= 2, "uno a uno, también como mucho 2 a la vez");
  for (const a of est.archivos.filter(x => !x.binario)) assert.equal(a.contenido, contenido(raices.p1, a));
});

test("lote: «limite» se pide aparte, los errores quedan en el archivo y los binarios llegan en base64", async (t) => {
  const raices = { p1: proyecto(t, 10) };
  fs.rmSync(path.join(raices.p1, "src", "m1", "a6.js"));   // borrado después del árbol
  const ayudante = puente(raices, { retraso: () => 1, alterar: (camino, datos, r) => {
    if (camino === "/fs/leer-varios" && r.archivos["src/m2/a2.js"]) r.archivos["src/m2/a2.js"] = { error: "limite" };
    return r;
  } });
  const editor = cargarEditorPc({ pedir: ayudante.pedir });
  const arbol = await ayudante.arbol("p1");
  arbol.archivos.push({ ruta: "src/m1/a6.js", tam: 14, mtime: 1, binario: false });
  const est = espacioPc(editor, "p1", arbol);
  ayudante.registro.length = 0;
  await editor.cargarTextosPcIde(est);
  await editor.cargarBinariosPcIde(est);
  const porRuta = ruta => est.archivos.find(a => a.ruta === ruta);
  assert.deepEqual(ayudante.registro.filter(p => p.ruta === "/fs/leer").map(p => p.datos.ruta), ["src/m2/a2.js", "logo.png"],
    "solo el que no cupo, y el binario, que va solo en su lote");
  assert.equal(porRuta("src/m2/a2.js").contenido, "// archivo 2\n");
  assert.equal(porRuta("src/m1/a6.js").errorPc, "error: no_existe");
  assert.equal(porRuta("logo.png").contenido, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1, 2]).toString("base64"));
});

test("lote: un archivo cambiado o abierto mientras tanto no se pisa con la lectura vieja", async (t) => {
  const raices = { p1: proyecto(t, 10) };
  const ayudante = puente(raices, { retraso: p => p.ruta === "/fs/leer-varios" ? 60 : 1 });
  const editor = cargarEditorPc({ pedir: ayudante.pedir });
  const est = espacioPc(editor, "p1", await ayudante.arbol("p1"));
  const carga = editor.cargarTextosPcIde(est);
  await espera(20);
  const sucio = est.archivos.find(a => a.ruta === "src/m0/a0.js"), movido = est.archivos.find(a => a.ruta === "src/m0/a5.js");
  est.sucios.add(sucio.ruta); sucio.contenido = "cambio sin guardar";
  movido.revisionPc = 9;   // el árbol lo marcó para leer otra vez: esta lectura ya no vale
  await carga;
  assert.equal(sucio.contenido, "cambio sin guardar");
  assert.equal(movido.pendientePc, true);
  assert.equal(est.archivos.find(a => a.ruta === "src/m1/a1.js").contenido, "// archivo 1\n");
});
