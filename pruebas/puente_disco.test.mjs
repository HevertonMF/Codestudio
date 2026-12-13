// Pruebas de scripts/puente_disco.mjs (dentroReal y rutas /pc/fs/…).
// Todo en carpetas temporales; el HOME se cambia a uno falso
// porque vaciar la papelera del proyecto usa `gio trash` (la papelera del sistema vive en el HOME).
// Sin red fuera de 127.0.0.1, sin zenity/Electron. La terminal
// (PTY) y la vigilancia SSE no se prueban aquí: necesitan un
// proceso interactivo y un flujo abierto.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { dentroReal, atenderDisco, IGNORAR } from "../scripts/puente_disco.mjs";
import { dirTemporal } from "./ayuda.mjs";

let casa;
let casaAntes;

before(() => {
  casaAntes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-disco-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
});
after(() => {
  if (casaAntes.HOME === undefined) delete process.env.HOME; else process.env.HOME = casaAntes.HOME;
  if (casaAntes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = casaAntes.XDG_CONFIG_HOME;
  // La trava de siempre: solo se borra dentro de /tmp y nunca el HOME real.
  if (casa && casa.startsWith(os.tmpdir() + path.sep)) { try { fs.rmSync(casa, { recursive: true, force: true }); } catch {} }
});

// Proyecto falso con varios archivos y carpetas.
function proyecto(t) {
  const raiz = dirTemporal(t, "codestudio-disco-projeto-");
  fs.writeFileSync(path.join(raiz, "hola.txt"), "hola\n");
  fs.mkdirSync(path.join(raiz, "src"), { recursive: true });
  fs.writeFileSync(path.join(raiz, "src", "app.js"), "console.log(1);\n");
  fs.writeFileSync(path.join(raiz, "foto.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]));
  return raiz;
}
// Llama a atenderDisco con req/res falsos y devuelve { status, cuerpo }.
async function llamar(raiz, { metodo = "GET", rota, query = {}, corpo } = {}) {
  const url = new URL("http://127.0.0.1" + rota + "?" + new URLSearchParams(query).toString());
  let capturado = null;
  const responder = (codigo, c) => { capturado = { status: codigo, cuerpo: c }; return true; };
  const req = { method: metodo, url: rota, on: () => {} };
  const res = { writeHead: () => {}, write: () => {}, end: () => {} };
  const ok = await atenderDisco({ req, res, ruta: rota, url, responder, leerCuerpo: async () => corpo || {}, carpetaDe: () => raiz, cabeceras: {} });
  assert.equal(ok, true, `atenderDisco no atendió ${metodo} ${rota}`);
  return capturado;
}

// ---- dentroReal ----

test("dentroReal: ruta dentro, con subcarpetas que aún no existen", (t) => {
  const raiz = proyecto(t);
  const abs = dentroReal(raiz, "src/nueva/carpeta/archivo.txt");
  assert.ok(abs.startsWith(fs.realpathSync(raiz) + path.sep), "la ruta debe quedar dentro del proyecto");
  assert.equal(abs, path.join(fs.realpathSync(raiz), "src", "nueva", "carpeta", "archivo.txt"));
});

test("dentroReal: ruta vacía o «.» es la propia raíz", (t) => {
  const raiz = proyecto(t);
  assert.equal(dentroReal(raiz, ""), fs.realpathSync(raiz));
  assert.equal(dentroReal(raiz, "."), fs.realpathSync(raiz));
});

test("dentroReal: «..» y rutas absolutas de fuera -> 400 ruta", (t) => {
  const raiz = proyecto(t);
  for (const mala of ["../fora.txt", "src/../../fora.txt", "/etc/passwd", ".."]) {
    assert.throws(() => dentroReal(raiz, mala), e => e.message === "ruta" && e.status === 400, `debía rechazar ${mala}`);
  }
});

test("dentroReal: enlace dentro que apunta fuera -> 400 ruta", (t) => {
  const raiz = proyecto(t);
  const fuera = dirTemporal(t, "codestudio-disco-fora-");
  fs.writeFileSync(path.join(fuera, "secreto.txt"), "secreto\n");
  fs.symlinkSync(fuera, path.join(raiz, "salida"));
  assert.throws(() => dentroReal(raiz, "salida/secreto.txt"), e => e.message === "ruta" && e.status === 400);
  assert.throws(() => dentroReal(raiz, "salida"), e => e.message === "ruta" && e.status === 400);
});

test("dentroReal: enlace dentro que apunta dentro se acepta", (t) => {
  const raiz = proyecto(t);
  fs.symlinkSync(path.join(raiz, "src"), path.join(raiz, "atajo"));
  const abs = dentroReal(raiz, "atajo/app.js");
  assert.equal(abs, path.join(fs.realpathSync(raiz), "src", "app.js"));
});

test("dentroReal: con debeExistir, lo que no existe -> 404 no_existe", (t) => {
  const raiz = proyecto(t);
  assert.throws(() => dentroReal(raiz, "no-existe.txt", { debeExistir: true }), e => e.message === "no_existe" && e.status === 404);
  assert.equal(dentroReal(raiz, "hola.txt", { debeExistir: true }), path.join(fs.realpathSync(raiz), "hola.txt"));
});

test("dentroReal: enlace roto dentro no se confunde con fuera", (t) => {
  const raiz = proyecto(t);
  fs.symlinkSync(path.join(raiz, "ausente.txt"), path.join(raiz, "roto"));
  // La carpeta existente más cercana es la raíz: la ruta queda dentro.
  assert.equal(dentroReal(raiz, "roto"), path.join(fs.realpathSync(raiz), "roto"));
});

// ---- rutas /pc/fs/… ----

test("arbol: lista archivos y carpetas, e ignora node_modules/.git/.venv", async (t) => {
  const raiz = proyecto(t);
  fs.mkdirSync(path.join(raiz, "node_modules", "dep"), { recursive: true });
  fs.writeFileSync(path.join(raiz, "node_modules", "dep", "index.js"), "x");
  fs.mkdirSync(path.join(raiz, ".git"), { recursive: true });
  fs.writeFileSync(path.join(raiz, ".git", "config"), "x");
  fs.mkdirSync(path.join(raiz, ".venv", "lib"), { recursive: true });
  fs.writeFileSync(path.join(raiz, ".venv", "lib", "a.py"), "x");
  const r = await llamar(raiz, { rota: "/pc/fs/arbol", query: { proyecto: "p" } });
  assert.equal(r.status, 200);
  const rutas = r.cuerpo.archivos.map(a => a.ruta);
  assert.ok(rutas.includes("hola.txt") && rutas.includes("src/app.js") && rutas.includes("foto.png"));
  assert.ok(!rutas.some(x => x.startsWith("node_modules/") || x.startsWith(".git/") || x.startsWith(".venv/")), "el árbol no debe incluir carpetas ignoradas");
  assert.ok(r.cuerpo.carpetas.includes("src"), "falta la carpeta src");
  assert.ok(r.cuerpo.omitidos >= 3, "los ignorados deben contarse como omitidos");
  const png = r.cuerpo.archivos.find(a => a.ruta === "foto.png");
  assert.equal(png.binario, true, "foto.png debe marcarse binaria");
});

test("arbol: no bloquea el event loop y mantiene el formato (orden, tamaño, mtime, enlaces)", async (t) => {
  const raiz = proyecto(t);
  for (let i = 0; i < 40; i++) {
    fs.mkdirSync(path.join(raiz, "m", "c" + i), { recursive: true });
    for (let j = 0; j < 25; j++) fs.writeFileSync(path.join(raiz, "m", "c" + i, `a${j}.txt`), "x".repeat(j));
  }
  fs.symlinkSync(path.join(raiz, "hola.txt"), path.join(raiz, "enlace.txt"));
  fs.symlinkSync(path.join(raiz, "no-existe"), path.join(raiz, "roto.txt"));
  let vueltas = 0, sigue = true;
  const contar = () => { if (sigue) { vueltas++; setImmediate(contar); } };
  setImmediate(contar);
  const r = await llamar(raiz, { rota: "/pc/fs/arbol", query: { proyecto: "p" } });
  sigue = false;
  assert.ok(vueltas > 5, `el event loop debe seguir girando mientras se recorre el árbol (giró ${vueltas} veces)`);
  const rutas = r.cuerpo.archivos.map(a => a.ruta);
  assert.equal(rutas.length, 3 + 1000 + 1, "1000 archivos de m/, los 3 del proyecto y el enlace (el roto no)");
  assert.deepEqual(rutas, [...rutas].sort((a, b) => a.localeCompare(b)), "archivos en orden");
  assert.deepEqual(r.cuerpo.carpetas, [...r.cuerpo.carpetas].sort());
  assert.equal(r.cuerpo.carpetas.length, 1 + 1 + 40, "src, m y m/c0…c39");
  const a = r.cuerpo.archivos.find(x => x.ruta === "m/c3/a7.txt");
  assert.deepEqual(Object.keys(a), ["ruta", "tam", "mtime", "binario"]);
  assert.equal(a.tam, 7);
  assert.ok(Math.abs(a.mtime - fs.statSync(path.join(raiz, "m/c3/a7.txt")).mtimeMs) < 1);
  assert.equal(r.cuerpo.archivos.find(x => x.ruta === "enlace.txt")?.tam, 5, "un enlace a un archivo se lista con el tamaño del destino");
});

test("leer: texto y binario (base64), con tamaño y mtime", async (t) => {
  const raiz = proyecto(t);
  const txt = await llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  assert.equal(txt.status, 200);
  assert.equal(txt.cuerpo.texto, "hola\n");
  assert.equal(txt.cuerpo.tam, 5);
  assert.ok(txt.cuerpo.mtime > 0);
  const bin = await llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta: "foto.png" } });
  assert.equal(bin.status, 200);
  assert.equal(bin.cuerpo.b64, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]).toString("base64"));
  assert.equal(bin.cuerpo.texto, undefined, "lo binario no debe venir como texto");
});

