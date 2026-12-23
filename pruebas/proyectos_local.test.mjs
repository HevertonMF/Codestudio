// «Meus projetos» y «Baixar projeto» del panel de ejecución de la Orquestación:
// la puente solo abre ~/Codestudio/projetos y solo comprime un proyecto vinculado
// o una carpeta dentro de ella, sin .git/node_modules/secretos ni enlaces.
// HOME temporal siempre (nunca el real) y sin red: las rutas se llaman directas.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import {
  atenderProyectosLocales, asegurarCarpetaProyectos, carpetaProyectos,
  crearZipProyecto, resolverProyectoZip,
} from "../scripts/proyectos_local.mjs";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

// HOME de mentira por prueba, con la guarda de que es temporal.
async function conCasa(fn) {
  const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-proyectos-"));
  assert.ok(casa.startsWith(os.tmpdir()) && casa !== os.homedir());
  const anterior = process.env.HOME;
  process.env.HOME = casa;
  try { return await fn(casa); }
  finally {
    if (anterior === undefined) delete process.env.HOME; else process.env.HOME = anterior;
    fs.rmSync(casa, { recursive: true, force: true });
  }
}
const escribir = (ruta, texto) => {
  fs.mkdirSync(path.dirname(ruta), { recursive: true });
  fs.writeFileSync(ruta, texto);
};
// Nombres y contenido del .zip leyendo el directorio central (sin librerías).
function entradasZip(zip) {
  const entradas = new Map();
  let i = zip.length - 22;
  assert.equal(zip.readUInt32LE(i), 0x06054b50, "fin del zip");
  let pos = zip.readUInt32LE(i + 16);
  const total = zip.readUInt16LE(i + 10);
  for (let n = 0; n < total; n++) {
    assert.equal(zip.readUInt32LE(pos), 0x02014b50);
    const metodo = zip.readUInt16LE(pos + 10);
    const comprimido = zip.readUInt32LE(pos + 20);
    const largoNombre = zip.readUInt16LE(pos + 28);
    const extra = zip.readUInt16LE(pos + 30), comentario = zip.readUInt16LE(pos + 32);
    const local = zip.readUInt32LE(pos + 42);
    const nombre = zip.subarray(pos + 46, pos + 46 + largoNombre).toString("utf8");
    const largoLocal = zip.readUInt16LE(local + 26), extraLocal = zip.readUInt16LE(local + 28);
    const datos = zip.subarray(local + 30 + largoLocal + extraLocal,
      local + 30 + largoLocal + extraLocal + comprimido);
    entradas.set(nombre, metodo === 8 ? zlib.inflateRawSync(datos) : Buffer.from(datos));
    pos += 46 + largoNombre + extra + comentario;
  }
  return entradas;
}
async function pedirRuta(ruta, cuerpo, { proyectos = {}, abrir, metodo = "POST" } = {}) {
  let respuesta;
  const atendida = await atenderProyectosLocales({
    req: { method: metodo }, ruta,
    responder: (codigo, datos) => { respuesta = { codigo, datos }; },
    leerCuerpo: async () => cuerpo, proyectos: () => proyectos, abrir,
  });
  return { atendida, ...respuesta };
}

test("«Meus projetos» crea ~/Codestudio/projetos si falta y lo abre tal cual", async () => {
  await conCasa(async casa => {
    const abiertas = [];
    const r = await pedirRuta("/pc/orquestacion/proyectos/abrir", {},
      { abrir: async ruta => { abiertas.push(ruta); } });
    assert.equal(r.atendida, true);
    assert.equal(r.codigo, 200);
    assert.deepEqual(abiertas, [path.join(casa, "Codestudio", "projetos")]);
    assert.ok(fs.statSync(abiertas[0]).isDirectory());
    assert.equal(carpetaProyectos(), abiertas[0]);
    // Segunda vez: ya existe, se abre igual y no se recrea nada.
    const otra = await pedirRuta("/pc/orquestacion/proyectos/abrir", {},
      { abrir: async ruta => { abiertas.push(ruta); } });
    assert.equal(otra.codigo, 200);
    assert.deepEqual(abiertas, [abiertas[0], abiertas[0]]);
    // El cuerpo puede pedir la carpeta de UN proyecto (23/12/2026), pero nunca una carpeta fuera de los proyectos:
    // «/etc» se rechaza (403) y no se abre nada.
    const fuera = await pedirRuta("/pc/orquestacion/proyectos/abrir", { ruta: "/etc" },
      { abrir: async ruta => { abiertas.push(ruta); } });
    assert.equal(fuera.codigo, 403);
    assert.deepEqual(abiertas, [abiertas[0], abiertas[0]], "nada fuera de los proyectos se abre");
  });
});

