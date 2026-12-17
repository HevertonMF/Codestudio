// Pruebas de scripts/publicar_web.mjs (publicar en Cloudflare Pages).
// Sin publicar de verdad: el «wrangler» es falso, un script en un
// directorio temporal en el PATH que registra argumentos y stdin y
// responde como el real (URL de pages.dev, lista de secretos).
// El HOME falso se pone ANTES de importar el módulo, porque la
// carpeta del historial se calcula en la importación.
// Sin red real, sin tocar el HOME real, sin zenity.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dirTemporal } from "./ayuda.mjs";

// HOME falso y PATH falso antes de importar: ARCHIVO y PATH_COMPLETO
// se calculan en la importación de publicar_web.mjs.
const CASA = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-casa-publicar-"));
const BIN = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-bin-publicar-"));
process.env.HOME = CASA;
process.env.XDG_CONFIG_HOME = path.join(CASA, ".config");
process.env.PATH = BIN + ":" + process.env.PATH;
after(() => {
  try { fs.rmSync(CASA, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(BIN, { recursive: true, force: true }); } catch {}
});
const { listarSitio, secretosEnCopia, atenderPublicar } = await import("../scripts/publicar_web.mjs");

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HISTORIAL = path.join(CASA, ".local", "share", "codestudio-publicaciones");

// ---- wrangler falso ----
// modo en BIN/modo.txt: "ok" (por defecto), "fallo" (sale 1 con el
// error en stderr), "sin-url" (deploy sin URL en la salida),
// "sin-proyecto" (secret list dice que el proyecto no existe).
// Cada llamada añade { args, entrada } al registro. El modo va por archivo:
// desde el Bloco 4 el wrangler corre con entorno mínimo y no hereda variables de la prueba.
// Solo los comandos de secretos leen stdin (el padre lo cierra);
// los demás no esperan a stdin.
const modoWranglerFalso = modo => fs.writeFileSync(path.join(BIN, "modo.txt"), modo);
function instalarWranglerFalso(t) {
  const registro = path.join(BIN, "llamadas.log");
  fs.writeFileSync(registro, "");
  // en casa/.local/bin: es la primera carpeta del PATH_COMPLETO del producto,
  // así el falso gana siempre a un wrangler real de /usr/local/bin o /usr/bin
  const binCasa = path.join(CASA, ".local", "bin"); fs.mkdirSync(binCasa, { recursive: true });
  fs.writeFileSync(path.join(binCasa, "wrangler"), `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
const esSecreto = args[0] === "pages" && args[1] === "secret";
let entrada = "";
const actuar = () => {
  fs.appendFileSync(${JSON.stringify(registro)}, JSON.stringify({ args, entrada }) + "\\n");
  let modo = "ok"; try { modo = fs.readFileSync(${JSON.stringify(path.join(BIN, "modo.txt"))}, "utf8").trim() || "ok"; } catch {}
  if (args[0] === "--version") { console.log("wrangler 3.99.0"); process.exit(0); }
  if (modo === "fallo") { console.error("Error: fallo simulado" + (entrada ? ": " + entrada : "")); process.exit(1); }
  if (args[0] === "pages" && args[1] === "project" && args[2] === "create") { console.log("Created project"); process.exit(0); }
  if (args[0] === "pages" && args[1] === "deploy") {
    if (modo === "sin-url") { console.log("Deployment complete (sin url)"); process.exit(0); }
    console.log("✨ Deployment complete!\\nhttps://mi-sitio.pages.dev");
    process.exit(0);
  }
  if (esSecreto && args[2] === "list") {
    if (modo === "sin-proyecto") { console.error("Error: Project not found (8000007)"); process.exit(1); }
    console.log("  - API_KEY: •••\\n  - OTRO_SECRETO: •••");
    process.exit(0);
  }
  console.log("ok");
  process.exit(0);
};
if (esSecreto) {
  process.stdin.on("data", d => { entrada += d; });
  process.stdin.on("end", actuar);
  setTimeout(actuar, 2000);   // por si el padre no cierra stdin
} else actuar();
`, { mode: 0o755 });
  fs.writeFileSync(path.join(BIN, "modo.txt"), "ok");
  const llamadas = () => fs.readFileSync(registro, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l));
  return { registro, llamadas };
}

