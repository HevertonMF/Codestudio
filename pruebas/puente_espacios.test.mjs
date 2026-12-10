// Pruebas de los espacios de trabajo del layout del editor (L3, L4, L18):
// /pc/espacios, /pc/buscar, /pc/git/ramas (scripts/puente_espacios.mjs, por
// atenderPuente) y el selector nativo de carpetas del programa (Electron,
// comprobado en el código fuente, sin Electron).
// HOME falso (la puente lee ~/.config/codestudio al importar, por eso el
// import es dinámico). Nunca zenity: estas rutas no abren ventanas en el PC.
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
let puente, casa, casaAntes, xdgAntes, configPath, espaciosPath, token, carpetas;

const escribirConfig = (c) => { fs.mkdirSync(path.dirname(configPath), { recursive: true }); fs.writeFileSync(configPath, JSON.stringify(c, null, 1), { mode: 0o600 }); };
const leerConfig = () => JSON.parse(fs.readFileSync(configPath, "utf8"));
function peticion({ metodo = "GET", rota, tk = token, corpo }) {
  return {
    method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(JSON.stringify(corpo)); },
  };
}
async function llamar(opciones) {
  const res = { status: null, corpo: "", writeHead(c) { this.status = c; }, write(d) { this.corpo += d; }, end(d) { if (d) this.corpo += d; } };
  await puente.atenderPuente(peticion(opciones), res, {});
  return { status: res.status, cuerpo: JSON.parse(res.corpo) };
}
const accion = (corpo) => llamar({ metodo: "POST", rota: "/pc/espacios", corpo });
const ids = (lista) => lista.map((p) => p.id);
const git = (cwd, ...args) => execFileSync("git", ["-c", "user.name=prueba", "-c", "user.email=prueba@ejemplo.invalid", ...args], { cwd, stdio: "pipe" });

