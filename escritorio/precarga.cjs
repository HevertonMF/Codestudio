// Lo único que el sitio ve del programa: que está dentro de Codestudio para Linux y cómo pedir el acceso a la puente del PC
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("codestudioNativo", {
  version: "1.0.0",
  plataforma: "linux",
  obtenerToken: () => ipcRenderer.invoke("codestudio:token"),
  // captura de la ventana para mostrársela al Claude ({x, y, width, height} en píxeles de la página; sin rect, toda)
  capturar: rect => ipcRenderer.invoke("codestudio:capturar", rect),
  // «modo anotação»: recorte de la ventana como "data:image/png;base64,…" (o null si falla); { x, y, width, height } en
  // píxeles CSS de la ventana; el proceso principal los convierte a los de la pantalla (zoom y devicePixelRatio)
  capturarArea: rect => ipcRenderer.invoke("codestudio:capturarArea", rect && typeof rect === "object"
    ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null),
  // lo guardado para funcionar sin internet: { total, tamano, urls: [{ url, fecha, tamano }] }
  estadoSinRed: () => ipcRenderer.invoke("codestudio:sinRed"),
  // «Gravar tela»: { wayland, sistema, audioSistema, error, fuentes: [{ id, nombre, tipo: "pantalla"|"ventana", miniatura (PNG base64 o null) }] }
  // llamar SOLO al pulsar «Escolher janela ou tela…». En Wayland la lista viene vacía; si sistema es true,
  // elegirFuente("sistema") hace que el próximo getDisplayMedia abra el selector del propio sistema (portal)
  // la lista con títulos y miniaturas solo llega si la llamada viene de un clic o una tecla de la persona (R7-9):
  // la activación del usuario se mira aquí, en el mundo aislado de la precarga, donde la página no puede cambiarla
  fuentesGrabacion: () => ipcRenderer.invoke("codestudio:fuentesGrabacion", { gesto: navigator.userActivation?.isActive === true }),
  // la fuente para el PRÓXIMO getDisplayMedia (vale 2 min y una sola vez): id de la lista, "sistema" (Wayland con portal)
  // o null → el marco del programa («Só a janela do Codestudio», sin desktopCapturer ni portal)
  elegirFuente: id => ipcRenderer.invoke("codestudio:elegirFuente", id),
  // carpetas abiertas desde el terminal («codestudio .»)
  carpetaPendiente: () => ipcRenderer.invoke("codestudio:carpetaPendiente"),
  alAbrirCarpeta: llamada => { ipcRenderer.on("codestudio:abrirCarpeta", (_e, v) => llamada(v)); },
  // «Abrir pasta de trabalho…»: selector de carpetas del propio sistema en la ventana del programa; la carpeta elegida
  // queda vinculada a la puente (mismo id que /pc/vincular) → { id, nombre, ruta }, o null si se cancela
  abrirCarpeta: () => ipcRenderer.invoke("codestudio:abrirCarpeta"),
});

// Sin acceso al sitio, el programa abre las telas guardadas en el PC: un aviso discreto (abajo a la derecha, se puede cerrar).
// Lo pone la precarga (mundo aislado) con lo que dice el proceso principal; la página no cambia.
window.addEventListener("DOMContentLoaded", () => {
  ipcRenderer.invoke("codestudio:modoTelas").then(estado => {
    if (estado?.modo !== "local" || !estado.aviso || document.getElementById("codestudio-aviso-telas")) return;
    const aviso = document.createElement("div");
    aviso.id = "codestudio-aviso-telas";
    aviso.setAttribute("role", "status");
    aviso.style.cssText = "position:fixed;right:16px;bottom:16px;z-index:2147483646;display:flex;align-items:center;gap:10px;"
      + "max-width:min(420px,calc(100vw - 32px));padding:8px 8px 8px 14px;border-radius:999px;background:#1a1c2b;color:#e8e6f0;"
      + "border:1px solid rgba(224,168,74,.35);box-shadow:0 6px 24px rgba(0,0,0,.35);font:13px/1.35 system-ui,sans-serif;";
    const punto = document.createElement("span");
    punto.setAttribute("aria-hidden", "true");
    punto.style.cssText = "flex:none;width:8px;height:8px;border-radius:50%;background:#e0a84a;";
    const texto = document.createElement("span");
    texto.textContent = estado.aviso;
    const cerrar = document.createElement("button");
    cerrar.type = "button";
    cerrar.textContent = "×";
    cerrar.setAttribute("aria-label", "Fechar aviso");
    cerrar.title = "Fechar aviso";
    cerrar.style.cssText = "flex:none;width:26px;height:26px;border:0;border-radius:50%;background:transparent;color:inherit;"
      + "font:18px/1 system-ui,sans-serif;cursor:pointer;";
    cerrar.addEventListener("focus", () => { cerrar.style.outline = "2px solid #e0a84a"; cerrar.style.outlineOffset = "1px"; });
    cerrar.addEventListener("blur", () => { cerrar.style.outline = "none"; });
    cerrar.addEventListener("click", () => aviso.remove());
    aviso.append(punto, texto, cerrar);
    document.body.append(aviso);
  }, () => {});
});
