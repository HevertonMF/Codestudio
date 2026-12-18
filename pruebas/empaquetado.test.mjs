// Empaquetado del programa: todo lo que el ayudante importa tiene que ir
// dentro del app.asar. El 2026-12-17 el programa publicado no abrió porque
// entorno_agente.mjs y orquestracion_esencial.mjs se importaban desde los
// scripts del ayudante pero no estaban en la lista ARCHIVOS de
// escritorio/copiar_scripts.mjs (ERR_MODULE_NOT_FOUND antes del actualizador).
// Esta prueba recorre los imports relativos desde esa lista y falla si
// alguno queda fuera; también comprueba que lo que principal.mjs importa
// al arrancar entra en el paquete (build.files de escritorio/package.json).
// Sin red, sin Electron y sin tocar el HOME: solo lee archivos del repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

// La lista que copiar_scripts.mjs copia de scripts/ a escritorio/ayudante/.
function listaArchivos() {
  const texto = leer("escritorio/copiar_scripts.mjs");
  const m = texto.match(/const ARCHIVOS = \[([^\]]+)\]/);
  assert.ok(m, "no se encontró la lista ARCHIVOS en escritorio/copiar_scripts.mjs");
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

// Imports relativos de módulos propios: from "./x.mjs", import("./x.mjs"),
// import "./x.mjs" y export ... from "./x.mjs". Solo .mjs/.cjs: las
// plantillas de plantillas.mjs traen código de ejemplo (./App.jsx) que no
// es un import del ayudante.
function importsRelativos(texto) {
  const encontrados = new Set();
  for (const m of texto.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)["'](\.\/[^"']+\.(?:mjs|cjs))["']/g)) {
    encontrados.add(m[1].slice(2));
  }
  return [...encontrados];
}

// Scripts .py que un módulo llama desde su propia carpeta, con el patrón
// path.join(path.dirname(fileURLToPath(import.meta.url)), "x.py")
// (sqlite_puente.py desde puente_pc.mjs, narrar_voz.py desde voz_local.mjs).
function pyLlamados(texto) {
  const encontrados = new Set();
  for (const m of texto.matchAll(/fileURLToPath\(import\.meta\.url\)\)\s*,\s*["']([^"']+\.py)["']/g)) {
    encontrados.add(m[1]);
  }
  return [...encontrados];
}

// Recorre recursivamente desde `iniciales` usando `leerArchivo(nombre)`;
// devuelve los importados que no están en `enLista`.
function faltantes(iniciales, enLista, leerArchivo) {
  const vistos = new Set();
  const cola = [...iniciales];
  const fuera = [];
  while (cola.length) {
    const nombre = cola.shift();
    if (vistos.has(nombre)) continue;
    vistos.add(nombre);
    if (!enLista.has(nombre)) { fuera.push(nombre); continue; }
    if (!nombre.endsWith(".mjs")) continue;
    const texto = leerArchivo(nombre);
    if (texto == null) continue;
    for (const dep of [...importsRelativos(texto), ...pyLlamados(texto)]) {
      if (!vistos.has(dep)) cola.push(dep);
    }
  }
  return fuera;
}

test("todo archivo de ARCHIVOS existe en scripts/", () => {
  const lista = listaArchivos();
  assert.ok(lista.length > 0, "la lista ARCHIVOS está vacía");
  assert.equal(new Set(lista).size, lista.length, "la lista ARCHIVOS tiene duplicados");
  for (const nombre of lista) {
    assert.ok(fs.existsSync(path.join(raiz, "scripts", nombre)),
      `ARCHIVOS incluye ${nombre} pero no existe en scripts/`);
  }
});

test("ningún import del ayudante queda fuera de ARCHIVOS (el error del programa que no abrió)", () => {
  const lista = listaArchivos();
  const fuera = faltantes(lista, new Set(lista), (nombre) => {
    const ruta = path.join(raiz, "scripts", nombre);
    return fs.existsSync(ruta) ? fs.readFileSync(ruta, "utf8") : null;
  });
  assert.deepEqual(fuera, [],
    `estos archivos se importan desde el ayudante pero no van en el paquete: ${fuera.join(", ")} — añádelos a ARCHIVOS en escritorio/copiar_scripts.mjs`);
});

