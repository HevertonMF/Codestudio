// Pruebas del «modo anotação»: la puente (scripts/anotaciones.mjs por atenderPuente: GET/POST /pc/anotaciones y
// GET /pc/anotaciones/imagen) y el recorte del programa (escritorio/area_captura.mjs + IPC capturarArea).
// HOME falso: la puente lee ~/.config/codestudio al importar, por eso el import es dinámico. Nada toca el HOME real.
import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const casaReal = os.homedir();
let puente, anot, casa, token;
const antes = {};

// PNG de verdad (2×2, RGBA) hecho a mano: firma, IHDR, IDAT y IEND con su CRC
function crc32(buf) {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return (~c) >>> 0;
}
function bloque(tipo, datos) {
  const largo = Buffer.alloc(4); largo.writeUInt32BE(datos.length);
  const cuerpo = Buffer.concat([Buffer.from(tipo, "latin1"), datos]), crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(cuerpo));
  return Buffer.concat([largo, cuerpo, crc]);
}
function pngPequeno(ancho = 2, alto = 2) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(ancho, 0); ihdr.writeUInt32BE(alto, 4); ihdr[8] = 8; ihdr[9] = 6;
  const filas = Buffer.alloc((ancho * 4 + 1) * alto, 0x7f); for (let y = 0; y < alto; y++) filas[y * (ancho * 4 + 1)] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), bloque("IHDR", ihdr), bloque("IDAT", zlib.deflateSync(filas)), bloque("IEND", Buffer.alloc(0))]);
}
const dataUrl = (buf, tipo = "image/png") => `data:${tipo};base64,${buf.toString("base64")}`;

function peticion({ metodo = "GET", rota = "/pc/anotaciones", tk = token, corpo }) {
  return {
    method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(typeof corpo === "string" ? corpo : JSON.stringify(corpo)); },
  };
}
async function llamarCrudo(opciones = {}) {
  const trozos = [];
  const res = { status: null, cabeceras: {}, writeHead(c, h = {}) { this.status = c; this.cabeceras = h; }, write(d) { trozos.push(Buffer.from(d)); }, end(d) { if (d) trozos.push(Buffer.from(d)); } };
  await puente.atenderPuente(peticion(opciones), res, { "Access-Control-Allow-Origin": "https://ejemplo.invalid" });
  return { status: res.status, cabeceras: res.cabeceras, cuerpo: Buffer.concat(trozos) };
}
async function llamar(opciones = {}) {
  const r = await llamarCrudo(opciones);
  return { status: r.status, cabeceras: r.cabeceras, cuerpo: JSON.parse(r.cuerpo.toString("utf8")) };
}
const accion = (corpo) => llamar({ metodo: "POST", corpo });
const lista = async () => (await llamar()).cuerpo.anotaciones;
const base = (extra = {}) => ({ accion: "crear", vista: "editor", selector: "#barra > button.guardar", etiqueta: "Guardar", texto: "Cambiar el color del botón",
  rect: { x: 10, y: 20.5, width: 120, height: 32 }, ventana: { width: 1280, height: 720 }, ...extra });
const modo = (f) => fs.statSync(f).mode & 0o777;
const imagenes = () => { try { return fs.readdirSync(anot.carpetaImagenes()); } catch { return []; } };

