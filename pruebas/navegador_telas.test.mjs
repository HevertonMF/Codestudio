// Navegador del Editor en la pantalla del programa (web/index.html): botón «Navegador» en la columna de iconos, pestañas
// con <webview> junto a las de archivo, barra (volver, avanzar, recargar/parar, dirección, estrella, favoritos, historial)
// y que el bloque no rompe el <script> grande ni reutiliza clases CSS de otra cosa. Solo el código fuente, sin DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const INICIO = "      // ---- Navegador do editor (só no programa Linux)";
const FIN = "      apiNavweb()?.alNuevaPestana(url => abrirNavegadorIde(url));\n";

function bloque() {
  const i = HTML.indexOf(INICIO), j = HTML.indexOf(FIN);
  assert.ok(i > 0 && j > i, "no se encontró el bloque del navegador");
  return HTML.slice(i, j + FIN.length);
}
// el <script> sin type más grande (el de la aplicación)
function scriptGrande() {
  let mejor = "";
  for (const m of HTML.matchAll(/<script(?![^>]*text\/plain)[^>]*>/g)) {
    const fin = HTML.indexOf("</script>", m.index + m[0].length);
    const cuerpo = HTML.slice(m.index + m[0].length, fin);
    if (cuerpo.length > mejor.length) mejor = cuerpo;
  }
  return mejor;
}

test("el <script> grande sigue sin literales nuevos que cierren o comenten el script", () => {
  const s = scriptGrande();
  assert.equal(s.split("<!--").length - 1, 4);
  assert.equal(s.split("<script").length - 1, 11);
  assert.equal(s.split("</script").length - 1, 0);
  const b = bloque();
  for (const malo of ["<!--", "<script", "</script"]) assert.equal(b.includes(malo), false, malo);
});

test("botón «Navegador» (lucide globe, solo icono con title) junto a Bancos de dados, Editor de vídeo y Notas", () => {
  assert.match(HTML, /accionEditor\("notebook-pen", "Notas do projeto…", abrirNotasProyectoIde\),\n\s+Object\.assign\(accionEditor\("globe", "Navegador", \(\) => abrirNavegadorIde\(\)\), \{ id: "navwebAbrir" \}\)\);/);
  assert.match(bloque(), /"globe": '<circle cx="12" cy="12" r="10"\/>/);
  // visible solo en el programa con el editor abierto
  assert.match(HTML, /accionesEditorPrograma\.querySelector\("#navwebAbrir"\)\.hidden = !est \|\| !apiNavweb\(\);/);
  // los tres botones de antes siguen en el mismo orden (la desestructuración no cambia)
  assert.match(HTML, /const \[datos, video, notas\] = accionesEditorPrograma\.children;/);
});

test("pestañas: «Navegador · título» con × junto a las de archivo; la página no se recarga al cambiar de pestaña", () => {
  const b = bloque();
  assert.match(b, /return t\("Navegador"\) \+ " · " \+ \(p\.titulo \|\| host \|\| t\("Nova aba"\)\);/);
  assert.match(b, /textoFaseIde\("div", "", "ide-pestana navweb-pestana"\)/);
  assert.match(b, /t\("Fechar aba do navegador"\)/);
  // las webviews viven en un panel fijo en <body> (moverlas en el DOM las recargaría) y se recolocan con la fila de pestañas
  assert.match(b, /document\.body\.append\(panel\)/);
  assert.match(b, /new MutationObserver/);
  assert.doesNotMatch(b, /\.remove\(\);?\s*\n[^\n]*append\(p\.webview\)/);
  // webview: partición propia, sin precarga ni nodeintegration en la etiqueta
  assert.match(b, /w\.setAttribute\("partition", "persist:navegador-codestudio"\)/);
  assert.doesNotMatch(b, /setAttribute\("(preload|nodeintegration|disablewebsecurity|webpreferences)"/);
});

test("barra: volver, avanzar, recargar/parar, dirección, estrella, favoritos, historial con buscar y borrar con confirmación", () => {
  const b = bloque();
  for (const rotulo of ["Voltar", "Avançar", "Recarregar", "Adicionar aos favoritos", "Favoritos", "Histórico", "Nova aba do navegador"])
    assert.ok(b.includes(`"${rotulo}"`), rotulo);
  assert.match(b, /t\(p\.cargando \? "Parar" : "Recarregar"\)/);
  assert.match(b, /apiNavweb\(\)\.direccion\(direccion\.value\)/);
  assert.match(b, /api\.permitida\(url\)/);
  assert.match(b, /confirm\(t\("Limpar histórico\?"\)/);
  assert.match(b, /formatoFechaNavweb\(entrada\.fecha\)/);
  assert.match(b, /campo\.type = "search"/);
});

test("clases e ids del navegador con prefijo propio (navweb) que no existía para otra cosa", () => {
  const b = bloque();
  const clases = new Set([...b.matchAll(/navweb-[a-z-]+/g)].map(m => m[0]));
  assert.ok(clases.size > 5);
  // fuera del bloque y de su CSS, «navweb» solo aparece en el botón y en pintarEntornoEscritorio (navweb.panel)
  const css = HTML.slice(HTML.indexOf("    /* Navegador do editor (programa Linux)"), HTML.indexOf("  </style>"));
  const resto = HTML.replace(b, "").replace(css, "");
  assert.deepEqual([...resto.matchAll(/navweb[\w-]*/g)].map(m => m[0]).sort(), ["navweb", "navwebAbrir", "navwebAbrir"]);
  // las clases existentes que se reutilizan son las de pestaña del editor, a propósito
  assert.match(b, /"ide-pestana-nombre"/);
});

test("traducciones al español de los textos nuevos", () => {
  const es = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  for (const texto of ["Navegador", "Nova aba", "Fechar aba do navegador", "Limpar histórico", "Limpar histórico?", "Buscar no histórico",
    "Digite um endereço ou pesquise no DuckDuckGo", "Este endereço não abre no navegador do editor.", "Visitados recentemente"])
    assert.ok(es[texto], texto);
  assert.match(fs.readFileSync(new URL("../web/interfaz_es.js", import.meta.url), "utf8"), /"Fechar aba do navegador": "Cerrar pestaña del navegador"/);
});