test("leer: fuera del proyecto, carpeta o inexistente dan error", async (t) => {
  const raiz = proyecto(t);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta: "../fora.txt" } }),
    e => e.message === "ruta" && e.status === 400, "leer fuera debe dar 400 ruta");
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta: "no-existe.txt" } }),
    e => e.message === "no_existe" && e.status === 404, "leer lo inexistente debe dar 404");
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta: "src" } }),
    e => e.message === "no_es_archivo" && e.status === 400, "leer una carpeta debe dar 400");
});

test("escribir: crea carpetas, escribe texto y base64, y respeta mtimeEsperado", async (t) => {
  const raiz = proyecto(t);
  const r = await llamar(raiz, { rota: "/pc/fs/escribir", metodo: "POST", corpo: { proyecto: "p", ruta: "nueva/debajo/nota.txt", texto: "nota\n" } });
  assert.equal(r.status, 200);
  assert.ok(r.cuerpo.mtime > 0);
  assert.equal(fs.readFileSync(path.join(raiz, "nueva", "debajo", "nota.txt"), "utf8"), "nota\n");
  const b64 = await llamar(raiz, { rota: "/pc/fs/escribir", metodo: "POST", corpo: { proyecto: "p", ruta: "bin.dat", b64: Buffer.from([1, 2, 3]).toString("base64") } });
  assert.equal(b64.status, 200);
  assert.deepEqual([...fs.readFileSync(path.join(raiz, "bin.dat"))], [1, 2, 3]);
  const mtime = fs.statSync(path.join(raiz, "hola.txt")).mtimeMs;
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/escribir", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt", texto: "x", mtimeEsperado: mtime + 60_000 } }),
    e => e.message === "cambiado" && e.status === 409, "mtime distinto debe dar 409 cambiado");
  const ok = await llamar(raiz, { rota: "/pc/fs/escribir", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt", texto: "hola 2\n", mtimeEsperado: mtime } });
  assert.equal(ok.status, 200);
  assert.equal(fs.readFileSync(path.join(raiz, "hola.txt"), "utf8"), "hola 2\n");
});

