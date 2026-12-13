// Pruebas de la caché del Inicio del programa (GET /pc/escritorio en scripts/puente_pc.mjs):
// un solo cálculo para pedidos a la vez, respuesta inmediata con lo último (y recálculo en segundo plano),
// proyecto sucio tras guardar un archivo, copia en disco 0600 que sobrevive a reiniciar el servicio,
// carpetas que no existen sin git y el limitador de concurrencia.
// HOME falso con un «git» envoltorio en ~/.local/bin (git_seguro.mjs lo pone primero en el PATH) que anota
// cada llamada; el import de la puente es dinámico, después de cambiar el HOME. Sin red, sin zenity.
import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let puente, casa, casaAntes, xdgAntes, base, registro, token;
const ids = { a: "pa", b: "pb", borrado: "pz" };
const rutas = {};
const GIT_REAL = execFileSync("sh", ["-c", "command -v git"], { encoding: "utf8" }).trim();
const esperar = ms => new Promise(ok => setTimeout(ok, ms));
const llamadasGit = (filtro = "") => fs.existsSync(registro) ? fs.readFileSync(registro, "utf8").split("\n").filter(l => l && l.includes(filtro)) : [];
const statusDe = raiz => llamadasGit(" status --porcelain=v1 ").filter(l => l.startsWith(raiz + " ")).length;

function llamar(modulo, ruta, { metodo = "GET", cuerpo } = {}) {
  const req = { method: metodo, url: ruta, headers: { host: "127.0.0.1:8790", "x-codestudio-token": token }, on() {},
    async *[Symbol.asyncIterator]() { if (cuerpo !== undefined) yield Buffer.from(JSON.stringify(cuerpo)); } };
  let texto = "", estado = 0;
  const res = { writeHead(c) { estado = c; }, write(d) { texto += d; }, end(d) { if (d) texto += d; } };
  return modulo.atenderPuente(req, res, {}).then(() => ({ estado, cuerpo: JSON.parse(texto) }));
}
// espera a que acaben los recálculos en segundo plano de esa instancia
const alDia = modulo => modulo.precalentarEscritorio();

