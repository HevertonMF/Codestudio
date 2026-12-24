import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// El árbol de archivos del editor de Projetos está fuera de #editor: sin --lado-icono el logotipo del lenguaje
// ocupaba todo el ancho (221 px medidos). La regla general debe darle el mismo tamaño que en el Editor.
const css = readFileSync(new URL("../web/padrao-icones.css", import.meta.url), "utf8").replaceAll("\r", "");

test("los iconos del árbol tienen tamaño también fuera del Editor", () => {
  const regla = css.match(/\n\.es-programa #ideArbol \.ide-arch > \.icono-archivo \{([^}]*)\}/);
  assert.ok(regla, "falta la regla general del árbol");
  assert.match(regla[1], /--lado-icono:\s*clamp\(16px, calc\(var\(--ide-letra-arbol, 16\.5px\) \+ 3\.5px\), 26px\)/);
  // el tamaño se aplica con la variable y el Editor conserva su regla propia
  assert.match(css, /:is\(#ideArbol \.ide-arch, #ide \.ide-lenguaje-pestana\) > \.icono-archivo \{\s*width:var\(--lado-icono\); height:var\(--lado-icono\)/);
  assert.match(css, /\.es-programa #editor #ideArbol \.ide-arch > \.icono-archivo \{\s*--lado-icono:/);
});