before(async () => {
  for (const k of ["HOME", "XDG_CONFIG_HOME"]) antes[k] = process.env[k];
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-anotaciones-casa-"));
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  token = crypto.randomBytes(32).toString("base64url");
  const config = path.join(casa, ".config", "codestudio", "puente.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {} }), { mode: 0o600 });
  puente = await import("../scripts/puente_pc.mjs");
  anot = await import("../scripts/anotaciones.mjs");
});
after(() => {
  for (const [k, v] of Object.entries(antes)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  fs.rmSync(casa, { recursive: true, force: true });
});
beforeEach(() => {
  fs.rmSync(anot.rutaAnotaciones(), { force: true });
  fs.rmSync(anot.rutaAnotaciones() + ".corrompido", { force: true });
  fs.rmSync(anot.carpetaImagenes(), { recursive: true, force: true });
});

test("todo queda en el HOME falso, nunca en el real", () => {
  assert.ok(anot.rutaAnotaciones().startsWith(casa + path.sep));
  assert.ok(anot.carpetaImagenes().startsWith(casa + path.sep));
  assert.equal(anot.rutaAnotaciones(), path.join(casa, ".config", "codestudio", "anotaciones.json"));
  assert.equal(anot.carpetaImagenes(), path.join(casa, ".local", "share", "codestudio", "anotaciones"));
  assert.notEqual(casa, casaReal);
});

test("sin token: 401 en las tres rutas", async () => {
  assert.equal((await llamar({ tk: null })).status, 401);
  assert.equal((await llamar({ tk: null, metodo: "POST", corpo: base() })).status, 401);
  assert.equal((await llamar({ tk: "x".repeat(40), rota: "/pc/anotaciones/imagen?id=an-0123456789abcdef" })).status, 401);
  assert.equal(fs.existsSync(anot.rutaAnotaciones()), false);
});

test("lista vacía y crear sin imagen: campos, id, 0600 y escritura atómica", async () => {
  assert.deepEqual((await llamar()).cuerpo, { anotaciones: [] });
  const r = await accion(base());
  assert.equal(r.status, 200);
  assert.match(r.cuerpo.id, /^an-[0-9a-f]{16}$/);
  assert.deepEqual(Object.keys(r.cuerpo), ["id"]);
  const [n] = await lista();
  assert.deepEqual(Object.keys(n).sort(), ["actualizada", "creada", "estado", "etiqueta", "id", "imagen", "rect", "selector", "texto", "ventana", "vista"]);
  assert.equal(n.id, r.cuerpo.id);
  assert.equal(n.vista, "editor"); assert.equal(n.selector, "#barra > button.guardar"); assert.equal(n.etiqueta, "Guardar");
  assert.equal(n.texto, "Cambiar el color del botón");
  assert.deepEqual(n.rect, { x: 10, y: 20.5, width: 120, height: 32 });
  assert.deepEqual(n.ventana, { width: 1280, height: 720 });
  assert.equal(n.imagen, false); assert.equal(n.estado, "abierta");
  assert.ok(Number.isFinite(n.creada) && n.creada === n.actualizada);
  assert.equal(modo(anot.rutaAnotaciones()), 0o600);
  assert.deepEqual(fs.readdirSync(path.dirname(anot.rutaAnotaciones())).filter((f) => f.includes(".tmp-")), [], "sin temporales");
  assert.deepEqual(imagenes(), []);
});

test("crear con PNG de verdad: se guarda 0600 y GET /imagen lo devuelve como image/png con nosniff", async () => {
  const png = pngPequeno(3, 2);
  const { cuerpo: { id } } = await accion(base({ imagen_base64: dataUrl(png) }));
  const [n] = await lista();
  assert.equal(n.imagen, true);
  const archivo = path.join(anot.carpetaImagenes(), `${id}.png`);
  assert.deepEqual(fs.readFileSync(archivo), png);
  assert.equal(modo(archivo), 0o600);
  const r = await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${id}` });
  assert.equal(r.status, 200);
  assert.equal(r.cabeceras["Content-Type"], "image/png");
  assert.equal(r.cabeceras["X-Content-Type-Options"], "nosniff");
  assert.equal(r.cabeceras["Cache-Control"], "no-store");
  assert.equal(r.cabeceras["Access-Control-Allow-Origin"], "https://ejemplo.invalid", "mantiene las cabeceras CORS de la puente");
  assert.deepEqual(r.cuerpo, png);
});

test("la imagen se rechaza si no es PNG de verdad (cabecera), si la data URL es otra o pasa de 6 MB", async () => {
  const png = pngPequeno();
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(64)]);
  const sinIhdr = Buffer.concat([png.subarray(0, 8), Buffer.alloc(40)]);
  const ihdrCero = Buffer.from(png); ihdrCero.writeUInt32BE(0, 16);
  const casos = [
    dataUrl(jpeg),                                   // contenido JPEG con prefijo PNG
    dataUrl(png, "image/jpeg"),                      // PNG con otro tipo
    dataUrl(png).replace("data:image/png", "data:image/svg+xml"),
    dataUrl(sinIhdr), dataUrl(ihdrCero), dataUrl(png.subarray(0, 20)),
    "data:image/png;base64,@@@@", "data:image/png;base64,", "data:image/png;base64,iVBORw0KGgo", png.toString("base64"), 12345, { a: 1 },
  ];
  for (const imagen_base64 of casos) {
    const r = await accion(base({ imagen_base64 }));
    assert.equal(r.status, 400, `debería rechazar ${String(imagen_base64).slice(0, 40)}`);
    assert.equal(r.cuerpo.error, "imagen");
  }
  // data URL con más de 6 MB (pero cuerpo dentro del límite de lectura): 400; cuerpo mucho más grande: 413
  const cuartetos = Math.floor((anot.MAX_DATA_URL - 22) / 4) + 1;   // una data URL apenas por encima de 6 MB
  const pasada = "data:image/png;base64," + (png.toString("base64").replace(/=/g, "A") + "A".repeat(cuartetos * 4)).slice(0, cuartetos * 4);
  assert.ok(pasada.length > anot.MAX_DATA_URL && pasada.length < anot.MAX_DATA_URL + 8);
  const r1 = await accion(base({ imagen_base64: pasada }));
  assert.equal(r1.status, 400); assert.equal(r1.cuerpo.error, "imagen");
  assert.equal((await accion(base({ imagen_base64: pasada + "A".repeat(200_000) }))).status, 413);
  assert.deepEqual(await lista(), [], "nada se guardó");
  assert.deepEqual(imagenes(), []);
});

test("una imagen PNG de casi 6 MB sí entra (el cuerpo puede pasar del límite general de la puente)", async () => {
  const png = Buffer.concat([pngPequeno(), crypto.randomBytes(4_400_000)]);   // datos de más tras el IEND: la cabecera sigue siendo PNG
  assert.ok(dataUrl(png).length > 5_800_000 && dataUrl(png).length <= anot.MAX_DATA_URL);
  const r = await accion(base({ imagen_base64: dataUrl(png) }));
  assert.equal(r.status, 200);
  assert.equal((await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${r.cuerpo.id}` })).cuerpo.length, png.length);
});

