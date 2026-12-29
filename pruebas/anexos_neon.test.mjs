import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Pedido del orquestador: anexar texto y PDF (hasta 300 MB) al lado del micrófono; y la luz del cursor con la borda entera.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const css = readFileSync(new URL("../web/anotacoes-ajustes.css", import.meta.url), "utf8").replaceAll("\r", "");
const trozo = html.slice(html.indexOf("      const TIPOS_ANEXO_IDE"), html.indexOf("      function conectarAnexosIde("));
const conectar = html.match(/      function conectarAnexosIde\([^]*?\n      }/)[0];
const archivo = (name, size = 10) => ({ name, size });

function entorno() {
  const c = { Event: class { constructor(tipo) { this.type = tipo; } }, t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? "") };
  runInNewContext(trozo + "\n;this.TIPOS_ANEXO_IDE = TIPOS_ANEXO_IDE; this.bloqueAnexoIde = bloqueAnexoIde; this.tamanoAnexoIde = tamanoAnexoIde;", c);
  return c;
}
const campo = (valor = "", maxLength = 8000) => ({ value: valor, maxLength, dataset: {}, eventos: 0, dispatchEvent() { this.eventos++; } });
// puente falsa: devuelve lo que la de verdad devolvería (id de 12 hex, extracto del texto)
const subidor = (extractos = {}) => { const subidos = []; let n = 0;
  const subir = async (a, progreso) => { progreso(0.5); progreso(1); subidos.push(a.name); n++;
    return { id: "a1b2c3d4e5f" + n, nombre: a.name, tam: a.size, texto: true, extracto: extractos[a.name] ?? "" }; };
  return { subir, subidos }; };

test("cada archivo sube al PC y queda en la lista de anexos; el campo no cambia", async () => {
  const c = entorno(), f = campo("Faça o site."), avisos = [], { subir, subidos } = subidor({ "spec.pdf": "Especificação\nCores: azul\n\n", "dados.json": "{}" });
  let pintadas = 0;
  assert.equal(await c.anexarArchivosCampoIde(f, [archivo("spec.pdf", 12 * 1048576), archivo("programa.exe"), archivo("dados.json", 2048)], m => avisos.push(m), subir, () => pintadas++), true);
  assert.deepEqual(subidos, ["spec.pdf", "dados.json"]);
  assert.equal(f.value, "Faça o site.", "el campo muestra solo lo escrito");
  assert.deepEqual(Array.from(f.anexosIde, a => a.nombre), ["spec.pdf", "dados.json"]);
  assert.equal(pintadas, 2);
  assert.ok(avisos.includes("Enviando spec.pdf… 50%"));
  assert.ok(avisos.includes("Lendo as imagens do PDF spec.pdf…"), "al terminar de subir un PDF, avisa que lee las imágenes");
  assert.equal(avisos.at(-1), "Só texto, PDF, imagens e vídeos: ficou de fora programa.exe.");
  // al enviar: lo escrito + cada anexo con su extracto
  assert.equal(c.textoConAnexosIde(f), "Faça o site.\n\n[Anexo: spec.pdf · 12,0 MB · a1b2c3d4e5f1]\nEspecificação\nCores: azul\n[Fim do anexo]"
    + "\n\n[Anexo: dados.json · 2,0 KB · a1b2c3d4e5f2]\n{}\n[Fim do anexo]");
  assert.equal(c.textoConAnexosIde(campo("  Só texto  ")), "Só texto");
  assert.ok(c.TIPOS_ANEXO_IDE.test("relatorio.PDF") && c.TIPOS_ANEXO_IDE.test("index.php") && c.TIPOS_ANEXO_IDE.test("aula.MP4") && c.TIPOS_ANEXO_IDE.test("foto.jpeg") && !c.TIPOS_ANEXO_IDE.test("programa.exe"));
});

test("300 MB por pedido; sin sitio para el extracto se envía solo la referencia; errores de la puente claros", async () => {
  const c = entorno();
  const lleno = campo(""); lleno.anexosIde = [{ id: "aaaaaaaaaaaa", nombre: "a.pdf", tam: 250 * 1048576, extracto: "" }];
  const avisos = [];
  assert.equal(await c.anexarArchivosCampoIde(lleno, [archivo("b.pdf", 60 * 1048576)], m => avisos.push(m), subidor().subir), false);
  assert.deepEqual(avisos, ["Os anexos passam de 300 MB neste pedido."]);
  assert.equal(lleno.anexosIde.length, 1);
  const corto = campo("Pedido", 60);
  await c.anexarArchivosCampoIde(corto, [archivo("a.txt", 5)], () => {}, subidor({ "a.txt": "x".repeat(200) }).subir);
  assert.equal(corto.value, "Pedido");
  assert.equal(c.textoConAnexosIde(corto), "Pedido\n\n[Anexo: a.txt · 5 B · a1b2c3d4e5f1]");
  const sinPc = campo(""), msg = [];
  await c.anexarArchivosCampoIde(sinPc, [archivo("a.txt")], m => msg.push(m), async () => { throw Object.assign(new Error("token"), { error: "token" }); });
  assert.deepEqual([sinPc.anexosIde.length, msg.at(-1)], [0, "Conecte o PC para anexar arquivos."]);
  await c.anexarArchivosCampoIde(sinPc, [archivo("falso.pdf")], m => msg.push(m), async () => { throw Object.assign(new Error("tipo"), { error: "tipo" }); });
  assert.equal(msg.at(-1), "falso.pdf não é um arquivo válido (o conteúdo não bate com o tipo).");
  // los 3 puntos de envío del diálogo usan lo escrito + los anexos
  assert.equal((html.match(/textoConAnexosIde\(prompt\)/g) || []).length, 3);
  assert.match(html, /void mostrarPlanAlternativo\(textoConAnexosIde\(prompt\)\);/);
  assert.match(html, /const pedido = textoConAnexosIde\(prompt\);/);
  assert.match(html, /prompt: textoConAnexosIde\(prompt\), evitar_sin_cuota: true/);
});