test("«Meus projetos» no sigue enlaces: Codestudio o projetos enlazados no se abren", async () => {
  await conCasa(async casa => {
    const fuera = path.join(casa, "fuera");
    fs.mkdirSync(fuera);
    fs.symlinkSync(fuera, path.join(casa, "Codestudio"));
    let abiertas = 0;
    const r = await pedirRuta("/pc/orquestacion/proyectos/abrir", {},
      { abrir: async () => { abiertas++; } });
    assert.equal(r.codigo, 409);
    assert.equal(r.datos.error, "proyectos_ruta");
    assert.equal(abiertas, 0);
    fs.rmSync(path.join(casa, "Codestudio"));
    fs.mkdirSync(path.join(casa, "Codestudio"));
    fs.symlinkSync(fuera, path.join(casa, "Codestudio", "projetos"));
    const r2 = await pedirRuta("/pc/orquestacion/proyectos/abrir", {},
      { abrir: async () => { abiertas++; } });
    assert.equal(r2.codigo, 409);
    assert.equal(abiertas, 0);
    assert.throws(() => asegurarCarpetaProyectos(), e => e.message === "proyectos_ruta");
  });
});

test("«Baixar projeto» comprime el proyecto de dentro de proyectos sin .git, node_modules ni secretos", async () => {
  await conCasa(async casa => {
    const proyecto = path.join(casa, "Codestudio", "projetos", "minha-loja");
    escribir(path.join(proyecto, "index.html"), "<h1>Loja</h1>");
    escribir(path.join(proyecto, "src", "app.js"), "console.log('oi');\n");
    escribir(path.join(proyecto, ".git", "config"), "[core]\n");
    escribir(path.join(proyecto, "node_modules", "pacote", "index.js"), "module.exports=1;");
    escribir(path.join(proyecto, ".env"), "SEGREDO=nao-vai\n");
    escribir(path.join(proyecto, ".env.local"), "SEGREDO=nao-vai\n");
    escribir(path.join(proyecto, "chave.pem"), "-----BEGIN PRIVATE KEY-----\n");
    escribir(path.join(proyecto, "id.key"), "nao-vai\n");
    escribir(path.join(proyecto, "credentials.json"), "{}\n");
    fs.symlinkSync("/etc/passwd", path.join(proyecto, "atalho.txt"));
    fs.symlinkSync(path.join(casa), path.join(proyecto, "atalho-pasta"));
    const r = await pedirRuta("/pc/orquestacion/proyectos/descargar", { ruta: proyecto });
    assert.equal(r.codigo, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.nombre, "minha-loja.zip");
    assert.equal(r.datos.archivos, 2);
    const entradas = entradasZip(Buffer.from(r.datos.b64, "base64"));
    assert.deepEqual([...entradas.keys()].sort(),
      ["minha-loja/index.html", "minha-loja/src/", "minha-loja/src/app.js"]);
    assert.equal(entradas.get("minha-loja/index.html").toString(), "<h1>Loja</h1>");
    assert.ok(!r.datos.b64.includes(Buffer.from("nao-vai").toString("base64")));
  });
});

test("«Baixar projeto» acepta el proyecto vinculado aunque esté fuera de proyectos", async () => {
  await conCasa(async casa => {
    const proyecto = path.join(casa, "trabalho", "crm");
    escribir(path.join(proyecto, "main.py"), "print('crm')\n");
    const r = await pedirRuta("/pc/orquestacion/proyectos/descargar", { proyecto: "abc123" },
      { proyectos: { abc123: { nombre: "CRM da loja", ruta: proyecto } } });
    assert.equal(r.codigo, 200, JSON.stringify(r.datos));
    assert.equal(r.datos.nombre, "CRM da loja.zip");
    const entradas = entradasZip(Buffer.from(r.datos.b64, "base64"));
    assert.deepEqual([...entradas.keys()], ["CRM da loja/main.py"]);
  });
});

