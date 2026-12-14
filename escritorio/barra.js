const porId = id => document.getElementById(id);
const audio = porId("audio");
const archivos = porId("archivos");
const pistas = porId("pistas");
const alternar = porId("alternar");
const siguiente = porId("siguiente");
const aleatorio = porId("aleatorio");
const volumen = porId("volumen");
const estado = porId("estado");
const biblioteca = [];
let cola = [];
const CLAVE_ALEATORIO = "musicaAleatoria";
const CLAVE_PRIMERA_PISTA = "musicaPrimeraPista";
let modoAleatorio = leerAjuste(CLAVE_ALEATORIO) !== "false";
let actual = -1;
let urlPista;
audio.volume = Number(volumen.value);

function mostrarEstado(mensaje = "") {
  estado.textContent = mensaje;
  estado.hidden = !mensaje;
}

function pintarReproduccion() {
  const rotulo = audio.paused ? "Reproduzir" : "Pausar";
  alternar.title = rotulo;
  alternar.setAttribute("aria-label", rotulo);
  porId("iconoPista").firstElementChild.setAttribute("d", audio.paused ? "m9 5 12 7-12 7z" : "M9 5v14m6-14v14");
}

function reproducir() {
  const url = urlPista;
  audio.play().catch(error => {
    if (url === urlPista && error.name !== "AbortError") mostrarEstado("Não foi possível tocar esta faixa.");
  });
}

function elegirPista(indice, iniciar = false) {
  actual = indice;
  pistas.selectedIndex = indice;
  const pista = cola[indice];
  pistas.title = pista.nombre;
  mostrarEstado();
  if (urlPista?.startsWith("blob:")) URL.revokeObjectURL(urlPista);
  urlPista = pista.url ?? URL.createObjectURL(pista.archivo);
  audio.src = urlPista;
  if (iniciar) reproducir();
}

function leerAjuste(clave) {
  try { return localStorage.getItem(clave); } catch { return null; }
}

function guardarAjuste(clave, valor) {
  try { localStorage.setItem(clave, valor); } catch { /* el reproductor sigue disponible */ }
}

function barajar(pistas) {
  const copia = [...pistas];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function pintarCola(pistaActual) {
  pistas.replaceChildren(...cola.map(pista => new Option(pista.nombre)));
  pistas.disabled = alternar.disabled = false;
  siguiente.disabled = cola.length < 2;
  if (pistaActual) {
    actual = cola.indexOf(pistaActual);
    pistas.selectedIndex = actual;
  } else elegirPista(0);
}

function pintarAleatorio() {
  aleatorio.setAttribute("aria-pressed", String(modoAleatorio));
  aleatorio.title = modoAleatorio ? "Modo aleatório ligado" : "Modo aleatório desligado";
}

function agregarPistas(nuevas) {
  if (!nuevas.length) return;
  const pistaActual = cola[actual];
  const ordenadas = modoAleatorio ? barajar(nuevas) : nuevas;
  if (modoAleatorio && !pistaActual && ordenadas[0].nombre === leerAjuste(CLAVE_PRIMERA_PISTA)) {
    const otra = ordenadas.findIndex(pista => pista.nombre !== ordenadas[0].nombre);
    if (otra > 0) [ordenadas[0], ordenadas[otra]] = [ordenadas[otra], ordenadas[0]];
  }
  biblioteca.push(...nuevas);
  cola.push(...ordenadas);
  if (!pistaActual) guardarAjuste(CLAVE_PRIMERA_PISTA, cola[0].nombre);
  pintarCola(pistaActual);
}

aleatorio.onclick = () => {
  modoAleatorio = !modoAleatorio;
  guardarAjuste(CLAVE_ALEATORIO, String(modoAleatorio));
  pintarAleatorio();
  if (!cola.length) return;
  const pistaActual = cola[actual];
  cola = modoAleatorio
    ? [pistaActual, ...barajar(biblioteca.filter(pista => pista !== pistaActual))]
    : [...biblioteca];
  pintarCola(pistaActual);
};
pintarAleatorio();

porId("agregar").onclick = () => archivos.click();
archivos.onchange = () => {
  agregarPistas(Array.from(archivos.files, archivo => ({ nombre: archivo.name, archivo })));
  archivos.value = "";
};
window.marcoCodestudio.cargarMusica().then(agregarPistas, () => {
  mostrarEstado("Não foi possível carregar a pasta CodeStudio - Foco.");
});
pistas.onchange = () => elegirPista(pistas.selectedIndex, !audio.paused);
alternar.onclick = () => { if (audio.paused) reproducir(); else audio.pause(); };
siguiente.onclick = () => elegirPista((actual + 1) % cola.length, !audio.paused);
volumen.oninput = () => { audio.volume = Number(volumen.value); };
audio.onended = () => { if (actual + 1 < cola.length) elegirPista(actual + 1, true); };
audio.onplay = audio.onpause = pintarReproduccion;
audio.onerror = () => mostrarEstado("Formato inválido ou incompatível.");

for (const boton of document.querySelectorAll("[data-accion]")) {
  boton.onclick = () => window.marcoCodestudio.controlar(boton.dataset.accion);
}


const foco = porId("foco");
const focoTiempo = porId("focoTiempo");
let relojFoco;
foco.onclick = () => window.marcoCodestudio.abrirMenuFoco();
window.marcoCodestudio.alCambiarFoco(fin => {
  clearInterval(relojFoco);
  foco.toggleAttribute("data-activo", Boolean(fin));
  const texto = fin ? "Modo Foco em andamento" : "Modo Foco";
  foco.title = texto;
  foco.setAttribute("aria-label", texto);
  if (!fin) {
    focoTiempo.textContent = "Foco";
    return;
  }
  const pintar = () => {
    const segundos = Math.max(0, Math.ceil((fin - Date.now()) / 1000));
    focoTiempo.textContent = [Math.floor(segundos / 60), segundos % 60]
      .map(parte => String(parte).padStart(2, "0")).join(":");
  };
  pintar();
  relojFoco = setInterval(pintar, 250);
});
