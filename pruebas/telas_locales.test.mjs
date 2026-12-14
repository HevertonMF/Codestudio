// Telas del programa (escritorio/telas_locales.mjs): el programa de Linux abre siempre la copia de web/ que va dentro de
// él, servida en 127.0.0.1 con las cabeceras de web/_headers, y reenvía /api/* al ayudante local (nunca al sitio).
// Ayudantes falsos en 127.0.0.1, sin red real.
import { test } from "node:test";
import { spawnSync } from "node:child_process";
import { runInNewContext } from "node:vm";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { PUERTO_TELAS, anotarTelasLocales, carpetaTelas, crearDelSitio, elegirTelas, leerCabecerasSitio, reescribirCookie, servirTelas }
  from "../escritorio/telas_locales.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = rel => fs.readFileSync(path.join(raiz, rel), "utf8");
const callado = () => {};

function servidorFalso(manejador) {
  const s = http.createServer(manejador);
  return new Promise(ok => s.listen(0, "127.0.0.1", () => ok({
    url: `http://127.0.0.1:${s.address().port}/`, origen: `http://127.0.0.1:${s.address().port}`,
    cerrar: () => new Promise(c => { s.closeAllConnections?.(); s.close(() => c()); }),
  })));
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
const borrar = carpeta => fs.rmSync(path.dirname(carpeta), { recursive: true, force: true });
// pedido crudo (para mandar rutas, Host y cabeceras que fetch no deja); respuesta con las cabeceras en bruto
function crudo(puerto, ruta, { host = `127.0.0.1:${puerto}`, metodo = "GET", cabeceras = {}, cuerpo = null } = {}) {
  return new Promise((ok, mal) => {
    const r = http.request({ host: "127.0.0.1", port: puerto, path: ruta, method: metodo, headers: { Host: host, ...cabeceras } }, res => {
      let texto = ""; res.setEncoding("utf8"); res.on("data", t => (texto += t));
      res.on("end", () => ok({ estado: res.statusCode, cab: res.headers, cuerpo: texto }));
    });
    r.on("error", mal); r.end(cuerpo ?? undefined);
  });
}
const leerCuerpo = req => new Promise(ok => { const t = []; req.on("data", d => t.push(d)); req.on("end", () => ok(Buffer.concat(t))); });

test("leerCabecerasSitio: las de «/*» de web/_headers (COOP/COEP)", () => {
  const cab = leerCabecerasSitio(leer("web/_headers"));
  assert.equal(cab["Cross-Origin-Opener-Policy"], "same-origin");
  assert.equal(cab["Cross-Origin-Embedder-Policy"], "credentialless");
  assert.deepEqual(leerCabecerasSitio("/otra\n  X-A: 1\n/*\n  X-B: 2\n"), { "X-B": "2" });
});

test("servirTelas: solo 127.0.0.1, cabeceras del sitio, sin salir de la carpeta; sin ayudante, /api/* falla claro", async () => {
  const carpeta = copiaFalsa();
  const s = await servirTelas(carpeta, { puerto: 0, registrar: callado });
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
      const api = await fetch(s.origen + "/api/progreso", { method: metodo, headers: { Origin: s.origen } });
      assert.equal(api.status, 503);
      assert.equal(api.headers.get("cache-control"), "no-store");
      const j = await api.json();
      assert.equal(j.error, "sin_servicio_local");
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
    // contra DNS rebinding: otro Host no recibe nada (tampoco /api)
    assert.equal((await crudo(s.puerto, "/", { host: "malo.example:" + s.puerto })).estado, 403);
    assert.equal((await crudo(s.puerto, "/api/yo", { host: "localhost:" + s.puerto })).estado, 403);
    assert.equal((await crudo(s.puerto, "/", { metodo: "PUT" })).estado, 405);
    const cabeza = await crudo(s.puerto, "/", { metodo: "HEAD" });
    assert.equal(cabeza.estado, 200); assert.equal(cabeza.cuerpo, "");
  } finally { await s.cerrar(); borrar(carpeta); }
});

