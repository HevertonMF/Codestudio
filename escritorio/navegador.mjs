// Navegador dentro del Editor del programa: pestañas con <webview> en la ventana de las telas.
// Este módulo no importa "electron" (las pruebas lo cargan con Node): principal.mjs le pasa lo que necesita.
// Seguridad: el webview corre en una partición propia ("persist:navegador-codestudio"), sin precarga, sin Node,
// aislado y en sandbox; solo carga http/https y nunca la puente del PC ni las telas del programa. Las ventanas nuevas
// (target=_blank, window.open) se abren como otra pestaña del navegador del editor, nunca como ventana de Electron.
// Favoritos e historial: ~/.config/codestudio/navegador.json (0600, escritura atómica), historial con límite.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PARTICION_NAVEGADOR = "persist:navegador-codestudio";
export const LIMITE_HISTORIAL = 2000;
export const LIMITE_FAVORITOS = 500;
const LARGO_URL = 4096, LARGO_TITULO = 300;
export const archivoNavegador = (inicio = os.homedir()) => path.join(inicio, ".config", "codestudio", "navegador.json");

// ---- dirección escrita en la barra → URL que se abre ----
// «example.com», «localhost:5000», «127.0.0.1:3000/x» y «http(s)://…» se abren; lo demás se busca en DuckDuckGo
export function normalizarDireccion(texto) {
  const t = String(texto ?? "").trim();
  if (!t) return null;
  const buscar = () => "https://duckduckgo.com/?q=" + encodeURIComponent(t);
  if (/\s/.test(t)) return buscar();
  if (/^https?:\/\//i.test(t)) {
    try { const u = new URL(t); return u.hostname ? u.href : buscar(); } catch { return buscar(); }
  }
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(t) && !/^localhost:/i.test(t)) return buscar();   // file:, javascript:, data:… nunca se abren
  const local = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0)(:\d{1,5})?(\/.*)?$/i.test(t);
  const dominio = /^([a-z0-9-]+\.)+[a-z]{2,}(:\d{1,5})?([/?#].*)?$/i.test(t) || /^(\d{1,3}\.){3}\d{1,3}(:\d{1,5})?([/?#].*)?$/.test(t);
  if (!local && !dominio) return buscar();
  try { return new URL((local ? "http://" : "https://") + t).href; } catch { return buscar(); }
}

// ---- qué puede cargar un webview: solo http/https, y nunca la puente del PC ni las telas del programa ----
// Bloco 4 (SEC-15): los servicios locales (localhost/127.0.0.0/8/::1/0.0.0.0) quedan bloqueados por defecto:
// una página web no puede usar el navegador del editor para hablar con Ollama, servidores de desarrollo ni
// paneles locales. Solo pasan los orígenes locales autorizados (los que la persona escribió en la barra, los de
// sus favoritos/historial o los puertos de demo/depuración que el programa pase como permitidos).
export const esHostLocalNavegador = host => {
  const h = String(host || "").toLowerCase().replace(/^\[|\]$/g, "");
  return h === "localhost" || h.endsWith(".localhost") || h === "::1" || h === "0.0.0.0" || /^127(?:\.\d{1,3}){3}$/.test(h);
};
export function crearUrlPermitida(origenesBloqueados = () => [], origenesLocalesPermitidos = () => []) {
  return (url, permitidosExtra) => {
    let u; try { u = new URL(String(url)); } catch { return false; }
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    if (u.username || u.password) return false;
    const bloqueados = [...origenesBloqueados()].filter(Boolean);
    if (bloqueados.includes(u.origin)) return false;
    if (esHostLocalNavegador(u.hostname)) {
      const permitidos = new Set([
        ...(typeof origenesLocalesPermitidos === "function" ? origenesLocalesPermitidos() : origenesLocalesPermitidos || []),
        ...(permitidosExtra || []),
      ].filter(Boolean));
      return permitidos.has(u.origin);
    }
    return true;
  };
}

// Orígenes de la puente del PC (todas sus formas locales) más los que se pasen (telas del programa, sitio)
export function origenesProtegidos(puerto, extra = []) {
  return [`http://127.0.0.1:${puerto}`, `http://localhost:${puerto}`, `http://[::1]:${puerto}`, `http://0.0.0.0:${puerto}`, ...extra];
}

// ---- «will-attach-webview»: devuelve true si se deja adjuntar (ya con las preferencias seguras) ----
export function prepararWebview(webPreferences, params, urlPermitida) {
  for (const clave of ["preload", "preloadURL"]) delete webPreferences[clave];
  Object.assign(webPreferences, {
    nodeIntegration: false, nodeIntegrationInSubFrames: false, nodeIntegrationInWorker: false,
    contextIsolation: true, sandbox: true, webSecurity: true, allowRunningInsecureContent: false,
    experimentalFeatures: false, enableBlinkFeatures: undefined, webviewTag: false, javascript: true,
    partition: PARTICION_NAVEGADOR,
  });
  if (params && typeof params === "object") {
    params.partition = PARTICION_NAVEGADOR;
    delete params.preload;
    // ventanas nuevas: sin allowpopups el webview las tira antes del setWindowOpenHandler, que siempre las niega
    // (y las abre como pestaña del navegador del editor); así nunca nace una ventana de Electron
    params.allowpopups = true;
  }
  return urlPermitida(params?.src);
}

// ---- favoritos e historial ----
const VENTANA_REDIRECCION = 5000;
const mismaPagina = (a, b) => { try { const x = new URL(a), y = new URL(b); return x.origin === y.origin && x.pathname === y.pathname; } catch { return false; } };
const limpiarTexto = (v, largo) => String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, largo);

