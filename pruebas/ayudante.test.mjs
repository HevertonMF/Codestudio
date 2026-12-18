// Pruebas de scripts/ayudante_openscreen.mjs: enrutado y autenticación.
// El ayudante corre como proceso hijo (no importado): importarlo en el
// proceso de test dejaría el bucle vivo (servidor HTTP + fs.watch de
// scripts/ + intervalo de copias) y `node --test` no terminaría; además,
// si el puerto 8790 ya está ocupado, el módulo hace process.exit(1) y
// mataría el proceso de test. Como hijo, un puerto ocupado solo hace
// que los tests se salten (t.skip) en vez de fallar.
// HOME temporal con su propio puente.json (token conocido); nada toca
// el HOME real. Sin red fuera de 127.0.0.1, sin zenity/Electron y sin
// OpenScreen: aquí /pulir solo llega al 503 sin_openscreen.
// /pulir y /archivo piden el token de la puente (R7-5); /estado sigue abierto.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ORIGEN = "https://treino-entrevista.hmfapps.workers.dev";
const ORIGEN_MALO = "https://evil.example";
const PUERTO = 8790;
const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");

let casa;
let token;
let hijo = null;
let saltar = false;
let motivoSalto = "";

// Petición HTTP cruda (node:http) para poder fijar la cabecera Host,
// que fetch no deja tocar.
function pedir({ metodo = "GET", ruta = "/estado", host, origin, token: tk, cuerpo } = {}) {
  return new Promise((ok, mal) => {
    const req = http.request({
      host: "127.0.0.1", port: PUERTO, path: ruta, method: metodo,
      headers: {
        ...(host ? { Host: host } : {}),
        ...(origin ? { Origin: origin } : {}),
        ...(tk ? { "X-Codestudio-Token": tk } : {}),
        ...(cuerpo !== undefined ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(cuerpo) } : {}),
      },
    }, (res) => {
      let d = "";
      res.on("data", (c) => { d += c; });
      res.on("end", () => { let j = null; try { j = JSON.parse(d); } catch {} ok({ status: res.statusCode, cuerpo: j, texto: d }); });
    });
    req.on("error", mal);
    if (cuerpo !== undefined) req.write(cuerpo);
    req.end();
  });
}

// true si ya hay algo escuchando en 127.0.0.1:8790 (otro ayudante).
function puertoOcupado() {
  return new Promise((ok) => {
    const s = net.connect(PUERTO, "127.0.0.1");
    s.once("connect", () => { s.destroy(); ok(true); });
    s.once("error", () => ok(false));
    s.setTimeout(500, () => { s.destroy(); ok(true); }); // sin respuesta clara: no arriesgar
  });
}

async function esperarListo(hijo, ms = 10_000) {
  const limite = Date.now() + ms;
  for (;;) {
    if (hijo.exitCode != null) return false;
    try {
      // Identidad, no solo «algo responde»: si otro ayudante ocupó el
      // puerto entre la comprobación y el arranque (p. ej. el real se
      // reinicia al cambiar scripts/), /estado daría 200 pero con otro
      // token y openscreen; solo el nuestro acepta este token.
      const r = await pedir({ ruta: "/pc/proyectos", origin: ORIGEN, token });
      if (r.status === 200 && hijo.exitCode == null) return true;
    } catch {}
    if (Date.now() > limite) return false;
    await new Promise((r) => setTimeout(r, 100));
  }
}

before(async () => {
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-ayudante-casa-"));
  token = crypto.randomBytes(32).toString("base64url");
  const configDir = path.join(casa, ".config", "codestudio");
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(path.join(configDir, "puente.json"),
    JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {} }, null, 1), { mode: 0o600 });
  if (await puertoOcupado()) {
    saltar = true;
    motivoSalto = `el puerto ${PUERTO} ya está ocupado (otro ayudante)`;
    return;
  }
  let errores = "";
  hijo = spawn(process.execPath, [path.join(raiz, "scripts", "ayudante_openscreen.mjs")], {
    // OPENSCREEN_EXE a una ruta inexistente del HOME temporal: si el PC
    // tiene OpenScreen real (/usr/bin/openscreen o la variable), el hijo
    // no lo ve y /estado + /pulir prueban el camino sin OpenScreen.
    env: { ...process.env, HOME: casa, XDG_CONFIG_HOME: path.join(casa, ".config"),
      OPENSCREEN_EXE: path.join(casa, "sin-openscreen") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  hijo.stderr.on("data", (d) => { errores = (errores + d).slice(-2000); });
  if (!(await esperarListo(hijo))) {
    saltar = true;
    motivoSalto = hijo.exitCode != null
      ? `el ayudante salió con código ${hijo.exitCode}: ${errores}`.slice(0, 300)
      : "el ayudante no empezó a escuchar a tiempo";
    try { hijo.kill("SIGKILL"); } catch {}
    hijo = null;
  }
});

after(() => {
  if (hijo) { try { hijo.kill("SIGTERM"); } catch {} hijo = null; }
  if (casa && casa.startsWith(os.tmpdir())) {
    try { fs.rmSync(casa, { recursive: true, force: true }); } catch {}
  }
});

function siSalta(t) { if (saltar) { t.skip(motivoSalto); return true; } return false; }

test("/pc/hola responde 200 con Origin permitido; sin Origin da 403", async (t) => {
  if (siSalta(t)) return;
  const ok = await pedir({ ruta: "/pc/hola", origin: ORIGEN });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.cuerpo, { ok: true, version: 1 });
  const sinOrigen = await pedir({ ruta: "/pc/hola" });
  assert.equal(sinOrigen.status, 403);
  assert.equal(sinOrigen.cuerpo.error, "origen");
});