test("escribir: fuera del proyecto -> 400 ruta", async (t) => {
  const raiz = proyecto(t);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/escribir", metodo: "POST", corpo: { proyecto: "p", ruta: "../../fora.txt", texto: "x" } }),
    e => e.message === "ruta" && e.status === 400);
});

test("crear: archivo y carpeta nuevos; si ya existe -> 409 existe", async (t) => {
  const raiz = proyecto(t);
  const f = await llamar(raiz, { rota: "/pc/fs/crear", metodo: "POST", corpo: { proyecto: "p", ruta: "vacio.txt" } });
  assert.equal(f.status, 200);
  assert.equal(fs.readFileSync(path.join(raiz, "vacio.txt"), "utf8"), "");
  const c = await llamar(raiz, { rota: "/pc/fs/crear", metodo: "POST", corpo: { proyecto: "p", ruta: "otra", carpeta: true } });
  assert.equal(c.status, 200);
  assert.ok(fs.statSync(path.join(raiz, "otra")).isDirectory());
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/crear", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } }),
    e => e.message === "existe" && e.status === 409, "crear lo que existe debe dar 409");
});

test("renombrar: mueve el archivo; al destino existente -> 409 existe", async (t) => {
  const raiz = proyecto(t);
  const r = await llamar(raiz, { rota: "/pc/fs/renombrar", metodo: "POST", corpo: { proyecto: "p", de: "hola.txt", a: "saludo.txt" } });
  assert.equal(r.status, 200);
  assert.ok(fs.existsSync(path.join(raiz, "saludo.txt")));
  assert.ok(!fs.existsSync(path.join(raiz, "hola.txt")));
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/renombrar", metodo: "POST", corpo: { proyecto: "p", de: "saludo.txt", a: "src/app.js" } }),
    e => e.message === "existe" && e.status === 409, "renombrar encima debe dar 409");
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/renombrar", metodo: "POST", corpo: { proyecto: "p", de: "saludo.txt", a: "../fora.txt" } }),
    e => e.message === "ruta" && e.status === 400, "renombrar fuera debe dar 400 ruta");
});

