// Telas guardadas en el PC (escritorio/telas_locales.mjs): el programa de Linux abre la copia de web/ cuando el sitio
// no responde (bloqueo de las IP de Cloudflare) o con CODESTUDIO_LOCAL=1. Servidores falsos en 127.0.0.1, sin red real.
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { AVISO_LOCAL, anotarTelasLocales, carpetaTelas, crearDelSitio, elegirTelas, leerCabecerasSitio, servirTelas, sitioResponde }
  from "../escritorio/telas_locales.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = rel => fs.readFileSync(path.join(raiz, rel), "utf8");
const callado = () => {};

function servidorFalso(manejador) {
  const s = http.createServer(manejador);
  return new Promise(ok => s.listen(0, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${s.address().port}/`, cerrar: () => new Promise(c => { s.closeAllConnections?.(); s.close(() => c()); }) })));
}
// una puerta donde nadie escucha (conexión rechazada)
async function puertaCerrada() {
  const s = net.createServer();
  await new Promise(ok => s.listen(0, "127.0.0.1", ok));
  const p = s.address().port; await new Promise(ok => s.close(ok));
  return `http://127.0.0.1:${p}/`;
}
function copiaFalsa() {
  const d = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "telas-")), "web");
  fs.mkdirSync(d);
  fs.writeFileSync(path.join(d, "index.html"), "<!doctype html><title>copia</title>");
  fs.writeFileSync(path.join(d, "datos.js"), "window.DATOS = 1;");
  fs.writeFileSync(path.join(d, "sw.js"), "// sw");
  fs.writeFileSync(path.join(d, "_headers"), fs.readFileSync(path.join(raiz, "web", "_headers")));
  fs.writeFileSync(path.join(d, ".oculto"), "no");
  fs.writeFileSync(path.join(path.dirname(d), "fuera-telas.txt"), "secreto");
  return d;
}
// pedido crudo (para mandar rutas y Host que fetch no deja)
function crudo(puerto, ruta, { host = `127.0.0.1:${puerto}`, metodo = "GET" } = {}) {
  return new Promise((ok, mal) => {
    const r = http.request({ host: "127.0.0.1", port: puerto, path: ruta, method: metodo, headers: { Host: host } }, res => {
      let cuerpo = ""; res.on("data", t => (cuerpo += t)); res.on("end", () => ok({ estado: res.statusCode, cab: res.headers, cuerpo }));
    });
    r.on("error", mal); r.end();
  });
}

test("sitioResponde: sí con el sitio arriba (también 404), no con 5xx, conexión rechazada o plazo agotado", async () => {
  const bien = await servidorFalso((req, res) => { assert.equal(req.method, "HEAD"); res.writeHead(200); res.end(); });
  const noExiste = await servidorFalso((_q, res) => { res.writeHead(404); res.end(); });
  const roto = await servidorFalso((_q, res) => { res.writeHead(503); res.end(); });
  const mudo = await servidorFalso(() => {});   // acepta y nunca responde (como el bloqueo que tira los paquetes)
  try {
    assert.equal(await sitioResponde(bien.url), true);
    assert.equal(await sitioResponde(noExiste.url), true);
    assert.equal(await sitioResponde(roto.url), false);
    assert.equal(await sitioResponde(await puertaCerrada()), false);
    const inicio = Date.now();
    assert.equal(await sitioResponde(mudo.url, { espera: 300 }), false);
    assert.ok(Date.now() - inicio < 2000, "el plazo corto se respeta");
  } finally { await Promise.all([bien, noExiste, roto, mudo].map(s => s.cerrar())); }
});

test("leerCabecerasSitio: las de «/*» de web/_headers (COOP/COEP)", () => {
  const cab = leerCabecerasSitio(leer("web/_headers"));
  assert.equal(cab["Cross-Origin-Opener-Policy"], "same-origin");
  assert.equal(cab["Cross-Origin-Embedder-Policy"], "credentialless");
  assert.deepEqual(leerCabecerasSitio("/otra\n  X-A: 1\n/*\n  X-B: 2\n"), { "X-B": "2" });
});