test("servirTelas: puerta fija; si está ocupada, la siguiente libre (y queda en el registro)", async () => {
  assert.equal(PUERTO_TELAS, 8793);
  const carpeta = copiaFalsa();
  // una puerta ocupada por otro programa
  const ocupante = net.createServer();
  await new Promise(ok => ocupante.listen(0, "127.0.0.1", ok));
  const ocupada = ocupante.address().port;
  const avisos = [];
  let s = null, otra = null;
  try {
    s = await servirTelas(carpeta, { puerto: ocupada, registrar: m => avisos.push(m) });
    assert.ok(s.puerto > ocupada && s.puerto <= ocupada + 20, `puerta ${s.puerto}`);
    assert.equal(s.origen, `http://127.0.0.1:${s.puerto}`);
    assert.ok(avisos.some(m => m.includes(String(ocupada)) && m.includes(String(s.puerto))), avisos.join("|"));
    assert.equal((await fetch(s.origen + "/")).status, 200);
    // libre: exactamente la pedida
    const libre = s.puerto; await s.cerrar(); s = null;
    otra = await servirTelas(carpeta, { puerto: libre, registrar: callado });
    assert.equal(otra.puerto, libre);
    // sin ninguna libre en el rango: error (el programa abre entonces el sitio)
    await assert.rejects(servirTelas(carpeta, { puerto: libre, intentos: 1, registrar: callado }), /EADDRINUSE/);
  } finally { await s?.cerrar(); await otra?.cerrar(); ocupante.close(); borrar(carpeta); }
});

test("reescribirCookie: sin Domain ni Secure, SameSite=None → Lax, lo demás igual", () => {
  assert.equal(reescribirCookie("sesion=abc; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000"),
    "sesion=abc; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000");
  assert.equal(reescribirCookie("admin=x=y; Domain=treino-entrevista.hmfapps.workers.dev; Path=/; secure; HttpOnly; SameSite=Strict"),
    "admin=x=y; Path=/; HttpOnly; SameSite=Strict");
  assert.equal(reescribirCookie("a=1; SameSite=None; Secure; Partitioned; Expires=Thu, 01 Jan 1970 00:00:00 GMT"),
    "a=1; SameSite=Lax; Expires=Thu, 01 Jan 1970 00:00:00 GMT");
});

