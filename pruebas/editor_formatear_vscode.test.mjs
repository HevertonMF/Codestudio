// Pruebas del item 6 del pedido del editor (Formatar): lo que ya había (Shift+Alt+F, black por la
// puente, «Formatar ao salvar» apagado por defecto) y lo nuevo: prettier del PC por el ayudante para
// JS/CSS/HTML, aviso de cómo instalar el formateador que falta, ruta solo de dentro del proyecto y
// selecciones que vuelven a su sitio. El ayudante se prueba con un prettier falso en un PATH temporal
// (nunca el de verdad) y la pantalla con su código real en node:vm, como los items 1–5.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { blackDisponible, formatear, prettierDisponible, rutaPrettier } from "../scripts/formatear.mjs";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ES = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

// ---------- ayudante: prettier falso en PATH temporal ----------
const PATH_ORIGINAL = process.env.PATH || "";
const dirFalso = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-prettier-falso-"));
assert.ok(dirFalso.startsWith(os.tmpdir()));   // solo se borra lo creado aquí dentro
fs.writeFileSync(path.join(dirFalso, "prettier"), `#!/usr/bin/env node
let entrada = "";
process.stdin.on("data", d => entrada += d);
process.stdin.on("end", () => {
  if (entrada.includes("DORMIR")) { setTimeout(() => process.stdout.write(entrada), 5000); return; }
  if (entrada.includes("ERRO_SINTAXE")) {
    process.stderr.write("[error] stdin: SyntaxError: Unexpected token (1:9)\\n");
    process.exit(2);
  }
  process.stdout.write("/*" + process.argv.slice(2).join(" ") + "*/\\n" + entrada.replace(/=(\\d)/g, " = $1"));
});
`, { mode: 0o755 });
process.on("exit", () => { process.env.PATH = PATH_ORIGINAL; fs.rmSync(dirFalso, { recursive: true, force: true }); });

async function conPrettierFalso(fn) {
  process.env.PATH = dirFalso + path.delimiter + PATH_ORIGINAL;
  try { return await fn(); } finally { process.env.PATH = PATH_ORIGINAL; }
}
// un prettier de verdad en las carpetas del sistema ganaría al «ausente» de abajo (no al falso: el PATH va primero)
const hayPrettierDelSistema = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin"]
  .some(dir => { try { fs.accessSync(path.join(dir, "prettier"), fs.constants.X_OK); return true; } catch { return false; } });

test("ayudante: JS/CSS/HTML con el prettier del PC (stdin, parser y sangría del archivo)", async () => {
  await conPrettierFalso(async () => {
    assert.equal(rutaPrettier(), path.join(dirFalso, "prettier"));   // ruta absoluta, nunca node_modules/.bin
    const js = await formatear({ ruta: "src/app.js", texto: "const a=1;\n" });
    assert.match(js.texto, /--parser babel --print-width 110 --tab-width 2/);
    assert.match(js.texto, /const a = 1;/);
    assert.equal(js.cambiado, true);
    const css = await formatear({ ruta: "estilo.css", texto: "a{color:red}\n", tabulacion: 4 });
    assert.match(css.texto, /--parser css --print-width 110 --tab-width 4/);
    const html = await formatear({ ruta: "index.html", texto: "<p>oi</p>\n", tabulacion: "tab" });
    assert.match(html.texto, /--parser html --print-width 110 --use-tabs/);
    const jsx = await formatear({ ruta: "App.jsx", texto: "const a=1;\n", tabulacion: 99 });
    assert.match(jsx.texto, /--parser babel .* --tab-width 2/);   // tabulacion rara: 2, nunca texto libre
  });
});

test("ayudante: error de sintaxis de prettier da 422 legible y no devuelve texto a medias", async () => {
  await conPrettierFalso(async () => {
    await assert.rejects(formatear({ ruta: "app.js", texto: "ERRO_SINTAXE\n" }),
      e => e.status === 422 && /SyntaxError/.test(e.detalle) && !e.detalle.includes("[error]"));
  });
});

test("ayudante: formateador que se cuelga muere por tiempo límite (504)", async () => {
  await conPrettierFalso(async () => {
    await assert.rejects(formatear({ ruta: "app.js", texto: "DORMIR\n" }, { tiempoMax: 300 }),
      e => e.status === 504 && /tempo esgotado/.test(e.detalle));
  });
});

test("ayudante: nunca formata un archivo que no es del proyecto (ruta absoluta o con ..)", async () => {
  for (const ruta of ["../fuera.js", "/tmp/fuera.js", "src/../../fuera.py", "C:\\fuera.js", ""])
    await assert.rejects(formatear({ ruta, texto: "const a=1;\n" }), e => e.status === 400 && e.message === "datos", ruta);
});

test("ayudante: formateador ausente dice cuál falta (para el aviso de instalación)", async (t) => {
  if (!blackDisponible())
    await assert.rejects(formatear({ ruta: "x.py", texto: "x=1\n" }),
      e => e.status === 404 && e.message === "lenguaje" && e.detalle === "black");
  if (hayPrettierDelSistema) return t.skip("hay un prettier de verdad en el sistema");
  process.env.PATH = dirFalso + "-vacio";   // sin prettier en el PATH ni en el sistema
  try {
    assert.equal(prettierDisponible(), false);
    await assert.rejects(formatear({ ruta: "app.js", texto: "const a=1;\n" }),
      e => e.status === 404 && e.message === "lenguaje" && e.detalle === "prettier");
  } finally { process.env.PATH = PATH_ORIGINAL; }
});

