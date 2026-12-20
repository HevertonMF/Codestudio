// Codestudio para Linux: una ventana propia con las telas del sitio y el ayudante del PC (vídeos, terminal, Git, IAs) incluido.
// Las telas son la copia de web/ que va dentro del programa, servida en 127.0.0.1 (telas_locales.mjs); /api/* no va a
// internet: lo atiende el ayudante del PC con el propio worker.js, una base SQLite local, el usuario local y la IA del PC
// (scripts/api_local.mjs). Lo que necesita el PC corre aquí dentro.
import { app, BaseWindow, WebContentsView, desktopCapturer, dialog, ipcMain, session, shell, webContents } from "electron";
import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { conectarFoco } from "./foco.mjs";
import { activarSinRed, resumenSinRed } from "./sin_red.mjs";   // funciona sin internet con la última copia
import { atenderIaLocal, iniciarIaLocal } from "./ia_local.mjs";   // la IA del programa es el Claude del PC
import { buscarActualizacion } from "./actualizar.mjs";   // se actualiza solo al abrir
import { SITIO_PREDETERMINADO, elegirSitio } from "./sitio.mjs";
import { anotarTelasLocales, carpetaTelas, crearDelSitio, elegirTelas } from "./telas_locales.mjs";   // las telas que van en el programa
import { PARTICION_NAVEGADOR, archivoNavegador, conectarNavegador, crearAlmacenNavegador, crearUrlPermitida, origenesProtegidos }
  from "./navegador.mjs";   // el navegador dentro del Editor (pestañas con <webview>)
import { MAX_AREA, MAX_PNG_DATA_URL, rectArea } from "./area_captura.mjs";   // «modo anotação»: el recorte pedido por la página   // CODESTUDIO_URL: solo https: (o http local en las pruebas)

const PRUEBA = process.env.CODESTUDIO_PRUEBA === "1";   // pruebas sin pantalla: ventana oculta
const SITIO = elegirSitio(process.env.CODESTUDIO_URL, { prueba: PRUEBA });
const ORIGEN_SITIO = new URL(SITIO).origin;
const AYUDANTE = "http://127.0.0.1:8790";
const CONFIG_PUENTE = path.join(os.homedir(), ".config", "codestudio", "puente.json");
const ARCHIVO_TELAS = path.join(os.homedir(), ".config", "codestudio", "telas_locales.json");
const AQUI = path.dirname(fileURLToPath(import.meta.url));

// Variante «solo Orquestación» (mismo código, otro producto): al compilarla va un modo.json en resources;
// en desarrollo se pide con CODESTUDIO_SOLO_ORQUESTACION=1. El programa completo no lleva modo.json.
const SOLO_ORQUESTACION = process.env.CODESTUDIO_SOLO_ORQUESTACION === "1" || (() => {
  try { return JSON.parse(fs.readFileSync(path.join(process.resourcesPath || "", "modo.json"), "utf8")).soloOrquestacion === true; }
  catch { return false; }
})();

app.setName(SOLO_ORQUESTACION ? "codestudio-orquestrador" : "codestudio");
// argumentos del usuario: sin el ejecutable, sin opciones (-…) y sin la carpeta del propio programa (con «electron .»);
// Chromium puede cambiar el orden en la segunda instancia, así que no se cuenta por posición
const argumentosUsuario = (argv, desde = process.cwd()) => argv.slice(1)
  .filter(a => a && !a.startsWith("-") && path.resolve(desde, a) !== app.getAppPath());
if (!buscarActualizacion(app, argumentosUsuario(process.argv)) && !app.requestSingleInstanceLock()) app.quit();
let ventana = null;
let vistaSitio = null;
const ALTO_BARRA = 42;

