// Navegador del Editor del programa (escritorio/navegador.mjs): dirección → URL o búsqueda, webview seguro
// («will-attach-webview»), peticiones bloqueadas, favoritos e historial en ~/.config/codestudio/navegador.json y el IPC.
// Sin Electron: se le pasan objetos falsos. HOME temporal por prueba.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LIMITE_HISTORIAL, PARTICION_NAVEGADOR, archivoNavegador, conectarNavegador, crearAlmacenNavegador, crearUrlPermitida,
  normalizarDireccion, origenesProtegidos, peticionPermitida, prepararWebview,
} from "../escritorio/navegador.mjs";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = rel => fs.readFileSync(path.join(raiz, rel), "utf8");
function homeTemporal(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-navegador-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const permitida = crearUrlPermitida(() => origenesProtegidos(8790, ["http://127.0.0.1:8793"]));

test("dirección: URLs, localhost:puerto y dominios se abren; el resto se busca en DuckDuckGo", () => {
  assert.equal(normalizarDireccion("https://example.com"), "https://example.com/");
  assert.equal(normalizarDireccion("  http://example.com/a?b=1 "), "http://example.com/a?b=1");
  assert.equal(normalizarDireccion("example.com"), "https://example.com/");
  assert.equal(normalizarDireccion("docs.python.org/3/library"), "https://docs.python.org/3/library");
  assert.equal(normalizarDireccion("localhost:5000"), "http://localhost:5000/");
  assert.equal(normalizarDireccion("localhost"), "http://localhost/");
  assert.equal(normalizarDireccion("127.0.0.1:3000/api"), "http://127.0.0.1:3000/api");
  assert.equal(normalizarDireccion("192.168.0.10:8080"), "https://192.168.0.10:8080/");
  const busca = q => "https://duckduckgo.com/?q=" + encodeURIComponent(q);
  assert.equal(normalizarDireccion("como usar map em python"), busca("como usar map em python"));
  assert.equal(normalizarDireccion("python"), busca("python"));
  assert.equal(normalizarDireccion("file:///etc/passwd"), busca("file:///etc/passwd"));
  assert.equal(normalizarDireccion("javascript:alert(1)"), busca("javascript:alert(1)"));
  assert.equal(normalizarDireccion("data:text/html,<b>x</b>"), busca("data:text/html,<b>x</b>"));
  assert.equal(normalizarDireccion(""), null);
  assert.equal(normalizarDireccion("   "), null);
});

test("URL permitida: solo http/https, nunca la puente (8790) ni las telas del programa; localhost solo autorizado (Bloco 4)", () => {
  assert.ok(permitida("https://example.com/"));
  assert.equal(permitida("http://localhost:5000/"), false);
  const conLocal = crearUrlPermitida(() => origenesProtegidos(8790), () => ["http://localhost:5000"]);
  assert.ok(conLocal("http://localhost:5000/"));
  for (const mala of ["file:///etc/passwd", "javascript:alert(1)", "data:text/html,x", "about:blank", "chrome://gpu",
    "devtools://devtools/x", "http://127.0.0.1:8790/pc/hola", "http://localhost:8790/", "http://[::1]:8790/",
    "http://127.0.0.1:8793/index.html", "https://usuario:clave@example.com/", "nada", "", undefined])
    assert.equal(permitida(mala), false, String(mala));
});

test("will-attach-webview: borra la precarga, fuerza aislamiento, sandbox y partición; rechaza file:, javascript: y la puente", () => {
  const pref = { preload: "/tmp/malo.js", preloadURL: "file:///tmp/malo.js", nodeIntegration: true, contextIsolation: false,
    sandbox: false, webSecurity: false, partition: "persist:barra-codestudio", webviewTag: true };
  const params = { src: "https://example.com/", partition: "", preload: "file:///tmp/malo.js", allowpopups: "true" };
  assert.equal(prepararWebview(pref, params, permitida), true);
  assert.equal("preload" in pref, false);
  assert.equal("preloadURL" in pref, false);
  assert.equal("preload" in params, false);
  assert.equal(pref.nodeIntegration, false);
  assert.equal(pref.nodeIntegrationInSubFrames, false);
  assert.equal(pref.contextIsolation, true);
  assert.equal(pref.sandbox, true);
  assert.equal(pref.webSecurity, true);
  assert.equal(pref.webviewTag, false);
  assert.equal(pref.partition, PARTICION_NAVEGADOR);
  assert.equal(params.partition, PARTICION_NAVEGADOR);
  assert.equal(params.allowpopups, true, "las ventanas nuevas llegan al setWindowOpenHandler (que siempre niega)");
  for (const src of ["file:///etc/passwd", "javascript:alert(1)", "about:blank", "", undefined, "http://127.0.0.1:8790/"]) {
    const p = { preload: "/tmp/x.js" };
    assert.equal(prepararWebview(p, { src }, permitida), false, String(src));
    assert.equal("preload" in p, false);
  }
  assert.equal(prepararWebview({}, null, permitida), false);
});

test("peticiones del navegador: la página principal solo http/https; nada (ni WebSocket) llega a la puente ni a las telas", () => {
  assert.ok(peticionPermitida({ url: "https://example.com/", resourceType: "mainFrame" }, permitida));
  assert.equal(peticionPermitida({ url: "file:///etc/hostname", resourceType: "mainFrame" }, permitida), false);
  assert.equal(peticionPermitida({ url: "http://127.0.0.1:8790/pc/hola", resourceType: "xhr" }, permitida), false);
  assert.equal(peticionPermitida({ url: "ws://127.0.0.1:8790/pc/terminal", resourceType: "webSocket" }, permitida), false);
  assert.equal(peticionPermitida({ url: "http://127.0.0.1:8793/datos.js", resourceType: "script" }, permitida), false);
  assert.equal(peticionPermitida({ url: "file:///etc/hostname", resourceType: "image" }, permitida), false);
  assert.ok(peticionPermitida({ url: "https://cdn.example.com/a.js", resourceType: "script" }, permitida));
  assert.ok(peticionPermitida({ url: "wss://example.com/socket", resourceType: "webSocket" }, permitida));
  assert.ok(peticionPermitida({ url: "data:image/png;base64,AAAA", resourceType: "image" }, permitida));
});

test("favoritos: agregar, no repetir, quitar; archivo 0600 en ~/.config/codestudio/navegador.json", t => {
  const home = homeTemporal(t), archivo = archivoNavegador(home);
  assert.equal(archivo, path.join(home, ".config", "codestudio", "navegador.json"));
  const a = crearAlmacenNavegador(archivo);
  assert.deepEqual(a.favoritos(), []);
  assert.ok(a.agregarFavorito("https://example.com/", "Example Domain"));
  assert.ok(a.agregarFavorito("https://developer.mozilla.org/", "MDN"));
  assert.ok(a.agregarFavorito("https://example.com/", "Example de novo"));
  assert.equal(a.agregarFavorito("file:///etc/passwd", "x"), false);
  assert.equal(a.agregarFavorito("javascript:alert(1)", "x"), false);
  assert.deepEqual(a.favoritos().map(f => [f.url, f.titulo]), [["https://example.com/", "Example de novo"], ["https://developer.mozilla.org/", "MDN"]]);
  assert.ok(a.esFavorito("https://example.com/"));
  assert.ok(a.quitarFavorito("https://example.com/"));
  assert.equal(a.quitarFavorito("https://example.com/"), false);
  assert.equal(a.esFavorito("https://example.com/"), false);
  assert.equal(fs.statSync(archivo).mode & 0o777, 0o600);
  assert.deepEqual(fs.readdirSync(path.dirname(archivo)).filter(n => n.includes(".tmp-")), [], "sin restos de la escritura atómica");
});

test("historial: más nuevo primero, la misma dirección seguida no se repite, título después, búsqueda y limpiar", t => {
  const home = homeTemporal(t);
  let reloj = 1000;
  const a = crearAlmacenNavegador(archivoNavegador(home), { ahora: () => reloj++ });
  a.visitar("https://example.com/", "");
  a.visitar("https://example.com/", "");
  a.titular("https://example.com/", "Example Domain");
  a.visitar("https://duckduckgo.com/?q=python", "python at DuckDuckGo");
  assert.equal(a.visitar("file:///etc/passwd"), false);
  const h = a.historial();
  assert.deepEqual(h.map(e => e.url), ["https://duckduckgo.com/?q=python", "https://example.com/"]);
  assert.equal(h[1].titulo, "Example Domain");
  assert.equal(h[1].fecha, 1001);
  assert.deepEqual(a.historial("EXAMPLE").map(e => e.url), ["https://example.com/"]);
  assert.deepEqual(a.historial("duckduckgo").map(e => e.titulo), ["python at DuckDuckGo"]);
  assert.ok(a.limpiarHistorial());
  assert.deepEqual(a.historial(), []);
});

test("historial: redirecciones seguidas en la misma página (p. ej. la búsqueda de DuckDuckGo) quedan en una sola entrada", t => {
  let reloj = 10_000;
  const a = crearAlmacenNavegador(archivoNavegador(homeTemporal(t)), { ahora: () => reloj });
  a.visitar("https://duckduckgo.com/?q=como%20usar%20map");
  reloj += 300; a.visitar("https://duckduckgo.com/?q=como+usar+map");
  reloj += 300; a.visitar("https://duckduckgo.com/?q=como+usar+map&ia=web", "como usar map at DuckDuckGo");
  assert.deepEqual(a.historial().map(e => [e.url, e.titulo]), [["https://duckduckgo.com/?q=como+usar+map&ia=web", "como usar map at DuckDuckGo"]]);
  reloj += 60_000; a.visitar("https://duckduckgo.com/?q=outra");   // mucho después: visita nueva
  reloj += 300; a.visitar("https://duckduckgo.com/sobre");          // otra ruta: visita nueva
  assert.deepEqual(a.historial().map(e => e.url), ["https://duckduckgo.com/sobre", "https://duckduckgo.com/?q=outra", "https://duckduckgo.com/?q=como+usar+map&ia=web"]);
});

test(`historial con límite (${LIMITE_HISTORIAL} entradas): las más viejas salen`, t => {
  const home = homeTemporal(t), archivo = archivoNavegador(home);
  const a = crearAlmacenNavegador(archivo);
  // escribe 2050 visitas de una vez (como si fuera un archivo viejo grande) y una nueva por la API
  const viejo = Array.from({ length: LIMITE_HISTORIAL + 50 }, (_, i) => ({ url: `https://e.com/${i}`, titulo: "", fecha: i }));
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify({ version: 1, favoritos: [], historial: viejo }));
  a.visitar("https://nuevo.example/", "Nuevo");
  const h = JSON.parse(fs.readFileSync(archivo, "utf8")).historial;
  assert.equal(h.length, LIMITE_HISTORIAL);
  assert.equal(h[0].url, "https://nuevo.example/");
  assert.equal(h.at(-1).url, `https://e.com/${LIMITE_HISTORIAL - 2}`);
  // con límite pequeño también
  const b = crearAlmacenNavegador(archivoNavegador(homeTemporal(t)), { limite: 3 });
  for (let i = 0; i < 10; i++) b.visitar(`https://b.com/${i}`);
  assert.deepEqual(b.historial().map(e => e.url), ["https://b.com/9", "https://b.com/8", "https://b.com/7"]);
});

