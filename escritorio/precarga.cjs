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
  // carpetas abiertas desde el terminal («codestudio .»)
  carpetaPendiente: () => ipcRenderer.invoke("codestudio:carpetaPendiente"),
  alAbrirCarpeta: llamada => { ipcRenderer.on("codestudio:abrirCarpeta", (_e, v) => llamada(v)); },
});