test("servirTelas: solo 127.0.0.1, cabeceras del sitio, /api/* falla claro, sin salir de la carpeta", async () => {
  const carpeta = copiaFalsa();
  const s = await servirTelas(carpeta);
  try {
    assert.match(s.origen, /^http:\/\/127\.0\.0\.1:\d+$/);
    const r = await fetch(s.origen + "/");
    assert.equal(r.status, 200);
    assert.match(await r.text(), /copia/);
    assert.equal(r.headers.get("cross-origin-opener-policy"), "same-origin");
    assert.equal(r.headers.get("cross-origin-embedder-policy"), "credentialless");
    assert.equal(r.headers.get("x-content-type-options"), "nosniff");
    assert.match(r.headers.get("content-type"), /^text\/html/);
    const js = await fetch(s.origen + "/datos.js");
    assert.match(js.headers.get("content-type"), /^text\/javascript/);
    assert.equal(js.headers.get("cross-origin-embedder-policy"), "credentialless");

    for (const metodo of ["GET", "POST"]) {
      const api = await fetch(s.origen + "/api/progreso", { method: metodo });
      assert.equal(api.status, 503);
      assert.equal(api.headers.get("cache-control"), "no-store");
      const j = await api.json();
      assert.equal(j.error, "sin_conexion");
      assert.ok(j.mensaje);
    }
    assert.equal((await fetch(s.origen + "/sw.js")).status, 404);
    assert.equal((await fetch(s.origen + "/_headers")).status, 404);
    assert.equal((await fetch(s.origen + "/.oculto")).status, 404);
    assert.equal((await fetch(s.origen + "/nada.js")).status, 404);
    for (const ruta of ["/../fuera-telas.txt", "/%2e%2e/fuera-telas.txt", "/..%2ffuera-telas.txt", "/%00"]) {
      const r2 = await crudo(s.puerto, ruta);
      assert.notEqual(r2.estado, 200, ruta);
      assert.doesNotMatch(r2.cuerpo, /secreto/, ruta);
    }
    // contra DNS rebinding: otro Host no recibe nada
    assert.equal((await crudo(s.puerto, "/", { host: "malo.example:" + s.puerto })).estado, 403);
    assert.equal((await crudo(s.puerto, "/", { host: "localhost:" + s.puerto })).estado, 403);
    assert.equal((await crudo(s.puerto, "/", { metodo: "PUT" })).estado, 405);
    const cabeza = await crudo(s.puerto, "/", { metodo: "HEAD" });
    assert.equal(cabeza.estado, 200); assert.equal(cabeza.cuerpo, "");
  } finally { await s.cerrar(); fs.rmSync(path.dirname(carpeta), { recursive: true, force: true }); }
});

