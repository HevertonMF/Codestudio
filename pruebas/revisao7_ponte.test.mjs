// Pruebas { todo: "bug: ..." } de la Revisión Muse 7 para la puente local
// (dueño: Claude). Cada test falla hoy y debe pasar cuando el bug se
// corrija. Los tests de código-fuente leen el archivo del producto y
// comprueban que existe la protección; el de copias_local es de
// comportamiento, con HOME temporal en /tmp (nunca el HOME real).
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

// Cuerpo de una función: desde su declaración hasta el marcador que sigue.
function cuerpo(texto, inicio, fin) {
  const i = texto.indexOf(inicio);
  assert.notEqual(i, -1, `${inicio} no está en el archivo`);
  const f = fin ? texto.indexOf(fin, i + inicio.length) : -1;
  return texto.slice(i, f === -1 ? undefined : f);
}

const lenguajes = leer("scripts/puente_lenguajes.mjs");

test("R7-1: el adaptador debugpy arranca con PYTHONSAFEPATH=1 y cwd fuera del proyecto", () => {
  const c = cuerpo(lenguajes, "async function arrancarAdaptadorPython(", "// se puede cambiar en las pruebas");
  // el env puede armarse en línea o en entornoAdaptadorPython(); en los dos casos debe llevar PYTHONSAFEPATH: "1"
  const env = c.includes("entornoAdaptadorPython()") ? cuerpo(lenguajes, "function entornoAdaptadorPython(", "async function arrancarAdaptadorPython(") : c;
  assert.match(env, /PYTHONSAFEPATH:\s*"1"/, "el env del adaptador debe poner PYTHONSAFEPATH: \"1\", como entornoPyright()");
  assert.match(c, /cwd:\s*cwdNeutro\(\)/, "el adaptador debe arrancar con cwd en la carpeta neutra, no en la raíz del proyecto");
});

test("R7-2: /pc/dap/conectar solo acepta puertos abiertos por la propia puente", { todo: "bug: conectarDap conecta a cualquier puerto de 127.0.0.1" }, () => {
  const c = cuerpo(lenguajes, "function conectarDap(puerto) {", "// Node: el depurador de JavaScript");
  assert.ok(c.includes("servidoresPython") || c.includes("servidoresNode") || c.includes("puertosDap") || c.includes("puertosPermitidos") || c.includes("dapPermitido"),
    "conectarDap debe comprobar el puerto contra los servidores que abrió la propia puente");
});

test("R7-4: las plantillas Flask no generan app.run(debug=True)", { todo: "bug: los tres modelos Flask terminan con app.run(debug=True) (consola del depurador Werkzeug)" }, () => {
  const plantillas = leer("scripts/plantillas.mjs");
  assert.ok(!plantillas.includes("app.run(debug=True)"), "ninguna plantilla Flask debe generar app.run(debug=True)");
});

test("R7-5: /pulir exige el token de la puente además del Origin", { todo: "bug: /pulir, /estado y /archivo solo verifican el Origin, sin token" }, () => {
  const ayudante = leer("scripts/ayudante_openscreen.mjs");
  const c = cuerpo(ayudante, "req.url === \"/pulir\"", "responder(404, { error: \"ruta\" })");
  assert.ok(c.includes("X-Codestudio-Token"), "/pulir debe exigir la cabecera X-Codestudio-Token como /pc/*");
});

test("R7-6: pedirIa limita el código o lo pasa por stdin/fichero, no como argv sin límite", { todo: "bug: pedirIa pasa c.codigo sin límite como argumento (3 MB dan spawn E2BIG)" }, () => {
  const puente = leer("scripts/puente_pc.mjs");
  const c = cuerpo(puente, "async function pedirIa(c, ruta) {", "\nfunction ");
  // El límite debe estar en la definición de codigo, no en otro .slice() del cuerpo.
  const codigoLimitado = /codigo\s*=\s*String\(c\.codigo[^;]*\.slice\(/.test(c);
  const porStdinOFichero = c.includes("stdin") || (c.includes("writeFileSync") && c.includes("pedido"));
  assert.ok(codigoLimitado || porStdinOFichero, "pedirIa debe limitar c.codigo o pasar el pedido por stdin/fichero en vez de argv");
});

// ---- R7-3 (comportamiento): el .env no debe quedar en el punto de restauración ----
// HOME temporal: copias_local.mjs calcula BASE = ~/.local/share/codestudio-copias
// al importar, así que el HOME falso se fija antes de la importación dinámica.
// La papelera de este test solo borra carpetas dentro de os.tmpdir().
const casaFalsa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-r7-ponte-"));
const homeReal = process.env.HOME;
process.env.HOME = casaFalsa;

function gitMostrar(dirGit, ruta) {
  return new Promise((ok) => {
    execFile("git", ["--git-dir", dirGit, "show", `HEAD:${ruta}`], { timeout: 30_000 }, (e, stdout) =>
      ok(e ? null : String(stdout || "")));
  });
}

test("R7-3: el punto de restauración no guarda el .env del proyecto", { todo: "bug: crearPunto copia el .env al repositorio de copias y el secreto queda en el historial de git" }, async (t) => {
  const proyecto = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-r7-proy-"));
  t.after(() => {
    for (const d of [proyecto, casaFalsa]) if (d.startsWith(os.tmpdir())) fs.rmSync(d, { recursive: true, force: true });
    process.env.HOME = homeReal;
  });
  const secreto = `SECRETO_PRUEBA_R7_${Date.now()}`;
  fs.writeFileSync(path.join(proyecto, ".env"), `CLAVE=${secreto}\n`);
  fs.writeFileSync(path.join(proyecto, "app.js"), "console.log(1);\n");
  const { crearPunto } = await import("../scripts/copias_local.mjs");
  const hash = await crearPunto("sonda", proyecto, "prueba R7-3");
  assert.ok(hash, "crearPunto debe crear el punto");
  const dirGit = path.join(casaFalsa, ".local", "share", "codestudio-copias", "sonda.git");
  const contenido = await gitMostrar(dirGit, ".env");
  assert.ok(contenido === null || !contenido.includes(secreto), "el .env no debe estar en el commit del punto de restauración");
});
