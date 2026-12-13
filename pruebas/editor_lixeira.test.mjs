// Pruebas de la Lixeira do projeto en el Editor del programa (web/index.html), con el código real de la pantalla
// (borrarRutaPcIde, operarDiscoPcIde, encolarDiscoPcIde y el bloque de la Lixeira, corridos en node:vm con un DOM
// mínimo imitado) contra el puente de verdad (scripts/puente_disco.mjs) en una carpeta temporal. HOME falso: vaciar
// usa gio trash. Sin red ni navegador.
// Comprueba: aviso «… foi para a Lixeira» con Desfazer (y Ctrl+Z), que se va a los 8 s y no aparece en la web;
// el diálogo lista lo apagado, restaura (también con conflicto de nombre) y vacía con confirmación; ayudante antiguo.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { atenderDisco } from "../scripts/puente_disco.mjs";
import { dirTemporal } from "./ayuda.mjs";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

let casa, casaAntes;
before(() => {
  casaAntes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-lixeira-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
});
after(() => {
  if (casaAntes.HOME === undefined) delete process.env.HOME; else process.env.HOME = casaAntes.HOME;
  if (casaAntes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = casaAntes.XDG_CONFIG_HOME;
  if (casa && casa.startsWith(os.tmpdir() + path.sep)) fs.rmSync(casa, { recursive: true, force: true });
});

// una función de primer nivel del script (6 espacios de sangría) hasta su «}» de cierre
function funcion(nombre) {
  const inicio = HTML.search(new RegExp(`\\n      (async )?function ${nombre}\\(`));
  assert.ok(inicio >= 0, `no se encontró ${nombre} en web/index.html`);
  return HTML.slice(inicio, HTML.indexOf("\n      }\n", inicio) + 9);
}
function bloqueLixeira() {
  const inicio = HTML.indexOf("      // ---- Lixeira do projeto (solo el programa de Linux) ----");
  const fin = HTML.indexOf("      // --- Terminales interactivos del PC ---");
  assert.ok(inicio > 0 && fin > inicio, "no se encontró el bloque de la Lixeira");
  return HTML.slice(inicio, fin);
}

// ---- DOM mínimo ----
class Nodo {
  constructor(etiqueta) {
    this.etiqueta = etiqueta; this.hijos = []; this.padre = null; this.atributos = {}; this.oyentes = {};
    this.className = ""; this.title = ""; this.disabled = false; this.open = false; this._texto = "";
  }
  get children() { return this.hijos; }
  append(...nodos) { for (const n of nodos) { const nodo = typeof n === "string" ? Object.assign(new Nodo("#texto"), { _texto: n }) : n; nodo.remove(); nodo.padre = this; this.hijos.push(nodo); } }
  replaceChildren(...nodos) { for (const h of this.hijos) h.padre = null; this.hijos = []; this.append(...nodos); }
  remove() { if (this.padre) { this.padre.hijos.splice(this.padre.hijos.indexOf(this), 1); this.padre = null; } }
  get isConnected() { let n = this; while (n.padre) n = n.padre; return n === documento.body; }
  get textContent() { return this._texto + this.hijos.map(h => h.textContent).join(""); }
  set textContent(v) { this.replaceChildren(); this._texto = String(v); }
  setAttribute(k, v) { this.atributos[k] = String(v); }
  getAttribute(k) { return this.atributos[k]; }
  addEventListener(tipo, f) { (this.oyentes[tipo] ||= []).push(f); }
  emitir(tipo, evento = {}) { const ev = { preventDefault() { this.prevenido = true; }, ...evento }; for (const f of this.oyentes[tipo] || []) f(ev); return ev; }
  click() { return this.onclick?.({ preventDefault() {}, stopPropagation() {} }); }
  showModal() { this.open = true; }
  close() { this.open = false; this.remove(); }
  focus() { documento.activeElement = this; }
  buscar(prueba) { const r = []; const ir = n => { if (prueba(n)) r.push(n); n.hijos.forEach(ir); }; ir(this); return r; }
}
let documento;

function cargar({ pedir, nativo = true, confirmar = () => true }) {
  documento = { body: new Nodo("body"), activeElement: null, createElement: etiqueta => new Nodo(etiqueta) };
  documento.activeElement = documento.body;
  const relojes = [];
  const estados = [];
  const arbol = new Nodo("nav");
  const contexto = {
    console, Promise, Map, Set, Object, Array, Error, URLSearchParams,
    document: documento, window: { codestudioNativo: nativo },
    setTimeout: (f, ms) => { const r = { f, ms, vivo: true }; relojes.push(r); return r; },
    clearTimeout: r => { if (r) r.vivo = false; },
    t: (texto, v = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => v[k]),
    $: selector => (selector === "#ideArbol" ? arbol : null),
    textoFaseIde: (etiqueta, texto, clase = "") => Object.assign(new Nodo(etiqueta), { className: clase, _texto: String(texto) }),
    botonFaseIde: (texto, accion) => Object.assign(new Nodo("button"), { className: "btn small ghost", _texto: texto, onclick: accion }),
    dialogoFaseIde: titulo => { const d = new Nodo("dialog"); d.titulo = titulo; documento.body.append(d); return d; },
    confirm: (titulo, texto, f) => { contexto.ultimaConfirmacion = { titulo, texto }; if (confirmar(titulo)) f(); },
    estadoIde: texto => estados.push(texto),
    mensajePuenteIde: e => "error: " + e.message,
    espacioPcVivo: est => !est.cerrado, espacioPcVisible: () => true,
    bajoRutaPc: (ruta, raiz) => ruta === raiz || ruta.startsWith(raiz + "/"),
    quitarRutaPcIde() {}, perfilesIde: () => [],
    rotuloProyectoEspacioIde: pc => pc.nombre || pc.id,
    fechaGitIde: fecha => "hace un momento:" + fecha,
    solicitarPuenteIde: (ruta, { datos } = {}) => pedir(ruta, datos),
    actualizarArbolPcIde: async est => { est.arboles = (est.arboles || 0) + 1; },
  };
  contexto.discoPcIde = (est, accion, datos) => pedir("/fs/" + accion, { proyecto: est.ej.pc.id, ...datos });
  vm.createContext(contexto);
  const codigo = ["encolarDiscoPcIde", "cambiarDiscoPcIde", "operarDiscoPcIde", "borrarRutaPcIde"].map(funcion).join("\n") + "\n" + bloqueLixeira();
  const api = vm.runInContext(codigo + "\n;({ borrarRutaPcIde, abrirLixeiraIde, deshacerBorradoIde, avisoActual: () => deshacerLixeiraIde })", contexto);
  const est = { ej: { pc: { id: "p", nombre: "Projeto" } }, archivos: [], pc: {}, sucios: new Set() };
  contexto.ide = est;
  return { ...api, est, relojes, estados, arbol, contexto };
}

// el puente de verdad sobre la carpeta temporal
function puente(raiz) {
  const pedidos = [];
  async function pedir(ruta, datos) {
    pedidos.push(ruta);
    const [camino] = ruta.split("?");
    let respuesta, codigo;
    const url = new URL("http://127.0.0.1/pc" + ruta);
    await atenderDisco({ req: { method: datos === undefined ? "GET" : "POST", on() {} }, res: {}, ruta: "/pc" + camino, url,
      responder: (c, cuerpo) => { codigo = c; respuesta = cuerpo; }, leerCuerpo: async () => datos, carpetaDe: () => raiz, cabeceras: {} })
      .catch(e => { throw Object.assign(new Error(e.message), { estado: e.status }); });
    if (codigo !== 200) throw new Error(respuesta?.error || "operacion");
    return respuesta;
  }
  return { pedir, pedidos };
}
function proyecto(t) {
  const raiz = dirTemporal(t, "codestudio-lixeira-proyecto-");
  fs.writeFileSync(path.join(raiz, "hola.txt"), "hola\n");
  fs.mkdirSync(path.join(raiz, "src"));
  fs.writeFileSync(path.join(raiz, "src", "app.js"), "1\n");
  return raiz;
}
const vuelta = () => new Promise(ok => setImmediate(ok));
async function esperar(condicion, mensaje) {
  for (let i = 0; i < 200; i++) { if (condicion()) return; await new Promise(ok => setTimeout(ok, 5)); }
  assert.fail(mensaje);
}
const avisos = () => documento.body.buscar(n => n.className === "ide-aviso-lixeira");

test("apagar: aviso «… foi para a Lixeira» con Desfazer, que devuelve el archivo al sitio", async (t) => {
  const raiz = proyecto(t), { pedir } = puente(raiz), editor = cargar({ pedir });
  editor.borrarRutaPcIde(editor.est, "hola.txt", false);
  await esperar(() => avisos().length === 1, "debía aparecer el aviso");
  const [aviso] = avisos();
  assert.equal(aviso.getAttribute("role"), "status");
  assert.equal(aviso.textContent, "hola.txt foi para a LixeiraDesfazer");
  assert.ok(!fs.existsSync(path.join(raiz, "hola.txt")));
  assert.equal(documento.activeElement, editor.arbol, "sin foco, la árbol lo recibe para que Ctrl+Z funcione");
  const desfazer = aviso.buscar(n => n.etiqueta === "button")[0];
  desfazer.click();
  await esperar(() => fs.existsSync(path.join(raiz, "hola.txt")), "Desfazer debía restaurar el archivo");
  await vuelta();
  assert.equal(avisos().length, 0, "el aviso se va al deshacer");
  assert.equal(fs.readFileSync(path.join(raiz, "hola.txt"), "utf8"), "hola\n");
  assert.ok(editor.est.arboles >= 2, "la árbol se actualiza al apagar y al restaurar");
  assert.deepEqual(editor.estados.at(-1), "\"hola.txt\" restaurado.");
});

test("apagar una carpeta y deshacer con Ctrl+Z; el aviso se va solo a los 8 s y se pausa con el ratón encima", async (t) => {
  const raiz = proyecto(t), { pedir } = puente(raiz), editor = cargar({ pedir });
  editor.borrarRutaPcIde(editor.est, "src", true);
  await esperar(() => avisos().length === 1, "debía aparecer el aviso");
  const [aviso] = avisos();
  assert.match(aviso.textContent, /^src foi para a Lixeira/);
  const reloj = editor.relojes.filter(r => r.vivo).at(-1);
  assert.equal(reloj.ms, 8000);
  aviso.emitir("pointerenter");
  assert.equal(reloj.vivo, false, "con el ratón encima no se cierra");
  aviso.emitir("pointerleave");
  const ev = aviso.emitir("keydown", { key: "z", ctrlKey: true });
  assert.ok(ev.prevenido);
  await esperar(() => fs.existsSync(path.join(raiz, "src", "app.js")), "Ctrl+Z debía restaurar la carpeta");
  // otro borrado: su reloj de 8 s cierra el aviso sin restaurar
  editor.borrarRutaPcIde(editor.est, "hola.txt", false);
  await esperar(() => avisos().length === 1 && avisos()[0].textContent.startsWith("hola.txt"), "aviso del segundo borrado");
  editor.relojes.filter(r => r.vivo && r.ms === 8000).at(-1).f();
  assert.equal(avisos().length, 0);
  assert.equal(editor.avisoActual(), null);
  assert.ok(!fs.existsSync(path.join(raiz, "hola.txt")), "cerrar el aviso no restaura");
  // y el atajo de la árbol llama a deshacerBorradoIde
  assert.match(HTML, /ev\.key\.toLowerCase\(\) === "z" && ev\.target\.closest\?\.\("#ideArbol, \.ide-aviso-lixeira"\) && deshacerLixeiraIde\?\.est === ide\) \{ ev\.preventDefault\(\); deshacerBorradoIde\(\); \}/);
});