test("renombrar: origen inexistente -> 404 no_existe", async (t) => {
  const raiz = proyecto(t);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/renombrar", metodo: "POST", corpo: { proyecto: "p", de: "falta.txt", a: "nuevo.txt" } }),
    e => e.message === "no_existe" && e.status === 404);
});

test("borrar: va a la papelera del proyecto (.codestudio/lixeira) con índice, y restaurar lo devuelve", async (t) => {
  const raiz = proyecto(t);
  const r = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.ok, true);
  assert.match(r.cuerpo.id, /^[a-z0-9]+-[a-f0-9]{6}$/);
  assert.equal(r.cuerpo.ruta, "hola.txt"); assert.equal(r.cuerpo.tipo, "archivo"); assert.equal(r.cuerpo.tam, 5);
  assert.ok(!fs.existsSync(path.join(raiz, "hola.txt")), "el archivo debe salir de su sitio");
  assert.equal(fs.readFileSync(path.join(raiz, ".codestudio", "lixeira", r.cuerpo.id, "hola.txt"), "utf8"), "hola\n");
  const indice = JSON.parse(fs.readFileSync(path.join(raiz, ".codestudio", "lixeira", "indice.json"), "utf8"));
  assert.deepEqual(indice.map(x => [x.id, x.ruta, x.tipo]), [[r.cuerpo.id, "hola.txt", "archivo"]]);
  assert.ok(!Number.isNaN(Date.parse(indice[0].fecha)));
  assert.ok(!fs.existsSync(path.join(casa, ".local", "share", "Trash", "files", "hola.txt")), "no va a la papelera del sistema");
  const lista = await llamar(raiz, { rota: "/pc/fs/lixeira" });
  assert.deepEqual(lista.cuerpo.elementos.map(x => x.ruta), ["hola.txt"]);
  const vuelta = await llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: r.cuerpo.id } });
  assert.deepEqual(vuelta.cuerpo, { ok: true, ruta: "hola.txt", renombrado: false });
  assert.equal(fs.readFileSync(path.join(raiz, "hola.txt"), "utf8"), "hola\n");
  assert.deepEqual((await llamar(raiz, { rota: "/pc/fs/lixeira" })).cuerpo.elementos, []);
  assert.ok(!fs.existsSync(path.join(raiz, ".codestudio", "lixeira", r.cuerpo.id)), "la carpeta del id se quita al restaurar");
});