// ---------- pantalla: código real en vm ----------
function funcion(nombre) {
  const inicio = HTML.search(new RegExp(`\\n      (async )?function ${nombre}\\(`));
  assert.ok(inicio >= 0, `no se encontró ${nombre} en web/index.html`);
  return HTML.slice(inicio, HTML.indexOf("\n      }\n", inicio) + 9);
}
function cargar(nativo) {
  const contexto = { console, window: { codestudioNativo: nativo }, t: s => s,
    ext: c => (c.split(".").pop() || "").toLowerCase(), lenguajeLspIde: () => null };
  vm.createContext(contexto);
  const lenguajes = HTML.match(/const lenguajesFormatoIde = \(\) => \[[\s\S]*?\];/)[0];
  const clave = HTML.match(/const claveFormatoIde = [^\n]+/)[0];
  return vm.runInContext(
    funcion("avisoInstalacionFormatoIde") + "\n" + funcion("restaurarSeleccionesFormatoIde") + "\n" +
    lenguajes + "\n" + clave + "\n" + funcion("formatearAlGuardarIde") +
    "\n;({ avisoInstalacionFormatoIde, restaurarSeleccionesFormatoIde, formatearAlGuardarIde, lenguajesFormatoIde })", contexto);
}
const pantalla = cargar(true);

test("pantalla: el aviso de formateador ausente dice cómo instalarlo", () => {
  assert.match(pantalla.avisoInstalacionFormatoIde("prettier"), /npm install -g prettier/);
  assert.match(pantalla.avisoInstalacionFormatoIde("black"), /instalar_formateadores\.sh/);
  assert.match(pantalla.avisoInstalacionFormatoIde("google-java-format"), /instalar_formateadores\.sh/);
});

test("pantalla: tras formatear, las selecciones vuelven recortadas a lo que hay ahora", () => {
  let puestas = null;
  const doc = { firstLine: () => 0, lastLine: () => 1, getLine: n => ["const a = 1;", ""][n],
    setSelections: s => { puestas = JSON.parse(JSON.stringify(s)); } };
  assert.equal(pantalla.restaurarSeleccionesFormatoIde(doc,
    [{ anchor: { line: 0, ch: 3 }, head: { line: 9, ch: 99 } }]), true);
  assert.deepEqual(puestas, [{ anchor: { line: 0, ch: 3 }, head: { line: 1, ch: 0 } }]);
  assert.equal(pantalla.restaurarSeleccionesFormatoIde(doc, []), false);
  assert.equal(pantalla.restaurarSeleccionesFormatoIde(doc, null), false);
});

test("pantalla: «Formatar ao salvar» viene apagado y se enciende por lenguaje", () => {
  assert.match(HTML, /formatear: false\n/);   // PREDETERMINADAS_IDE
  const apagado = { formatear: false };
  for (const ruta of ["app.py", "app.js", "estilo.css", "index.html", "datos.json"])
    assert.equal(pantalla.formatearAlGuardarIde(ruta, apagado), false, ruta);
  assert.equal(pantalla.formatearAlGuardarIde("app.js", { formatear: false, formatear_js: true }), true);
  assert.equal(pantalla.formatearAlGuardarIde("estilo.css", { formatear: false, formatear_js: true }), false);
  assert.equal(pantalla.formatearAlGuardarIde("app.jsx", { formatear: false, formatear_js: true }), true);
  assert.equal(pantalla.formatearAlGuardarIde("notas.txt", { formatear: true, formatear_txt: true }), false);
});

test("pantalla: Shift+Alt+F en los dos editores, paleta, panel ⌨ y tecla reservada; Ctrl+Enter sigue Ejecutar", () => {
  assert.equal(HTML.split('"Shift-Alt-F": cm => formatearIde(cm)').length - 1, 2);
  assert.match(HTML, /\["formatear", t\("Formatar documento"\), \["Shift\+Alt\+F"\], \(\) => formatearIde\(\)\]/);
  assert.match(HTML, /\["Shift\+Alt\+F", "Formatar o código"\]/);
  assert.match(HTML, /"Ctrl\+Shift\+O", "Shift\+Alt\+F",/);   // TECLAS_RESERVADAS_IDE
  assert.match(HTML, /"Ctrl-Enter": \(\) => ejecutarIde\(\)/);
  assert.match(HTML, /"Ctrl-Enter": \(\) => ejecutarIde\(ide\.derecha\)/);
});

test("pantalla: en el programa JS/CSS/HTML va por la puente y sin prettier/puente vuelve al CDN; la web no cambia", () => {
  assert.match(HTML, /const nativoWeb = window\.codestudioNativo && est\.pc && web;/);
  assert.match(HTML, /if \(nativo \|\| nativoWeb\) \{/);
  assert.match(HTML, /tabulacion: sangria === "\\t" \? "tab" : sangria/);
  assert.match(HTML, /const sinPuente = \(err\.estado === 404 && err\.message === "lenguaje"\)/);
  assert.match(HTML, /await cargarBiblioteca\("prettier"\)/);   // el camino de antes sigue ahí
  assert.match(HTML, /window\.codestudioNativo && web \? avisoInstalacionFormatoIde\("prettier"\)/);
  // guardar: formatea en silencio antes y un fallo no impide guardar (formatearIde captura sus errores)
  assert.match(HTML, /if \(formatearAlGuardarIde\(ruta, opcionesFormato\)\) await formatearIde\(null, ruta, true\);/);
});

test("pantalla: textos nuevos con traducción al español", () => {
  for (const clave of ["Formatar documento",
    "Prettier não instalado no PC: instale com «npm install -g prettier».",
    "Formatador não instalado: rode «bash scripts/instalar_formateadores.sh» no terminal do projeto."])
    assert.equal(typeof ES[clave], "string", clave);
});