test("en la web (sin codestudioNativo) no hay aviso de Lixeira", async (t) => {
  const raiz = proyecto(t), { pedir, pedidos } = puente(raiz), editor = cargar({ pedir, nativo: false });
  editor.borrarRutaPcIde(editor.est, "hola.txt", false);
  await esperar(() => pedidos.includes("/fs/borrar"), "debía apagar");
  await vuelta(); await vuelta();
  assert.equal(avisos().length, 0);
});

test("diálogo: lista lo apagado, restaura con conflicto de nombre y vacía con confirmación (gio trash)", async (t) => {
  const raiz = proyecto(t), { pedir } = puente(raiz), editor = cargar({ pedir });
  editor.borrarRutaPcIde(editor.est, "hola.txt", false);
  await esperar(() => avisos().length === 1, "primer borrado");
  editor.borrarRutaPcIde(editor.est, "src/app.js", false);
  await esperar(() => avisos()[0]?.textContent.startsWith("app.js"), "segundo borrado");
  await editor.abrirLixeiraIde();
  const [dialogo] = documento.body.buscar(n => n.etiqueta === "dialog");
  assert.equal(dialogo.titulo, "Lixeira do projeto");
  assert.ok(dialogo.open);
  const filas = () => dialogo.buscar(n => n.etiqueta === "li" && n.hijos.length === 2);
  assert.equal(filas().length, 2);
  const textos = filas().map(f => f.textContent).sort();
  assert.match(textos[0], /^app\.jsEm src\/, apagado hace un momento:.*Restaurar$/);
  assert.match(textos[1], /^hola\.txtNa raiz, apagado .*Restaurar$/);
  // conflicto: ya hay otro hola.txt
  fs.writeFileSync(path.join(raiz, "hola.txt"), "nuevo\n");
  const fila = filas().find(f => f.textContent.startsWith("hola.txt"));
  await fila.buscar(n => n.etiqueta === "button")[0].click();
  assert.equal(fs.readFileSync(path.join(raiz, "hola (restaurado).txt"), "utf8"), "hola\n");
  assert.equal(fs.readFileSync(path.join(raiz, "hola.txt"), "utf8"), "nuevo\n");
  assert.match(dialogo.textContent, /Restaurado como "hola \(restaurado\)\.txt": já havia um item com o nome original\./);
  assert.equal(filas().length, 1);
  // vaciar: confirma y manda a la papelera del sistema
  const vaciar = dialogo.buscar(n => n.etiqueta === "button" && n.textContent === "Esvaziar lixeira")[0];
  assert.equal(vaciar.className, "btn small danger");
  vaciar.click();
  assert.equal(editor.contexto.ultimaConfirmacion.titulo, "Esvaziar a lixeira do projeto?");
  await esperar(() => vaciar.disabled, "la lista debía quedar vacía");
  assert.match(dialogo.textContent, /A lixeira está vazia\./);
  assert.ok(fs.readdirSync(path.join(casa, ".local", "share", "Trash", "files")).some(n => n.startsWith("app")), "app.js en la papelera del sistema");
});