// Proyecto temporal con un sitio mínimo.
function proyectoSitio(t, { secreto = false, flask = false, build = null } = {}) {
  const dir = dirTemporal(t, "codestudio-sitio-");
  fs.writeFileSync(path.join(dir, "index.html"), "<!doctype html><title>Mi sitio</title>\n");
  fs.writeFileSync(path.join(dir, "estilo.css"), "body { color: black; }\n");
  fs.writeFileSync(path.join(dir, "app.js"), "console.log('hola');\n");
  fs.writeFileSync(path.join(dir, ".env"), "CLAVE=secreto-local\n");
  if (secreto) fs.writeFileSync(path.join(dir, "config.js"), "const token = \"segredo-secreto-123\";\n");
  if (flask) fs.writeFileSync(path.join(dir, "app.py"), "from flask import Flask\napp = Flask(__name__)\n");
  if (build !== null) fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ scripts: { build } }));
  return dir;
}

// Llama a atenderPublicar y devuelve { codigo, cuerpo } o el error lanzado.
async function llamarPublicar(proyecto, ruta, cuerpo, correrPytest, confiable) {
  let respuesta = null;
  const responder = (codigo, cuerpo) => { respuesta = { codigo, cuerpo }; return true; };
  await atenderPublicar({
    req: { method: "POST", headers: {} }, ruta, responder,
    leerCuerpo: async () => cuerpo, carpetaDe: () => proyecto, correrPytest, confiable,
  });
  return respuesta;
}
const leerHistorialProyecto = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, ".codestudio", "publicaciones.json"), "utf8")); } catch { return []; } };

// ---- listarSitio y secretosEnCopia (puros, sin wrangler) ----

test("listarSitio: sube el sitio, deja fuera lo sensible y salta enlaces", (t) => {
  const dir = proyectoSitio(t);
  fs.mkdirSync(path.join(dir, "img"));
  fs.writeFileSync(path.join(dir, "img", "foto.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  fs.writeFileSync(path.join(dir, "notas.md"), "# notas\n");
  fs.writeFileSync(path.join(dir, "datos.db"), "nada");
  fs.mkdirSync(path.join(dir, "node_modules", "algo"), { recursive: true });
  fs.writeFileSync(path.join(dir, "node_modules", "algo", "x.js"), "nada");
  fs.symlinkSync(path.join(dir, "index.html"), path.join(dir, "enlace.html"));
  const { archivos, excluidos } = listarSitio(dir);
  assert.deepEqual(archivos, ["app.js", "estilo.css", "img/foto.png", "index.html"]);
  assert.ok(excluidos.includes(".env"), "el .env nunca sube");
  assert.ok(!archivos.includes("enlace.html"), "los enlaces simbólicos se saltan");
  assert.ok(!archivos.includes("notas.md") && !archivos.includes("datos.db"));
  assert.ok(!archivos.some(a => a.startsWith("node_modules/")));
});

test("secretosEnCopia: encuentra claves en los archivos y no marca texto limpio", (t) => {
  const dir = dirTemporal(t, "codestudio-copia-");
  fs.writeFileSync(path.join(dir, "a.js"), "const x = 1;\n");
  fs.writeFileSync(path.join(dir, "b.js"), "const token = \"segredo-secreto-123\";\nconst gsk = \"gsk_abcdefghij1234567890\";\n");
  const achados = secretosEnCopia(dir, ["a.js", "b.js"]);
  assert.equal(achados.length, 2);
  assert.deepEqual(achados.map(a => [a.archivo, a.linea, a.tipo]), [["b.js", 1, "contrasena"], ["b.js", 2, "groq"]]);
  assert.deepEqual(secretosEnCopia(dir, ["a.js"]), []);
});

// ---- /pc/publicar/info ----

test("/pc/publicar/info: wrangler presente, archivos y Flask detectado", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { flask: true });
  const r = await llamarPublicar(dir, "/pc/publicar/info", { proyecto: "mi-sitio" });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.wrangler, true);
  assert.equal(r.cuerpo.flask, true);
  assert.equal(r.cuerpo.construir, false);
  assert.ok(r.cuerpo.archivos.includes("index.html"));
  assert.equal(r.cuerpo.totalArchivos, 3);
  assert.ok(r.cuerpo.excluidos.includes(".env"));
});

