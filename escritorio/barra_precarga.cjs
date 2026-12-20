const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("marcoCodestudio", {
  listaMusica: abierta => ipcRenderer.send("codestudio:lista-musica", abierta === true),
  abrirMenuFoco: () => ipcRenderer.send("codestudio:foco-menu"),
  alCambiarFoco: llamada => { ipcRenderer.on("codestudio:foco-estado", (_evento, fin) => llamada(fin)); },
  rutaArchivo: archivo => webUtils.getPathForFile(archivo),
  cargarMusica: () => ipcRenderer.invoke("codestudio:musica-de-foco"),
  controlar: accion => ipcRenderer.send("codestudio:barra-ventana", accion),
});