test("borrar: una carpeta entera (con tamaño) y se restaura en su sitio, creando el padre si falta", async (t) => {
  const raiz = proyecto(t);
  fs.mkdirSync(path.join(raiz, "src", "sub"));
  fs.writeFileSync(path.join(raiz, "src", "sub", "b.js"), "12345");
  const r = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "src/sub" } });
  assert.equal(r.cuerpo.tipo, "carpeta"); assert.equal(r.cuerpo.ruta, "src/sub"); assert.equal(r.cuerpo.nombre, "sub");
  assert.ok(r.cuerpo.tam >= 5);
  const otra = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "src" } });
  assert.ok(!fs.existsSync(path.join(raiz, "src")));
  // se restaura primero la subcarpeta: src/ ya no existe y se crea
  await llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: r.cuerpo.id } });
  assert.equal(fs.readFileSync(path.join(raiz, "src", "sub", "b.js"), "utf8"), "12345");
  // y luego src: ya hay un src (el creado), así que vuelve como «src (restaurado)»
  const v = await llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: otra.cuerpo.id } });
  assert.deepEqual(v.cuerpo, { ok: true, ruta: "src (restaurado)", renombrado: true });
  assert.equal(fs.readFileSync(path.join(raiz, "src (restaurado)", "app.js"), "utf8"), "console.log(1);\n");
});

test("restaurar: si ya existe algo en el sitio, vuelve con « (restaurado)» antes de la extensión", async (t) => {
  const raiz = proyecto(t);
  const a = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  fs.writeFileSync(path.join(raiz, "hola.txt"), "nuevo\n");
  fs.writeFileSync(path.join(raiz, "hola (restaurado).txt"), "otro\n");
  const v = await llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: a.cuerpo.id } });
  assert.deepEqual(v.cuerpo, { ok: true, ruta: "hola (restaurado 2).txt", renombrado: true });
  assert.equal(fs.readFileSync(path.join(raiz, "hola.txt"), "utf8"), "nuevo\n", "lo que había no se toca");
  assert.equal(fs.readFileSync(path.join(raiz, "hola (restaurado 2).txt"), "utf8"), "hola\n");
});

test("lixeira: fuera del árbol, de la búsqueda y de git (info/exclude, sin tocar .gitignore)", async (t) => {
  const raiz = proyecto(t);
  execFileSync("git", ["init", "-q"], { cwd: raiz });
  fs.writeFileSync(path.join(raiz, ".gitignore"), "*.log\n");
  await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "src" } });
  const arbol = (await llamar(raiz, { rota: "/pc/fs/arbol" })).cuerpo;
  assert.ok(!arbol.archivos.some(a => a.ruta.startsWith(".codestudio")), "nada de la papelera en el árbol");
  assert.ok(!arbol.carpetas.some(c => c.startsWith(".codestudio")), ".codestudio con solo la papelera no aparece");
  assert.equal(IGNORAR.test(".codestudio/lixeira/abc/app.js"), true, "la búsqueda usa IGNORAR");
  assert.equal(IGNORAR.test(".codestudio/tareas.json"), false, "el resto de .codestudio sigue visible");
  assert.equal(fs.readFileSync(path.join(raiz, ".gitignore"), "utf8"), "*.log\n");
  assert.match(fs.readFileSync(path.join(raiz, ".git", "info", "exclude"), "utf8"), /^\.codestudio\/lixeira\/$/m);
  const estado = execFileSync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: raiz, encoding: "utf8" });
  assert.ok(!estado.includes(".codestudio"), "git no ve la papelera: " + estado);
});

