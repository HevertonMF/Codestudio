// Respuestas de las pruebas ocultas y soluciones comentadas fuera de la
// parte pública: web/datos.js lleva solo la huella sha256 de lo esperado y
// ninguna solución; la corrección sigue en el navegador comparando huellas
// y la solución se pide de una en una a /api/solucion (worker).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../worker.js";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");
const datosPublicos = () => JSON.parse(leer("web/datos.js").replace(/^\/\/[^\n]*\n\/\/[^\n]*\nwindow\.DATOS = /, "").replace(/;\s*$/, ""));
const huella = (v) => "sha256:" + crypto.createHash("sha256")
  .update(JSON.stringify(v), "utf8").digest("hex");

test("datos públicos: sin solución y esperado oculto solo como huella", () => {
  const publicos = datosPublicos().problemas;
  const originales = JSON.parse(leer("datos/problemas.json"));
  assert.equal(publicos.length, originales.length);
  let ocultas = 0;
  for (const [i, p] of publicos.entries()) {
    const o = originales[i];
    assert.equal(p.nombre_funcion, o.nombre_funcion);
    assert.ok(!("solucion" in p), `${p.nombre_funcion}: solución en la parte pública`);
    assert.ok(!("solucion" in (p.es || {})), `${p.nombre_funcion}: solución es en la parte pública`);
    assert.deepEqual(p.pruebas, o.pruebas, `${p.nombre_funcion}: pruebas visibles cambiadas`);
    assert.equal(p.ocultos.length, o.ocultos.length);
    for (const [j, [args, esperado]] of p.ocultos.entries()) {
      ocultas++;
      assert.deepEqual(args, o.ocultos[j][0], `${p.nombre_funcion}: entrada oculta cambiada`);
      assert.equal(esperado, huella(o.ocultos[j][1]),
        `${p.nombre_funcion}: lo esperado oculto no es la huella de la respuesta`);
    }
    // Ni un fragmento de la solución comentada viaja en el archivo público.
    assert.ok(!leer("web/datos.js").includes(JSON.stringify(o.solucion).slice(1, -1)),
      `${p.nombre_funcion}: fragmento de la solución en web/datos.js`);
  }
  assert.ok(ocultas > 100, "deben seguir existiendo las pruebas ocultas");
});

test("corrección por huella: acierta, falla, 2.0 vale por 2 y True no vale por 1", () => {
  const html = leer("web/index.html");
  const runner = html.match(/<script type="text\/plain" id="pyRunner">([\s\S]*?)<\/script>/)[1];
  const correr = (codigo, pruebas) => {
    const guion = [
      "import json",
      `_espacio = {"_codigo_usuario": ${JSON.stringify(codigo)}, "_nombre_funcion": "f", "_pruebas_json": ${JSON.stringify(JSON.stringify(pruebas))}}`,
      `exec(compile(${JSON.stringify(runner)}, "runner", "exec"), _espacio)`,
      "print(json.dumps(_espacio['_resultado']['resultados']))",
    ].join("\n");
    return JSON.parse(execFileSync("python3", ["-c", guion], { encoding: "utf8" }));
  };
  const oculta = (esperado) => [[[3], huella(esperado)]];
  assert.equal(correr("def f(n):\n    return [n, 'Fizz']", oculta([3, "Fizz"]))[0].ok, true);
  assert.equal(correr("def f(n):\n    return [n, 'Buzz']", oculta([3, "Fizz"]))[0].ok, false);
  assert.equal(correr("def f(n):\n    return 2.0", [[[0], huella(2)]])[0].ok, true);
  assert.equal(correr("def f(n):\n    return True", [[[0], huella(1)]])[0].ok, false);
  // Las visibles siguen comparando en claro, como siempre.
  assert.equal(correr("def f(n):\n    return n + 1", [[[1], 2]])[0].ok, true);
  assert.equal(correr("def f(n):\n    return n + 1", [[[1], 3]])[0].ok, false);
});

test("/api/solucion sirve una solución por pedido y 404 si no existe", async () => {
  const entorno = { ENTORNO: "pruebas" };
  const pedir = (cuerpo) => worker.fetch(new Request("https://ejemplo.test/api/solucion", {
    method: "POST",
    headers: { "content-type": "application/json", Origin: "https://ejemplo.test" },
    body: JSON.stringify(cuerpo),
  }), entorno);
  const originales = JSON.parse(leer("datos/problemas.json"));
  const primero = originales[0];
  const pt = await pedir({ problema: primero.nombre_funcion, idioma: "pt" });
  assert.equal(pt.status, 200);
  assert.equal((await pt.json()).solucion, primero.solucion);
  const es = await pedir({ problema: primero.nombre_funcion, idioma: "es" });
  assert.equal(es.status, 200);
  assert.ok((await es.json()).solucion.length > 0);
  assert.equal((await pedir({ problema: "no_existe", idioma: "pt" })).status, 404);
  assert.equal((await pedir({ problema: 42 })).status, 404);
});