before(async () => {
  casaAntes = process.env.HOME; xdgAntes = process.env.XDG_CONFIG_HOME;
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-espacios-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  configPath = path.join(casa, ".config", "codestudio", "puente.json");
  espaciosPath = path.join(casa, ".config", "codestudio", "espacios.json");
  // tres carpetas: meu-crm (git, rama main), site-pessoal (git, rama web), sin-git
  carpetas = {};
  for (const nombre of ["meu-crm", "site-pessoal", "sin-git"]) { carpetas[nombre] = path.join(casa, "proyectos", nombre); fs.mkdirSync(carpetas[nombre], { recursive: true }); }
  for (const [k, v] of Object.entries(carpetas)) carpetas[k] = fs.realpathSync(v);
  fs.writeFileSync(path.join(carpetas["meu-crm"], "app.py"), "def run():\n    print('Hola desde el CRM')\n");
  fs.mkdirSync(path.join(carpetas["meu-crm"], "node_modules", "x"), { recursive: true });
  fs.writeFileSync(path.join(carpetas["meu-crm"], "node_modules", "x", "i.js"), "hola escondido\n");
  fs.writeFileSync(path.join(carpetas["site-pessoal"], "index.html"), "<h1>HOLA mundo</h1>\n");
  fs.writeFileSync(path.join(carpetas["site-pessoal"], "hola.css"), "body{}\n");
  fs.writeFileSync(path.join(carpetas["site-pessoal"], "logo.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0x68, 0x6f, 0x6c, 0x61]));
  fs.writeFileSync(path.join(carpetas["sin-git"], "notas.txt"), "nada\n");
  git(carpetas["meu-crm"], "init", "-q", "-b", "main"); git(carpetas["meu-crm"], "add", "."); git(carpetas["meu-crm"], "commit", "-qm", "inicio");
  git(carpetas["site-pessoal"], "init", "-q", "-b", "web");
  token = crypto.randomBytes(32).toString("base64url");
  escribirConfig({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {
    crm: { nombre: "meu-crm", ruta: carpetas["meu-crm"] },
    site: { nombre: "site-pessoal", ruta: carpetas["site-pessoal"] },
    nogit: { nombre: "sin-git", ruta: carpetas["sin-git"] },
  } });
  puente = await import("../scripts/puente_pc.mjs");
});

after(() => {
  if (casaAntes === undefined) delete process.env.HOME; else process.env.HOME = casaAntes;
  if (xdgAntes === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = xdgAntes;
  fs.rmSync(casa, { recursive: true, force: true });
});

test("las rutas nuevas piden token", async () => {
  for (const rota of ["/pc/espacios", "/pc/buscar?proyecto=crm&q=x", "/pc/git/ramas?proyectos=crm"])
    assert.equal((await llamar({ rota, tk: null })).status, 401, rota);
  assert.equal((await llamar({ metodo: "POST", rota: "/pc/espacios", tk: "x".repeat(40), corpo: { accion: "abrir", proyectos: ["crm"] } })).status, 401);
});

test("GET /pc/espacios sin archivo: todo vacío, sin error", async () => {
  const r = await llamar({ rota: "/pc/espacios" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo, { actual: { nombre: null, proyectos: [] }, recientes: [], guardados: [] });
});

test("abrir una carpeta: actual con { id, nombre, ruta, existe } y reciente tipo carpeta; archivo 0600", async () => {
  const r = await accion({ accion: "abrir", proyectos: ["crm"] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.actual, { nombre: null, proyectos: [{ id: "crm", nombre: "meu-crm", ruta: carpetas["meu-crm"], existe: true }] });
  assert.equal(r.cuerpo.recientes[0].tipo, "carpeta");
  assert.deepEqual(ids(r.cuerpo.recientes[0].proyectos), ["crm"]);
  assert.ok(Date.now() - r.cuerpo.recientes[0].usado < 5000);
  assert.equal(fs.statSync(espaciosPath).mode & 0o777, 0o600);
  // lo mismo al leer de nuevo (la «última pasta» reabre sola)
  assert.deepEqual((await llamar({ rota: "/pc/espacios" })).cuerpo, r.cuerpo);
});

test("agregar y quitar carpetas del espacio actual (multi-root), sin tocar el disco", async () => {
  await accion({ accion: "abrir", proyectos: ["crm"] });
  let r = await accion({ accion: "agregar", proyecto: "site" });
  assert.deepEqual(ids(r.cuerpo.actual.proyectos), ["crm", "site"]);
  r = await accion({ accion: "agregar", proyecto: "site" });   // dos veces: no se repite
  assert.deepEqual(ids(r.cuerpo.actual.proyectos), ["crm", "site"]);
  assert.equal((await accion({ accion: "agregar", proyecto: "inventado" })).status, 404);
  r = await accion({ accion: "quitar", proyecto: "crm" });
  assert.deepEqual(ids(r.cuerpo.actual.proyectos), ["site"]);
  assert.ok(fs.existsSync(path.join(carpetas["meu-crm"], "app.py")), "quitar no borra nada del disco");
  assert.ok(leerConfig().proyectos.crm, "quitar no desvincula la carpeta");
});

test("guardar, abrir y borrar un espacio con nombre", async () => {
  await accion({ accion: "abrir", proyectos: ["crm", "site"] });
  let r = await accion({ accion: "guardar", nombre: "  Trabajo  " });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.actual.nombre, "Trabajo");
  assert.deepEqual(r.cuerpo.guardados.map((g) => [g.nombre, ids(g.proyectos)]), [["Trabajo", ["crm", "site"]]]);
  await accion({ accion: "abrir", proyectos: ["nogit"] });
  r = await accion({ accion: "abrir", proyectos: ["crm", "site"], nombre: "Trabajo" });
  assert.equal(r.cuerpo.actual.nombre, "Trabajo");
  assert.equal(r.cuerpo.recientes[0].tipo, "espacio");
  assert.equal(r.cuerpo.recientes[0].nombre, "Trabajo");
  r = await accion({ accion: "borrar", nombre: "Trabajo" });
  assert.deepEqual(r.cuerpo.guardados, []);
  assert.equal(r.cuerpo.actual.nombre, null);
  assert.deepEqual(ids(r.cuerpo.actual.proyectos), ["crm", "site"], "borrar el guardado no cierra las carpetas");
});

test("datos malos dan 400 «datos» con detalle", async () => {
  const casos = [
    [{ accion: "abrir", proyectos: [] }, "proyectos"],
    [{ accion: "abrir", proyectos: ["inventado"] }, "proyectos"],
    [{ accion: "abrir", proyectos: "crm" }, "proyectos"],
    [{ accion: "guardar", nombre: "   " }, "nombre"],
    [{ accion: "borrar" }, "nombre"],
    [{ accion: "explotar" }, "accion"],
  ];
  for (const [corpo, detalle] of casos) {
    const r = await accion(corpo);
    assert.equal(r.status, 400, JSON.stringify(corpo));
    assert.deepEqual([r.cuerpo.error, r.cuerpo.detalle], ["datos", detalle]);
  }
  await accion({ accion: "abrir", proyectos: ["crm"] });
  await accion({ accion: "quitar", proyecto: "crm" });
  assert.equal((await accion({ accion: "guardar", nombre: "Vacío" })).cuerpo.detalle, "vacio");
});

test("recientes: como mucho 10, el último primero y sin repetir el mismo conjunto", async () => {
  fs.rmSync(espaciosPath, { force: true });
  for (let i = 0; i < 12; i++) await accion({ accion: "abrir", proyectos: ["crm", "site"], nombre: `E${i}` });
  await accion({ accion: "abrir", proyectos: ["site", "crm"], nombre: "E11" });
  await accion({ accion: "abrir", proyectos: ["crm"] });
  await accion({ accion: "abrir", proyectos: ["crm"] });
  const r = (await llamar({ rota: "/pc/espacios" })).cuerpo.recientes;
  assert.equal(r.length, 10);
  assert.deepEqual(r.slice(0, 3).map((x) => x.nombre), [null, "E11", "E10"]);
  assert.equal(r.filter((x) => x.tipo === "carpeta").length, 1);
});

test("carpeta borrada o desvinculada: se filtra en silencio y lo que queda vacío desaparece", async () => {
  fs.mkdirSync(path.join(casa, "proyectos", "efimera"), { recursive: true });
  const efimera = fs.realpathSync(path.join(casa, "proyectos", "efimera"));
  const c = leerConfig(); c.proyectos.efi = { nombre: "efimera", ruta: efimera }; c.proyectos.solta = { nombre: "solta", ruta: efimera }; escribirConfig(c);
  fs.rmSync(espaciosPath, { force: true });
  await accion({ accion: "abrir", proyectos: ["solta"] });
  await accion({ accion: "abrir", proyectos: ["efi", "crm"] });
  await accion({ accion: "guardar", nombre: "Con efímera" });
  await accion({ accion: "abrir", proyectos: ["efi"] });
  await accion({ accion: "guardar", nombre: "Solo efímera" });
  fs.rmSync(efimera, { recursive: true });   // la carpeta se borró fuera del programa
  const c2 = leerConfig(); delete c2.proyectos.solta; escribirConfig(c2);   // y otra se desvinculó
  const r = await llamar({ rota: "/pc/espacios" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.actual.proyectos, [], "la última carpeta ya no existe: el editor abre con el aviso");
  assert.deepEqual(r.cuerpo.recientes.map((x) => ids(x.proyectos)), [["crm"]]);
  assert.deepEqual(r.cuerpo.guardados.map((g) => [g.nombre, ids(g.proyectos)]), [["Con efímera", ["crm"]]]);
  for (const p of [...r.cuerpo.recientes, ...r.cuerpo.guardados].flatMap((x) => x.proyectos)) assert.equal(p.existe, true);
});

test("espacios.json roto: se guarda una copia .corrompido y se empieza de cero, sin error", async () => {
  fs.writeFileSync(espaciosPath, "{ esto no es json");
  const r = await llamar({ rota: "/pc/espacios" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.recientes, []);
  assert.ok(fs.existsSync(espaciosPath + ".corrompido"));
  assert.equal((await accion({ accion: "abrir", proyectos: ["crm"] })).status, 200);
});

test("/pc/buscar en varias carpetas: cada resultado dice de qué carpeta viene", async () => {
  const r = await llamar({ rota: "/pc/buscar?proyectos=crm,site&q=hola" });
  assert.equal(r.status, 200);
  assert.deepEqual(ids(r.cuerpo.proyectos), ["crm", "site"]);
  assert.deepEqual(r.cuerpo.coincidencias.map((x) => [x.proyecto, x.nombreProyecto, x.ruta, x.linea, x.columna]),
    [["crm", "meu-crm", "app.py", 2, 12], ["site", "site-pessoal", "index.html", 1, 5]]);
  assert.equal(r.cuerpo.coincidencias[1].texto, "<h1>HOLA mundo</h1>");
  assert.deepEqual(r.cuerpo.archivos, [{ proyecto: "site", nombreProyecto: "site-pessoal", ruta: "hola.css" }]);
  assert.equal(r.cuerpo.truncado, false);
  assert.ok(!JSON.stringify(r.cuerpo).includes("node_modules"), "node_modules no entra");
  assert.ok(!r.cuerpo.coincidencias.some((x) => x.ruta === "logo.png"), "los binarios no entran");
  // mayúsculas exactas
  const m = await llamar({ rota: "/pc/buscar?proyectos=crm,site&q=HOLA&mayusculas=1" });
  assert.deepEqual(m.cuerpo.coincidencias.map((x) => x.proyecto), ["site"]);
});

test("/pc/buscar: el parámetro ?proyecto= de siempre, ids desconocidos y datos malos", async () => {
  const uno = await llamar({ rota: "/pc/buscar?proyecto=crm&q=print" });
  assert.equal(uno.status, 200);
  assert.deepEqual(uno.cuerpo.coincidencias.map((x) => x.ruta), ["app.py"]);
  const mezcla = await llamar({ rota: "/pc/buscar?proyectos=inventado,crm&q=print" });
  assert.deepEqual(ids(mezcla.cuerpo.proyectos), ["crm"]);
  assert.equal((await llamar({ rota: "/pc/buscar?proyectos=inventado&q=x" })).status, 404);
  assert.equal((await llamar({ rota: "/pc/buscar?proyectos=crm&q=" })).cuerpo.detalle, "q");
  assert.equal((await llamar({ rota: "/pc/buscar?q=hola" })).cuerpo.detalle, "proyectos");
});

test("/pc/git/ramas: la rama de cada carpeta en una sola llamada", async () => {
  const r = await llamar({ rota: "/pc/git/ramas?proyectos=crm,site,nogit,inventado" });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.ramas, [
    { id: "crm", nombre: "meu-crm", rama: "main" },
    { id: "site", nombre: "site-pessoal", rama: "web" },   // repositorio todavía sin commits
    { id: "nogit", nombre: "sin-git", rama: null },
  ]);
  git(carpetas["meu-crm"], "checkout", "-q", "--detach");
  const suelto = await llamar({ rota: "/pc/git/ramas?proyecto=crm" });
  assert.match(suelto.cuerpo.ramas[0].rama, /^\([0-9a-f]{7,}\)$/);
  git(carpetas["meu-crm"], "checkout", "-q", "main");
});

test("git y terminal por carpeta: /pc/git y /pc/pty/abrir siguen yendo por { proyecto }", async () => {
  const estado = await llamar({ metodo: "POST", rota: "/pc/git", corpo: { proyecto: "site", accion: "estado" } });
  assert.equal(estado.status, 200);
  assert.equal(estado.cuerpo.rama, "web");
  const fuente = fs.readFileSync(path.join(raiz, "scripts", "puente_disco.mjs"), "utf8");
  assert.match(fuente, /"\/pc\/pty\/abrir": return responder\(200, abrirTerminal\(carpetaDe\(c\.proyecto\)/);
});

// ---- el programa (Electron): selector nativo, solo para el propio sitio ----
test("Electron: abrirCarpeta en la precarga y en principal.mjs (diálogo nativo, delSitio, vincularCarpeta)", () => {
  const precarga = fs.readFileSync(path.join(raiz, "escritorio", "precarga.cjs"), "utf8");
  assert.match(precarga, /abrirCarpeta: \(\) => ipcRenderer\.invoke\("codestudio:abrirCarpeta"\)/);
  const principal = fs.readFileSync(path.join(raiz, "escritorio", "principal.mjs"), "utf8");
  const inicio = principal.indexOf('ipcMain.handle("codestudio:abrirCarpeta"');
  assert.notEqual(inicio, -1);
  const cuerpo = principal.slice(inicio, principal.indexOf("\n});", inicio));
  assert.match(cuerpo, /if \(!delSitio\(evento\.senderFrame\?\.url\)/);
  assert.match(cuerpo, /dialog\.showOpenDialog\(ventana, opciones\)/);
  assert.match(cuerpo, /properties: \["openDirectory"\]/);
  assert.match(cuerpo, /r\.canceled[^\n]*return null/);
  assert.match(cuerpo, /vincularCarpeta\(real\)/);
  assert.match(fs.readFileSync(path.join(raiz, "escritorio", "copiar_scripts.mjs"), "utf8"), /"puente_espacios\.mjs"/, "el programa empaqueta el módulo nuevo");
});