test("esvaziar: manda a la papelera del sistema (gio trash) uno o todos; nunca borra para siempre", async (t) => {
  const raiz = proyecto(t);
  const a = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  const b = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "foto.png" } });
  await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "src" } });
  const uno = await llamar(raiz, { rota: "/pc/fs/lixeira/esvaziar", metodo: "POST", corpo: { proyecto: "p", id: a.cuerpo.id } });
  assert.deepEqual(uno.cuerpo, { ok: true, enviados: 1 });
  const papelera = path.join(casa, ".local", "share", "Trash", "files");
  assert.ok(fs.readdirSync(papelera).some(n => n.startsWith("hola")), "hola.txt en la papelera del HOME falso");
  assert.deepEqual((await llamar(raiz, { rota: "/pc/fs/lixeira" })).cuerpo.elementos.map(x => x.nombre).sort(), ["foto.png", "src"]);
  const todos = await llamar(raiz, { rota: "/pc/fs/lixeira/esvaziar", metodo: "POST", corpo: { proyecto: "p" } });
  assert.deepEqual(todos.cuerpo, { ok: true, enviados: 2 });
  assert.ok(fs.readdirSync(papelera).some(n => n.startsWith("foto")) && fs.readdirSync(papelera).some(n => n.startsWith("src")));
  assert.deepEqual((await llamar(raiz, { rota: "/pc/fs/lixeira" })).cuerpo.elementos, []);
  assert.deepEqual(fs.readdirSync(path.join(raiz, ".codestudio", "lixeira")), ["indice.json"]);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: b.cuerpo.id } }),
    e => e.message === "no_existe" && e.status === 404);
});

test("esvaziar: si gio falla, el elemento sigue en la papelera del proyecto (gio simulado)", async (t) => {
  const raiz = proyecto(t);
  const a = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  const bin = dirTemporal(t, "codestudio-disco-gio-");
  const registro = path.join(bin, "llamadas.txt");
  fs.writeFileSync(path.join(bin, "gio"), `#!/bin/sh\necho "$@" >> '${registro}'\nexit 1\n`, { mode: 0o755 });
  const antes = process.env.PATH;
  process.env.PATH = bin + path.delimiter + antes;
  try {
    await assert.rejects(llamar(raiz, { rota: "/pc/fs/lixeira/esvaziar", metodo: "POST", corpo: { proyecto: "p" } }),
      e => e.message === "papelera" && e.status === 500);
  } finally { process.env.PATH = antes; }
  assert.match(fs.readFileSync(registro, "utf8"), /^trash -- .*\/\.codestudio\/lixeira\/[a-z0-9-]+\/hola\.txt$/m);
  assert.ok(fs.existsSync(path.join(raiz, ".codestudio", "lixeira", a.cuerpo.id, "hola.txt")));
  assert.deepEqual((await llamar(raiz, { rota: "/pc/fs/lixeira" })).cuerpo.elementos.map(x => x.id), [a.cuerpo.id]);
});