test("proxy /api/*: método, ruta, cuerpo y cookies al ayudante; Origin de las telas y su clave; Set-Cookie para 127.0.0.1", async () => {
  const carpeta = copiaFalsa();
  const vistos = [];
  const ayudante = await servidorFalso(async (req, res) => {
    const cuerpo = await leerCuerpo(req);
    vistos.push({ metodo: req.method, url: req.url, cab: req.headers, cuerpo: cuerpo.toString("utf8"), largo: cuerpo.length });
    if (req.url === "/api/entrar") {
      res.writeHead(200, { "Content-Type": "application/json", "Set-Cookie": [
        "sesion=tok123; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000",
        `admin=z; Domain=127.0.0.1; Path=/; HttpOnly; Secure; SameSite=Strict`] });
      return res.end(JSON.stringify({ ok: true }));
    }
    if (req.url === "/api/comprimido") {
      res.writeHead(200, { "Content-Type": "application/json", "Content-Encoding": "gzip" });
      return res.end(zlib.gzipSync(JSON.stringify({ texto: "ñandú ".repeat(200) })));
    }
    if (req.url === "/api/redirigir") { res.writeHead(302, { Location: ayudante.origen + "/?vuelta=1" }); return res.end(); }
    if (req.url === "/api/fuera") { res.writeHead(302, { Location: "https://otro.example/x" }); return res.end(); }
    if (req.url.startsWith("/api/limite")) { res.writeHead(429, { "Content-Type": "application/json", "Retry-After": "7" }); return res.end('{"error":"limite"}'); }
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, eco: req.url }));
  });
  const s = await servirTelas(carpeta, { puerto: 0, api: ayudante.url, clave: "c".repeat(43), registrar: callado });
  const local = s.origen;
  try {
    assert.equal(s.clave, "c".repeat(43));
    // POST con cuerpo y cookie, como lo manda la página
    const r = await crudo(s.puerto, "/api/progreso?x=1&y=%C3%B1", { metodo: "POST", cuerpo: '{"nivel":3,"nombre":"João"}',
      cabeceras: { Origin: local, Referer: local + "/?z=9", Cookie: "sesion=tok123; otra=1", "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin", "Accept-Encoding": "gzip, br", "X-Codestudio-Telas": "falsa" } });
    assert.equal(r.estado, 200);
    assert.equal(JSON.parse(r.cuerpo).eco, "/api/progreso?x=1&y=%C3%B1");
    const v = vistos.at(-1);
    assert.equal(v.metodo, "POST");
    assert.equal(v.cuerpo, '{"nivel":3,"nombre":"João"}');
    assert.equal(v.cab.origin, local, "Origin = la de las telas");
    assert.equal(v.cab["x-codestudio-telas"], "c".repeat(43), "la clave de este servidor, no la que mande la página");
    assert.equal(v.cab.referer, undefined);
    assert.equal(v.cab.cookie, "sesion=tok123; otra=1");
    assert.equal(v.cab.host, new URL(ayudante.url).host);
    assert.equal(v.cab["content-type"], "application/json");
    assert.equal(v.cab["sec-fetch-site"], undefined);

    for (const metodo of ["PUT", "DELETE", "PATCH"]) {
      const m = await crudo(s.puerto, "/api/ejercicios/4", { metodo, cuerpo: metodo === "DELETE" ? null : "{}", cabeceras: { Origin: local } });
      assert.equal(m.estado, 200, metodo);
      assert.equal(vistos.at(-1).metodo, metodo);
      assert.equal(vistos.at(-1).cab.origin, local);
    }
    await crudo(s.puerto, "/api/yo");
    assert.equal(vistos.at(-1).cab.origin, local, "GET de la página sin Origin: va con la de las telas (el ayudante la exige)");

    // CSRF: lo que no es GET sin Origin, otra Origin o Sec-Fetch-Site de otro sitio no pasa
    const cuantos = vistos.length;
    assert.equal((await crudo(s.puerto, "/api/progreso", { metodo: "POST", cuerpo: "{}" })).estado, 403);
    assert.equal((await crudo(s.puerto, "/api/progreso", { metodo: "POST", cuerpo: "{}", cabeceras: { Origin: "https://malo.example" } })).estado, 403);
    assert.equal((await crudo(s.puerto, "/api/yo", { cabeceras: { Origin: "http://127.0.0.1:1" } })).estado, 403);
    assert.equal((await crudo(s.puerto, "/api/yo", { cabeceras: { "Sec-Fetch-Site": "cross-site" } })).estado, 403);
    assert.equal((await crudo(s.puerto, "/api/yo", { cabeceras: { "Sec-Fetch-Site": "same-site" } })).estado, 403);
    assert.equal(vistos.length, cuantos);

    // Set-Cookie → sin Domain ni Secure
    const entrar = await crudo(s.puerto, "/api/entrar", { metodo: "POST", cuerpo: "{}", cabeceras: { Origin: local } });
    assert.deepEqual(entrar.cab["set-cookie"], [
      "sesion=tok123; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000",
      "admin=z; Path=/; HttpOnly; SameSite=Strict"]);

    // con fetch (como la página): la cookie vuelve en el próximo pedido
    const conFetch = await fetch(local + "/api/entrar", { method: "POST", body: "{}", headers: { Origin: local } });
    const cookie = conFetch.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
    await fetch(local + "/api/progreso", { headers: { Cookie: cookie } });
    assert.equal(vistos.at(-1).cab.cookie, "sesion=tok123; admin=z");

    const comp = await crudo(s.puerto, "/api/comprimido");
    assert.equal(comp.cab["content-encoding"], undefined);
    assert.equal(JSON.parse(comp.cuerpo).texto, "ñandú ".repeat(200));

    const lim = await crudo(s.puerto, "/api/limite");
    assert.equal(lim.estado, 429); assert.equal(lim.cab["retry-after"], "7"); assert.equal(JSON.parse(lim.cuerpo).error, "limite");

    // redirecciones: al propio ayudante → a las telas locales; a otro lugar, tal cual
    const red = await crudo(s.puerto, "/api/redirigir");
    assert.equal(red.estado, 302); assert.equal(red.cab.location, local + "/?vuelta=1");
    assert.equal((await crudo(s.puerto, "/api/fuera")).cab.location, "https://otro.example/x");

    // cuerpo grande (en stream)
    const grande = "a".repeat(3_000_000);
    assert.equal((await fetch(local + "/api/medios", { method: "POST", body: grande, headers: { Origin: local } })).status, 200);
    assert.equal(vistos.at(-1).largo, grande.length);
  } finally { await s.cerrar(); await ayudante.cerrar(); borrar(carpeta); }
});