export function crearAlmacenNavegador(archivo = archivoNavegador(), { limite = LIMITE_HISTORIAL, ahora = () => Date.now() } = {}) {
  function leer() {
    let datos;
    try { datos = JSON.parse(fs.readFileSync(archivo, "utf8")); } catch { datos = null; }
    const lista = v => (Array.isArray(v) ? v : []).filter(e => e && typeof e.url === "string" && /^https?:/i.test(e.url))
      .map(e => ({ url: e.url.slice(0, LARGO_URL), titulo: limpiarTexto(e.titulo, LARGO_TITULO), fecha: Number(e.fecha) || 0 }));
    return { favoritos: lista(datos?.favoritos).slice(0, LIMITE_FAVORITOS), historial: lista(datos?.historial).slice(0, limite) };
  }
  function guardar(datos) {
    fs.mkdirSync(path.dirname(archivo), { recursive: true, mode: 0o700 });
    const tmp = `${archivo}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    fs.writeFileSync(tmp, JSON.stringify({ version: 1, ...datos }), { mode: 0o600 });
    fs.chmodSync(tmp, 0o600);
    fs.renameSync(tmp, archivo);
  }
  const valida = url => typeof url === "string" && url.length <= LARGO_URL && /^https?:\/\//i.test(url);
  return {
    archivo,
    favoritos: () => leer().favoritos,
    // historial del más nuevo al más viejo; busqueda filtra por dirección o título (sin mayúsculas)
    historial(busqueda = "", maximo = limite) {
      const q = limpiarTexto(busqueda, 200).toLowerCase();
      const h = leer().historial;
      return (q ? h.filter(e => e.url.toLowerCase().includes(q) || e.titulo.toLowerCase().includes(q)) : h).slice(0, Math.max(0, maximo));
    },
    esFavorito: url => leer().favoritos.some(f => f.url === url),
    agregarFavorito(url, titulo) {
      if (!valida(url)) return false;
      const d = leer();
      d.favoritos = [{ url, titulo: limpiarTexto(titulo, LARGO_TITULO), fecha: ahora() }, ...d.favoritos.filter(f => f.url !== url)]
        .slice(0, LIMITE_FAVORITOS);
      guardar(d); return true;
    },
    quitarFavorito(url) {
      const d = leer(), antes = d.favoritos.length;
      d.favoritos = d.favoritos.filter(f => f.url !== url);
      if (d.favoritos.length !== antes) guardar(d);
      return d.favoritos.length !== antes;
    },
    // una visita: la misma dirección seguida solo actualiza la fecha (y el título si llega); una redirección o un cambio
    // de dirección dentro de la misma página (misma origen y ruta, menos de 5 s después) sustituye la entrada anterior
    visitar(url, titulo = "") {
      if (!valida(url)) return false;
      const d = leer(), primera = d.historial[0];
      if (primera && (primera.url === url || (ahora() - primera.fecha < VENTANA_REDIRECCION && mismaPagina(primera.url, url)))) {
        primera.url = url; primera.fecha = ahora();
        if (titulo) primera.titulo = limpiarTexto(titulo, LARGO_TITULO);
      }
      else d.historial.unshift({ url, titulo: limpiarTexto(titulo, LARGO_TITULO), fecha: ahora() });
      d.historial = d.historial.slice(0, limite);
      guardar(d); return true;
    },
    // el título llega después de la carga: se pone en la visita más reciente de esa dirección
    titular(url, titulo) {
      const d = leer(), e = d.historial.find(v => v.url === url);
      const nuevo = limpiarTexto(titulo, LARGO_TITULO);
      if (!e || !nuevo || e.titulo === nuevo) return false;
      e.titulo = nuevo;
      for (const f of d.favoritos) if (f.url === url && !f.titulo) f.titulo = nuevo;
      guardar(d); return true;
    },
    limpiarHistorial() { const d = leer(); d.historial = []; guardar(d); return true; },
  };
}

// ---- petición de una página del navegador (webRequest): la principal solo http/https permitida; las demás
// (imágenes, fetch, WebSocket…) nunca a la puente ni a las telas; data:, blob: y similares siguen como en cualquier navegador
export function peticionPermitida({ url, resourceType, referrer }, urlPermitida) {
  if (resourceType === "mainFrame") return urlPermitida(url);
  let u; try { u = new URL(String(url)); } catch { return false; }
  const red = { "ws:": "http:", "wss:": "https:", "http:": "http:", "https:": "https:" }[u.protocol];
  if (!red) return u.protocol !== "file:";
  const origen = `${red}//${u.host}`;
  // la propia app local autorizada puede pedir sus recursos/WebSocket en su mismo origen;
  // una página de fuera (referrer de otro origen) no puede saltar a un servicio local
  if (esHostLocalNavegador(u.hostname) && referrer) {
    try { if (new URL(String(referrer)).origin !== origen) return false; } catch { return false; }
  }
  return urlPermitida(`${origen}/`);
}

// ---- conexión con Electron (la llama principal.mjs con lo que necesita) ----
// contenido: webContents de las telas; esDelSitio(url): la misma regla que el resto de IPC; sesion: la de la partición
export function conectarNavegador({ ipcMain, contenido, sesion, esDelSitio, urlPermitida: urlPermitidaBase, almacen, descargas }) {
  // Bloco 4 (SEC-15): orígenes locales que la persona pidió (barra de dirección, favoritos o historial).
  // Solo viven en esta sesión del programa; una página web no puede añadir ninguno.
  const localesAutorizados = new Set();
  const autorizarLocal = url => {
    try { const u = new URL(String(url)); if (esHostLocalNavegador(u.hostname)) localesAutorizados.add(u.origin); } catch {}
  };
  const urlPermitida = url => urlPermitidaBase(url, localesAutorizados);
  // el webview solo se adjunta con preferencias seguras y una dirección permitida
  contenido.on("will-attach-webview", (evento, webPreferences, params) => {
    if (!prepararWebview(webPreferences, params, urlPermitida)) evento.preventDefault();
  });
  contenido.on("did-attach-webview", (_evento, invitado) => {
    // ventanas nuevas → otra pestaña del navegador del editor (nunca una ventana de Electron)
    invitado.setWindowOpenHandler(({ url }) => {
      if (urlPermitida(url) && !contenido.isDestroyed()) contenido.send("codestudio:navegador-nueva", url);
      return { action: "deny" };
    });
    const vigilar = (evento, url) => { if (!urlPermitida(url)) evento.preventDefault(); };
    invitado.on("will-navigate", vigilar);
    invitado.on("will-redirect", vigilar);
    invitado.on("did-navigate", (_e, url) => { try { almacen.visitar(url, invitado.getTitle()); } catch {} });
    invitado.on("did-navigate-in-page", (_e, url, principal) => { if (principal) try { almacen.visitar(url, invitado.getTitle()); } catch {} });
    invitado.on("page-title-updated", (_e, titulo) => { try { almacen.titular(invitado.getURL(), titulo); } catch {} });
  });
  // nada de permisos (cámara, micrófono, avisos, ubicación…) para las páginas del navegador
  sesion.setPermissionRequestHandler((_wc, permiso, responder) => responder(permiso === "clipboard-sanitized-write" || permiso === "fullscreen"));
  sesion.setPermissionCheckHandler((_wc, permiso) => permiso === "clipboard-sanitized-write" || permiso === "fullscreen");
  // tampoco por peticiones sueltas (fetch, imágenes…): la puente y las telas quedan fuera de alcance
  // la página principal de la pestaña solo http/https (también cuando se carga por código, que no pasa por will-navigate)
  sesion.webRequest.onBeforeRequest((detalles, responder) => responder({ cancel: !peticionPermitida(detalles, urlPermitida) }));
  // descargas: siempre se pregunta dónde guardar
  sesion.on("will-download", (_evento, item) => {
    item.setSaveDialogOptions({ title: "Salvar download", defaultPath: path.join(descargas, path.basename(item.getFilename() || "download")) });
  });
  // IPC de la página del programa (las páginas del webview no tienen precarga: no llegan aquí)
  ipcMain.handle("codestudio:navegador", (evento, accion, a, b) => {
    if (!esDelSitio(evento.senderFrame?.url) || evento.sender !== contenido) return null;
    switch (accion) {
      case "direccion": { const url = normalizarDireccion(a); if (url) autorizarLocal(url); return url; }
      case "permitida": return urlPermitida(a);
      case "favoritos": { const lista = almacen.favoritos(); for (const f of lista) autorizarLocal(f.url); return lista; }
      case "esFavorito": return almacen.esFavorito(String(a));
      case "agregarFavorito": return almacen.agregarFavorito(String(a), b);
      case "quitarFavorito": return almacen.quitarFavorito(String(a));
      case "historial": { const lista = almacen.historial(a, 500); for (const f of lista) autorizarLocal(f.url); return lista; }
      case "limpiarHistorial": return almacen.limpiarHistorial();
      default: return null;
    }
  });
  return () => ipcMain.removeHandler("codestudio:navegador");
}