test("validación de tamaños y tipos de cada campo", async () => {
  const malos = [
    [{ vista: "v".repeat(41) }, "vista"], [{ vista: 3 }, "vista"],
    [{ selector: "s".repeat(601) }, "selector"], [{ selector: ["#a"] }, "selector"],
    [{ etiqueta: "e".repeat(201) }, "etiqueta"],
    [{ texto: "" }, "texto"], [{ texto: "   \n\t " }, "texto"], [{ texto: "t".repeat(4001) }, "texto"], [{ texto: null }, "texto"],
    [{ rect: null }, "rect"], [{ rect: { x: 1, y: 2, width: 3 } }, "rect"], [{ rect: { x: "1", y: 2, width: 3, height: 4 } }, "rect"],
    [{ rect: { x: 1, y: 2, width: -3, height: 4 } }, "rect"], [{ rect: { x: 1e9, y: 2, width: 3, height: 4 } }, "rect"], [{ rect: [1, 2, 3, 4] }, "rect"],
    [{ ventana: { width: 0, height: 720 } }, "ventana"], [{ ventana: { width: 1280 } }, "ventana"], [{ ventana: "1280x720" }, "ventana"],
  ];
  for (const [extra, campo] of malos) {
    const r = await accion(base(extra));
    assert.equal(r.status, 400, JSON.stringify(extra).slice(0, 60));
    assert.equal(r.cuerpo.error, "datos"); assert.equal(r.cuerpo.detalle, campo);
  }
  assert.equal((await accion({ accion: "otra" })).status, 400);
  assert.equal((await llamar({ metodo: "POST", corpo: "{no es json" })).status, 400);
  assert.equal((await llamar({ metodo: "POST", corpo: "[1,2]" })).status, 400);
  assert.deepEqual(await lista(), []);
  // los límites exactos entran; los saltos de línea del texto se conservan y los controles se quitan
  const r = await accion(base({ vista: "v".repeat(40), selector: "s".repeat(600), etiqueta: "e".repeat(200), texto: " a\r\nb\u0000c ".padEnd(4000, "x").slice(0, 4000) }));
  assert.equal(r.status, 200);
  const [n] = await lista();
  assert.equal(n.vista.length, 40); assert.equal(n.selector.length, 600); assert.equal(n.etiqueta.length, 200);
  assert.ok(n.texto.startsWith("a\nbc"));
  // vista, selector y etiqueta son opcionales (cadena vacía); una etiqueta con saltos de línea queda en una línea
  const r2 = await accion({ ...base({ etiqueta: "Botón\n  Guardar" }), vista: undefined, selector: undefined });
  const n2 = (await lista()).find((x) => x.id === r2.cuerpo.id);
  assert.equal(n2.vista, ""); assert.equal(n2.selector, ""); assert.equal(n2.etiqueta, "Botón Guardar");
});