test("el recorrido caza un import fuera de la lista (caso sintético del error de hoy)", () => {
  const textos = {
    "ayudante_openscreen.mjs": 'import { x } from "./puente_pc.mjs";',
    "puente_pc.mjs": 'import { y } from "./entorno_agente.mjs";\nconst s = path.join(path.dirname(fileURLToPath(import.meta.url)), "sqlite_puente.py");',
  };
  const fuera = faltantes(["ayudante_openscreen.mjs", "puente_pc.mjs"],
    new Set(["ayudante_openscreen.mjs", "puente_pc.mjs"]),
    (nombre) => textos[nombre] ?? null);
  assert.deepEqual(fuera.sort(), ["entorno_agente.mjs", "sqlite_puente.py"]);
});

test("lo que principal.mjs importa al arrancar entra en el paquete", () => {
  const paquete = JSON.parse(leer("escritorio/package.json"));
  const enPaquete = new Set(paquete.build.files);
  const listaAyudante = new Set(listaArchivos());
  // Los archivos fijos de build.files existen (los generados al empaquetar
  // —origen_actualizacion.json, ayudante/**, web_local/**— no están en el repo).
  for (const nombre of enPaquete) {
    if (nombre.includes("*") || nombre === "origen_actualizacion.json") continue;
    assert.ok(fs.existsSync(path.join(raiz, "escritorio", nombre)),
      `build.files incluye ${nombre} pero no existe en escritorio/`);
  }
  // Recorrido desde principal.mjs por los módulos de escritorio/.
  const vistos = new Set();
  const cola = ["principal.mjs"];
  while (cola.length) {
    const nombre = cola.shift();
    if (vistos.has(nombre)) continue;
    vistos.add(nombre);
    assert.ok(enPaquete.has(nombre),
      `${nombre} se importa al arrancar pero no está en build.files de escritorio/package.json`);
    const texto = leer(path.join("escritorio", nombre));
    for (const dep of importsRelativos(texto)) {
      if (dep.startsWith("ayudante/")) {
        // ia_local.mjs importa del ayudante ya copiado: tiene que estar en ARCHIVOS.
        const delAyudante = dep.slice("ayudante/".length);
        assert.ok(listaAyudante.has(delAyudante),
          `${nombre} importa ./ayudante/${delAyudante} pero no está en ARCHIVOS de copiar_scripts.mjs`);
      } else if (!vistos.has(dep)) {
        cola.push(dep);
      }
    }
    // El ayudante que principal.mjs arranca dentro del programa.
    for (const m of texto.matchAll(/"ayudante",\s*"([^"]+\.mjs)"/g)) {
      assert.ok(listaAyudante.has(m[1]),
        `${nombre} arranca ayudante/${m[1]} pero no está en ARCHIVOS de copiar_scripts.mjs`);
    }
  }
});

test("copiar_scripts.mjs también copia el worker local y las migraciones", () => {
  const texto = leer("escritorio/copiar_scripts.mjs");
  // api_local.mjs busca sitio/worker.mjs y sitio/migrations dentro del paquete.
  assert.match(texto, /"worker\.js"[^;]*"worker\.mjs"/,
    "copiar_scripts.mjs debe copiar worker.js como ayudante/sitio/worker.mjs");
  assert.match(texto, /"soluciones\.mjs"[^;]*sitio,\s*"scripts",\s*"soluciones\.mjs"/,
    "copiar_scripts.mjs debe copiar scripts/soluciones.mjs a ayudante/sitio/scripts (lo importa el worker local)");
  assert.match(texto, /"migrations"[^;]*sitio,\s*"migrations"/,
    "copiar_scripts.mjs debe copiar migrations/ a ayudante/sitio/migrations");
  assert.ok(fs.existsSync(path.join(raiz, "worker.js")), "worker.js no existe en la raíz");
  assert.ok(fs.existsSync(path.join(raiz, "migrations")), "migrations/ no existe en la raíz");
});
