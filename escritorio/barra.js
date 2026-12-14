const porId = id => document.getElementById(id);
const audio = porId("audio");
const archivos = porId("archivos");
const pistas = porId("pistas");
const alternar = porId("alternar");
const siguiente = porId("siguiente");
const volumen = porId("volumen");
const estado = porId("estado");
const cola = [];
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

function agregarPistas(nuevas) {
  if (!nuevas.length) return;
  if (!cola.length) pistas.replaceChildren();
  cola.push(...nuevas);
  for (const pista of nuevas) pistas.add(new Option(pista.nombre));
  pistas.disabled = alternar.disabled = false;
  siguiente.disabled = cola.length < 2;
  if (actual < 0) elegirPista(0);
}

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
