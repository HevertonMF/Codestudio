// Lo único que el sitio ve del programa: que está dentro de Codestudio para Linux y cómo pedir el acceso a la puente del PC
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("codestudioNativo", {
  version: "1.0.0",
  plataforma: "linux",
  obtenerToken: () => ipcRenderer.invoke("codestudio:token"),
});