test("diálogo: sin confirmar no se vacía; ayudante antiguo sin la ruta pide actualizarlo", async (t) => {
  const raiz = proyecto(t), { pedir } = puente(raiz), editor = cargar({ pedir, confirmar: titulo => !titulo.startsWith("Esvaziar") });
  editor.borrarRutaPcIde(editor.est, "hola.txt", false);
  await esperar(() => avisos().length === 1, "borrado");
  await editor.abrirLixeiraIde();
  const [dialogo] = documento.body.buscar(n => n.etiqueta === "dialog");
  dialogo.buscar(n => n.textContent === "Esvaziar lixeira" && n.etiqueta === "button")[0].click();
  await vuelta();
  assert.equal(fs.readdirSync(path.join(raiz, ".codestudio", "lixeira")).length, 2, "id + indice.json siguen ahí");
  dialogo.close();
  const antiguo = cargar({ pedir: async ruta => { if (ruta.startsWith("/fs/lixeira")) throw Object.assign(new Error("ruta"), { rutaAusente: true }); return {}; } });
  await antiguo.abrirLixeiraIde();
  const [otro] = documento.body.buscar(n => n.etiqueta === "dialog");
  assert.match(otro.textContent, /Atualize o ajudante do Codestudio para usar a Lixeira\./);
});

test("el menú de la árbol del programa trae «Lixeira do projeto…» (y la paleta también)", () => {
  assert.match(HTML, /<div id="ideAccionesArbolPrograma" hidden>\$\{htmlAccionesArbolIde\(\)\}\$\{e\.pc \? `<button class="ide-mini" id="ideLixeira" aria-label="\$\{t\("Lixeira do projeto…"\)\}">/);
  assert.match(HTML, /\$\("#ideLixeira"\)\.onclick = \(\) => abrirLixeiraIde\(\)/);
  assert.match(HTML, /\["lixeira", t\("Lixeira do projeto…"\), \[\], \(\) => abrirLixeiraIde\(\)\]/);
  const es = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  for (const texto of ["Lixeira do projeto…", "{nome} foi para a Lixeira", "Desfazer", "Esvaziar lixeira", "A lixeira está vazia.", "Restaurar"])
    assert.ok(es[texto], `falta la traducción de «${texto}»`);
});