// ---- publicar ----

test("publicar: sube el sitio, guarda la copia y el historial, sin el .env", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const r = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", nombre: "mi-sitio", sinConstruir: true });
  assert.equal(r.codigo, 200, JSON.stringify(r.cuerpo));
  assert.equal(r.cuerpo.url, "https://mi-sitio.pages.dev");
  assert.equal(r.cuerpo.registro.nombre, "mi-sitio");
  assert.equal(r.cuerpo.registro.archivos, 3);
  // la copia guardada tiene el sitio pero no el .env
  assert.ok(fs.existsSync(path.join(r.cuerpo.registro.copia, "index.html")));
  assert.ok(!fs.existsSync(path.join(r.cuerpo.registro.copia, ".env")));
  assert.ok(r.cuerpo.registro.copia.startsWith(path.join(HISTORIAL, "mi-sitio") + path.sep));
  // el historial del proyecto registra la publicación
  const historial = leerHistorialProyecto(dir);
  assert.equal(historial.length, 1);
  assert.equal(historial[0].url, "https://mi-sitio.pages.dev");
  // el wrangler recibió project create y deploy con el nombre
  const args = falso.llamadas().map(l => l.args);
  assert.ok(args.some(a => a[0] === "pages" && a[1] === "project" && a[2] === "create" && a[3] === "mi-sitio"));
  const deploy = args.find(a => a[1] === "deploy");
  assert.ok(deploy && deploy.includes("--project-name") && deploy.includes("mi-sitio"));
});

test("publicar: con un secreto en el sitio da 422, borra la copia y no llama al deploy", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { secreto: true });
  const carpetaProyecto = path.join(HISTORIAL, "mi-sitio");
  const antes = fs.existsSync(carpetaProyecto) ? fs.readdirSync(carpetaProyecto).sort() : [];
  const r = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", nombre: "mi-sitio", sinConstruir: true });
  assert.equal(r.codigo, 422);
  assert.equal(r.cuerpo.error, "segredos");
  assert.equal(r.cuerpo.achados.length, 1);
  assert.equal(r.cuerpo.achados[0].archivo, "config.js");
  assert.equal(r.cuerpo.achados[0].tipo, "contrasena");
  assert.ok(!falso.llamadas().some(l => l.args[1] === "deploy"), "con secretos no se publica nada");
  assert.deepEqual(leerHistorialProyecto(dir), []);
  const despues = fs.existsSync(carpetaProyecto) ? fs.readdirSync(carpetaProyecto).sort() : [];
  assert.deepEqual(despues, antes, "la copia rechazada se borra y no queda en el historial");
});

test("publicar: ignorarSegredos solo cubre los hallazgos exactos ya enseñados (Bloco 4)", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { secreto: true });
  // sin haber enseñado los hallazgos, el «ignorar» genérico no basta
  const antes = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true, ignorarSegredos: true });
  assert.equal(antes.codigo, 422);
  const r = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true, ignorarSegredos: true });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.url, "https://mi-sitio.pages.dev");
  assert.ok(falso.llamadas().some(l => l.args[1] === "deploy"));
});

test("publicar: un proyecto Flask da 400 y no publica", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { flask: true });
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true }),
    e => e.status === 400 && e.message === "flask");
  assert.equal(falso.llamadas().length, 0);
});

test("publicar: si el build falla da 502 y no se publica nada", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { build: "node -e \"process.exit(1)\"" });
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio" }),
    e => e.status === 502 && e.message === "build");
  assert.equal(falso.llamadas().length, 0, "sin build no hay deploy");
  assert.deepEqual(leerHistorialProyecto(dir), []);
});

