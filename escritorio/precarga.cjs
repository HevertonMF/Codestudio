// Lo único que el sitio ve del programa: que está dentro de Codestudio y cómo pedir el acceso a la puente del PC
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("codestudioNativo", {
  version: "1.0.0",
  plataforma: process.platform,
  // variante «solo Orquestación»: el proceso principal lo marca con un argumento propio (modo.json al compilar)
  soloOrquestacion: process.argv.includes("--codestudio-solo-orquestacion"),
  contextoFoco: proyecto => ipcRenderer.send("codestudio:foco-contexto", proyecto),
  registrarPruebasFoco: datos => ipcRenderer.send("codestudio:foco-pruebas", datos),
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
  // navegador del Editor: dirección escrita → URL (o búsqueda), favoritos e historial (~/.config/codestudio/navegador.json);
  // alNuevaPestana recibe las ventanas nuevas (target=_blank, window.open) de las páginas abiertas en él
  navegador: {
    direccion: texto => ipcRenderer.invoke("codestudio:navegador", "direccion", String(texto ?? "")),
    permitida: url => ipcRenderer.invoke("codestudio:navegador", "permitida", String(url ?? "")),
    favoritos: () => ipcRenderer.invoke("codestudio:navegador", "favoritos"),
    esFavorito: url => ipcRenderer.invoke("codestudio:navegador", "esFavorito", String(url ?? "")),
    agregarFavorito: (url, titulo) => ipcRenderer.invoke("codestudio:navegador", "agregarFavorito", String(url ?? ""), String(titulo ?? "")),
    quitarFavorito: url => ipcRenderer.invoke("codestudio:navegador", "quitarFavorito", String(url ?? "")),
    historial: busqueda => ipcRenderer.invoke("codestudio:navegador", "historial", String(busqueda ?? "")),
    limpiarHistorial: () => ipcRenderer.invoke("codestudio:navegador", "limpiarHistorial"),
    alNuevaPestana: llamada => { ipcRenderer.on("codestudio:navegador-nueva", (_e, url) => llamada(String(url))); },
  },
});
