// Pruebas de scripts/copias_local.mjs (puntos de restauración).
// El módulo calcula su BASE desde os.homedir() al importar, por
// eso el HOME se cambia a uno temporal ANTES del import dinámico
// (como en puente_pc.test.mjs). Todo el git es local, sin red y
// sin tocar el HOME real: la carpeta de copias vive dentro del
// HOME falso y se borra con él al terminar cada prueba.
// El bug R7-3 (el .env entra en el punto) NO se prueba aquí: ya
// tiene su { todo } en revisao7_ponte.test.mjs.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dirTemporal, entornoGit } from "./ayuda.mjs";

let copias;
let casa;
let casaAntes;
// Cada prueba usa su propio id: el repositorio de copias es por
// carpeta y compartirlo entre pruebas contaminaría los puntos.
let contadorId = 0;
const nuevoId = () => `projeto-teste-${++contadorId}`;

function repoCopia(id) { return path.join(casa, ".local", "share", "codestudio-copias", `${id}.git`); }
function gitCopia(id, ...args) {
  return execFileSync("git", args, { env: { ...entornoGit(casa), GIT_DIR: repoCopia(id) }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}
function archivosEnPunto(id, hash) {
  return gitCopia(id, "ls-tree", "-r", "--name-only", hash).split("\n").filter(Boolean);
}
// Proyecto falso con un par de archivos; devuelve su raíz.
function proyecto(t, archivos = { "app.js": "console.log(1);\n", "README.md": "# Teste\n" }) {
  const raiz = dirTemporal(t, "codestudio-copias-projeto-");
  for (const [ruta, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, ruta);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}
// Llama a atenderCopias con req/res falsos y devuelve { status, cuerpo }.
// El id del proyecto va siempre en la consulta o en el cuerpo.
async function llamar(raiz, id, { metodo = "GET", ruta, query = {}, corpo } = {}) {
  // «punto» en la llamada es el hash del punto: en la ruta se llama «id».
  query = { ...query, proyecto: id };
  if (query.punto !== undefined) { query.id = query.punto; delete query.punto; }
  if (corpo) { corpo = { ...corpo, proyecto: id }; if (corpo.punto !== undefined) { corpo.id = corpo.punto; delete corpo.punto; } }
  const url = new URL("http://127.0.0.1" + ruta + "?" + new URLSearchParams(query).toString());
  let capturado = null;
  const responder = (codigo, c) => { capturado = { status: codigo, cuerpo: c }; return true; };
  const req = { method: metodo, url: ruta };
  const ok = await copias.atenderCopias({ req, ruta, url, responder, leerCuerpo: async () => corpo || {}, carpetaDe: () => raiz });
  assert.equal(ok, true, `atenderCopias no atendió ${metodo} ${ruta}`);
  return capturado;
}

before(async () => {
  casaAntes = { HOME: process.env.HOME, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME };
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-copias-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  copias = await import("../scripts/copias_local.mjs");
});
after(() => {
  if (casaAntes.HOME === undefined) delete process.env.HOME; else process.env.HOME = casaAntes.HOME;
  if (casaAntes.XDG_CONFIG_HOME === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = casaAntes.XDG_CONFIG_HOME;
  // La trava de siempre: solo se borra dentro de /tmp y nunca el HOME real.
  if (casa && casa.startsWith(os.tmpdir() + path.sep)) { try { fs.rmSync(casa, { recursive: true, force: true }); } catch {} }
});

test("crearPunto: crea el punto y listar lo muestra con motivo y fecha", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Primeiro ponto");
  assert.match(hash, /^[0-9a-f]{40}$/, "crearPunto debe devolver el hash del commit");
  const puntos = await llamar(raiz, id, { ruta: "/pc/copias", query: {} });
  assert.equal(puntos.status, 200);
  assert.equal(puntos.cuerpo.puntos.length, 1);
  assert.equal(puntos.cuerpo.puntos[0].id, hash);
  assert.equal(puntos.cuerpo.puntos[0].motivo, "Primeiro ponto");
  assert.ok(puntos.cuerpo.puntos[0].fecha > 0, "falta la fecha del punto");
  assert.equal(puntos.cuerpo.puntos[0].archivos, 2, "el punto debe tener 2 archivos");
});

test("crearPunto: sin cambios devuelve null y no crea otro punto", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  assert.ok(hash, "el primer punto debe crearse");
  assert.equal(await copias.crearPunto(id, raiz, "Outra vez"), null, "sin cambios no hay punto nuevo");
  const puntos = await llamar(raiz, id, { ruta: "/pc/copias", query: {} });
  assert.equal(puntos.cuerpo.puntos.length, 1, "solo debe haber un punto");
});

test("crearPunto: carpeta inexistente devuelve null", async (t) => {
  const id = nuevoId();
  const raiz = path.join(dirTemporal(t, "codestudio-copias-ausente-"), "no-existe");
  assert.equal(await copias.crearPunto(id, raiz, "Nada"), null);
});

test("listar: sin puntos devuelve lista vacía", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const puntos = await llamar(raiz, id, { ruta: "/pc/copias", query: {} });
  assert.equal(puntos.status, 200);
  assert.deepEqual(puntos.cuerpo.puntos, []);
});

test("el punto excluye node_modules, dist y .venv, pero guarda la base .db", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t, {
    "app.js": "console.log(1);\n",
    "node_modules/dep/index.js": "nada\n",
    "dist/salida.js": "nada\n",
    ".venv/lib/algo.py": "nada\n",
    "datos.db": "SQLite format 3\0falso",
  });
  const hash = await copias.crearPunto(id, raiz, "Ponto com exclusões");
  const lista = archivosEnPunto(id, hash);
  assert.ok(lista.includes("app.js"), "app.js debe estar en el punto");
  assert.ok(lista.includes("datos.db"), "la base .db se guarda aunque el .gitignore la ignore");
  assert.ok(!lista.some(r => r.startsWith("node_modules/")), "node_modules no debe entrar");
  assert.ok(!lista.some(r => r.startsWith("dist/")), "dist/ no debe entrar");
  assert.ok(!lista.some(r => r.startsWith(".venv/")), ".venv/ no debe entrar");
});

