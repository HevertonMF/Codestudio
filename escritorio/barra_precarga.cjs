const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("marcoCodestudio", {
  cargarMusica: () => ipcRenderer.invoke("codestudio:musica-de-foco"),
  controlar: accion => ipcRenderer.send("codestudio:barra-ventana", accion),
});