test("archivo dañado o con entradas raras: se lee como vacío y no rompe", t => {
  const home = homeTemporal(t), archivo = archivoNavegador(home);
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, "{ esto no es json");
  const a = crearAlmacenNavegador(archivo);
  assert.deepEqual(a.historial(), []);
  fs.writeFileSync(archivo, JSON.stringify({ favoritos: [{ url: "javascript:alert(1)" }, null, 3, { url: "https://ok.com/", titulo: "a\u0000b" }] }));
  assert.deepEqual(a.favoritos().map(f => [f.url, f.titulo]), [["https://ok.com/", "a b"]]);
});

// ---- conexión con Electron (objetos falsos) ----
function electronFalso() {
  const manejadores = new Map();
  const ipcMain = { handle: (c, f) => manejadores.set(c, f), removeHandler: c => manejadores.delete(c) };
  const contenido = Object.assign(new EventEmitter(), { enviados: [], isDestroyed: () => false, send(c, v) { this.enviados.push([c, v]); } });
  const sesion = Object.assign(new EventEmitter(), {
    setPermissionRequestHandler(f) { this.pedir = f; }, setPermissionCheckHandler(f) { this.consultar = f; },
    webRequest: { onBeforeRequest(f) { sesion.antes = f; } },
  });
  return { manejadores, ipcMain, contenido, sesion };
}

