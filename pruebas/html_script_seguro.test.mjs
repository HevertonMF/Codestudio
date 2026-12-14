// Script grande de web/index.html seguro para el parser HTML: dentro de un <script>, los literales
// «<!--», «<script» y «</script» meten al navegador en «script data escaped» y el programa ni arranca
// (pasó en el item 5 del Editor, 2026-12-14; las pruebas en node:vm no lo ven). Regla: escribirlos con
// \x3C (p. ej. \x3C!--, \x3Cscript, \x3C/script) en cadenas, regex y comentarios.
//
// Techos dentro del script grande (el último <script> sin src, hasta el último cierre):
//   «<!--» 4 · «<script» 11 · «</script» 0
// En la base 75194b9 el conteo de «<!--» era 7: los 3 de más eran el analizador de estructura del item 5
// del Editor (regex, includes e indexOf sobre el comentario HTML), que el Claude ya corrigió en su commit
// 560d090 escribiendo \x3C!--. Para que esta prueba pase tanto en la base empilhada como tras ese merge,
// esos 3 fragmentos exactos y conocidos se descuentan (como mucho una vez cada uno); cualquier literal
// nuevo en otro sitio hace fallar la prueba. Los 4 que quedan y los 11 «<script» son anteriores y no
// deben crecer: si algún día se limpian, bajar el techo aquí.
import fs from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const html = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8");

function scriptGrande(texto) {
  const aberturas = [...texto.matchAll(/^ {2}<script(?![^>]*\bsrc=)[^>]*>/gm)];
  assert.ok(aberturas.length, "hay un script grande sin src");
  const apertura = aberturas.at(-1);
  const fin = texto.lastIndexOf("</script");
  assert.ok(fin > apertura.index, "el script grande cierra");
  return texto.slice(apertura.index + apertura[0].length, fin);
}
const contar = (texto, literal) => texto.split(literal).length - 1;

test("sin literales nuevos de comentario ni de script dentro del script grande", () => {
  const script = scriptGrande(html);
  assert.ok(script.length > 500_000, `script grande extraído (${script.length} caracteres)`);
  // fragmentos exactos del item 5 del Editor, ya corregidos por el Claude con \x3C (ver cabecera)
  const conocidos = ["/<!--.*?-->/g", 'includes("<!--")', 'indexOf("<!--")'];
  let comentarios = contar(script, "<!--");
  for (const fragmento of conocidos) if (script.includes(fragmento)) comentarios--;
  assert.ok(comentarios <= 4,
    `«<!--» dentro del script: ${comentarios} (techo 4; usa \\x3C!-- en vez del literal)`);
  const aperturas = contar(script, "<script");
  assert.ok(aperturas <= 11,
    `«<script» dentro del script: ${aperturas} (techo 11; usa \\x3Cscript en vez del literal)`);
  const cierres = contar(script, "</script");
  assert.equal(cierres, 0,
    `«</script» dentro del script: ${cierres} (techo 0; usa \\x3C/script o <\\/script en vez del literal)`);
});
