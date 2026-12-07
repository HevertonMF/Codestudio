// Codestudio para Linux: una ventana propia con el sitio publicado y el ayudante del PC (vídeos, terminal, Git, IAs) incluido.
// El sitio se carga desde internet (siempre la última versión); lo que necesita el PC corre aquí dentro.
import { app, BrowserWindow, ipcMain, session, shell } from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { activarSinRed } from "./sin_red.mjs";   // funciona sin internet con la última copia
import { atenderIaLocal, iniciarIaLocal } from "./ia_local.mjs";   // la IA del programa es el Claude del PC

const SITIO = process.env.CODESTUDIO_URL || "https://treino-entrevista.hmfapps.workers.dev";
const ORIGEN_SITIO = new URL(SITIO).origin;
const AYUDANTE = "http://127.0.0.1:8790";
const CONFIG_PUENTE = path.join(os.homedir(), ".config", "codestudio", "puente.json");
const AQUI = path.dirname(fileURLToPath(import.meta.url));
const PRUEBA = process.env.CODESTUDIO_PRUEBA === "1";   // pruebas sin pantalla: ventana oculta

app.setName("codestudio");
if (!app.requestSingleInstanceLock()) app.quit();
let ventana = null;

// ---- el ayudante: si ya corre (servicio codestudio-openscreen), se usa ese; si no, arranca aquí dentro ----
async function asegurarAyudante() {
  try {
    const r = await fetch(AYUDANTE + "/pc/hola", { signal: AbortSignal.timeout(1500), headers: { Origin: ORIGEN_SITIO } });
    if (r.ok) return "servicio";
  } catch {}
  try { await import(path.join(AQUI, "ayudante", "ayudante_openscreen.mjs")); return "programa"; }
  catch (e) { console.error("ayudante:", e.message); return null; }
}

// ---- token de la puente: el propio programa lo crea (la persona ya eligió abrir Codestudio en su PC) ----
let tokenPuente = null;
function crearTokenPuente() {
  const token = crypto.randomBytes(32).toString("base64url");
  let c = { tokens: [], proyectos: {} };
  try { c = { tokens: [], proyectos: {}, ...JSON.parse(fs.readFileSync(CONFIG_PUENTE, "utf8")) }; } catch {}
  c.tokens = [...(c.tokens || []).slice(-4), crypto.createHash("sha256").update(token).digest("hex")];
  fs.mkdirSync(path.dirname(CONFIG_PUENTE), { recursive: true });
  fs.writeFileSync(CONFIG_PUENTE, JSON.stringify(c, null, 1), { mode: 0o600 });
  return token;
}
const delSitio = url => { try { return new URL(url).origin === ORIGEN_SITIO; } catch { return false; } };
ipcMain.handle("codestudio:token", evento => (delSitio(evento.senderFrame?.url) ? (tokenPuente ||= crearTokenPuente()) : null));

function crearVentana() {
  ventana = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600, show: !PRUEBA, autoHideMenuBar: true, backgroundColor: "#0d0e17",
    title: "Codestudio", icon: path.join(AQUI, "build", "icon.png"),
    webPreferences: { preload: path.join(AQUI, "precarga.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  if (!PRUEBA) ventana.maximize();
  // enlaces de fuera del sitio (LinkedIn, GitHub, documentación…) se abren en el navegador
  ventana.webContents.setWindowOpenHandler(({ url }) => { if (!delSitio(url) && /^https?:/.test(url)) shell.openExternal(url); return { action: delSitio(url) ? "allow" : "deny" }; });
  ventana.webContents.on("will-navigate", (ev, url) => { if (!delSitio(url)) { ev.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  ventana.loadURL(SITIO);
  return ventana;
}

app.whenReady().then(async () => {
  const s = session.defaultSession;
  // permisos solo para el propio sitio: micrófono/cámara para grabar, carpetas del PC, portapapeles y avisos
  const permitidos = new Set(["media", "display-capture", "fileSystem", "clipboard-read", "clipboard-sanitized-write", "notifications", "fullscreen"]);
  s.setPermissionRequestHandler((wc, permiso, responder, detalles) => responder(permitidos.has(permiso) && delSitio(detalles.requestingUrl || wc.getURL())));
  s.setPermissionCheckHandler((wc, permiso, origen) => permitidos.has(permiso) && delSitio(origen || wc?.getURL()));
  // el vídeo automático graba la propia página (getDisplayMedia), sin preguntar qué pantalla:
  // se captura el marco del sitio directamente, así funciona igual en Wayland, X11 o sin pantalla
  s.setDisplayMediaRequestHandler((peticion, responder) => {
    if (!peticion.frame || !delSitio(peticion.frame.url || peticion.securityOrigin)) return responder({});
    responder({ video: peticion.frame });
  });
  // sin internet: copia de lo público del sitio; el service worker de la web no se usa en el programa
  await s.clearStorageData({ storages: ["serviceworkers"] }).catch(() => {});
  activarSinRed(SITIO, process.env.CODESTUDIO_PRUEBA_SIN_RED === "1" ? ["https", "http"] : ["https"],
    (req, pasar) => atenderIaLocal(req, pasar, ORIGEN_SITIO));   // http solo en la prueba del modo sin internet con el servidor local
  const modo = await asegurarAyudante();
  console.log("IA:", iniciarIaLocal() ? "Claude do PC" : "a da web (Claude não encontrado)");
  console.log("ayudante:", modo || "no disponible");
  crearVentana();
});
app.on("second-instance", () => { if (ventana) { if (ventana.isMinimized()) ventana.restore(); ventana.focus(); } });
app.on("window-all-closed", () => app.quit());
