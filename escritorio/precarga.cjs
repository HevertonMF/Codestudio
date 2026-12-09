// Lo único que el sitio ve del programa: que está dentro de Codestudio para Linux y cómo pedir el acceso a la puente del PC
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("codestudioNativo", {
  version: "1.0.0",
  plataforma: "linux",
  obtenerToken: () => ipcRenderer.invoke("codestudio:token"),
  // captura de la ventana para mostrársela al Claude ({x, y, width, height} en píxeles de la página; sin rect, toda)
  capturar: rect => ipcRenderer.invoke("codestudio:capturar", rect),
  // lo guardado para funcionar sin internet: { total, tamano, urls: [{ url, fecha, tamano }] }
  estadoSinRed: () => ipcRenderer.invoke("codestudio:sinRed"),
  // «Gravar tela»: { wayland, audioSistema, error, fuentes: [{ id, nombre, tipo: "pantalla"|"ventana", miniatura (PNG base64 o null) }] }
  // lista vacía (Wayland sin portal, selección cancelada…) → grabar el marco del propio programa, como el vídeo automático
  fuentesGrabacion: () => ipcRenderer.invoke("codestudio:fuentesGrabacion"),
  // la fuente para el PRÓXIMO getDisplayMedia (vale 2 min y una sola vez); null → volver al marco del programa
  elegirFuente: id => ipcRenderer.invoke("codestudio:elegirFuente", id),
  // carpetas abiertas desde el terminal («codestudio .»)
  carpetaPendiente: () => ipcRenderer.invoke("codestudio:carpetaPendiente"),
  alAbrirCarpeta: llamada => { ipcRenderer.on("codestudio:abrirCarpeta", (_e, v) => llamada(v)); },
});
