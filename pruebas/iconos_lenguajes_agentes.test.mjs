import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("iconos reales de lenguajes incrustados, solo el icono en el árbol", () => {
  const bloque = html.match(/const ICONOS_LENGUAJE_IDE = \{[\s\S]*?\n      \};/)[0];
  const f = runInNewContext(`const ext = r => r.split(".").pop().toLowerCase();
    const ico = nombre => "<i>" + nombre + "</i>";
    const ICONO_FAMILIA = {};
    ${bloque}
    ${html.match(/let serieIconoIde = 0;[\s\S]*?\n      \};/)[0]}
    ({ iconoArchivo, ICONOS_LENGUAJE_IDE })`);
  for (let vez = 0; vez < 2; vez++) {
    assert.match(f.iconoArchivo("app.py"), /icono-lenguaje.*<svg/);
    assert.match(f.iconoArchivo("biblioteca.sql"), /icono-lenguaje.*<svg/);
    assert.match(f.iconoArchivo("editor.js"), /icono-lenguaje.*<svg/);
    assert.equal(f.iconoArchivo("notas.xyz"), "<i>archivo</i>");
  }
  const usados = new Set();
  for (const tipo of [...Object.keys(f.ICONOS_LENGUAJE_IDE), "py", "php", "sql", "json"]) {
    const svg = f.iconoArchivo("ejemplo." + tipo);
    const ids = new Set([...svg.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
    for (const id of ids) {
      assert.ok(!usados.has(id), id);
      usados.add(id);
    }
    for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(ref), tipo + " " + ref);
  }
  assert.ok(usados.size > 0);
  assert.equal(f.iconoArchivo("ejemplo.constructor"), "<i>archivo</i>");
  assert.ok(Object.keys(f.ICONOS_LENGUAJE_IDE).length >= 20);
  // el selo de texto ya no se dibuja y las carpetas son violetas (abierta y cerrada)
  assert.match(html, /\.ide-arch\[data-selo-tipo\]::before \{ content:none; display:none; \}/);
  assert.match(html, /ide-carpeta-icono::after \{[^}]*data:image\/svg\+xml/);
  assert.match(html, /details\[data-carpeta\]\[open\] > summary \.ide-carpeta-icono::after \{\s+background-image:url\("data:image\/svg\+xml/);
});

test("IAs con símbolo original en blanco sobre degradado violeta-ciano", () => {
  const bloque = html.match(/const SIMBOLOS_AGENTES = \{[\s\S]*?\n        \};/)[0];
  const simbolos = runInNewContext(`${bloque} SIMBOLOS_AGENTES`);
  assert.deepEqual(Object.keys(simbolos).sort(), ["claude", "codex", "gemini", "groq", "muse", "ollama"]);
  assert.equal(simbolos.muse.vista, "0 0 144 144");
  for (const s of Object.values(simbolos)) assert.ok(s.trazo.length > 40);
  assert.match(html, /linear-gradient\(135deg,#7c5cff,#a78bfa 45%,#67e8f9\)/);
  assert.match(html, /simbolo: SIMBOLOS_AGENTES\.muse/);
});

test("con documento, cada lenguaje se dibuja una vez en el depósito y las copias usan <use>", () => {
  const bloque = html.match(/const ICONOS_LENGUAJE_IDE = \{[\s\S]*?\n      \};/)[0];
  const nodos = {}, simbolos = [];
  const deposito = { id: "", style: {}, setAttribute() {}, insertAdjacentHTML(_, h) {
    for (const [, id] of h.matchAll(/<symbol id="([^"]+)"/g)) { nodos[id] = {}; simbolos.push(h); }
  } };
  const document = { body: { prepend(d) { nodos[d.id] = d; } }, getElementById: id => nodos[id] || null, createElementNS: () => deposito };
  const f = runInNewContext(`const ext = r => r.split(".").pop().toLowerCase();
    const ico = nombre => "<i>" + nombre + "</i>";
    const ICONO_FAMILIA = {};
    ${bloque}
    ${html.match(/let serieIconoIde = 0;[\s\S]*?\n      \};/)[0]}
    ({ iconoArchivo })`, { document });
  for (let vez = 0; vez < 2; vez++) {
    assert.match(f.iconoArchivo("app.py"), /icono-lenguaje.*<svg[^>]*viewBox="0 0 128 128"><use href="#ico-lenguaje-py"\/><\/svg>/);
    assert.match(f.iconoArchivo("otro.py"), /<use href="#ico-lenguaje-py"\/>/);
    assert.match(f.iconoArchivo("base.sql"), /<use href="#ico-lenguaje-sql"\/>/);
  }
  assert.equal(simbolos.length, 2);   // py y sql, una sola vez cada uno
  for (const h of simbolos) {
    const ids = new Set([...h.matchAll(/ id="([^"]+)"/g)].map(m => m[1]));
    for (const [, ref] of h.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(ref), ref);
  }
  assert.equal(f.iconoArchivo("notas.xyz"), "<i>archivo</i>");
});