test("cambios: nuevo, cambiado y borrado frente al punto", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.writeFileSync(path.join(raiz, "app.js"), "console.log(2);\n");   // cambiado
  fs.writeFileSync(path.join(raiz, "novo.js"), "novo\n");             // nuevo
  fs.rmSync(path.join(raiz, "README.md"));                           // borrado
  const r = await llamar(raiz, id, { ruta: "/pc/copias/cambios", query: { punto: hash } });
  assert.equal(r.status, 200);
  const porRuta = Object.fromEntries(r.cuerpo.cambios.map(c => [c.ruta, c.tipo]));
  assert.equal(porRuta["app.js"], "cambiado");
  assert.equal(porRuta["novo.js"], "nuevo");
  assert.equal(porRuta["README.md"], "borrado");
});

test("diff: antes y ahora de un archivo cambiado; binario aparte", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t, { "app.js": "versão 1\n", "foto.png": Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]) });
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.writeFileSync(path.join(raiz, "app.js"), "versão 2\n");
  const d = await llamar(raiz, id, { ruta: "/pc/copias/diff", query: { punto: hash, ruta: "app.js" } });
  assert.equal(d.status, 200);
  assert.equal(d.cuerpo.antes, "versão 1\n");
  assert.equal(d.cuerpo.ahora, "versão 2\n");
  const bin = await llamar(raiz, id, { ruta: "/pc/copias/diff", query: { punto: hash, ruta: "foto.png" } });
  assert.deepEqual(bin.cuerpo.antes, { binario: true }, "el archivo binario debe marcarse como binario");
});

test("diff: archivo nuevo no tiene «antes» y archivo borrado no tiene «ahora»", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.writeFileSync(path.join(raiz, "novo.js"), "novo\n");
  const d = await llamar(raiz, id, { ruta: "/pc/copias/diff", query: { punto: hash, ruta: "novo.js" } });
  assert.equal(d.cuerpo.antes, null);
  assert.equal(d.cuerpo.ahora, "novo\n");
});

test("restaurar: vuelve el archivo al punto y guarda un punto «Antes de restaurar»", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.writeFileSync(path.join(raiz, "app.js"), "console.log(99);\n");
  const r = await llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/restaurar", corpo: { punto: hash } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.restaurados, ["app.js"]);
  assert.deepEqual(r.cuerpo.mantenidos, []);
  assert.equal(fs.readFileSync(path.join(raiz, "app.js"), "utf8"), "console.log(1);\n", "el archivo no volvió al punto");
  const puntos = await llamar(raiz, id, { ruta: "/pc/copias", query: {} });
  assert.ok(puntos.cuerpo.puntos.some(p => p.motivo === "Antes de restaurar"), "falta el punto previo a restaurar");
});

test("restaurar: solo las rutas pedidas; lo nuevo se mantiene, no se borra", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.writeFileSync(path.join(raiz, "app.js"), "mudado\n");
  fs.writeFileSync(path.join(raiz, "novo.js"), "novo\n");
  const r = await llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/restaurar", corpo: { punto: hash, rutas: ["app.js"] } });
  assert.deepEqual(r.cuerpo.restaurados, ["app.js"]);
  assert.equal(fs.readFileSync(path.join(raiz, "app.js"), "utf8"), "console.log(1);\n");
  assert.ok(fs.existsSync(path.join(raiz, "novo.js")), "el archivo nuevo no debe borrarse al restaurar");
});

test("restaurar: archivo borrado después del punto vuelve a aparecer", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  fs.rmSync(path.join(raiz, "README.md"));
  const r = await llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/restaurar", corpo: { punto: hash } });
  assert.deepEqual(r.cuerpo.restaurados, ["README.md"]);
  assert.ok(fs.existsSync(path.join(raiz, "README.md")), "el archivo borrado debe volver");
});

test("rutas fuera del proyecto se rechazan al restaurar", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const hash = await copias.crearPunto(id, raiz, "Ponto");
  await assert.rejects(
    llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/restaurar", corpo: { punto: hash, rutas: ["../fora.txt"] } }),
    e => e.message === "ruta" && e.status === 400, "restaurar ../fora.txt debe dar 400 ruta");
});

test("id inválido en cambios/diff/restaurar -> 400 datos", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  for (const ruta of ["/pc/copias/cambios", "/pc/copias/diff"]) {
    const r = await llamar(raiz, id, { ruta, query: { punto: "xyz" } });
    assert.equal(r.status, 400, `${ruta} con id inválido debe dar 400`);
    assert.equal(r.cuerpo.error, "datos");
  }
  const r = await llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/restaurar", corpo: { punto: "no-hex" } });
  assert.equal(r.status, 400);
  assert.equal(r.cuerpo.error, "datos");
});

test("POST /pc/copias/ahora crea un punto con el motivo dado", async (t) => {
  const id = nuevoId();
  const raiz = proyecto(t);
  const r = await llamar(raiz, id, { metodo: "POST", ruta: "/pc/copias/ahora", corpo: { motivo: "Manual" } });
  assert.equal(r.status, 200);
  assert.match(r.cuerpo.punto, /^[0-9a-f]{40}$/);
  const puntos = await llamar(raiz, id, { ruta: "/pc/copias", query: {} });
  assert.equal(puntos.cuerpo.puntos[0].motivo, "Manual");
});