test("conexión: webview seguro, ventanas nuevas como pestaña, historial al navegar, permisos negados, descargas preguntan", t => {
  const home = homeTemporal(t);
  const { manejadores, ipcMain, contenido, sesion } = electronFalso();
  const almacen = crearAlmacenNavegador(archivoNavegador(home));
  const desconectar = conectarNavegador({ ipcMain, contenido, sesion, esDelSitio: u => String(u).startsWith("http://127.0.0.1:8793/"),
    urlPermitida: permitida, almacen, descargas: path.join(home, "Downloads") });
  // will-attach-webview
  let bloqueado = false;
  const pref = { preload: "/x.js", nodeIntegration: true };
  contenido.emit("will-attach-webview", { preventDefault: () => { bloqueado = true; } }, pref, { src: "https://example.com/" });
  assert.equal(bloqueado, false); assert.equal(pref.preload, undefined); assert.equal(pref.nodeIntegration, false);
  contenido.emit("will-attach-webview", { preventDefault: () => { bloqueado = true; } }, {}, { src: "file:///etc/passwd" });
  assert.equal(bloqueado, true);
  // el invitado
  const invitado = Object.assign(new EventEmitter(), { titulo: "Example Domain", url: "https://example.com/",
    getTitle() { return this.titulo; }, getURL() { return this.url; }, setWindowOpenHandler(f) { this.abrir = f; } });
  contenido.emit("did-attach-webview", {}, invitado);
  assert.deepEqual(invitado.abrir({ url: "https://example.org/" }), { action: "deny" });
  assert.deepEqual(invitado.abrir({ url: "file:///etc/passwd" }), { action: "deny" });
  assert.deepEqual(contenido.enviados, [["codestudio:navegador-nueva", "https://example.org/"]]);
  let navegacion = false;
  invitado.emit("will-navigate", { preventDefault: () => { navegacion = true; } }, "file:///etc/passwd");
  assert.equal(navegacion, true);
  invitado.emit("did-navigate", {}, "https://example.com/");
  invitado.emit("page-title-updated", {}, "Example Domain (título)");
  assert.deepEqual(almacen.historial().map(e => [e.url, e.titulo]), [["https://example.com/", "Example Domain (título)"]]);
  // permisos y peticiones
  let respuesta; sesion.pedir(null, "media", r => { respuesta = r; }); assert.equal(respuesta, false);
  sesion.pedir(null, "geolocation", r => { respuesta = r; }); assert.equal(respuesta, false);
  assert.equal(sesion.consultar(null, "notifications"), false);
  sesion.antes({ url: "http://127.0.0.1:8790/pc/hola", resourceType: "xhr" }, r => { respuesta = r; });
  assert.deepEqual(respuesta, { cancel: true });
  sesion.antes({ url: "https://example.com/", resourceType: "mainFrame" }, r => { respuesta = r; });
  assert.deepEqual(respuesta, { cancel: false });
  // descargas: siempre con diálogo
  let opciones; sesion.emit("will-download", {}, { getFilename: () => "../../informe.pdf", setSaveDialogOptions(o) { opciones = o; } });
  assert.equal(opciones.defaultPath, path.join(home, "Downloads", "informe.pdf"));
  // IPC: solo la página del programa (el mismo webContents y su origen)
  const ipc = manejadores.get("codestudio:navegador");
  const deLaPagina = { sender: contenido, senderFrame: { url: "http://127.0.0.1:8793/index.html" } };
  assert.equal(ipc(deLaPagina, "direccion", "localhost:5000"), "http://localhost:5000/");
  assert.equal(ipc(deLaPagina, "agregarFavorito", "https://example.com/", "Example"), true);
  assert.equal(ipc(deLaPagina, "favoritos").length, 1);
  assert.equal(ipc({ sender: invitado, senderFrame: { url: "http://127.0.0.1:8793/" } }, "favoritos"), null);
  assert.equal(ipc({ sender: contenido, senderFrame: { url: "https://example.com/" } }, "favoritos"), null);
  assert.equal(ipc(deLaPagina, "limpiarHistorial"), true);
  assert.deepEqual(ipc(deLaPagina, "historial", ""), []);
  assert.equal(ipc(deLaPagina, "inventada"), null);
  desconectar();
  assert.equal(manejadores.has("codestudio:navegador"), false);
});

test("programa: webviewTag solo en la ventana del sitio; la barra sigue bloqueando webviews; módulo empaquetado", () => {
  const p = leer("escritorio/principal.mjs");
  assert.equal((p.match(/webviewTag: true/g) || []).length, 1);
  const sitio = p.slice(p.indexOf("const sitio = new WebContentsView"), p.indexOf("const barra = new WebContentsView"));
  assert.match(sitio, /webviewTag: true/);
  assert.match(p, /contenidoBarra\.on\("will-attach-webview", evento => evento\.preventDefault\(\)\)/);
  assert.match(p, /conectarNavegador\(\{/);
  assert.ok(JSON.parse(leer("escritorio/package.json")).build.files.includes("navegador.mjs"));
  const precarga = leer("escritorio/precarga.cjs");
  assert.match(precarga, /navegador: \{/);
  assert.doesNotMatch(precarga.slice(precarga.indexOf("navegador: {")), /obtenerToken|codestudio:token/);
});