test("editar, estado, borrar y limpiar_hechas (con las imágenes)", async () => {
  const a = (await accion(base({ texto: "primera", imagen_base64: dataUrl(pngPequeno()) }))).cuerpo.id;
  const b = (await accion(base({ texto: "segunda", imagen_base64: dataUrl(pngPequeno(4, 4)) }))).cuerpo.id;
  const c = (await accion(base({ texto: "tercera" }))).cuerpo.id;
  assert.deepEqual((await lista()).map((n) => n.id), [c, b, a], "las más recientes primero");

  const e = await accion({ accion: "editar", id: a, texto: "primera, corregida" });
  assert.equal(e.status, 200); assert.equal(e.cuerpo.ok, true);
  const na = (await lista()).find((n) => n.id === a);
  assert.equal(na.texto, "primera, corregida"); assert.ok(na.actualizada >= na.creada);
  assert.equal((await accion({ accion: "editar", id: a, texto: "" })).status, 400);

  assert.equal((await accion({ accion: "estado", id: b, estado: "hecha" })).status, 200);
  assert.equal((await accion({ accion: "estado", id: a, estado: "hecha" })).status, 200);
  assert.equal((await accion({ accion: "estado", id: a, estado: "abierta" })).status, 200);
  assert.equal((await accion({ accion: "estado", id: a, estado: "cerrada" })).status, 400);
  assert.deepEqual((await lista()).map((n) => n.estado), ["abierta", "hecha", "abierta"]);

  const l = await accion({ accion: "limpiar_hechas" });
  assert.deepEqual(l.cuerpo, { ok: true, borradas: 1 });
  assert.deepEqual((await lista()).map((n) => n.id), [c, a]);
  assert.deepEqual(imagenes(), [`${a}.png`], "la imagen de la hecha se borró");
  assert.equal((await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${b}` })).status, 404);

  assert.equal((await accion({ accion: "borrar", id: a })).status, 200);
  assert.deepEqual(imagenes(), []);
  assert.deepEqual((await lista()).map((n) => n.id), [c]);
  assert.equal((await accion({ accion: "borrar", id: a })).status, 404);
});

test("empate de milisegundo: la lista conserva el orden guardado, no ordena por el id aleatorio", async () => {
  // Regresión del fallo intermitente: tres notas con la misma «creada» y los ids
  // en orden contrario al guardado; ordenar por id las daría la vuelta.
  const ahora = Date.now();
  const nota = (id, texto) => ({ id, vista: "editor", selector: "", etiqueta: "", texto,
    rect: { x: 0, y: 0, width: 1, height: 1 }, ventana: { width: 800, height: 600 },
    imagen: false, estado: "abierta", creada: ahora, actualizada: ahora });
  const guardadas = [nota("an-0000000000000001", "tercera"), nota("an-0000000000000002", "segunda"),
    nota("an-ffffffffffffffff", "primera")];
  fs.mkdirSync(path.dirname(anot.rutaAnotaciones()), { recursive: true });
  fs.writeFileSync(anot.rutaAnotaciones(), JSON.stringify({ anotaciones: guardadas }));
  assert.deepEqual((await lista()).map((n) => n.texto), ["tercera", "segunda", "primera"]);
  // Y crear varias seguidas (pueden caer en el mismo milisegundo) sale al revés de crearlas.
  fs.rmSync(anot.rutaAnotaciones(), { force: true });
  const ids = [];
  for (const texto of ["uno", "dos", "tres", "cuatro", "cinco"]) ids.push((await accion(base({ texto }))).cuerpo.id);
  assert.deepEqual((await lista()).map((n) => n.id), [...ids].reverse(), "las más recientes primero");
});

test("ids: formato inválido → 400, inexistente → 404, y nunca se sale de la carpeta de imágenes", async () => {
  for (const id of ["", "an-123", "../../etc/passwd", "an-0123456789ABCDEF", "an-0123456789abcdef/../x", 7, null]) {
    for (const acc of ["editar", "borrar", "estado"]) {
      const r = await accion({ accion: acc, id, texto: "x", estado: "hecha" });
      assert.equal(r.status, 400, `${acc} ${id}`); assert.equal(r.cuerpo.detalle, "id");
    }
  }
  for (const id of ["", "..%2F..%2Fpuente", "an-0123456789abcdef.png", "an-0123456789abcdeg"])
    assert.equal((await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${id}` })).status, 400);
  assert.equal((await llamarCrudo({ rota: "/pc/anotaciones/imagen" })).status, 400);
  assert.equal((await accion({ accion: "editar", id: "an-0123456789abcdef", texto: "x" })).status, 404);
  assert.equal((await llamarCrudo({ rota: "/pc/anotaciones/imagen?id=an-0123456789abcdef" })).status, 404);
  // nota sin imagen: 404 aunque alguien deje un archivo con su nombre
  const { id } = (await accion(base())).cuerpo;
  fs.mkdirSync(anot.carpetaImagenes(), { recursive: true });
  fs.writeFileSync(path.join(anot.carpetaImagenes(), `${id}.png`), pngPequeno());
  assert.equal((await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${id}` })).status, 404);
  assert.equal((await llamar({ metodo: "POST", rota: `/pc/anotaciones/imagen?id=${id}` })).status, 405);
});

test("la imagen guardada que ya no es PNG no se sirve", async () => {
  const { id } = (await accion(base({ imagen_base64: dataUrl(pngPequeno()) }))).cuerpo;
  fs.writeFileSync(path.join(anot.carpetaImagenes(), `${id}.png`), "<script>alert(1)</script>");
  assert.equal((await llamarCrudo({ rota: `/pc/anotaciones/imagen?id=${id}` })).status, 404);
});

test("como mucho 300 notas", async () => {
  const ahora = Date.now();
  const notas = Array.from({ length: anot.MAX_NOTAS }, (_, i) => ({ id: "an-" + i.toString(16).padStart(16, "0"), vista: "v", selector: "", etiqueta: "",
    texto: `nota ${i}`, rect: { x: 0, y: 0, width: 1, height: 1 }, ventana: { width: 800, height: 600 }, imagen: false, estado: "abierta", creada: ahora - i, actualizada: ahora - i }));
  fs.mkdirSync(path.dirname(anot.rutaAnotaciones()), { recursive: true });
  fs.writeFileSync(anot.rutaAnotaciones(), JSON.stringify({ anotaciones: notas }));
  assert.equal((await lista()).length, 300);
  const r = await accion(base());
  assert.equal(r.status, 409); assert.equal(r.cuerpo.error, "limite");
  await accion({ accion: "borrar", id: notas[5].id });
  assert.equal((await accion(base())).status, 200);
  assert.equal((await lista()).length, 300);
});

test("archivo roto: copia .corrompido y lista vacía; entradas inválidas se descartan", async () => {
  fs.mkdirSync(path.dirname(anot.rutaAnotaciones()), { recursive: true });
  fs.writeFileSync(anot.rutaAnotaciones(), "{roto");
  assert.deepEqual(await lista(), []);
  assert.equal(fs.readFileSync(anot.rutaAnotaciones() + ".corrompido", "utf8"), "{roto");
  const buena = { id: "an-00000000000000aa", texto: "ok", rect: { x: 0, y: 0, width: 1, height: 1 }, ventana: { width: 1, height: 1 }, creada: 5, imagen: "si", estado: "rara" };
  fs.writeFileSync(anot.rutaAnotaciones(), JSON.stringify({ anotaciones: [buena, { ...buena }, { ...buena, id: "../x" }, { ...buena, id: "an-00000000000000bb", texto: "" }, null] }));
  const l = await lista();
  assert.equal(l.length, 1);
  assert.equal(l[0].imagen, false); assert.equal(l[0].estado, "abierta"); assert.equal(l[0].actualizada, 5);
});

// ---- el programa (Electron) ----
test("rectArea: CSS → DIP con el zoom, recorte a la ventana y límite de 4000", async () => {
  const { rectArea, MAX_AREA } = await import("../escritorio/area_captura.mjs");
  const v = { width: 1280, height: 720 };
  assert.equal(MAX_AREA, 4000);
  assert.deepEqual(rectArea({ x: 10, y: 20, width: 100, height: 50 }, 1, v), { x: 10, y: 20, width: 100, height: 50 });
  assert.deepEqual(rectArea({ x: 10.4, y: 20.6, width: 100, height: 50 }, 1.25, v), { x: 13, y: 25, width: 125, height: 64 }, "13→138 y 25→89 (floor y ceil)");
  assert.deepEqual(rectArea({ x: -20, y: 700, width: 100, height: 100 }, 1, v), { x: 0, y: 700, width: 80, height: 20 }, "recortado a la ventana");
  assert.equal(rectArea({ x: 2000, y: 10, width: 10, height: 10 }, 1, v), null, "fuera de la ventana");
  assert.equal(rectArea({ x: 0, y: 0, width: 4001, height: 10 }, 1, v), null);
  assert.equal(rectArea({ x: 0, y: 0, width: 0.5, height: 10 }, 1, v), null);
  assert.equal(rectArea({ x: 0, y: 0, width: NaN, height: 10 }, 1, v), null);
  assert.equal(rectArea({ x: "0", y: 0, width: 10, height: 10 }, 1, v), null);
  assert.equal(rectArea(null, 1, v), null);
  assert.deepEqual(rectArea({ x: 0, y: 0, width: 10, height: 10 }, NaN, v), { x: 0, y: 0, width: 10, height: 10 }, "zoom inválido → 1");
});

test("Electron: capturarArea en la precarga y en principal.mjs (delSitio, zoom, capturePage, PNG, null al fallar)", () => {
  const precarga = fs.readFileSync(path.join(raiz, "escritorio", "precarga.cjs"), "utf8");
  assert.match(precarga, /capturarArea: rect => ipcRenderer\.invoke\("codestudio:capturarArea"/);
  const principal = fs.readFileSync(path.join(raiz, "escritorio", "principal.mjs"), "utf8");
  assert.match(principal, /import \{ MAX_AREA, MAX_PNG_DATA_URL, rectArea \} from "\.\/area_captura\.mjs"/);
  const inicio = principal.indexOf('ipcMain.handle("codestudio:capturarArea"');
  assert.notEqual(inicio, -1);
  const cuerpo = principal.slice(inicio, principal.indexOf("\n});", inicio));
  assert.match(cuerpo, /if \(!delSitio\(evento\.senderFrame\?\.url\)\) return null/);
  assert.match(cuerpo, /rectArea\(rect, wc\.getZoomFactor\(\)/);
  assert.match(cuerpo, /wc\.capturePage\(r\)/);
  assert.match(cuerpo, /"data:image\/png;base64," \+ png\.toString\("base64"\)/);
  assert.match(cuerpo, /catch \{ return null; \}/);
  const paquete = JSON.parse(fs.readFileSync(path.join(raiz, "escritorio", "package.json"), "utf8"));
  assert.ok(paquete.build.files.includes("area_captura.mjs"), "el programa empaqueta area_captura.mjs");
  assert.match(fs.readFileSync(path.join(raiz, "escritorio", "copiar_scripts.mjs"), "utf8"), /"anotaciones\.mjs"/, "el programa empaqueta la puente nueva");
  assert.match(fs.readFileSync(path.join(raiz, "scripts", "puente_pc.mjs"), "utf8"), /atenderAnotaciones\(\{ req, res, cabeceras, ruta, url, responder \}\)/);
});