function domFalso() {
  const el = tag => ({ tagName: tag, hijos: [], attrs: {}, html: "", hidden: false,
    append(...h) { this.hijos.push(...h); }, replaceChildren(...h) { this.hijos = h; },
    insertAdjacentHTML(_p, x) { this.html += x; }, setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; } });
  return { createElement: el };
}
test("etiquetas: nombre · tamaño y un X que saca el anexo del pedido (dos veces seguidas)", () => {
  const c = entorno();
  c.document = domFalso(); c.iconoLucide = n => "<svg data-n='" + n + "'></svg>";
  const f = campo("Pedido"); f.focus = () => {};
  f.anexosIde = [{ id: "a1b2c3d4e5f1", nombre: "spec.pdf", tam: 12 * 1048576, extracto: "x" }, { id: "a1b2c3d4e5f2", nombre: "notas.md", tam: 300, extracto: "" }];
  const caja = c.document.createElement("div");
  for (let vez = 0; vez < 2; vez++) {
    c.pintarEtiquetasAnexosIde(f, caja);
    assert.equal(caja.hidden, false);
    assert.deepEqual(caja.hijos.map(e => e.hijos[0].textContent), ["spec.pdf · 12,0 MB", "notas.md · 300 B"]);
    assert.match(caja.hijos[0].html, /paperclip/);
    assert.equal(caja.hijos[0].hijos[1].attrs["aria-label"], "Tirar spec.pdf do pedido");
  }
  caja.hijos[0].hijos[1].onclick();
  assert.deepEqual(Array.from(f.anexosIde, a => a.nombre), ["notas.md"]);
  assert.deepEqual(caja.hijos.map(e => e.hijos[0].textContent), ["notas.md · 300 B"]);
  assert.equal(c.textoConAnexosIde(f), "Pedido\n\n[Anexo: notas.md · 300 B · a1b2c3d4e5f2]");
  caja.hijos[0].hijos[1].onclick();
  assert.equal(caja.hidden, true);
  assert.equal(c.textoConAnexosIde(f), "Pedido");
});

test("el botón va en la caja del micrófono y las etiquetas debajo, una sola vez aunque se llame dos veces", () => {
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
  assert.equal(boton.attrs["aria-label"], "Anexar arquivo (texto, PDF, imagem ou vídeo, até 300 MB)");
  assert.match(entrada.accept, /\.pdf,\.png,\.jpg,\.jpeg,\.webp,\.gif,\.mp4,\.webm,\.mov,\.mkv$/);
  assert.deepEqual(hijos.map(h => h.className), ["anexo-ide-aviso", "anexo-ide-etiquetas"], "aviso y etiquetas debajo de la caja");
  assert.equal(prompt.anexosIde.length, 0);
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

test("imagen y vídeo: mensajes mientras el PC trabaja y la duración del vídeo en la etiqueta", async () => {
  const c = entorno(), f = campo(""), avisos = [];
  const subir = async (a, progreso) => { progreso(0.4); progreso(1);
    return a.name.endsWith(".mp4") ? { id: "a1b2c3d4e5f1", nombre: a.name, tam: a.size, duracion: 750, extracto: "Vídeo de 12:30" } : { id: "a1b2c3d4e5f2", nombre: a.name, tam: a.size, extracto: "" }; };
  await c.anexarArchivosCampoIde(f, [archivo("aula.mp4", 85 * 1048576), archivo("tela.png", 2048)], m => avisos.push(m), subir);
  assert.ok(avisos.includes("Preparando o vídeo aula.mp4 (quadros e áudio)…"));
  assert.ok(avisos.includes("Lendo a imagem tela.png…"));
  assert.ok(avisos.includes("Enviando aula.mp4… 40%"));
  c.document = domFalso(); c.iconoLucide = n => "<svg data-n='" + n + "'></svg>";
  const caja = c.document.createElement("div");
  c.pintarEtiquetasAnexosIde(f, caja);
  assert.deepEqual(caja.hijos.map(e => e.hijos[0].textContent), ["aula.mp4 · 85,0 MB · 12:30", "tela.png · 2,0 KB"]);
  assert.equal(c.textoConAnexosIde(f), "[Anexo: aula.mp4 · 85,0 MB · a1b2c3d4e5f1]\nVídeo de 12:30\n[Fim do anexo]\n\n[Anexo: tela.png · 2,0 KB · a1b2c3d4e5f2]");
});