test("proxy /api/*: sin ayudante o sin respuesta → error claro (502/504 sin_servicio_local), y la tela sigue funcionando", async () => {
  const carpeta = copiaFalsa();
  const mudo = await servidorFalso(() => {});   // acepta y nunca responde
  const caido = await servirTelas(carpeta, { puerto: 0, api: await puertaCerrada(), registrar: callado });
  const lento = await servirTelas(carpeta, { puerto: 0, api: mudo.url, esperaApi: 300, registrar: callado });
  try {
    const r = await fetch(caido.origen + "/api/progreso", { method: "POST", body: "{}", headers: { Origin: caido.origen } });
    assert.equal(r.status, 502);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const j = await r.json();
    assert.equal(j.error, "sin_servicio_local"); assert.match(j.mensaje, /serviço local/);
    const inicio = Date.now();
    const r2 = await fetch(lento.origen + "/api/yo");
    assert.equal(r2.status, 504);
    assert.equal((await r2.json()).error, "sin_servicio_local");
    assert.ok(Date.now() - inicio < 3000, "el plazo se respeta");
    assert.equal((await fetch(caido.origen + "/")).status, 200);
    assert.equal((await fetch(lento.origen + "/datos.js")).status, 200);
  } finally { await caido.cerrar(); await lento.cerrar(); await mudo.cerrar(); borrar(carpeta); }
});