before(async () => {
  casaAntes = process.env.HOME; xdgAntes = process.env.XDG_CONFIG_HOME;
  base = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-escritorio-"));
  casa = path.join(base, "casa");
  registro = path.join(base, "git.log");
  fs.mkdirSync(path.join(casa, ".local", "bin"), { recursive: true });
  fs.mkdirSync(path.join(casa, ".config", "codestudio"), { recursive: true });
  fs.writeFileSync(path.join(casa, ".local", "bin", "git"), `#!/bin/sh\necho "$PWD $*" >> '${registro}'\nexec '${GIT_REAL}' "$@"\n`, { mode: 0o755 });
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  const entorno = { ...process.env, GIT_CONFIG_NOSYSTEM: "1" };
  const git = (cwd, args) => execFileSync(GIT_REAL, ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", ...args], { cwd, env: entorno, stdio: "ignore" });
  for (const n of ["a", "b"]) {
    fs.mkdirSync(path.join(base, "proyecto-" + n));
    const raiz = fs.realpathSync(path.join(base, "proyecto-" + n));
    fs.writeFileSync(path.join(raiz, "leeme.md"), "hola\n");
    git(raiz, ["init", "-q", "-b", "main"]); git(raiz, ["add", "."]); git(raiz, ["commit", "-q", "-m", "inicial"]);
    fs.writeFileSync(path.join(raiz, "sin-commit.txt"), "x");
    rutas[n] = raiz;
  }
  rutas.borrado = path.join(base, "no-existe");
  token = crypto.randomBytes(32).toString("base64url");
  fs.writeFileSync(path.join(casa, ".config", "codestudio", "puente.json"), JSON.stringify({
    tokens: [{ h: crypto.createHash("sha256").update(token).digest("hex"), creado: Date.now() }],
    proyectos: { [ids.a]: { nombre: "A", ruta: rutas.a }, [ids.b]: { nombre: "B", ruta: rutas.b }, [ids.borrado]: { nombre: "Z", ruta: rutas.borrado } },
  }), { mode: 0o600 });
  puente = await import("../scripts/puente_pc.mjs");
});

after(async () => {
  await esperar(50);
  if (casaAntes === undefined) delete process.env.HOME; else process.env.HOME = casaAntes;
  if (xdgAntes === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = xdgAntes;
  fs.rmSync(base, { recursive: true, force: true });
});

test("dos pedidos a la vez: un solo cálculo por proyecto y la misma respuesta", async () => {
  const [r1, r2] = await Promise.all([llamar(puente, "/pc/escritorio"), llamar(puente, "/pc/escritorio")]);
  assert.equal(r1.estado, 200);
  assert.deepEqual(r1.cuerpo.proyectos, r2.cuerpo.proyectos);
  assert.equal(statusDe(rutas.a), 1);
  assert.equal(statusDe(rutas.b), 1);
  const a = r1.cuerpo.proyectos.find(p => p.id === ids.a);
  assert.equal(a.existe, true);
  assert.deepEqual(a.pendiente.archivos.map(x => x.ruta), ["sin-commit.txt"]);
  assert.equal(a.pendiente._todos, undefined, "el campo interno no sale");
});

test("una carpeta que no existe sale como existe:false y no ejecuta git", async () => {
  const r = await llamar(puente, "/pc/escritorio");
  assert.deepEqual(r.cuerpo.proyectos.find(p => p.id === ids.borrado), { id: ids.borrado, nombre: "Z", ruta: rutas.borrado, existe: false });
  assert.equal(llamadasGit().filter(l => l.startsWith(rutas.borrado)).length, 0);
});

test("llamada repetida dentro del plazo: responde de la caché sin ejecutar git", async () => {
  const antes = llamadasGit().length;
  const r = await llamar(puente, "/pc/escritorio");
  assert.equal(r.estado, 200);
  assert.equal(r.cuerpo.actualizando, false);
  assert.equal(llamadasGit().length, antes);
});

test("guardar un archivo deja sucio solo ese proyecto: respuesta inmediata y recálculo en segundo plano", async () => {
  const g = await llamar(puente, "/pc/fs/escribir", { metodo: "POST", cuerpo: { proyecto: ids.a, ruta: "nuevo.txt", texto: "hola" } });
  assert.equal(g.estado, 200);
  const antesA = statusDe(rutas.a), antesB = statusDe(rutas.b);
  const r = await llamar(puente, "/pc/escritorio");
  assert.equal(r.cuerpo.actualizando, true, "se está recalculando");
  assert.ok(!r.cuerpo.proyectos.find(p => p.id === ids.a).pendiente.archivos.some(x => x.ruta === "nuevo.txt"), "responde lo de antes, sin esperar");
  await alDia(puente);
  assert.equal(statusDe(rutas.a), antesA + 1);
  assert.equal(statusDe(rutas.b), antesB, "el otro proyecto no se recalcula");
  const despues = await llamar(puente, "/pc/escritorio");
  assert.ok(despues.cuerpo.proyectos.find(p => p.id === ids.a).pendiente.archivos.some(x => x.ruta === "nuevo.txt"));
});

test("copia en disco 0600: otra instancia (servicio reiniciado) responde al momento y luego recalcula", async () => {
  await esperar(1300);   // se guarda 1 s después del último cálculo
  const archivo = path.join(casa, ".local", "share", "codestudio", "escritorio.json");
  assert.equal(fs.statSync(archivo).mode & 0o777, 0o600);
  const guardado = JSON.parse(fs.readFileSync(archivo, "utf8"));
  assert.deepEqual(Object.keys(guardado.proyectos).sort(), [ids.a, ids.b, ids.borrado].sort());
  const reiniciado = await import("../scripts/puente_pc.mjs?reiniciado");
  const antes = llamadasGit().length;
  const r = await llamar(reiniciado, "/pc/escritorio");
  assert.equal(llamadasGit().length, antes, "respondió sin esperar a git");
  assert.equal(r.cuerpo.actualizando, true);
  assert.ok(r.cuerpo.proyectos.find(p => p.id === ids.a).pendiente.archivos.some(x => x.ruta === "nuevo.txt"));
  await alDia(reiniciado);
  assert.ok(statusDe(rutas.a) > 0 && llamadasGit().length > antes, "recalculó en segundo plano");
});

test("limitador: nunca más de n tareas a la vez y todas terminan en orden de llegada", async () => {
  const turno = puente.limitador(2);
  let activas = 0, maximo = 0;
  const orden = [];
  await Promise.all(Array.from({ length: 8 }, (_, i) => turno(async () => {
    activas++; maximo = Math.max(maximo, activas); orden.push(i);
    await esperar(5);
    activas--;
  })));
  assert.equal(maximo, 2);
  assert.deepEqual(orden, [0, 1, 2, 3, 4, 5, 6, 7]);
});

test("pantalla: pedidos de /escritorio a la vez comparten una sola llamada a la puente", async () => {
  const html = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8");
  const fuente = html.match(/function resumenEscritorioIde\(\) \{[\s\S]*?\n {6}\}/)?.[0];
  assert.ok(fuente, "resumenEscritorioIde existe");
  assert.equal((html.match(/solicitarPuenteIde\("\/escritorio"/g) || []).length, 1, "nadie más pide /escritorio por su cuenta");
  const pedidos = [];
  const solicitarPuenteIde = (ruta, opciones) => new Promise(ok => pedidos.push({ ruta, opciones, ok }));
  const resumenEscritorioIde = new Function("solicitarPuenteIde", fuente + "; return resumenEscritorioIde;")(solicitarPuenteIde);
  const a = resumenEscritorioIde(), b = resumenEscritorioIde();
  assert.equal(a, b);
  assert.equal(pedidos.length, 1);
  pedidos[0].ok({ proyectos: [] });
  assert.deepEqual(await b, { proyectos: [] });
  resumenEscritorioIde();   // terminado: el siguiente vuelve a preguntar (la puente ya responde de su caché)
  assert.equal(pedidos.length, 2);
});