test("publicar: si el deploy falla da 502 y no queda registro", async (t) => {
  const falso = instalarWranglerFalso(t);
  modoWranglerFalso("fallo");
  const dir = proyectoSitio(t);
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true }),
    e => e.status === 502 && e.message === "publicar" && e.detalle.includes("fallo simulado"));
  assert.deepEqual(leerHistorialProyecto(dir), []);
  assert.ok(falso.llamadas().some(l => l.args[1] === "deploy"));
});

test("publicar: deploy sin URL en la salida también da 502", async (t) => {
  instalarWranglerFalso(t);
  modoWranglerFalso("sin-url");
  const dir = proyectoSitio(t);
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true }),
    e => e.status === 502 && e.message === "publicar");
});

// ---- volver ----

test("volver: publica otra vez la copia guardada y añade un registro", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const publicado = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true });
  assert.equal(publicado.codigo, 200);
  const copia = publicado.cuerpo.registro.copia;
  const antes = falso.llamadas().length;
  const r = await llamarPublicar(dir, "/pc/publicar/volver", { proyecto: "mi-sitio", indice: 0 });
  assert.equal(r.codigo, 200);
  assert.equal(r.cuerpo.url, "https://mi-sitio.pages.dev");
  assert.equal(r.cuerpo.registro.volverA, publicado.cuerpo.registro.fecha);
  const deploy = falso.llamadas().slice(antes).find(l => l.args[1] === "deploy");
  assert.ok(deploy && deploy.args[2] === copia, "volver despliega la copia guardada, no la carpeta actual");
  assert.equal(leerHistorialProyecto(dir).length, 2);
});

test("volver: una copia fuera del historial del proyecto da 404", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const fuera = dirTemporal(t, "codestudio-fuera-");
  fs.writeFileSync(path.join(fuera, "index.html"), "fuera\n");
  fs.mkdirSync(path.join(dir, ".codestudio"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".codestudio", "publicaciones.json"),
    JSON.stringify([{ fecha: 1, url: "https://x.pages.dev", nombre: "mi-sitio", archivos: 1, copia: fuera }]));
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar/volver", { proyecto: "mi-sitio", indice: 0 }),
    e => e.status === 404 && e.message === "sesion");
});

test("volver: si la copia guardada ganó un secreto, 422 salvo ignorarSegredos", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const publicado = await llamarPublicar(dir, "/pc/publicar", { proyecto: "mi-sitio", sinConstruir: true });
  fs.appendFileSync(path.join(publicado.cuerpo.registro.copia, "index.html"), "const token = \"segredo-secreto-123\";\n");
  const r = await llamarPublicar(dir, "/pc/publicar/volver", { proyecto: "mi-sitio", indice: 0 });
  assert.equal(r.codigo, 422);
  assert.equal(r.cuerpo.error, "segredos");
  const r2 = await llamarPublicar(dir, "/pc/publicar/volver", { proyecto: "mi-sitio", indice: 0, ignorarSegredos: true });
  assert.equal(r2.codigo, 200);
});

// ---- verificar ----

test("verificar: pruebas, secretos y excluidos sin publicar nada", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { secreto: true });
  fs.writeFileSync(path.join(dir, "test_algo.py"), "def test_x():\n    assert True\n");
  const correrPytest = async () => ({ codigo: 0, resultados: [{ estado: "ok" }], salida: "1 passed" });
  const r = await llamarPublicar(dir, "/pc/publicar/verificar", { proyecto: "mi-sitio" }, correrPytest);
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.cuerpo.pruebas, { tipo: "pytest", ok: true, total: 1, fallos: 0, resumen: "1 passed" });
  assert.equal(r.cuerpo.secretos.length, 1);
  assert.equal(r.cuerpo.secretos[0].archivo, "config.js");
  assert.ok(r.cuerpo.excluidos.includes(".env"));
});

test("verificar: sin pruebas ni secretos devuelve el portão vacío", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const r = await llamarPublicar(dir, "/pc/publicar/verificar", { proyecto: "mi-sitio" }, async () => { throw new Error("no debería llamarse"); });
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.cuerpo.pruebas, { tipo: null, ok: true, total: 0, fallos: 0, resumen: "Sem testes no projeto." });
  assert.deepEqual(r.cuerpo.secretos, []);
  assert.ok(r.cuerpo.excluidos.includes(".env"));
});

