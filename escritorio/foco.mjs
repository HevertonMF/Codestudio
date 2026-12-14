import { dialog, ipcMain, Menu } from "electron";

export function conectarFoco(marco, barra, sitio, esBarra, delSitio) {
  let proyecto = null;
  let sesion = null;
  let temporizador;
  let menu;

  const esSitio = evento => evento.sender === sitio && evento.senderFrame === sitio.mainFrame && delSitio(evento.senderFrame.url);
  const recortar = (valor, limite) => typeof valor === "string" ? valor.slice(0, limite) : "";
  const publicar = () => {
    if (!barra.isDestroyed()) barra.send("codestudio:foco-estado", sesion?.fin ?? null);
  };
  const reloj = milisegundos => {
    const segundos = Math.floor(milisegundos / 1000);
    return [Math.floor(segundos / 60), segundos % 60].map(parte => String(parte).padStart(2, "0")).join(":");
  };

  function terminar(completa = false) {
    if (!sesion) return;
    const finalizada = sesion;
    sesion = null;
    clearTimeout(temporizador);
    publicar();
    const tiempo = reloj(Math.max(0, Math.min(Date.now(), finalizada.fin) - finalizada.inicio));
    const { pasaron, fallaron } = finalizada;
    const detalle = [finalizada.proyecto?.nombre, `Tempo da sessão: ${tiempo}`,
      `Testes executados: ${pasaron + fallaron} · ${pasaron} passaram · ${fallaron} falharam`]
      .filter(Boolean).join("\n");
    if (!marco.isDestroyed()) void dialog.showMessageBox(marco, {
      type: "info", title: "Modo Foco", message: completa ? "Sessão concluída" : "Sessão encerrada",
      detail: detalle, buttons: ["Fechar"],
    });
  }

  function iniciar(minutos) {
    if (sesion) return;
    const inicio = Date.now();
    sesion = { inicio, fin: inicio + minutos * 60000, proyecto, pasaron: 0, fallaron: 0 };
    publicar();
    temporizador = setTimeout(() => terminar(true), minutos * 60000);
  }

  const contexto = (evento, datos) => {
    if (!esSitio(evento)) return;
    const id = recortar(datos?.id, 500);
    proyecto = id ? { id, nombre: recortar(datos.nombre, 160) } : null;
  };
  const pruebas = (evento, datos) => {
    if (!esSitio(evento) || !sesion || !datos || !Number.isFinite(datos.inicio) ||
        datos.inicio < sesion.inicio || Date.now() >= sesion.fin) return;
    if (sesion.proyecto && recortar(datos.id, 500) !== sesion.proyecto.id) return;
    const { pasaron, fallaron } = datos;
    if (![pasaron, fallaron].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000)) return;
    sesion.pasaron += pasaron;
    sesion.fallaron += fallaron;
  };
  const abrirMenu = evento => {
    if (!esBarra(evento) || menu) return;
    const opciones = sesion
      ? [{ label: "Encerrar sessão", click: () => terminar() }]
      : [25, 45].map(minutos => ({ label: `Iniciar ${minutos} minutos`, click: () => iniciar(minutos) }));
    menu = Menu.buildFromTemplate(opciones);
    menu.popup({ window: marco, callback: () => { menu = null; } });
  };

  ipcMain.on("codestudio:foco-contexto", contexto);
  ipcMain.on("codestudio:foco-pruebas", pruebas);
  ipcMain.on("codestudio:foco-menu", abrirMenu);
  barra.on("did-finish-load", publicar);
  marco.once("closed", () => {
    clearTimeout(temporizador);
    ipcMain.removeListener("codestudio:foco-contexto", contexto);
    ipcMain.removeListener("codestudio:foco-pruebas", pruebas);
    ipcMain.removeListener("codestudio:foco-menu", abrirMenu);
  });
}