test("lixeira: ids y rutas maliciosas se rechazan; la papelera no se borra a sí misma", async (t) => {
  const raiz = proyecto(t);
  const fuera = dirTemporal(t, "codestudio-disco-fuera-");
  for (const id of ["../..", "../fuera", "a/b", "", "x".repeat(60), "abc123-zzzzzz", 5])
    for (const rota of ["/pc/fs/lixeira/restaurar", "/pc/fs/lixeira/esvaziar"])
      await assert.rejects(llamar(raiz, { rota, metodo: "POST", corpo: { proyecto: "p", id } }),
        e => e.message === "id" && e.status === 400, `${rota} con id ${JSON.stringify(id)} debe dar 400`);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: "abc123-abcdef" } }),
    e => e.message === "no_existe" && e.status === 404);
  for (const ruta of ["../fuera.txt", "/etc/passwd", "."])
    await assert.rejects(llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta } }),
      e => e.message === "ruta", `borrar ${ruta} debe dar ruta`);
  const a = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } });
  for (const ruta of [".codestudio/lixeira", `.codestudio/lixeira/${a.cuerpo.id}/hola.txt`, ".codestudio/lixeira/indice.json"])
    await assert.rejects(llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta } }),
      e => e.message === "ruta" && e.status === 400, `borrar ${ruta} debe dar 400`);
  // un índice manipulado que apunta fuera del proyecto no restaura fuera
  const indice = path.join(raiz, ".codestudio", "lixeira", "indice.json");
  const lista = JSON.parse(fs.readFileSync(indice, "utf8"));
  lista[0].ruta = path.relative(raiz, path.join(fuera, "robado.txt"));
  fs.writeFileSync(indice, JSON.stringify(lista));
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: a.cuerpo.id } }),
    e => e.message === "ruta" && e.status === 400);
  assert.ok(!fs.existsSync(path.join(fuera, "robado.txt")));
  lista[0].nombre = "../../../fuera"; fs.writeFileSync(indice, JSON.stringify(lista));
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: a.cuerpo.id } }),
    e => e.message === "no_existe" && e.status === 404);
});

test("lixeira: .codestudio como enlace hacia fuera del proyecto se rechaza", async (t) => {
  const raiz = proyecto(t);
  const fuera = dirTemporal(t, "codestudio-disco-fuera-");
  fs.symlinkSync(fuera, path.join(raiz, ".codestudio"));
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "hola.txt" } }),
    e => e.message === "ruta" && e.status === 400);
  assert.ok(fs.existsSync(path.join(raiz, "hola.txt")), "el archivo no se movió");
  assert.deepEqual(fs.readdirSync(fuera), []);
});

test("borrar: un enlace simbólico se mueve él, no el archivo al que apunta", async (t) => {
  const raiz = proyecto(t);
  fs.symlinkSync("hola.txt", path.join(raiz, "atajo.txt"));
  const r = await llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "atajo.txt" } });
  assert.equal(r.cuerpo.ruta, "atajo.txt");
  assert.ok(fs.existsSync(path.join(raiz, "hola.txt")), "el destino del enlace sigue en su sitio");
  await llamar(raiz, { rota: "/pc/fs/lixeira/restaurar", metodo: "POST", corpo: { proyecto: "p", id: r.cuerpo.id } });
  assert.equal(fs.readlinkSync(path.join(raiz, "atajo.txt")), "hola.txt");
});

test("borrar: la raíz del proyecto y lo inexistente se rechazan", async (t) => {
  const raiz = proyecto(t);
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "" } }),
    e => e.message === "ruta" && e.status === 400, "borrar la raíz debe dar 400 ruta");
  await assert.rejects(llamar(raiz, { rota: "/pc/fs/borrar", metodo: "POST", corpo: { proyecto: "p", ruta: "falta.txt" } }),
    e => e.message === "no_existe" && e.status === 404, "borrar lo inexistente debe dar 404");
});

test("leer-varios: textos y binarios en un pedido, igual que /pc/fs/leer", async (t) => {
  const raiz = proyecto(t);
  const r = await llamar(raiz, { rota: "/pc/fs/leer-varios", metodo: "POST", corpo: { proyecto: "p", rutas: ["hola.txt", "src/app.js", "foto.png"] } });
  assert.equal(r.status, 200);
  const { archivos } = r.cuerpo;
  assert.deepEqual(Object.keys(archivos).sort(), ["foto.png", "hola.txt", "src/app.js"]);
  for (const ruta of ["hola.txt", "foto.png"]) {
    const uno = await llamar(raiz, { rota: "/pc/fs/leer", metodo: "POST", corpo: { proyecto: "p", ruta } });
    assert.deepEqual(archivos[ruta], uno.cuerpo, `${ruta} debe venir igual que en /pc/fs/leer`);
  }
  assert.equal(archivos["src/app.js"].texto, "console.log(1);\n");
});

