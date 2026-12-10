// Pruebas de scripts/java_pruebas.mjs: JUnit 5 en el PC.
// Sin Java en esta máquina: se prueban el camino de error cuando
// no hay JUnit/javac, la validación de nombres y rutas, y la lista
// de clases de prueba (archivosDePrueba). Nunca se ejecuta código
// del proyecto y nunca se toca el HOME real: HOME falso temporal.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dirTemporal } from "./ayuda.mjs";

// HOME falso antes de importar: las rutas del JUnit/JaCoCo se
// calculan en la importación desde os.homedir().
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-casa-java-"));
const casaReal = process.env.HOME;
process.env.HOME = casa;
const { junitDisponible, correrJunit, correrJunitTodas, archivosDePrueba } = await import("../scripts/java_pruebas.mjs");
const JAR = path.join(casa, ".local", "share", "codestudio-lsp", "junit", "junit-standalone.jar");

// Un javac real en las carpetas del sistema hace que correrJunit
// compile de verdad: el camino «sin javac» no se puede probar en
// esa máquina y se salta con motivo en lugar de fallar.
// también las carpetas del PATH real (p. ej. ~/.local/bin), menos la de las herramientas falsas
const SISTEMA = [...new Set(["/usr/local/bin", "/usr/bin", "/bin", ...String(process.env.PATH).split(":")])].filter(d => d && d !== (typeof BIN === "string" ? BIN : ""));
const hayReal = nombre => SISTEMA.some(d => {
  try { fs.accessSync(path.join(d, nombre), fs.constants.X_OK); return true; } catch { return false; }
});

function proyecto(t, archivos = {}) {
  const raiz = dirTemporal(t, "codestudio-java-");
  for (const [rel, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}
const HOLA = "public class Hola { public static void main(String[] a) { System.out.println(1); } }\n";

test("sin JUnit: junitDisponible es falso y correrJunit/correrJunitTodas dan 404", async (t) => {
  assert.equal(junitDisponible(), false);
  const raiz = proyecto(t, { "src/main/java/Hola.java": HOLA });
  await assert.rejects(correrJunit(raiz, "src/main/java/Hola.java"), e => e.status === 404 && e.message === "lenguaje");
  await assert.rejects(correrJunitTodas(raiz), e => e.status === 404 && e.message === "lenguaje");
});

test("archivosDePrueba: solo *Test.java y *Tests.java, sin carpetas ignoradas", (t) => {
  const raiz = proyecto(t, {
    "src/main/java/com/app/App.java": "package com.app; public class App {}",
    "src/test/java/com/app/AppTest.java": "package com.app; public class AppTest {}",
    "src/test/java/com/app/AppTests.java": "package com.app; public class AppTests {}",
    "src/test/java/com/app/Ayuda.java": "package com.app; public class Ayuda {}",
    "target/ClaseTest.java": "public class ClaseTest {}",
    "lib/dep.jar": "falso",
    "otro.jar": "falso",
  });
  const lista = archivosDePrueba(raiz).map(f => path.relative(raiz, f).split(path.sep).join("/")).sort();
  assert.deepEqual(lista, ["src/test/java/com/app/AppTest.java", "src/test/java/com/app/AppTests.java"]);
});

test("con JUnit falso: cobertura sin JaCoCo da 404 con detalle cobertura", async (t) => {
  fs.mkdirSync(path.dirname(JAR), { recursive: true });
  fs.writeFileSync(JAR, "falso");
  assert.equal(junitDisponible(), true);
  const raiz = proyecto(t, { "src/main/java/Hola.java": HOLA });
  await assert.rejects(correrJunit(raiz, "src/main/java/Hola.java", null, { cobertura: true }),
    e => e.status === 404 && e.detalle === "cobertura");
});

test("con JUnit falso: archivo que no es .java da 400", async (t) => {
  const raiz = proyecto(t, { "notas.txt": "hola" });
  await assert.rejects(correrJunit(raiz, "notas.txt"), e => e.status === 400 && e.message === "datos");
});

test("con JUnit falso: nombre de método inválido da 400", async (t) => {
  const raiz = proyecto(t, { "src/test/java/HolaTest.java": "public class HolaTest {}" });
  await assert.rejects(correrJunit(raiz, "src/test/java/HolaTest.java", "mal-metodo!"), e => e.status === 400);
  await assert.rejects(correrJunit(raiz, "src/test/java/HolaTest.java", "a".repeat(202)), e => e.status === 400);   // 1 + 200 como mucho
});

test("con JUnit falso: archivo inexistente da 404 y fuera del proyecto da 400", async (t) => {
  const raiz = proyecto(t, { "src/main/java/Hola.java": HOLA });
  await assert.rejects(correrJunit(raiz, "src/main/java/NoExiste.java"), e => e.status === 404);
  await assert.rejects(correrJunit(raiz, "../fuera.java"), e => e.status === 400 && e.message === "ruta");
});

test("con JUnit falso y sin javac: correrJunit falla suave, sin resultados y sin romper", async (t) => {
  if (hayReal("javac")) return t.skip("javac real instalado en el sistema: el camino sin javac no se puede probar aquí");
  const raiz = proyecto(t, { "src/main/java/Hola.java": HOLA });
  const r = await correrJunit(raiz, "src/main/java/Hola.java");
  assert.deepEqual(r.resultados, []);
  assert.equal(r.codigo, 1);
  assert.equal(typeof r.compilacion, "string");
  // No queda ningún temporal de JUnit en /tmp.
  assert.equal(fs.readdirSync(os.tmpdir()).filter(d => d.startsWith("codestudio-junit-")).length, 0);
});

test("con JUnit falso: correrJunitTodas sin clases de prueba devuelve vacío con código 0", async (t) => {
  const raiz = proyecto(t, { "src/main/java/Hola.java": HOLA });
  const r = await correrJunitTodas(raiz);
  assert.deepEqual(r, { resultados: [], codigo: 0, salida: "" });
});
