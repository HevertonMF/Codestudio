// Pruebas de scripts/claude_local.mjs: el Claude del PC sin
// herramientas, con procesos calientes. Sin el CLI claude en esta
// máquina: se prueba el camino sin claude (503) y, con un «claude»
// falso (un guion ejecutable en una carpeta temporal), el formato
// del pedido, los límites y el entorno limpio. Nunca se toca el
// HOME real: HOME falso temporal.
//
// El claude falso vive en UNA carpeta compartida por todo el
// archivo (no una por prueba): los procesos calientes se arrancan
// desde ahí y una prueba no puede borrar el guion mientras otro
// proceso caliente todavía lo está cargando.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { after } from "node:test";
import { dirTemporal } from "./ayuda.mjs";

// HOME falso antes de importar: CASA y PATH_COMPLETO se calculan
// en la importación desde os.homedir().
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-casa-claude-"));
const casaReal = process.env.HOME;
process.env.HOME = casa;
delete process.env.CODESTUDIO_CLAUDE;
const { MODELO_RAPIDO, MODELO_NORMAL, rutaClaude, claudeDisponible, precalentar, pedirClaude } = await import("../scripts/claude_local.mjs");

// Archivo de control del claude falso: se lee en cada mensaje, así
// el modo vale igual para el proceso recién arrancado que para el
// proceso caliente que dejó un pedido anterior.
const CONTROL = path.join(casa, "claude-control.json");   // en el HOME falso: el entorno del agente es mínimo (SEC-02)
fs.writeFileSync(CONTROL, JSON.stringify({ modo: "respuesta" }));
function ponerControl(control) {
  fs.writeFileSync(CONTROL, JSON.stringify({ modo: "respuesta", ...control }));
}

// Claude falso: lee líneas JSON de stdin y responde como stream-json.
// Modos (en el archivo de control): eco (devuelve el contenido
// recibido), respuesta (devuelve control.respuesta), error (result
// con is_error), bloquear (nunca responde; sale al cerrarse stdin).
// Sin entrada en 30 s sale solo (proceso caliente sin uso): bastante
// para que ningún proceso caliente muera en mitad del archivo.
const GUION_CLAUDE = `#!/usr/bin/env node
const fs = require("node:fs");
const CONTROL = require("node:path").join(process.env.HOME, "claude-control.json");
function control() { try { return JSON.parse(fs.readFileSync(CONTROL, "utf8")); } catch { return {}; } }
let buf = "", respondido = false;
const sinUso = setTimeout(() => process.exit(0), 30000);
process.stdin.setEncoding("utf8");
process.stdin.on("data", d => {
  buf += d; let i;
  while ((i = buf.indexOf("\\n")) >= 0) {
    const linea = buf.slice(0, i); buf = buf.slice(i + 1);
    clearTimeout(sinUso);
    let m; try { m = JSON.parse(linea); } catch { continue; }
    if (m.type !== "user") continue;
    const c = control();
    const contenido = m.message?.content ?? "";
    if (c.captura) {
      fs.writeFileSync(c.captura, JSON.stringify({
        argv: process.argv.slice(2), cwd: process.cwd(),
        secretos: Object.keys(process.env).filter(k => k.startsWith("ELECTRON_") || k === "NODE_OPTIONS"),
      }));
    }
    const modo = c.modo || "respuesta";
    if (modo === "bloquear") continue;
    if (modo === "error") {
      process.stdout.write(JSON.stringify({ type: "result", subtype: "error", is_error: true, result: "falhou feio" }) + "\\n");
    } else if (modo === "eco") {
      process.stdout.write(JSON.stringify({ type: "result", subtype: "success", result: contenido }) + "\\n");
    } else {
      process.stdout.write(JSON.stringify({ type: "result", subtype: "success", result: c.respuesta || "hola" }) + "\\n");
    }
    respondido = true;
    setTimeout(() => process.exit(0), 50);
  }
});
process.stdin.on("end", () => { if (!respondido) process.exit(0); });
`;