test("leer-varios: cada ruta con su error (fuera, enlace fuera, carpeta, inexistente) sin tumbar el lote", async (t) => {
  const raiz = proyecto(t);
  const fuera = dirTemporal(t, "codestudio-disco-fuera-");
  fs.writeFileSync(path.join(fuera, "secreto.txt"), "no\n");
  fs.symlinkSync(path.join(fuera, "secreto.txt"), path.join(raiz, "enlace.txt"));
  const r = await llamar(raiz, { rota: "/pc/fs/leer-varios", metodo: "POST",
    corpo: { proyecto: "p", rutas: ["../fora.txt", "enlace.txt", "src", "no-existe.txt", "__proto__", "hola.txt"] } });
  assert.equal(r.status, 200);
  const { archivos } = r.cuerpo;
  assert.deepEqual(archivos["../fora.txt"], { error: "ruta" });
  assert.deepEqual(archivos["enlace.txt"], { error: "ruta" }, "un enlace que apunta fuera no se lee");
  assert.deepEqual(archivos.src, { error: "no_es_archivo" });
  assert.deepEqual(archivos["no-existe.txt"], { error: "no_existe" });
  assert.deepEqual(Object.getOwnPropertyDescriptor(archivos, "__proto__")?.value, { error: "no_existe" }, "«__proto__» es una ruta más");
  assert.equal(archivos["hola.txt"].texto, "hola\n");
});

test("leer-varios: límite de rutas, rutas mal formadas y tamaño total por pedido", async (t) => {
  const raiz = proyecto(t);
  for (const rutas of [undefined, "hola.txt", [1], Array.from({ length: 101 }, (_, i) => `a${i}.txt`)])
    await assert.rejects(llamar(raiz, { rota: "/pc/fs/leer-varios", metodo: "POST", corpo: { proyecto: "p", rutas } }),
      e => e.message === "datos" && e.status === 400, `rutas ${JSON.stringify(rutas)?.slice(0, 40)} deben dar 400 datos`);
  // 3 archivos de 7 MB: el total pasa de 16 MB, así que uno vuelve con «limite» (la pantalla lo pide aparte)
  for (const n of ["g1.txt", "g2.txt", "g3.txt"]) fs.writeFileSync(path.join(raiz, n), Buffer.alloc(7_000_000, 0x61));
  const r = await llamar(raiz, { rota: "/pc/fs/leer-varios", metodo: "POST", corpo: { proyecto: "p", rutas: ["g1.txt", "g2.txt", "g3.txt"] } });
  const resultados = Object.values(r.cuerpo.archivos);
  assert.equal(resultados.filter(x => x.texto?.length === 7_000_000).length, 2);
  assert.deepEqual(resultados.filter(x => x.error), [{ error: "limite" }]);
  // un archivo solo entra aunque sea grande (hasta el MAX_LEER de /pc/fs/leer)
  const solo = await llamar(raiz, { rota: "/pc/fs/leer-varios", metodo: "POST", corpo: { proyecto: "p", rutas: ["g1.txt"] } });
  assert.equal(solo.cuerpo.archivos["g1.txt"].tam, 7_000_000);
});

test("ruta desconocida en /pc/fs/ devuelve false", async (t) => {
  const raiz = proyecto(t);
  const url = new URL("http://127.0.0.1/pc/fs/no-existe");
  const ok = await atenderDisco({ req: { method: "GET", url: "/pc/fs/no-existe", on: () => {} }, res: {}, ruta: "/pc/fs/no-existe", url,
    responder: () => true, leerCuerpo: async () => ({}), carpetaDe: () => raiz, cabeceras: {} });
  assert.equal(ok, false);
});
