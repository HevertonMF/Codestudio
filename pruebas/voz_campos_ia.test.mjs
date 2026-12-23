import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = readFileSync(new URL("../web/anotacoes-ajustes.css", import.meta.url), "utf8");

test("micrófono en todos los campos que piden algo a una IA (programa)", () => {
  for (const anclaje of [
    'conectarVozIde($("#ideChatTexto"), () => $("#ideChatEnviar").click());',   // chat de IA del Editor
    'conectarVozIde($("#codiTexto"));',                                           // Code flotante
    "conectarVozIde(areaTexto, () => boton.click());",                            // entrevistador
    "conectarVozIde(campo, () => enviar.click());",                               // profesor
    "conectarVozIde(instruccion);",                                               // pedir cambio a una IA
    "conectarVozIde(area, null);",                                                // Publicações (solo dictar)
    "conectarVozIde(ajuste, () => revisar.click());",                             // revisar plan con Muse
    "conectarVozIde(instruccion, null);",                                         // instrucción de cada paso
    "conectarVozIde(texto);",                                                     // anotación de la pantalla
  ]) assert.ok(html.includes(anclaje), anclaje);
  assert.equal(html.split("conectarVozIde(prompt);").length - 1, 2);              // pedido a la equipe y pedir ajuste
  assert.equal(html.split("conectarVozIde(entrada);").length - 1, 2);             // chat de prueba e instrucción del agente
});

test("el micrófono solo existe en el programa, una vez por campo, y manda el audio solo a la puente", () => {
  const helper = html.match(/function conectarVozIde\(campo, enviar = "form"\) \{[\s\S]*?\n      \}\n/)[0];
  assert.match(helper, /if \(!window\.codestudioNativo \|\| !campo \|\| campo\.dataset\.vozIde\) return;/);
  assert.match(helper, /fetch\(AYUDANTE \+ "\/pc\/voz\/transcribir\?idioma="/);
  assert.match(helper, /"X-Codestudio-Token": tokenPuenteIde\(\)/);
  assert.match(helper, /evento\.key === "Escape"/);
  assert.match(helper, /MAX_VOZ_IDE_MS/);
  assert.doesNotMatch(helper, /groq\.com/);   // la tela nunca habla con Groq: solo la puente
  assert.match(css, /\.voz-ide-boton\[data-estado="gravando"\]/);
});