// Carpeta compartida del claude falso para todo el archivo.
const dirFalso = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-claude-falso-"));
const rutaFalsa = path.join(dirFalso, "claude");
fs.writeFileSync(rutaFalsa, GUION_CLAUDE, { mode: 0o755 });
function usarClaudeFalso() { process.env.CODESTUDIO_CLAUDE = rutaFalsa; }
function matarFalsos() {
  try { execFileSync("pkill", ["-f", dirFalso], { stdio: "ignore" }); } catch {}
}
after(() => {
  matarFalsos();
  process.env.HOME = casaReal;
  delete process.env.CODESTUDIO_CLAUDE;
  for (const d of [casa, dirFalso]) {
    if (d.startsWith(os.tmpdir())) { try { fs.rmSync(d, { recursive: true, force: true }); } catch {} }
  }
  try { fs.rmSync(CONTROL, { force: true }); } catch {}
});

// el producto también mira /usr/local/bin y /usr/bin fijos: si ahí hay un
// claude real, el camino «sin claude» no se puede probar en esta máquina
const claudeRealFijo = ["/usr/local/bin/claude", "/usr/bin/claude"].some(r => {
  try { fs.accessSync(r, fs.constants.X_OK); return true; } catch { return false; }
});
test("sin claude: no disponible, pedirClaude da 503 sin_claude y precalentar no hace nada", { skip: claudeRealFijo && "claude real en /usr/local/bin o /usr/bin: el camino sin claude no se puede probar aquí" }, async () => {
  assert.equal(claudeDisponible(), false);
  assert.equal(rutaClaude(), null);
  assert.doesNotThrow(() => precalentar());
  await assert.rejects(pedirClaude({ mensajes: [{ role: "user", content: "hola" }] }),
    e => e.status === 503 && e.message === "sin_claude");
});

test("rutaClaude ignora una ruta que no es ejecutable", { skip: claudeRealFijo && "claude real en /usr/local/bin o /usr/bin taparía la ruta no ejecutable" }, (t) => {
  const dir = dirTemporal(t, "codestudio-claude-noexec-");
  const ruta = path.join(dir, "claude");
  fs.writeFileSync(ruta, "nada", { mode: 0o644 });
  process.env.CODESTUDIO_CLAUDE = ruta;
  t.after(() => { delete process.env.CODESTUDIO_CLAUDE; });
  assert.equal(rutaClaude(), null);
  assert.equal(claudeDisponible(), false);
});

test("con claude falso en modo eco: el pedido lleva instrucciones y conversación, sin herramientas", async (t) => {
  usarClaudeFalso();
  const captura = path.join(os.tmpdir(), `codestudio-captura-${process.pid}.json`);
  ponerControl({ modo: "eco", captura });
  process.env.ELECTRON_PRUEBA = "1";
  process.env.NODE_OPTIONS = "--trace-warnings";
  t.after(() => {
    delete process.env.ELECTRON_PRUEBA; delete process.env.NODE_OPTIONS;
    try { fs.rmSync(captura, { force: true }); } catch {}
  });
  const r = await pedirClaude({ mensajes: [{ role: "user", content: "dime hola" }] });
  assert.match(r, /<instrucciones>/);
  assert.match(r, /<conversacion>/);
  assert.match(r, /dime hola/);
  const c = JSON.parse(fs.readFileSync(captura, "utf8"));
  assert.equal(c.cwd, path.join(os.tmpdir(), "codestudio-claude"));   // carpeta vacía, fuera del proyecto
  assert.deepEqual(c.secretos, []);   // sin ELECTRON_* ni NODE_OPTIONS en el entorno del hijo
  const i = c.argv.indexOf("--tools");
  assert.ok(i >= 0 && c.argv[i + 1] === "");
  for (const f of ["--no-session-persistence", "--setting-sources", "--strict-mcp-config", "--input-format", "--output-format"]) {
    assert.ok(c.argv.includes(f), `falta ${f}`);
  }
  assert.deepEqual(c.argv.slice(c.argv.indexOf("--model"), c.argv.indexOf("--model") + 2), ["--model", MODELO_NORMAL]);
});

