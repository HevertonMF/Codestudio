import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Projetos se actualiza solo con las carpetas del orquestador; no pisa lo editado en Projetos.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const trozo = html.slice(html.indexOf("      const CLAVE_SINCRONIA_ORQ"), html.indexOf("      setInterval(() => { if ($(\"#ejercicios.active"));

function nodo(etiqueta, texto = "") {
  return { etiqueta, textContent: texto, hijos: [], hidden: false, attrs: {}, get childNodes() { return this.hijos; },
    append(...h) { this.hijos.push(...h); }, replaceChildren(...h) { this.hijos = h; }, after(x) { this.siguiente = x; }, setAttribute(k, v) { this.attrs[k] = v; } };
}
function entorno({ carpetas, biblioteca, guardado = {} }) {
  // carpetas: { id: [{ruta, tam, mtime}] }; biblioteca: [{ id, slug, actualizado_en }]
  const memoria = { codestudioSincroniaOrquestador: JSON.stringify(guardado) }, llamadas = [], status = nodo("div");
  let reloj = 1000;
  const elementos = { "#ejStatus": status, "#ejCuadricula": {} };
  const c = {
    URLSearchParams, Date: { now: () => reloj }, window: { codestudioNativo: {} }, localStorage: { getItem: k => memoria[k] ?? null, setItem: (k, v) => { memoria[k] = v; } },
    document: { createElement: e => nodo(e) }, $: s => elementos[s] || null, t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ""), comoLista: v => Array.isArray(v) ? v : [],
    tokenPuenteIde: () => "tk", esProyectoOrquestador: p => /Codestudio\/projetos/.test(p.ruta), archivosImportablesOrq: l => l,
    textoFaseIde: (e, x) => nodo(e, x), botonFaseIde: (x, f) => Object.assign(nodo("button", x), { onclick: f }),
    leerProyectoOrq: async p => p.arbol.map(a => ({ ruta: a.ruta, contenido: "x" })), ejercicioDeProyectoOrq: (p, archivos) => ({ slug: "orquestrador-" + p.id, titulo: p.nombre, archivos }),
    apartarGrandes: async a => a, cargarLista: async () => { c.recargas = (c.recargas || 0) + 1; }, ejLista: [],
    solicitarPuenteIde: async ruta => {
      if (ruta === "/proyectos") return { proyectos: Object.keys(carpetas).map(id => ({ id, nombre: id, ruta: "/home/x/Codestudio/projetos/" + id })).concat([{ id: "fora", nombre: "fora", ruta: "/home/x/repos/fora" }]) };
      return { archivos: carpetas[new URLSearchParams(ruta.split("?")[1]).get("proyecto")] };
    },
    api: async (ruta, opciones = {}) => {
      llamadas.push([opciones.method || "GET", ruta]);
      if (opciones.method === "PUT") { const id = Number(ruta.split("/").pop()); const e = biblioteca.find(x => x.id === id); e.actualizado_en += 100; }
      if (opciones.method === "POST") { const datos = JSON.parse(opciones.body); biblioteca.push({ id: 90 + biblioteca.length, slug: datos.slug, actualizado_en: 5000 }); }
      if (ruta === "/api/ejercicios?slugs=1") return { ejercicios: biblioteca.map(x => ({ id: x.id, slug: x.slug })) };
      if (ruta === "/api/ejercicios") return { ejercicios: biblioteca.map(x => ({ id: x.id, actualizado_en: x.actualizado_en })) };
      return {};
    },
  };
  runInNewContext(trozo, c);
  return { c, memoria, llamadas, status, avanzar: ms => { reloj += ms; } };
}
const samara = [{ ruta: "public/site.css", tam: 10, mtime: 1 }, { ruta: "app/site.php", tam: 20, mtime: 1 }];

test("primera vez: actualiza el proyecto que ya estaba y crea el nuevo; guarda la firma", async () => {
  const biblioteca = [{ id: 7, slug: "orquestrador-web-samara", actualizado_en: 1000 }];
  const e = entorno({ carpetas: { "web-samara": samara, "teste-imc": [{ ruta: "index.html", tam: 5, mtime: 2 }] }, biblioteca });
  await e.c.sincronizarOrquestadorIde();
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), [["PUT", "/api/ejercicios/7"], ["POST", "/api/ejercicios"]]);
  const guardado = JSON.parse(e.memoria.codestudioSincroniaOrquestador);
  assert.deepEqual(Object.keys(guardado).sort(), ["orquestrador-teste-imc", "orquestrador-web-samara"]);
  assert.equal(guardado["orquestrador-web-samara"].actualizado, 1100, "la fecha después de importar");
  assert.equal(e.status.siguiente.hijos[0].textContent, "Atualizado do orquestrador: web-samara, teste-imc");
  assert.equal(e.c.recargas, 1);
});

test("sin cambios en la carpeta no toca nada; con cambios actualiza; como mucho cada 30 s", async () => {
  const biblioteca = [{ id: 7, slug: "orquestrador-web-samara", actualizado_en: 1000 }];
  const carpetas = { "web-samara": samara };
  const e = entorno({ carpetas, biblioteca });
  await e.c.sincronizarOrquestadorIde();
  e.llamadas.length = 0; e.avanzar(31_000);
  await e.c.sincronizarOrquestadorIde();
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), [], "misma firma: nada");
  carpetas["web-samara"] = [...samara, { ruta: "public/studio.js", tam: 12, mtime: 3 }];
  await e.c.sincronizarOrquestadorIde();
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), [], "menos de 30 s: espera");
  e.avanzar(31_000);
  await e.c.sincronizarOrquestadorIde();
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), [["PUT", "/api/ejercicios/7"]]);
});

test("editado en Projetos después de importar: no se pisa, avisa, y «Atualizar mesmo assim» lo actualiza", async () => {
  const biblioteca = [{ id: 7, slug: "orquestrador-web-samara", actualizado_en: 2000 }];   // la persona lo editó (era 1100)
  const e = entorno({ carpetas: { "web-samara": samara }, biblioteca, guardado: { "orquestrador-web-samara": { firma: "viejo", actualizado: 1100 } } });
  await e.c.sincronizarOrquestadorIde();
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), []);
  const aviso = e.status.siguiente;
  assert.equal(aviso.hidden, false);
  assert.equal(aviso.hijos[0].textContent, "web-samara mudou no orquestrador, mas tem edições suas em Projetos.");
  const boton = aviso.hijos[0].hijos.at(-1);
  assert.equal(boton.textContent, "Atualizar mesmo assim");
  boton.onclick();
  await new Promise(r => setTimeout(r, 0)); await new Promise(r => setTimeout(r, 0));
  for (let i = 0; i < 10 && !e.llamadas.some(l => l[0] === "PUT"); i++) await new Promise(r => setTimeout(r, 0));
  assert.deepEqual(e.llamadas.filter(l => l[0] !== "GET"), [["PUT", "/api/ejercicios/7"]]);
  assert.equal(JSON.parse(e.memoria.codestudioSincroniaOrquestador)["orquestrador-web-samara"].actualizado, 2100);
});

test("solo en el programa, al cargar la lista sin búsqueda y cada 2 minutos con Projetos a la vista", () => {
  assert.match(html, /dibujarLista\(\);\n\s*if \(window\.codestudioNativo && !ejBusqueda\) void sincronizarOrquestadorIde\(\);/);
  assert.match(html, /setInterval\(\(\) => \{ if \(\$\("#ejercicios\.active #ejCuadricula"\) && !document\.hidden\) void sincronizarOrquestadorIde\(\); \}, 120_000\);/);
});