test("«Baixar projeto» rechaza traversal, fuera de proyectos, la carpeta entera y enlaces", async () => {
  await conCasa(async casa => {
    const base = asegurarCarpetaProyectos();
    const dentro = path.join(base, "ok");
    escribir(path.join(dentro, "a.txt"), "a");
    const fuera = path.join(casa, "secreto-pasta");
    escribir(path.join(fuera, "a.txt"), "a");
    fs.symlinkSync(fuera, path.join(base, "enlace"));
    for (const cuerpo of [
      { ruta: path.join(base, "..", "secreto-pasta") },
      { ruta: "../secreto-pasta" },
      { ruta: fuera },
      { ruta: "/etc" },
      { ruta: base },
      { ruta: path.join(base, "enlace") },
      { ruta: path.join(base, "no-existe") },
      { proyecto: "../../etc" },
      { proyecto: "no-vinculado", ruta: fuera },
      {},
    ]) {
      const r = await pedirRuta("/pc/orquestacion/proyectos/descargar", cuerpo);
      assert.ok(r.codigo >= 400, `${JSON.stringify(cuerpo)} → ${r.codigo}`);
      assert.equal(r.datos.b64, undefined);
    }
    // El vinculado no puede ser la raíz ni la carpeta personal entera.
    assert.throws(() => resolverProyectoZip({ proyecto: "x" }, { x: { nombre: "casa", ruta: casa } }),
      e => e.message === "proyecto");
    // Y el de dentro sigue funcionando por nombre relativo.
    const r = await pedirRuta("/pc/orquestacion/proyectos/descargar", { ruta: "ok" });
    assert.equal(r.codigo, 200);
  });
});

test("una clave dentro del código bloquea el .zip entero sin enseñar el valor", async () => {
  await conCasa(async casa => {
    const proyecto = path.join(casa, "Codestudio", "projetos", "com-chave");
    const clave = "sk-" + "a".repeat(30);
    escribir(path.join(proyecto, "app.js"), `const k = "${clave}";\n`);
    const r = await pedirRuta("/pc/orquestacion/proyectos/descargar", { ruta: proyecto });
    assert.equal(r.codigo, 422);
    assert.equal(r.datos.error, "proyecto_secreto");
    assert.match(r.datos.detalle, /^app\.js:1:/);
    assert.ok(!JSON.stringify(r.datos).includes(clave));
  });
});

test("los límites de entradas y tamaño paran el .zip con 413", async () => {
  await conCasa(async casa => {
    const proyecto = path.join(casa, "Codestudio", "projetos", "grande");
    escribir(path.join(proyecto, "a.txt"), "1234567890");
    escribir(path.join(proyecto, "b.txt"), "1234567890");
    const destino = { ruta: proyecto, nombre: "grande" };
    assert.throws(() => crearZipProyecto(destino, { maxEntradas: 1 }),
      e => e.status === 413 && e.message === "proyecto_limite");
    assert.throws(() => crearZipProyecto(destino, { maxArchivo: 5 }),
      e => e.status === 413 && e.detalle === "archivo");
    assert.throws(() => crearZipProyecto(destino, { maxBytes: 15 }),
      e => e.status === 413 && e.detalle === "total");
    assert.equal(crearZipProyecto(destino).archivos, 2);
  });
});

test("las rutas de proyectos son solo POST y las demás no se atienden aquí", async () => {
  await conCasa(async () => {
    const get = await pedirRuta("/pc/orquestacion/proyectos/abrir", {}, { metodo: "GET" });
    assert.equal(get.codigo, 405);
    const otra = await pedirRuta("/pc/orquestacion/ejecutar", {});
    assert.equal(otra.atendida, false);
  });
});