test("con claude falso: las instrucciones del sistema van aparte y la charla se formatea", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "eco" });
  const r = await pedirClaude({ mensajes: [
    { role: "system", content: "Responde en español." },
    { role: "user", content: "primera" },
    { role: "assistant", content: "respuesta anterior" },
    { role: "user", content: "segunda" },
  ] });
  assert.match(r, /<instrucciones>\nResponde en español\./);
  assert.match(r, /### USUÁRIO:\nprimera/);
  assert.match(r, /### ASSISTENTE \(você, antes\):\nrespuesta anterior/);
  assert.match(r, /\(Responda como ASSISTENTE à última mensagem do USUÁRIO\.\)/);
});

test("con claude falso: json=true pide solo JSON y quita las cercas de la respuesta", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "eco" });
  const eco = await pedirClaude({ mensajes: [{ role: "user", content: "dame json" }], json: true });
  assert.match(eco, /Responda SOMENTE com um objeto JSON válido, sem markdown e sem cercas de código/);
  ponerControl({ modo: "respuesta", respuesta: "```json\n{\"a\":1}\n```" });
  const r = await pedirClaude({ mensajes: [{ role: "user", content: "dame json" }], json: true, modelo: MODELO_RAPIDO });
  assert.equal(r, "{\"a\":1}");
});

test("con claude falso: los mensajes sin contenido de texto se descartan", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "eco" });
  const r = await pedirClaude({ mensajes: [{ role: "user" }, { role: "user", content: 5 }, { role: "user", content: "vale" }] });
  assert.match(r, /vale/);
  assert.doesNotMatch(r, /undefined/);
});

test("con claude falso: un result con error da 502 con el detalle", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "error" });
  await assert.rejects(pedirClaude({ mensajes: [{ role: "user", content: "hola" }] }),
    e => e.status === 502 && /falhou feio/.test(e.detalle || ""));
});

test("con claude falso: señal ya cancelada da 499 sin arrancar nada", async () => {
  usarClaudeFalso();
  const senal = new AbortController();
  senal.abort();
  await assert.rejects(pedirClaude({ mensajes: [{ role: "user", content: "hola" }], senal: senal.signal }),
    e => e.status === 499 && e.message === "cancelado");
});

test("con claude falso que bloquea: como mucho 3 a la vez (429) y cancelar da 499", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "bloquear" });
  const senales = [new AbortController(), new AbortController(), new AbortController()];
  const enVuelo = senales.map(s => pedirClaude({ mensajes: [{ role: "user", content: "hola" }], senal: s.signal }));
  enVuelo.forEach(p => p.catch(() => {}));
  await new Promise(r => setTimeout(r, 600));   // los tres ya ocupan su sitio
  await assert.rejects(pedirClaude({ mensajes: [{ role: "user", content: "hola" }] }),
    e => e.status === 429 && e.message === "ocupado");
  senales.forEach(s => s.abort());
  const rs = await Promise.allSettled(enVuelo);
  for (const r of rs) {
    assert.equal(r.status, "rejected");
    assert.equal(r.reason.status, 499);
  }
});

// Si el proceso caliente murió (aquí lo matamos a propósito), el
// siguiente pedido debería arrancar uno nuevo en vez de fallar con
// 502: pedirClaude descarta el proceso muerto y repite con uno nuevo.
test("si el proceso caliente murió, el siguiente pedido arranca uno nuevo", async () => {
  usarClaudeFalso();
  ponerControl({ modo: "respuesta", respuesta: "hola" });
  assert.equal(await pedirClaude({ mensajes: [{ role: "user", content: "hola" }] }), "hola");
  await new Promise(r => setTimeout(r, 700));   // el próximo pedido ya tiene un proceso caliente
  matarFalsos();   // mata el proceso caliente (y cualquier otro falso)
  // Sin ceder el turno: el 'exit' aún no se procesó y vivo sigue en true.
  assert.equal(await pedirClaude({ mensajes: [{ role: "user", content: "otra vez" }] }), "hola");
});