async function leerMusicaDeFoco() {
  const carpeta = path.join(app.getPath("music"), "CodeStudio - Foco");
  let entradas;
  try { entradas = await fs.promises.readdir(carpeta, { withFileTypes: true }); }
  catch (error) {
    if (error.code === "ENOENT" || error.code === "ENOTDIR") return [];
    throw error;
  }
  return entradas.filter(entrada => entrada.isFile() && /\.(mp3|m4a|aac|flac|wav|ogg|opus)$/i.test(entrada.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .map(entrada => ({ nombre: entrada.name, url: pathToFileURL(path.join(carpeta, entrada.name)).href }));
}

// ---- el ayudante: si ya corre (servicio codestudio-openscreen), se usa ese; si no, arranca aquí dentro ----
async function asegurarAyudante() {
  try {
    const r = await fetch(AYUDANTE + "/pc/hola", { signal: AbortSignal.timeout(1500), headers: { Origin: ORIGEN_SITIO } });
    if (r.ok) return "servicio";
  } catch {}
  try { await import(path.join(AQUI, "ayudante", "ayudante_openscreen.mjs")); return "programa"; }
  catch (e) { console.error("ayudante:", e.message); return null; }
}

// ---- puente.json (tokens y carpetas vinculadas): lectura que no pierde datos y escritura atómica ----
function leerConfigPuente() {
  let texto; try { texto = fs.readFileSync(CONFIG_PUENTE, "utf8"); } catch { return { tokens: [], proyectos: {} }; }
  try { return { tokens: [], proyectos: {}, ...JSON.parse(texto) }; }
  catch { try { if (!fs.existsSync(CONFIG_PUENTE + ".corrompido")) fs.copyFileSync(CONFIG_PUENTE, CONFIG_PUENTE + ".corrompido"); } catch {} return { tokens: [], proyectos: {} }; }
}
function guardarConfigPuente(c) {
  fs.mkdirSync(path.dirname(CONFIG_PUENTE), { recursive: true });
  const tmp = `${CONFIG_PUENTE}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, JSON.stringify(c, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, CONFIG_PUENTE);
}

// ---- token de la puente: el propio programa lo crea (la persona ya eligió abrir Codestudio en su PC) ----
let tokenPuente = null;
function crearTokenPuente() {
  const token = crypto.randomBytes(32).toString("base64url");
  let c = { tokens: [], proyectos: {} };
  c = leerConfigPuente();
  // mismo formato que la puente ({ h, creado }: vence a los 30 días); los antiguos (solo hash) los convierte la puente
  c.tokens = [...(c.tokens || []).slice(-4), { h: crypto.createHash("sha256").update(token).digest("hex"), creado: Date.now() }];
  guardarConfigPuente(c);
  return token;
}
// qué se abrió: las telas del programa (servidor propio en 127.0.0.1, ver telas_locales.mjs) o, con CODESTUDIO_URL, esa dirección
let telas = { modo: "sitio", url: SITIO, origenLocal: null, cerrar: async () => {} };
// en modo local, SOLO el servidor que abrió este programa (misma puerta exacta); si no, solo el sitio. Nada más.
const delSitio = crearDelSitio(ORIGEN_SITIO, () => telas.origenLocal);
ipcMain.handle("codestudio:token", evento => (delSitio(evento.senderFrame?.url) ? (tokenPuente ||= crearTokenPuente()) : null));

// ---- «Preparar para o exame»: qué hay guardado para funcionar sin internet ----
ipcMain.handle("codestudio:sinRed", evento => (delSitio(evento.senderFrame?.url) ? resumenSinRed() : null));

// ---- captura de la ventana (para mostrar la pantalla al Claude): JPEG en base64, como mucho 1600 px de ancho ----
ipcMain.handle("codestudio:capturar", async (evento, rect) => {
  if (!delSitio(evento.senderFrame?.url)) return null;
  const r = rect && ["x", "y", "width", "height"].every(k => Number.isFinite(rect[k])) && rect.width >= 8 && rect.height >= 8
    ? { x: Math.max(0, Math.round(rect.x)), y: Math.max(0, Math.round(rect.y)), width: Math.round(rect.width), height: Math.round(rect.height) } : undefined;
  let img = await evento.sender.capturePage(r);
  if (img.getSize().width > 1600) img = img.resize({ width: 1600, quality: "good" });
  return { tipo: "image/jpeg", datos: img.toJPEG(82).toString("base64") };
});

// ---- «modo anotação»: recorte de una parte de la ventana en PNG (data URL), o null si algo falla ----
// El rect llega en píxeles CSS de la ventana; capturePage los quiere en píxeles independientes del dispositivo (DIP), que con
// zoom en la página son CSS × factor de zoom (devicePixelRatio = escala de la pantalla × zoom; la escala ya la pone capturePage).
// Límite: 4000 × 4000 (CSS y en la imagen final); el PNG debe caber en la puente (≤ 6 MB como data URL).
ipcMain.handle("codestudio:capturarArea", async (evento, rect) => {
  try {
    if (!delSitio(evento.senderFrame?.url)) return null;
    const wc = evento.sender;
    if (wc !== vistaSitio?.webContents) return null;
    const { width: ancho, height: alto } = vistaSitio.getBounds();
    const r = rectArea(rect, wc.getZoomFactor(), { width: ancho, height: alto });
    if (!r) return null;
    let img = await wc.capturePage(r);
    if (img.isEmpty()) return null;
    let { width, height } = img.getSize();
    if (width > MAX_AREA || height > MAX_AREA) {
      const f = MAX_AREA / Math.max(width, height);
      img = img.resize({ width: Math.max(1, Math.floor(width * f)), height: Math.max(1, Math.floor(height * f)), quality: "good" });
    }
    // si el PNG no cabe en la puente, se reduce (hasta 4 veces) antes de rendirse
    for (let i = 0; i < 5; i++) {
      const png = img.toPNG(), largo = "data:image/png;base64,".length + Math.ceil(png.length / 3) * 4;
      if (png.length && largo <= MAX_PNG_DATA_URL) return "data:image/png;base64," + png.toString("base64");
      ({ width, height } = img.getSize());
      img = img.resize({ width: Math.max(1, Math.floor(width * 0.7)), height: Math.max(1, Math.floor(height * 0.7)), quality: "good" });
    }
    return null;
  } catch { return null; }
});

// ---- «Gravar tela»: la página pide las ventanas y pantallas del PC y elige una para su PRÓXIMO getDisplayMedia ----
// Sin elección (o si caducó), getDisplayMedia sigue entregando el marco del propio sitio (el vídeo automático).
// Audio del sistema solo donde Electron lo permite (Windows, «loopback»); el micrófono lo pide la página con getUserMedia.
// La lista solo se pide cuando la página la pide (botón «Escolher janela ou tela…»), nunca al abrir el diálogo.
// Wayland: NO se llama a desktopCapturer al listar (sin portal de screencast, p. ej. en Xvfb, Electron se cae con SIGSEGV,
// «ScreenCastPortal failed: 2»). Se devuelve { wayland: true, fuentes: [], sistema } y, si hay portal (sistema: true),
// la página puede elegir "sistema": el próximo getDisplayMedia abre el selector del propio sistema (xdg-desktop-portal).
// «Só a janela do Codestudio» (null) nunca pasa por desktopCapturer ni por el portal: usa el marco, como el vídeo automático.
// useSystemPicker de setDisplayMediaRequestHandler solo existe en macOS y sustituiría también el marco del vídeo automático,
// por eso no se activa: en Linux el selector del sistema es el portal que abre getSources dentro del manejador.
const WAYLAND = process.platform === "linux" && (process.env.XDG_SESSION_TYPE === "wayland" || !!process.env.WAYLAND_DISPLAY);
let fuentesListadas = new Map();   // id → DesktopCapturerSource de la última lista (solo se puede elegir de ahí)
let fuenteElegida = null;          // { fuente | sistema: true, contenidos, expira }
const quien = marco => { try { return webContents.fromFrame(marco)?.id ?? null; } catch { return null; } };
// ¿hay portal de screencast de verdad? (bus de sesión con org.freedesktop.portal.ScreenCast y un socket de Wayland vivo)
let portalCache;
function hayPortal() {
  if (!WAYLAND) return Promise.resolve(false);
  if (portalCache) return portalCache;
  const socket = process.env.WAYLAND_DISPLAY && path.resolve(process.env.XDG_RUNTIME_DIR || "/run/user/" + process.getuid?.(), process.env.WAYLAND_DISPLAY);
  let esSocket = false; try { esSocket = !!socket && fs.statSync(socket).isSocket(); } catch {}
  if (!esSocket) return (portalCache = Promise.resolve(false));
  return (portalCache = new Promise(ok => execFile("gdbus", ["introspect", "--session", "--dest", "org.freedesktop.portal.Desktop",
    "--object-path", "/org/freedesktop/portal/desktop"], { timeout: 3000 }, (e, salida) => ok(!e && String(salida).includes("org.freedesktop.portal.ScreenCast")))));
}
// Revisión Muse 7, R7-9: los títulos y miniaturas de las ventanas del PC solo salen tras un gesto del usuario
// (clic o tecla en la página). La precarga mira navigator.userActivation en su mundo aislado, que la página no
// puede falsificar (sin contextBridge no hay otra forma de llegar a este IPC), y manda { gesto: true } solo entonces.
// En Wayland la respuesta no lleva ninguna lista (solo si hay portal), así que no hace falta el gesto.
ipcMain.handle("codestudio:fuentesGrabacion", async (evento, opciones) => {
  if (!delSitio(evento.senderFrame?.url)) return null;
  const audioSistema = process.platform === "win32";
  if (WAYLAND) { fuentesListadas = new Map(); return { wayland: true, sistema: await hayPortal(), audioSistema, error: null, fuentes: [] }; }
  const conGesto = opciones?.gesto === true;
  if (!conGesto) { fuentesListadas = new Map(); return { wayland: false, sistema: false, audioSistema, error: "falta un gesto del usuario", fuentes: [] }; }
  let lista = [], error = null;
  try {
    lista = await Promise.race([
      desktopCapturer.getSources({ types: ["window", "screen"], thumbnailSize: { width: 240, height: 135 }, fetchWindowIcons: false }),
      new Promise((_, mal) => setTimeout(() => mal(new Error("tempo esgotado")), 20_000)),
    ]);
  } catch (e) { error = String(e?.message || e); }
  const propia = ventana?.getMediaSourceId?.();   // la ventana del propio programa no se ofrece (se grabaría a sí misma en espejo)
  lista = lista.filter(f => f.id !== propia);
  fuentesListadas = new Map(lista.map(f => [f.id, f]));
  return {
    wayland: false, sistema: false, audioSistema, error,
    fuentes: lista.map(f => ({ id: f.id, nombre: f.name, tipo: f.id.startsWith("screen:") ? "pantalla" : "ventana",
      miniatura: f.thumbnail && !f.thumbnail.isEmpty() ? f.thumbnail.toPNG().toString("base64") : null })),
  };
});
ipcMain.handle("codestudio:elegirFuente", async (evento, id) => {
  if (!delSitio(evento.senderFrame?.url)) return false;
  if (id === null || id === undefined || id === "") { fuenteElegida = null; return true; }   // volver al marco del programa
  if (id === "sistema") {   // selector del sistema (portal de Wayland), solo si existe de verdad
    if (!(await hayPortal())) return false;
    fuenteElegida = { sistema: true, contenidos: evento.sender.id, expira: Date.now() + 2 * 60_000 };
    return true;
  }
  const fuente = fuentesListadas.get(String(id));
  if (!fuente) return false;
  fuenteElegida = { fuente, contenidos: evento.sender.id, expira: Date.now() + 2 * 60_000 };
  return true;
});

// ---- abrir una carpeta desde el terminal («codestudio .», como «code .») ----
// La persona la eligió en su propio PC, así que se vincula a la puente directamente (mismo id que /pc/vincular)
let carpetaPendiente = null;
function carpetaDeArgumentos(argv, desde = process.cwd()) {
  for (const a of argumentosUsuario(argv, desde)) {
    try { const r = fs.realpathSync(path.resolve(desde, a)); if (fs.statSync(r).isDirectory()) return r; } catch {}
  }
  return null;
}
function vincularCarpeta(ruta) {
  let c = { tokens: [], proyectos: {} };
  c = leerConfigPuente();
  const id = crypto.createHash("sha1").update(ruta).digest("hex").slice(0, 12);
  c.proyectos[id] = { nombre: c.proyectos[id]?.nombre || path.basename(ruta) || ruta, ruta };
  guardarConfigPuente(c);
  return { id, nombre: c.proyectos[id].nombre, ruta };
}
ipcMain.handle("codestudio:carpetaPendiente", evento => {
  if (!delSitio(evento.senderFrame?.url)) return null;
  const v = carpetaPendiente; carpetaPendiente = null; return v;
});
{ const r = carpetaDeArgumentos(process.argv); if (r) carpetaPendiente = vincularCarpeta(r); }

// ---- «Abrir pasta de trabalho…» (layout del editor, L3): selector nativo de carpetas en la ventana del programa ----
// Se vincula por el mismo camino que «codestudio .» (vincularCarpeta, mismo id que /pc/vincular). Solo para el propio sitio.
// Este canal es de invoke (página → programa); el aviso «codestudio:abrirCarpeta» de la segunda instancia va por send
// (programa → página) y Electron los mantiene separados.
let dialogoCarpetaAbierto = false;
ipcMain.handle("codestudio:abrirCarpeta", async evento => {
  if (!delSitio(evento.senderFrame?.url) || dialogoCarpetaAbierto) return null;
  dialogoCarpetaAbierto = true;
  try {
    const opciones = { title: "Abrir pasta de trabalho", properties: ["openDirectory"], defaultPath: os.homedir() };
    const r = ventana && !ventana.isDestroyed() ? await dialog.showOpenDialog(ventana, opciones) : await dialog.showOpenDialog(opciones);
    if (r.canceled || !r.filePaths?.[0]) return null;
    const real = fs.realpathSync(r.filePaths[0]);
    return fs.statSync(real).isDirectory() ? vincularCarpeta(real) : null;
  } catch (e) { console.error("abrirCarpeta:", e.message); return null; }
  finally { dialogoCarpetaAbierto = false; }
});

// ---- micrófono, cámara y lectura del portapapeles: se pregunta a la persona (R7-10) ----
// Una pregunta por tipo y por sesión; la respuesta (sí o no) solo queda en memoria, al cerrar el programa se olvida.
const decisionesPermisos = new Map();   // "microfono" | "camara" | "portapapeles" → true/false
const preguntasPendientes = new Map();  // clave → Promise<boolean> (dos pedidos a la vez, una sola pregunta)
const TEXTOS_PERMISO = {
  microfono: "usar o microfone",
  camara: "usar a câmera",
  portapapeles: "ler a área de transferência (o que você copiou)",
};
function clavesConfirmables(permiso, detalles) {
  if (permiso === "clipboard-read") return ["portapapeles"];
  if (permiso !== "media") return null;
  const tipos = detalles?.mediaTypes?.length ? detalles.mediaTypes : ["audio", "video"];
  if (tipos.some(t => t !== "audio" && t !== "video")) return null;
  return [...new Set(tipos.map(t => (t === "video" ? "camara" : "microfono")))];
}
function preguntarPermiso(clave) {
  if (decisionesPermisos.has(clave)) return Promise.resolve(decisionesPermisos.get(clave));
  if (preguntasPendientes.has(clave)) return preguntasPendientes.get(clave);
  const opciones = {
    type: "question", buttons: ["Permitir", "Bloquear"], defaultId: 1, cancelId: 1, noLink: true,
    title: "Codestudio", message: `O site do Codestudio quer ${TEXTOS_PERMISO[clave]}.`,
    detail: "A resposta vale até fechar o programa.",
  };
  const pregunta = (ventana && !ventana.isDestroyed() ? dialog.showMessageBox(ventana, opciones) : dialog.showMessageBox(opciones))
    .then(r => r.response === 0, () => false)
    .then(si => { decisionesPermisos.set(clave, si); preguntasPendientes.delete(clave); return si; });
  preguntasPendientes.set(clave, pregunta);
  return pregunta;
}
async function confirmarPermisos(claves) {
  for (const clave of claves) if (!(await preguntarPermiso(clave))) return false;
  return true;
}

function crearVentana() {
  const marco = new BaseWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: !PRUEBA, frame: false,
    backgroundColor: "#111113", title: SOLO_ORQUESTACION ? "Codestudio Orquestrador" : "Codestudio", icon: path.join(AQUI, "build", "icon.png"),
  });
  const sitio = new WebContentsView({
    webPreferences: { preload: path.join(AQUI, "precarga.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false,
      additionalArguments: SOLO_ORQUESTACION ? ["--codestudio-solo-orquestacion"] : [],
      webviewTag: true },   // solo esta ventana: el navegador del Editor (navegador.mjs revisa cada webview antes de adjuntarlo)
  });
  const barra = new WebContentsView({
    webPreferences: { preload: path.join(AQUI, "barra_precarga.cjs"), partition: "persist:barra-codestudio",
      contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const contenidoSitio = sitio.webContents;
  const contenidoBarra = barra.webContents;
  barra.setBackgroundColor("#00000000");
  let listaVisible = false;
  ventana = marco;
  vistaSitio = sitio;
  marco.contentView.addChildView(sitio);
  marco.contentView.addChildView(barra);
  let pantallaCompletaHtml = false;
  function repartirVentana() {
    const [ancho, alto] = marco.getContentSize();
    const cabecera = marco.isFullScreen() || pantallaCompletaHtml ? 0 : ALTO_BARRA;
    barra.setVisible(cabecera > 0);
    barra.setBounds({ x: 0, y: 0, width: ancho, height: listaVisible ? alto : ALTO_BARRA });
    sitio.setBounds({ x: 0, y: cabecera, width: ancho, height: Math.max(0, alto - cabecera) });
  }
  for (const evento of ["resize", "enter-full-screen", "leave-full-screen"]) marco.on(evento, repartirVentana);
  contenidoSitio.on("enter-html-full-screen", () => { pantallaCompletaHtml = true; repartirVentana(); });
  contenidoSitio.on("leave-html-full-screen", () => { pantallaCompletaHtml = false; repartirVentana(); });
  const acciones = {
    minimizar: () => marco.minimize(),
    maximizar: () => marco.isMaximized() ? marco.unmaximize() : marco.maximize(),
    cerrar: () => marco.close(),
  };
  const esBarra = evento => evento.sender === contenidoBarra && evento.senderFrame === contenidoBarra.mainFrame;
  const cambiarLista = (evento, abierta) => {
    if (!esBarra(evento) || typeof abierta !== "boolean" || abierta === listaVisible) return;
    listaVisible = abierta;
    repartirVentana();
  };
  ipcMain.on("codestudio:lista-musica", cambiarLista);
  contenidoBarra.on("render-process-gone", () => { listaVisible = false; if (!marco.isDestroyed()) repartirVentana(); });
  conectarFoco(marco, contenidoBarra, contenidoSitio, esBarra, delSitio);
  ipcMain.handle("codestudio:musica-de-foco", evento => esBarra(evento) ? leerMusicaDeFoco() : []);
  const controlarVentana = (evento, accion) => {
    if (esBarra(evento) && Object.hasOwn(acciones, accion)) acciones[accion]();
  };
  ipcMain.on("codestudio:barra-ventana", controlarVentana);
  contenidoBarra.setWindowOpenHandler(() => ({ action: "deny" }));
  contenidoBarra.on("will-navigate", evento => evento.preventDefault());
  contenidoBarra.on("will-attach-webview", evento => evento.preventDefault());
  marco.on("close", evento => {
    if (contenidoSitio.isDestroyed()) return;
    evento.preventDefault();
    contenidoSitio.close({ waitForBeforeUnload: true });
  });
  contenidoSitio.once("destroyed", () => {
    setImmediate(() => { if (!marco.isDestroyed()) marco.close(); });
  });
  marco.once("closed", () => {
    ipcMain.removeListener("codestudio:barra-ventana", controlarVentana);
    ipcMain.removeListener("codestudio:lista-musica", cambiarLista);
    ipcMain.removeHandler("codestudio:musica-de-foco");
    if (!contenidoBarra.isDestroyed()) contenidoBarra.close();
    ventana = vistaSitio = null;
  });
  if (!PRUEBA) marco.maximize();
  repartirVentana();
  void contenidoBarra.loadFile(path.join(AQUI, "barra.html"));
  // navegador del Editor: webviews en su propia partición, sin precarga ni Node, solo http/https, nunca la puente ni las telas
  const desconectarNavegador = conectarNavegador({
    ipcMain, contenido: contenidoSitio, sesion: session.fromPartition(PARTICION_NAVEGADOR), esDelSitio: delSitio,
    urlPermitida: crearUrlPermitida(() => origenesProtegidos(new URL(AYUDANTE).port, [telas.origenLocal])),
    almacen: crearAlmacenNavegador(archivoNavegador()), descargas: app.getPath("downloads"),
  });
  marco.once("closed", desconectarNavegador);
  // enlaces de fuera del sitio (LinkedIn, GitHub, documentación…) se abren en el navegador
  contenidoSitio.setWindowOpenHandler(({ url }) => { if (!delSitio(url) && /^https?:/.test(url)) shell.openExternal(url); return { action: delSitio(url) ? "allow" : "deny" }; });
  contenidoSitio.on("will-navigate", (ev, url) => { if (!delSitio(url)) { ev.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  contenidoSitio.on("will-prevent-unload", evento => {
    const eleccion = dialog.showMessageBoxSync(ventana, {
      type: "warning",
      title: "Codestudio",
      message: "Há alterações sem salvar.",
      detail: "Volte ao editor para salvar suas alterações ou continue sem salvar.",
      buttons: ["Voltar ao editor", "Continuar sem salvar"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (eleccion === 1) evento.preventDefault();
  });
  void contenidoSitio.loadURL(telas.url);
  return marco;
}

app.whenReady().then(async () => {
  const s = session.defaultSession;
  // permisos solo para el propio sitio: carpetas del PC, escribir en el portapapeles, avisos y pantalla completa sin preguntar;
  // el marco del propio sitio para el vídeo (display-capture, ver abajo). Micrófono, cámara y LEER el portapapeles se
  // preguntan a la persona (R7-10, Revisión Muse 7): una vez por sesión, y la respuesta solo queda en memoria.
  const permitidos = new Set(["display-capture", "fileSystem", "clipboard-sanitized-write", "notifications", "fullscreen"]);
  s.setPermissionRequestHandler((wc, permiso, responder, detalles) => {
    if (!delSitio(detalles.requestingUrl || wc.getURL())) return responder(false);
    if (permitidos.has(permiso)) return responder(true);
    const claves = clavesConfirmables(permiso, detalles);
    if (!claves) return responder(false);
    confirmarPermisos(claves).then(responder, () => responder(false));
  });
  s.setPermissionCheckHandler((wc, permiso, origen, detalles) => {
    if (!delSitio(origen || wc?.getURL())) return false;
    if (permitidos.has(permiso)) return true;
    // consulta sin pedir: solo lo que la persona ya permitió en esta sesión
    if (permiso === "media") return decisionesPermisos.get(detalles?.mediaType === "video" ? "camara" : "microfono") === true;
    if (permiso === "clipboard-read") return decisionesPermisos.get("portapapeles") === true;
    return false;
  });
  // el vídeo automático graba la propia página (getDisplayMedia), sin preguntar qué pantalla:
  // se captura el marco del sitio directamente, así funciona igual en Wayland, X11 o sin pantalla
  // con «Gravar tela», el próximo getDisplayMedia de esa misma página recibe la fuente elegida (una sola vez)
  s.setDisplayMediaRequestHandler((peticion, responder) => {
    if (!peticion.frame || !delSitio(peticion.frame.url || peticion.securityOrigin)) return responder({});
    const elegida = fuenteElegida;
    if (elegida && elegida.expira > Date.now() && elegida.contenidos === quien(peticion.frame)) {
      fuenteElegida = null;
      if (elegida.sistema) {   // Wayland: getSources abre el selector del sistema y devuelve solo lo elegido (vacío = cancelado)
        desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 0, height: 0 } })
          .then(lista => responder(lista[0] ? { video: lista[0] } : {}), () => responder({}));
        return;
      }
      const r = { video: elegida.fuente };
      if (peticion.audioRequested && process.platform === "win32") r.audio = "loopback";
      return responder(r);
    }
    responder({ video: peticion.frame });
  });
  // sin internet: copia de lo público del sitio; el service worker de la web no se usa en el programa
  await s.clearStorageData({ storages: ["serviceworkers"] }).catch(() => {});
  activarSinRed(SITIO, process.env.CODESTUDIO_PRUEBA_SIN_RED === "1" ? ["https", "http"] : ["https"],
    (req, pasar) => atenderIaLocal(req, pasar, ORIGEN_SITIO));   // http solo en la prueba del modo sin internet con el servidor local
  // las telas del programa (siempre); con CODESTUDIO_URL aceptada, esa dirección como antes. /api/* va al ayudante local
  // (worker.js con SQLite, usuario local e IA del PC): nada va a internet
  telas = await elegirTelas({ sitio: SITIO, carpeta: carpetaTelas(AQUI), urlPrueba: SITIO !== SITIO_PREDETERMINADO ? SITIO : null,
    api: AYUDANTE });
  // la puente del PC (aquí dentro o el servicio aparte) acepta esa origen exacta, con su clave, mientras este programa viva
  anotarTelasLocales(ARCHIVO_TELAS, telas.origenLocal, process.pid, telas.clave);
  const modo = await asegurarAyudante();
  console.log("IA:", iniciarIaLocal() ? "Claude do PC" : "a da web (Claude não encontrado)");
  console.log("ayudante:", modo || "no disponible");
  crearVentana();
});
app.on("second-instance", (_e, argv, desde) => {
  const r = carpetaDeArgumentos(argv, desde);
  if (r && vistaSitio && !vistaSitio.webContents.isDestroyed()) vistaSitio.webContents.send("codestudio:abrirCarpeta", vincularCarpeta(r));
  else if (r) carpetaPendiente = vincularCarpeta(r);
  if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); }
});
app.on("window-all-closed", () => app.quit());
app.on("will-quit", () => { if (telas.origenLocal) anotarTelasLocales(ARCHIVO_TELAS, null); void telas.cerrar(); });
