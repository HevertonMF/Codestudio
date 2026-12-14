const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("marcoCodestudio", {
  controlar: accion => ipcRenderer.send("codestudio:barra-ventana", accion),
});