test("el panel de ejecución lleva los dos botones tras «Conversa da equipe», con el mismo botón", () => {
  const panel = html.slice(html.indexOf("      function crearOrquestacion("),
    html.indexOf("      let sincronizarOrquestacion;"));
  const abrir = panel.slice(panel.indexOf("function abrirEjecucion("));
  const conversa = abrir.indexOf('botonPanel(t("Conversa da equipe")');
  const botones = abrir.indexOf("botonesProyectosEjecucion(");
  const contenido = abrir.indexOf("cuerpo.append(contenidoEjecucion");
  assert.ok(conversa >= 0 && botones > conversa && contenido > botones,
    "Conversa da equipe, después los dos botones, después el contenido de siempre");
  assert.match(panel, /botonPanel\(t\("Meus projetos"\)/);
  assert.match(panel, /botonPanel\(t\("Baixar projeto"\)/);
  // con el proyecto de la ejecución abre SU carpeta; sin proyecto, la de todos los proyectos
  assert.match(panel, /pedirPuente\("\/proyectos\/abrir", \{ datos: destino\?\.proyecto \|\| destino\?\.ruta \? destino : \{\} \}\)/);
  assert.match(panel, /pedirPuente\("\/proyectos\/descargar"/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  for (const texto of ["Meus projetos", "Baixar projeto",
    "Pasta de projetos aberta no explorador de arquivos.",
    "Esta execução não tem um projeto para baixar."]) assert.ok(local[texto], texto);
});

// DOM falso: montar los botones dos veces seguidas (como pintar/render dos veces)
// y pulsar: cada montaje llama a su ruta y el .zip baja con su nombre.
test("montar los botones dos veces en un DOM falso y pulsar abre y baja una vez por montaje", async () => {
  const [codigo] = html.match(/^        function botonesProyectosEjecucion\([\s\S]*?^        }/m);
  const pedidos = [], bajadas = [];
  const zipFalso = Buffer.from("PK\x03\x04falso").toString("base64");
  const entorno = {
    t: (texto, valores) => texto.replace(/\{(\w+)\}/g, (_, k) => valores?.[k] ?? ""),
    botonPanel: (texto, accion) => ({ texto, accion, dataset: {}, disabled: false }),
    pedirPuente: async (ruta, opciones) => {
      pedidos.push({ ruta, opciones });
      return ruta.endsWith("/descargar") ? { nombre: "minha-loja.zip", b64: zipFalso } : { ok: true };
    },
    errorOrquestacion: error => `erro:${error.message}`,
    descargarBlob: (nombre, blob) => bajadas.push({ nombre, tipo: blob.type, tamano: blob.size }),
    atob, Blob, Uint8Array,
  };
  const montar = runInNewContext(`${codigo}\nbotonesProyectosEjecucion`, entorno);
  for (let vez = 0; vez < 2; vez++) {
    const aviso = { textContent: "", isConnected: true };
    const cuerpo = { hijos: [], append(...h) { this.hijos.push(...h); } };
    cuerpo.append(...montar(() => ({ proyecto: "abc123", ruta: "/casa/Codestudio/projetos/minha-loja" }), aviso));
    assert.deepEqual(cuerpo.hijos.map(b => b.texto), ["Meus projetos", "Baixar projeto"]);
    await cuerpo.hijos[0].accion();
    assert.equal(aviso.textContent, "Pasta do projeto aberta no explorador de arquivos.");   // con proyecto: SU carpeta
    await cuerpo.hijos[1].accion();
    assert.equal(aviso.textContent, "Projeto baixado: minha-loja.zip");
  }
  assert.deepEqual(pedidos.map(p => p.ruta),
    ["/proyectos/abrir", "/proyectos/descargar", "/proyectos/abrir", "/proyectos/descargar"]);
  assert.deepEqual(pedidos[1].opciones.datos,
    { proyecto: "abc123", ruta: "/casa/Codestudio/projetos/minha-loja" });
  assert.deepEqual(pedidos[0].opciones.datos,
    { proyecto: "abc123", ruta: "/casa/Codestudio/projetos/minha-loja" }, "abrir pide la carpeta del proyecto de la ejecución");
  assert.equal(bajadas.length, 2);
  assert.ok(bajadas.every(b => b.nombre === "minha-loja.zip" && b.tipo === "application/zip" && b.tamano > 0));

  // Sin proyecto en la ejecución: avisa y no pide nada a la puente.
  const aviso = { textContent: "", isConnected: true };
  const [, bajar] = montar(() => null, aviso);
  const antes = pedidos.length;
  await bajar.accion();
  assert.equal(aviso.textContent, "Esta execução não tem um projeto para baixar.");
  assert.equal(pedidos.length, antes);
});
