// Pruebas de scripts/requisitos_pc.mjs (panel de requisitos del PC).
// El HOME falso y el PATH falso se ponen ANTES de importar el módulo,
// porque la carpeta de herramientas y el PATH se calculan en la
// importación. Las herramientas falsas se crean dentro del archivo:
// aparecen (o desaparecen) en mitad de la suite, y la sonda las ve
// en la siguiente llamada, sin reimportar nada.
// La sonda nunca instala nada: solo ejecuta «--version» y mira si
// existen archivos. Sin red (salvo 127.0.0.1:11434 para Ollama),
// sin tocar el HOME real, sin zenity.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const CASA = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-casa-req-"));
const BIN = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-bin-req-"));
process.env.HOME = CASA;
process.env.XDG_CONFIG_HOME = path.join(CASA, ".config");
process.env.PATH = BIN + ":" + process.env.PATH;
after(() => {
  try { fs.rmSync(CASA, { recursive: true, force: true }); } catch {}
  try { fs.rmSync(BIN, { recursive: true, force: true }); } catch {}
});
const { requisitosPc } = await import("../scripts/requisitos_pc.mjs");

// Herramientas reales en las carpetas del sistema: la sonda las ve
// antes que las falsas de BIN (PATH_COMPLETO pone /usr/local/bin,
// /usr/bin y /bin primero), así que esos casos no se pueden probar
// en esta máquina: se saltan con motivo en lugar de fallar.
// también las carpetas del PATH real (p. ej. ~/.local/bin), menos la de las herramientas falsas
const SISTEMA = [...new Set(["/usr/local/bin", "/usr/bin", "/bin", ...String(process.env.PATH).split(":")])].filter(d => d && d !== (typeof BIN === "string" ? BIN : ""));
const hayReal = nombre => SISTEMA.some(d => {
  try { fs.accessSync(path.join(d, nombre), fs.constants.X_OK); return true; } catch { return false; }
});
async function ollamaSirviendo() {
  try {
    const r = await fetch("http://127.0.0.1:11434/api/version", { signal: AbortSignal.timeout(2000) });
    return r.ok;
  } catch { return false; }
}

const LSP = path.join(CASA, ".local", "share", "codestudio-lsp");
const IDS_ESPERADOS = ["python3", "python3-venv", "pip", "mysql", "sqlite3", "ffmpeg", "java", "javac", "node", "npm",
  "wrangler", "prettier", "git", "ollama", "adb", "debugpy", "pytest", "junit", "black", "google-java-format",
  "cobertura-python", "jacoco", "jdtls"];

function herramientaFalsa(nombre, salida, { codigo = 0, espera = 0 } = {}) {
  const cuerpo = espera > 0
    ? `#!/bin/sh\nsleep ${espera}\necho ${JSON.stringify(salida)}\n`
    : `#!/bin/sh\necho ${JSON.stringify(salida)}\n`;
  fs.writeFileSync(path.join(BIN, nombre), cuerpo, { mode: 0o755 });
}
const porId = items => Object.fromEntries(items.map(i => [i.id, i]));
function arbol(dir) {
  const salidas = [];
  const ir = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) ir(p); else salidas.push(p); } };
  if (fs.existsSync(dir)) ir(dir);
  // los logs del wrangler real (si está instalado, «wrangler --version» escribe en ~/.config/.wrangler/logs) no son de la sonda
  return salidas.filter(p => !p.includes(`${path.sep}.wrangler${path.sep}logs${path.sep}`)).sort();
}

test("requisitosPc: devuelve los 22 items con id, nombre, ok e instalar", async () => {
  const { items } = await requisitosPc();
  assert.deepEqual(items.map(i => i.id), IDS_ESPERADOS);
  for (const i of items) {
    assert.equal(typeof i.nombre, "string");
    assert.ok(i.nombre.length > 0, i.id);
    assert.equal(typeof i.ok, "boolean", i.id);
    assert.equal(typeof i.instalar, "string", i.id);
    assert.ok(i.instalar.length > 0, i.id);
    if (i.ok) assert.equal(i.detalle, undefined, i.id + " no necesita detalle si está bien");
    else assert.equal(typeof i.detalle, "string", i.id + " debe decir por qué falta");
  }
});

test("requisitosPc: las herramientas reales de esta máquina están bien", async () => {
  const items = porId((await requisitosPc()).items);
  assert.equal(items.node.ok, true);
  assert.match(items.node.version, /^\d+\.\d+\.\d+/);
  assert.equal(items.python3.ok, true);
  assert.match(items.python3.version, /^\d+\.\d+/);
  assert.equal(items.git.ok, true);
  assert.equal(items.sqlite3.ok, true);
  assert.equal(items.ffmpeg.ok, true);
  assert.match(items.ffmpeg.version, /^\d+\.\d+\.\d+/);
  assert.equal(items.pip.ok, true);
});