test("elegirTelas: siempre las telas del programa; CODESTUDIO_URL carga esa dirección; sin copia, el sitio", async () => {
  const carpeta = copiaFalsa();
  const sitio = "https://treino-entrevista.hmfapps.workers.dev";
  try {
    const t = await elegirTelas({ sitio, carpeta, puerto: 0, registrar: callado });
    assert.equal(t.modo, "local");
    assert.match(t.clave, /^[A-Za-z0-9_-]{43}$/);
    assert.match(t.origenLocal, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.equal(t.url, t.origenLocal + "/");
    assert.equal((await fetch(t.url)).status, 200);
    await t.cerrar();

    const prueba = await elegirTelas({ sitio: "http://127.0.0.1:8787/", carpeta, urlPrueba: "http://127.0.0.1:8787/", registrar: callado });
    assert.deepEqual([prueba.modo, prueba.url, prueba.origenLocal], ["sitio", "http://127.0.0.1:8787/", null]);

    const sinCopia = await elegirTelas({ sitio, carpeta: null, registrar: callado });
    assert.deepEqual([sinCopia.modo, sinCopia.url], ["sitio", sitio]);
  } finally { borrar(carpeta); }
});

test("crearDelSitio: en modo local solo el servidor del programa (puerta exacta); si no, solo el sitio", () => {
  let local = null;
  const delSitio = crearDelSitio("https://treino-entrevista.hmfapps.workers.dev", () => local);
  assert.equal(delSitio("https://treino-entrevista.hmfapps.workers.dev/x"), true);
  assert.equal(delSitio("http://127.0.0.1:8793/"), false, "sin servidor local, nada de 127.0.0.1");
  local = "http://127.0.0.1:8793";
  assert.equal(delSitio("http://127.0.0.1:8793/index.html"), true);
  for (const otra of ["https://treino-entrevista.hmfapps.workers.dev/", "http://127.0.0.1:8794/", "http://localhost:8793/",
    "https://127.0.0.1:8793/", "http://127.0.0.1:8790/", "file:///tmp/index.html", "data:text/html,hola", "", undefined, "no es url"])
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

test("principal.mjs: abre las telas del programa, delSitio solo esa origen, /api al ayudante local, puente avisada con la clave", () => {
  const fuente = leer("escritorio/principal.mjs");
  assert.match(fuente, /const delSitio = crearDelSitio\(ORIGEN_SITIO, \(\) => telas\.origenLocal\)/);
  assert.match(fuente, /elegirTelas\(\{ sitio: SITIO, carpeta: carpetaTelas\(AQUI\), urlPrueba: SITIO !== SITIO_PREDETERMINADO \? SITIO : null,/);
  assert.match(fuente, /api: AYUDANTE \}\)/);
  assert.doesNotMatch(fuente.slice(fuente.indexOf("telas = await elegirTelas")), /^\s*antes:/m);
  assert.match(fuente, /sitio\.webContents\.loadURL\(telas\.url\)/);
  assert.match(fuente, /barra\.webContents\.loadFile\(path\.join\(AQUI, "barra\.html"\)\)/);
  assert.doesNotMatch(fuente, /loadURL\(SITIO\)|sitio\.webContents\.loadFile|file:\/\//);
  assert.match(fuente, /anotarTelasLocales\(ARCHIVO_TELAS, telas\.origenLocal, process\.pid, telas\.clave\)/);
  assert.match(fuente, /will-quit[^\n]*anotarTelasLocales\(ARCHIVO_TELAS, null\)/);
  // las telas se eligen antes de crear la ventana
  assert.ok(fuente.indexOf("telas = await elegirTelas") < fuente.lastIndexOf("crearVentana();"));
});

// origenTelasLocales del ayudante, sacada del archivo (importarlo abriría la puente en 8790)
function cargarOrigenTelas() {
  const fuente = leer("scripts/ayudante_openscreen.mjs");
  const inicio = fuente.indexOf("let telasCache"), fin = fuente.indexOf("const origenAceptado");
  assert.ok(inicio > 0 && fin > inicio, "falta origenTelasLocales en el ayudante");
  assert.match(fuente.slice(fin, fuente.indexOf("\n", fin)), /ORIGENES\.has\(o\) \|\| o === origenTelasLocales\(\)/);
  assert.match(fuente, /if \(origenAceptado\(origen\)\) h\["Access-Control-Allow-Origin"\] = origen;/);
  assert.match(fuente, /origenOk = !req\.headers\.origin \|\| origenAceptado\(req\.headers\.origin\)/);
  return runInNewContext(fuente.slice(inicio, fin) + "; [origenTelasLocales, claveTelasLocales]", { fs, os, path, process, JSON, Number, String, PUERTO: 8790 });
}

test("la puente acepta la origen local anotada solo con la forma exacta y mientras el programa viva", () => {
  const [origenTelasLocales, claveTelasLocales] = cargarOrigenTelas();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "telas-puente-")), archivo = path.join(dir, "telas_locales.json");
  try {
    assert.equal(origenTelasLocales(archivo), null, "sin archivo, nada");
    anotarTelasLocales(archivo, "http://127.0.0.1:8793");
    assert.equal(fs.statSync(archivo).mode & 0o777, 0o600);
    assert.equal(origenTelasLocales(archivo), "http://127.0.0.1:8793");
    for (const malo of ["http://localhost:8793", "http://127.0.0.1:8793/", "https://127.0.0.1:8793", "http://127.0.0.1.evil:8793",
      "http://127.0.0.1", "http://127.0.0.1:8790", "http://127.0.0.1:0", "http://127.0.0.1:70000"]) {
      fs.writeFileSync(archivo, JSON.stringify({ origen: malo, pid: process.pid, relleno: malo.length }));
      assert.equal(origenTelasLocales(archivo), null, malo);
    }
    assert.equal(claveTelasLocales(archivo), null, "sin clave anotada, ninguna");
    const clave = "k".repeat(43);
    anotarTelasLocales(archivo, "http://127.0.0.1:8795", process.pid, clave);
    assert.equal(origenTelasLocales(archivo), "http://127.0.0.1:8795");
    assert.equal(claveTelasLocales(archivo), clave);
    fs.writeFileSync(archivo, JSON.stringify({ origen: "http://127.0.0.1:8795", pid: process.pid, clave: "corta" }));
    assert.equal(claveTelasLocales(archivo), null, "clave con otra forma: ninguna");
    // el programa que la anotó ya no existe: deja de valer aunque el archivo siga ahí
    const muerto = spawnSync(process.execPath, ["-e", "console.log(process.pid)"]);
    anotarTelasLocales(archivo, "http://127.0.0.1:8794", Number(String(muerto.stdout).trim()), clave);
    assert.equal(origenTelasLocales(archivo), null);
    assert.equal(claveTelasLocales(archivo), null, "programa muerto: la clave tampoco vale");
    anotarTelasLocales(archivo, null);
    assert.equal(fs.existsSync(archivo), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
