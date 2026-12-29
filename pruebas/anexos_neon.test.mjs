import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Pedido del orquestador: anexar archivos de texto al lado del micrófono; y la luz del cursor con la borda entera.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const css = readFileSync(new URL("../web/anotacoes-ajustes.css", import.meta.url), "utf8").replaceAll("\r", "");
const trozo = html.slice(html.indexOf("      const TIPOS_ANEXO_IDE"), html.indexOf("      function conectarAnexosIde("));
const conectar = html.match(/      function conectarAnexosIde\([^]*?\n      }/)[0];
const archivo = (name, contenido) => ({ name, text: async () => contenido });

function entorno() {
  const c = { Event: class { constructor(tipo) { this.type = tipo; } }, t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? "") };
  runInNewContext(trozo + "\n;this.TIPOS_ANEXO_IDE = TIPOS_ANEXO_IDE; this.bloqueAnexoIde = bloqueAnexoIde;", c);
  return c;
}
const campo = (valor = "", maxLength = 8000) => ({ value: valor, maxLength, eventos: 0, dispatchEvent() { this.eventos++; } });

test("el contenido entra en un bloque [Anexo] al final del pedido y avisa lo que quedó fuera", async () => {
  const c = entorno(), f = campo("Faça o site.");
  const avisos = [];
  assert.equal(await c.anexarArchivosCampoIde(f, [archivo("spec.md", "# Spec\nCores: azul\n\n"), archivo("foto.png", "x"), archivo("dados.json", "{}")], m => avisos.push(m)), true);
  assert.equal(f.value, "Faça o site.\n\n[Anexo: spec.md]\n# Spec\nCores: azul\n[Fim do anexo]\n\n[Anexo: dados.json]\n{}\n[Fim do anexo]");
  assert.equal(f.eventos, 1);
  assert.deepEqual(avisos, ["Só arquivos de texto (txt, md, json, código…): ficou de fora foto.png."]);
  // campo vacío: sin líneas en blanco al principio
  const vacio = campo("");
  await c.anexarArchivosCampoIde(vacio, [archivo("a.txt", "oi")], () => {});
  assert.equal(vacio.value, "[Anexo: a.txt]\noi\n[Fim do anexo]");
});

test("si no cabe en el límite no se corta nada; sin archivos de texto tampoco cambia", async () => {
  const c = entorno(), f = campo("Pedido", 60), avisos = [];
  assert.equal(await c.anexarArchivosCampoIde(f, [archivo("grande.txt", "x".repeat(100))], m => avisos.push(m)), false);
  assert.equal(f.value, "Pedido");
  assert.match(avisos[0], /^O anexo não cabe no pedido: ficaria com \d+ de 60 caracteres\.$/);
  assert.equal(await c.anexarArchivosCampoIde(f, [archivo("video.mp4", "x")], m => avisos.push(m)), false);
  assert.equal(f.value, "Pedido");
  assert.ok(c.TIPOS_ANEXO_IDE.test("index.PHP") && !c.TIPOS_ANEXO_IDE.test("relatorio.pdf"));
});

test("el botón va en la caja del micrófono, una sola vez aunque se llame dos veces", () => {
  const hijos = [];
  const nodo = tag => ({ tagName: tag, dataset: {}, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; } });
  const caja = { classList: { contains: c => c === "voz-ide" }, hijos: [], append(...h) { this.hijos.push(...h); h.forEach(x => x.isConnected = true); }, after(...h) { hijos.push(...h); h.forEach(x => x.isConnected = true); } };
  const prompt = { dataset: {}, parentNode: {}, nextElementSibling: caja, after() { throw new Error("debía ir en la caja"); }, focus() {} };
  const c = { t: x => x, iconoLucide: n => "<svg data-n='" + n + "'></svg>", queueMicrotask() {}, requestAnimationFrame() {},
    anexarArchivosCampoIde: async () => true, document: { createElement: tag => ({ ...nodo(tag), isConnected: false }) } };
  runInNewContext(conectar, c);
  c.conectarAnexosIde(prompt);
  c.conectarAnexosIde(prompt);
  assert.equal(caja.hijos.length, 2, "botón + input, una vez");
  const [boton, entrada] = caja.hijos;
  assert.equal(boton.className, "ide-mini voz-ide-boton anexo-ide-boton");
  assert.match(boton.innerHTML, /paperclip/);
  assert.equal(boton.attrs["aria-label"], "Anexar arquivo de texto");
  assert.equal(entrada.type, "file");
  assert.equal(entrada.multiple, true);
  assert.equal(hijos.length, 1, "el aviso va debajo de la caja");
  assert.match(html, /conectarVozIde\(prompt\);\n\s*conectarAnexosIde\(prompt\);\n\s*enviar\.disabled = true;/);
  assert.equal((html.match(/conectarAnexosIde\(prompt\)/g) || []).length, 1, "solo en «O que você quer fazer?»");
});

test("la luz del cursor enciende la borda entera (sin parte apagada)", () => {
  const regla = css.match(/\.es-programa \.luz-cursor::after \{([^}]*)\}/)[1];
  assert.match(regla, /conic-gradient\(from var\(--angulo, 0deg\), var\(--acento\), var\(--acento-2\), var\(--acento\)\) !important/);
  assert.doesNotMatch(regla, /transparent/);
  assert.match(css, /\.es-programa \.anexo-ide-boton > svg\.icono-linea \{ margin-inline: 0 !important; \}/);
});

test("en un panel que rueda, la luz queda en el contorno visible", () => {
  const regla = css.match(/\.es-programa \.luz-cursor::after, \.es-programa \.luz-cursor::before \{([^}]*)\}/)[1];
  assert.match(regla, /top: var\(--luz-rolagem, 0px\);/);
  assert.match(regla, /bottom: calc\(var\(--luz-rolagem, 0px\) \* -1\);/);
  const oyente = html.match(/addEventListener\("scroll", evento => \{[^]*?\}, \{ passive: true, capture: true \}\);/)[0];
  const estilos = {};
  const el = { scrollTop: 650, matches: s => s === "SEL", style: { setProperty: (k, v) => { estilos[k] = v; } } };
  let f;
  runInNewContext(oyente, { SELECTOR_LUZ: "SEL", Element: Object, addEventListener: (_, g) => { f = g; } });
  Object.setPrototypeOf(el, Object.prototype);
  for (let vez = 0; vez < 2; vez++) f({ target: el });
  assert.deepEqual(estilos, { "--luz-rolagem": "650px" });
  f({ target: { ...el, matches: () => false, style: { setProperty: () => { throw new Error("no debía"); } } } });
});