test("requisitosPc: lo que no está instalado dice «não encontrado»", async (t) => {
  const items = porId((await requisitosPc()).items);
  // Solo se comprueban las que de verdad faltan en este PC: una real
  // en /usr/bin se detecta antes que la ausencia que prueba el test.
  const ausentes = ["java", "javac", "mysql", "wrangler", "prettier", "adb"].filter(id => !hayReal(id));
  for (const id of ausentes) {
    assert.equal(items[id].ok, false, id);
    assert.equal(items[id].detalle, "não encontrado", id);
  }
  const ollamaAusente = !hayReal("ollama") && !(await ollamaSirviendo());
  if (ollamaAusente) {
    assert.equal(items.ollama.ok, false);
    assert.equal(items.ollama.detalle, "não instalado");
  }
  if (ausentes.length === 0 && !ollamaAusente) return t.skip("estas herramientas existen en este PC; el camino «no instalado» no se puede probar aquí");
});

test("requisitosPc: las herramientas propias ausentes apuntan a su carpeta", async () => {
  const items = porId((await requisitosPc()).items);
  for (const id of ["debugpy", "pytest", "junit", "black", "google-java-format", "cobertura-python", "jacoco", "jdtls"]) {
    assert.equal(items[id].ok, false, id);
    assert.match(items[id].detalle, /^falta ~\/\.local\/share\/codestudio-lsp\//, id);
  }
});

test("requisitosPc: una herramienta falsa en el PATH se detecta con su versión", async (t) => {
  if (hayReal("wrangler") || hayReal("adb")) return t.skip("wrangler o adb reales instalados: la falsa del PATH quedaría tapada");
  herramientaFalsa("wrangler", "wrangler 3.99.0 (anything)");
  herramientaFalsa("adb", "Android Debug Bridge version 1.0.41");
  const items = porId((await requisitosPc()).items);
  assert.equal(items.wrangler.ok, true);
  assert.equal(items.wrangler.version, "3.99.0");
  assert.equal(items.adb.ok, true);
  assert.equal(items.adb.version, "1.0.41");
});

test("requisitosPc: una herramienta propia instalada se detecta con su versión", async () => {
  fs.mkdirSync(path.join(LSP, "debugpy"), { recursive: true });
  fs.writeFileSync(path.join(LSP, "debugpy", "debugpy"), "");
  fs.mkdirSync(path.join(LSP, "debugpy", "debugpy-1.2.3.dist-info"));
  fs.mkdirSync(path.join(LSP, "junit"), { recursive: true });
  fs.writeFileSync(path.join(LSP, "junit", "junit-standalone.jar"), "");
  const items = porId((await requisitosPc()).items);
  assert.equal(items.debugpy.ok, true);
  assert.equal(items.debugpy.version, "1.2.3");
  assert.equal(items.junit.ok, true);
  assert.equal(items.junit.version, undefined, "el jar no tiene versión dist-info");
});

test("requisitosPc: una herramienta que tarda más de 5 s es «não respondeu em 5 s»", async (t) => {
  if (hayReal("mysql")) return t.skip("mysql real instalado: el falso y lento del PATH quedaría tapado");
  herramientaFalsa("mysql", "mysql Ver 8.0.36", { espera: 6 });
  const inicio = Date.now();
  const items = porId((await requisitosPc()).items);
  assert.ok(Date.now() - inicio < 15_000, "la sonda no debe esperar al programa lento");
  assert.equal(items.mysql.ok, false);
  assert.equal(items.mysql.detalle, "não respondeu em 5 s");
});

test("requisitosPc: el cliente MySQL falso y rápido se detecta", async (t) => {
  if (hayReal("mysql")) return t.skip("mysql real instalado: el falso del PATH quedaría tapado y su versión no sería 8.0.36");
  herramientaFalsa("mysql", "mysql  Ver 8.0.36 for Linux on x86_64");
  const items = porId((await requisitosPc()).items);
  assert.equal(items.mysql.ok, true);
  assert.equal(items.mysql.version, "8.0.36");
});

test("requisitosPc: Ollama instalado pero sin servir dice «instalado, mas não está rodando»", async (t) => {
  if (hayReal("ollama") || await ollamaSirviendo()) return t.skip("Ollama real instalado o sirviendo en 11434: el falso del PATH quedaría tapado o el servidor responde");
  herramientaFalsa("ollama", "Ollama version 0.1.2");
  const items = porId((await requisitosPc()).items);
  assert.equal(items.ollama.ok, false);
  assert.equal(items.ollama.detalle, "instalado, mas não está rodando");
});

test("requisitosPc: la sonda nunca instala ni escribe nada", async () => {
  const pathAntes = process.env.PATH;
  const casaAntes = arbol(CASA);
  const binAntes = arbol(BIN);
  await requisitosPc();
  assert.deepEqual(arbol(CASA), casaAntes, "ningún archivo nuevo en el HOME");
  assert.deepEqual(arbol(BIN), binAntes, "ningún archivo nuevo en el PATH falso");
  assert.equal(process.env.PATH, pathAntes, "el PATH no cambia");
  assert.ok(!fs.existsSync(path.join(LSP, "debugpy-1.2.3.dist-info", "RECORD")), "no se instala debugpy");
});
