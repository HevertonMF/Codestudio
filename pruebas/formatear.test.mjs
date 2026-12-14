// Pruebas de scripts/formatear.mjs: formatear el TEXTO recibido
// (nunca el archivo), por stdin, en una carpeta temporal vacía.
// En esta máquina no hay black ni google-java-format instalados
// (HOME real no se toca: no se instalan aquí), así que los caminos
// con formateador se prueban solo si está disponible; si no, se
// prueba el 404 {error:"lenguaje"} que el código devuelve.
import test from "node:test";
import assert from "node:assert/strict";
import { blackDisponible, gjfDisponible, formatear } from "../scripts/formatear.mjs";

test("disponibilidad: en esta máquina no hay formateadores (sin tocar el HOME real)", () => {
  // Si el PC de Heverton los tiene, estos dos serán true y los
  // tests de abajo siguen el camino de formatear de verdad.
  assert.equal(typeof blackDisponible(), "boolean");
  assert.equal(typeof gjfDisponible(), "boolean");
});

test("formatear: texto demasiado grande o no texto da 400; extensión sin formateador da 404", async () => {
  await assert.rejects(formatear({ ruta: "x.py", texto: "x".repeat(2_000_001) }), (e) => e.status === 400);
  await assert.rejects(formatear({ ruta: "x.py", texto: 42 }), (e) => e.status === 400);
  // .js ya tiene formateador (prettier del PC): lo cubre editor_formatear_vscode.test.mjs con uno falso
  await assert.rejects(formatear({ ruta: "x.txt", texto: "hola\n" }), (e) => e.status === 404 && !e.detalle);
  await assert.rejects(formatear({ ruta: "", texto: "hola\n" }), (e) => e.status === 400);   // ruta de fuera del proyecto
});

test("formatear .py: sin black da 404; con black formatea y no cambia código ya formateado", async () => {
  if (!blackDisponible()) {
    await assert.rejects(formatear({ ruta: "x.py", texto: "x=1\n" }), (e) => e.status === 404 && e.message === "lenguaje");
    return;
  }
  const r = await formatear({ ruta: "x.py", texto: "x=1\n" });
  assert.equal(r.texto, "x = 1\n");
  assert.equal(r.cambiado, true);
  const ya = await formatear({ ruta: "x.py", texto: "x = 1\n" });
  assert.equal(ya.cambiado, false);
});

test("formatear .py: error de sintaxis da 422 con detalle legible (sin rutas temporales)", async () => {
  if (!blackDisponible()) return;
  await assert.rejects(formatear({ ruta: "x.py", texto: "def f(:\n" }), (e) => e.status === 422 && !e.detalle.includes("codestudio-formato-"));
});

test("formatear .pyi: sin black da 404; con black usa --pyi", async () => {
  if (!blackDisponible()) {
    await assert.rejects(formatear({ ruta: "x.pyi", texto: "x: int\n" }), (e) => e.status === 404);
    return;
  }
  const r = await formatear({ ruta: "x.pyi", texto: "x:int\n" });
  assert.equal(r.texto, "x: int\n");
});

test("formatear .java: sin google-java-format da 404; con él formatea", async () => {
  if (!gjfDisponible()) {
    await assert.rejects(formatear({ ruta: "X.java", texto: "class X{}\n" }), (e) => e.status === 404 && e.message === "lenguaje");
    return;
  }
  const r = await formatear({ ruta: "X.java", texto: "class X{int x;}\n" });
  assert.match(r.texto, /class X/);
  assert.equal(r.cambiado, true);
});