test("elegirTelas: el sitio si responde; si la red falla, la copia local; CODESTUDIO_LOCAL la fuerza; vuelve al sitio", async () => {
  const carpeta = copiaFalsa();
  let arriba = false;
  const pedir = async (url, op) => {   // red falsa: caída (TypeError como fetch) o el sitio respondiendo
    assert.equal(op.method, "HEAD"); assert.ok(op.signal);
    if (!arriba) throw new TypeError("fetch failed");
    return new Response(null, { status: 200 });
  };
  const sitio = "https://treino-entrevista.hmfapps.workers.dev/";
  try {
    const caido = await elegirTelas({ sitio, carpeta, pedir, registrar: callado });
    assert.equal(caido.modo, "local");
    assert.match(caido.origenLocal, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.equal(caido.url, caido.origenLocal + "/");
    assert.equal((await fetch(caido.url)).status, 200);
    await caido.cerrar();

    arriba = true;   // la próxima apertura: el sitio volvió
    const vuelta = await elegirTelas({ sitio, carpeta, pedir, registrar: callado });
    assert.deepEqual([vuelta.modo, vuelta.url, vuelta.origenLocal], ["sitio", sitio, null]);

    const forzado = await elegirTelas({ sitio, carpeta, pedir, forzarLocal: true, registrar: callado });
    assert.equal(forzado.modo, "local");
    await forzado.cerrar();

    arriba = false;   // sin copia: se abre el sitio como antes (sin_red.mjs sirve lo que tenga guardado)
    const sinCopia = await elegirTelas({ sitio, carpeta: null, pedir, registrar: callado });
    assert.equal(sinCopia.modo, "sitio");
  } finally { fs.rmSync(path.dirname(carpeta), { recursive: true, force: true }); }
});

test("elegirTelas con un sitio falso de verdad que no responde a tiempo", async () => {
  const carpeta = copiaFalsa();
  const mudo = await servidorFalso(() => {});
  try {
    const t = await elegirTelas({ sitio: mudo.url, carpeta, espera: 300, registrar: callado });
    assert.equal(t.modo, "local");
    await t.cerrar();
  } finally { await mudo.cerrar(); fs.rmSync(path.dirname(carpeta), { recursive: true, force: true }); }
});

test("crearDelSitio: el sitio y solo el servidor local que abrió el programa (puerta exacta)", () => {
  let local = null;
  const delSitio = crearDelSitio("https://treino-entrevista.hmfapps.workers.dev", () => local);
  assert.equal(delSitio("https://treino-entrevista.hmfapps.workers.dev/x"), true);
  assert.equal(delSitio("http://127.0.0.1:4321/"), false, "sin servidor local, nada de 127.0.0.1");
  local = "http://127.0.0.1:4321";
  assert.equal(delSitio("http://127.0.0.1:4321/index.html"), true);
  for (const otra of ["http://127.0.0.1:4322/", "http://localhost:4321/", "https://127.0.0.1:4321/", "http://127.0.0.1:8790/",
    "file:///tmp/index.html", "data:text/html,hola", "", undefined, "no es url"])
    assert.equal(delSitio(otra), false, String(otra));
});

test("carpetaTelas: web_local/ del programa y, en desarrollo, la web/ del repositorio", () => {
  const aqui = path.join(raiz, "escritorio");
  const existe = p => p === path.join(aqui, "web_local", "index.html");
  assert.equal(carpetaTelas(aqui, existe), path.join(aqui, "web_local"));
  assert.equal(carpetaTelas(aqui, p => p === path.join(raiz, "web", "index.html")), path.join(raiz, "web"));
  assert.equal(carpetaTelas(aqui, () => false), null);
});

test("empaquetado: la copia de web/ entra en el programa y queda fuera de git", () => {
  const pkg = JSON.parse(leer("escritorio/package.json"));
  assert.ok(pkg.build.files.includes("telas_locales.mjs"));
  assert.ok(pkg.build.files.includes("web_local/**"));
  assert.match(leer(".gitignore"), /^escritorio\/web_local\/$/m);
  const copiar = leer("escritorio/copiar_scripts.mjs");
  assert.match(copiar, /cpSync\(path\.join\(aqui, "\.\.", "web"\), telas/);
});

test("principal.mjs: elige las telas al abrir, IPC del aviso solo para delSitio, y el ayudante acepta solo esa origen", () => {
  const fuente = leer("escritorio/principal.mjs");
  assert.match(fuente, /const delSitio = crearDelSitio\(ORIGEN_SITIO, \(\) => telas\.origenLocal\)/);
  assert.match(fuente, /elegirTelas\(\{ sitio: SITIO, carpeta: carpetaTelas\(AQUI\), forzarLocal: process\.env\.CODESTUDIO_LOCAL === "1" \}\)/);
  assert.match(fuente, /ventana\.loadURL\(telas\.url\)/);
  assert.doesNotMatch(fuente, /loadURL\(SITIO\)|loadFile|file:\/\//);
  const ipc = fuente.slice(fuente.indexOf('ipcMain.handle("codestudio:modoTelas"'));
  assert.match(ipc.slice(0, 300), /if \(!delSitio\(evento\.senderFrame\?\.url\)\) return null;/);
  assert.match(leer("escritorio/precarga.cjs"), /invoke\("codestudio:modoTelas"\)/);
  assert.equal(AVISO_LOCAL, "Sem acesso ao site — usando as telas guardadas no PC");
  assert.match(fuente, /anotarTelasLocales\(ARCHIVO_TELAS, telas\.origenLocal\)/);
});

// origenTelasLocales del ayudante, sacada del archivo (importarlo abriría la puente en 8790)
function cargarOrigenTelas() {
  const fuente = leer("scripts/ayudante_openscreen.mjs");
  const inicio = fuente.indexOf("let telasCache"), fin = fuente.indexOf("const origenAceptado");
  assert.ok(inicio > 0 && fin > inicio, "falta origenTelasLocales en el ayudante");
  assert.match(fuente.slice(fin, fuente.indexOf("\n", fin)), /ORIGENES\.has\(o\) \|\| o === origenTelasLocales\(\)/);
  assert.match(fuente, /if \(origenAceptado\(origen\)\) h\["Access-Control-Allow-Origin"\] = origen;/);
  assert.match(fuente, /origenOk = !req\.headers\.origin \|\| origenAceptado\(req\.headers\.origin\)/);
  return runInNewContext(fuente.slice(inicio, fin) + "; origenTelasLocales", { fs, os, path, process, JSON, Number, String, PUERTO: 8790 });
}

test("la puente acepta la origen local anotada solo con la forma exacta y mientras el programa viva", () => {
  const origenTelasLocales = cargarOrigenTelas();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "telas-puente-")), archivo = path.join(dir, "telas_locales.json");
  try {
    assert.equal(origenTelasLocales(archivo), null, "sin archivo, nada");
    anotarTelasLocales(archivo, "http://127.0.0.1:4321");
    assert.equal(fs.statSync(archivo).mode & 0o777, 0o600);
    assert.equal(origenTelasLocales(archivo), "http://127.0.0.1:4321");
    for (const malo of ["http://localhost:4321", "http://127.0.0.1:4321/", "https://127.0.0.1:4321", "http://127.0.0.1.evil:4321",
      "http://127.0.0.1", "http://127.0.0.1:8790", "http://127.0.0.1:0", "http://127.0.0.1:70000"]) {
      fs.writeFileSync(archivo, JSON.stringify({ origen: malo, pid: process.pid, relleno: malo.length }));
      assert.equal(origenTelasLocales(archivo), null, malo);
    }
    // el programa que la anotó ya no existe: deja de valer aunque el archivo siga ahí
    const muerto = spawnSync(process.execPath, ["-e", "console.log(process.pid)"]);
    anotarTelasLocales(archivo, "http://127.0.0.1:4322", Number(String(muerto.stdout).trim()));
    assert.equal(origenTelasLocales(archivo), null);
    anotarTelasLocales(archivo, null);
    assert.equal(fs.existsSync(archivo), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
