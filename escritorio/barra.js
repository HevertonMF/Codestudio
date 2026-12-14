const porId = id => document.getElementById(id);
const audio = porId("audio");
const archivos = porId("archivos");
const pistas = porId("pistas");
const alternar = porId("alternar");
const siguiente = porId("siguiente");
const volumen = porId("volumen");
const estado = porId("estado");
const partes = [];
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
  pistas.title = partes[indice].name;
  mostrarEstado();
  if (urlPista) URL.revokeObjectURL(urlPista);
  urlPista = URL.createObjectURL(partes[indice]);
  audio.src = urlPista;
  if (iniciar) reproducir();
}

porId("agregar").onclick = () => archivos.click();
archivos.onchange = () => {
  const nuevas = Array.from(archivos.files);
  archivos.value = "";
  if (!nuevas.length) return;
  if (!partes.length) pistas.replaceChildren();
  partes.push(...nuevas);
  for (const archivo of nuevas) pistas.add(new Option(archivo.name));
  pistas.disabled = alternar.disabled = false;
  siguiente.disabled = partes.length < 2;
  if (actual < 0) elegirPista(0);
};
pistas.onchange = () => elegirPista(pistas.selectedIndex, !audio.paused);
alternar.onclick = () => { if (audio.paused) reproducir(); else audio.pause(); };
siguiente.onclick = () => elegirPista((actual + 1) % partes.length, !audio.paused);
volumen.oninput = () => { audio.volume = Number(volumen.value); };
audio.onended = () => { if (actual + 1 < partes.length) elegirPista(actual + 1, true); };
audio.onplay = audio.onpause = pintarReproduccion;
audio.onerror = () => mostrarEstado("Formato inválido ou incompatível.");

for (const boton of document.querySelectorAll("[data-accion]")) {
  boton.onclick = () => window.marcoCodestudio.controlar(boton.dataset.accion);
}