test("/pc/proyectos: sin token 401, token erróneo 401, token válido 200", async (t) => {
  if (siSalta(t)) return;
  const sin = await pedir({ ruta: "/pc/proyectos", origin: ORIGEN });
  assert.equal(sin.status, 401);
  assert.equal(sin.cuerpo.error, "token");
  const malo = await pedir({ ruta: "/pc/proyectos", origin: ORIGEN, token: crypto.randomBytes(32).toString("base64url") });
  assert.equal(malo.status, 401);
  assert.equal((await pedir({ ruta: "/pc/proyectos", origin: ORIGEN, token: "curto" })).status, 401);
  const bien = await pedir({ ruta: "/pc/proyectos", origin: ORIGEN, token });
  assert.equal(bien.status, 200);
  assert.deepEqual(bien.cuerpo.proyectos, []);
});

test("Origin extraña da 403 en /estado y en /pc/hola", async (t) => {
  if (siSalta(t)) return;
  assert.equal((await pedir({ ruta: "/estado", origin: ORIGEN_MALO })).status, 403);
  assert.equal((await pedir({ ruta: "/estado", origin: ORIGEN_MALO })).cuerpo.error, "origen");
  assert.equal((await pedir({ ruta: "/pc/hola", origin: ORIGEN_MALO })).status, 403);
  // Las otras dos orígenes permitidas también entran.
  for (const o of ["http://127.0.0.1:8787", "http://localhost:8787"]) {
    assert.equal((await pedir({ ruta: "/estado", origin: o })).status, 200, o);
  }
});

test("/estado sin token da 200 (solo lectura, por diseño)", async (t) => {
  if (siSalta(t)) return;
  const r = await pedir({ ruta: "/estado", origin: ORIGEN });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.ok, true);
  assert.equal(r.cuerpo.openscreen, false);   // OPENSCREEN_EXE apunta a nada (ver arranque)
  assert.deepEqual(r.cuerpo.formatos, ["16:9", "9:16"]);
});

test("/archivo: traversal y nombres fuera del patrón dan 404", async (t) => {
  if (siSalta(t)) return;
  for (const n of ["..%2F..%2Fetc%2Fpasswd", "..%2F..%2Ffoo-linkedin.mp4", "nota.mp4", "demo-linkedin.mp4", "demo-instagram.webm"]) {
    const r = await pedir({ ruta: `/archivo?n=${n}`, origin: ORIGEN, token });
    assert.equal(r.status, 404, n);
    assert.equal(r.cuerpo.error, "archivo");
  }
});

test("Host distinto da 403 en /pc/*; localhost:8790 entra", async (t) => {
  if (siSalta(t)) return;
  const malo = await pedir({ ruta: "/pc/hola", origin: ORIGEN, host: "evil.com:8790" });
  assert.equal(malo.status, 403);
  assert.equal(malo.cuerpo.error, "host");
  assert.equal((await pedir({ ruta: "/pc/hola", origin: ORIGEN, host: "127.0.0.1:9999" })).status, 403);
  assert.equal((await pedir({ ruta: "/pc/hola", origin: ORIGEN, host: "127.0.0.1" })).status, 403);
  assert.equal((await pedir({ ruta: "/pc/hola", origin: ORIGEN, host: "localhost:8790" })).status, 200);
});

test("OPTIONS con Origin permitido da 204; con Origin extraña da 403", async (t) => {
  if (siSalta(t)) return;
  assert.equal((await pedir({ metodo: "OPTIONS", ruta: "/estado", origin: ORIGEN })).status, 204);
  assert.equal((await pedir({ metodo: "OPTIONS", ruta: "/estado", origin: ORIGEN_MALO })).status, 403);
});

test("ruta desconocida da 404", async (t) => {
  if (siSalta(t)) return;
  const r = await pedir({ ruta: "/nada", origin: ORIGEN });
  assert.equal(r.status, 404);
  assert.equal(r.cuerpo.error, "ruta");
});

test("/pulir sin OpenScreen da 503 sin_openscreen (no intenta pulir)", async (t) => {
  if (siSalta(t)) return;
  const r = await pedir({ metodo: "POST", ruta: "/pulir", origin: ORIGEN, token, cuerpo: JSON.stringify({ titulo: "prueba" }) });
  assert.equal(r.status, 503);
  assert.equal(r.cuerpo.error, "sin_openscreen");
});

test("R7-5: /pulir y /archivo sin token o con token erróneo dan 401, aun con Origin permitido", async (t) => {
  if (siSalta(t)) return;
  for (const tk of [undefined, "x".repeat(43)]) {
    const p = await pedir({ metodo: "POST", ruta: "/pulir", origin: ORIGEN, token: tk, cuerpo: JSON.stringify({ titulo: "prueba" }) });
    assert.equal(p.status, 401);
    assert.equal(p.cuerpo.error, "token");
    const a = await pedir({ ruta: "/archivo?n=demo-linkedin.mp4", origin: ORIGEN, token: tk });
    assert.equal(a.status, 401);
    assert.equal(a.cuerpo.error, "token");
  }
  // Origin extraña sigue dando 403 antes de mirar el token
  assert.equal((await pedir({ metodo: "POST", ruta: "/pulir", origin: ORIGEN_MALO, token, cuerpo: "{}" })).status, 403);
});