// ---- variables / secretos de Cloudflare ----

test("variables listar: devuelve los nombres que da el wrangler", async (t) => {
  instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const r = await llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "listar" });
  assert.equal(r.codigo, 200);
  // el nombre del proyecto en Cloudflare sale de la carpeta/historial, no de c.proyecto
  assert.equal(r.cuerpo.proyecto, path.basename(dir).toLowerCase());
  assert.deepEqual(r.cuerpo.nombres, ["API_KEY", "OTRO_SECRETO"]);
  assert.equal(r.cuerpo.sinProyecto, undefined);
});

test("variables listar: proyecto que aún no existe devuelve sinProyecto", async (t) => {
  instalarWranglerFalso(t);
  modoWranglerFalso("sin-proyecto");
  const dir = proyectoSitio(t);
  const r = await llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "listar" });
  assert.equal(r.codigo, 200);
  assert.deepEqual(r.cuerpo, { proyecto: path.basename(dir).toLowerCase(), nombres: [], sinProyecto: true });
});

test("variables definir: nombre inválido o valor vacío dan 400; válido guarda por stdin", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "definir", nombre: "api-key", valor: "x" }),
    e => e.status === 400);
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "definir", nombre: "API_KEY", valor: "" }),
    e => e.status === 400);
  const r = await llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "definir", nombre: "API_KEY", valor: "valor-secreto-123" });
  assert.deepEqual(r.cuerpo, { ok: true });
  const llamada = falso.llamadas().find(l => l.args.includes("put"));
  assert.ok(llamada, "definir usa pages secret put");
  assert.equal(llamada.entrada, "valor-secreto-123", "el valor va por stdin, nunca en los argumentos");
  assert.ok(!llamada.args.join(" ").includes("valor-secreto-123"));
});

test("variables definir: si el wrangler falla, el detalle no muestra el valor", async (t) => {
  instalarWranglerFalso(t);
  modoWranglerFalso("fallo");
  const dir = proyectoSitio(t);
  await assert.rejects(
    llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "definir", nombre: "API_KEY", valor: "valor-secreto-123" }),
    e => e.status === 502 && e.detalle.includes("•••") && !e.detalle.includes("valor-secreto-123"));
});

test("variables borrar: confirma con «y» por stdin", async (t) => {
  const falso = instalarWranglerFalso(t);
  const dir = proyectoSitio(t);
  const r = await llamarPublicar(dir, "/pc/publicar/variables", { proyecto: "mi-sitio", accion: "borrar", nombre: "API_KEY" });
  assert.deepEqual(r.cuerpo, { ok: true });
  const llamada = falso.llamadas().find(l => l.args.includes("delete"));
  assert.ok(llamada);
  assert.equal(llamada.entrada, "y\n");
});

// Bloco 1 (SEC-01): sin confianza no se verifica ni se publica (build/pruebas ejecutan código del proyecto)
test("SEC-01: sin confianza, verificar/publicar dan 409 y no se llama a nada", async (t) => {
  const { llamadas } = instalarWranglerFalso(t);
  const dir = proyectoSitio(t, { build: "node -e \"process.exit(0)\"" });
  let pytestLlamado = false;
  const correrPytest = async () => { pytestLlamado = true; return { ok: true }; };
  for (const ruta of ["/pc/publicar/verificar", "/pc/publicar"]) {
    const r = await llamarPublicar(dir, ruta, { proyecto: "p1" }, correrPytest, () => false);
    assert.equal(r.codigo, 409, ruta);
    assert.equal(r.cuerpo.error, "no_confiable", ruta);
  }
  assert.equal(pytestLlamado, false);
  assert.deepEqual(llamadas(), []);
  // «info» solo lee: sigue libre sin confianza
  const info = await llamarPublicar(dir, "/pc/publicar/info", { proyecto: "p1" }, correrPytest, () => false);
  assert.equal(info.codigo, 200);
});
