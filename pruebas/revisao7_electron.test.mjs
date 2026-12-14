// Pruebas { todo: "bug: ..." } de la Revisión Muse 7 para el
// programa de Linux (Electron, escritorio/; dueño: Claude).
// Sin DOM ni Electron: se comprueba el código fuente, igual que
// pruebas/crm_telas.test.mjs. Cada test falla hoy y debe pasar
// cuando el bug se corrija.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const leer = (rel) => fs.readFileSync(path.join(raiz, rel), "utf8");

// Cuerpo de un manejador ipcMain.handle("nombre", ...): desde su
// «ipcMain.handle("nombre"» hasta el siguiente «ipcMain.handle(».
function cuerpoManejador(fuente, nombre) {
  const inicio = fuente.indexOf(`ipcMain.handle("${nombre}"`);
  assert.notEqual(inicio, -1, `${nombre} no está en principal.mjs`);
  const fin = fuente.indexOf("ipcMain.handle(", inicio + 1);
  return fuente.slice(inicio, fin === -1 ? undefined : fin);
}

test("R7-7: Electron con soporte (major >= 43, no la 33 sin soporte desde 2025-04-28)", () => {
  const pkg = JSON.parse(leer("escritorio/package.json"));
  const version = String(pkg.devDependencies?.electron || pkg.dependencies?.electron || "");
  const m = version.match(/(\d+)/);
  assert.ok(m, `no se encontró la versión de electron en package.json: ${version}`);
  assert.ok(Number(m[1]) >= 43, `electron ${version} no tiene soporte; actualizar a una versión con soporte (>= 43)`);
});

test("R7-8: la actualización verifica el contenido (hash/firma) antes de copiar la build", () => {
  const fuente = leer("escritorio/actualizar.mjs");
  // La firma sale de firmas.mjs (la misma al compilar en copiar_scripts.mjs y al actualizar).
  assert.match(fuente, /const \{ firma, firmaArbol \} = crearFirmas\(fs\)/, "actualizar.mjs debe usar las firmas de firmas.mjs");
  assert.doesNotMatch(fuente, /mtimeMs\)?\}`|\.size\}:/, "la firma no puede ser tamaño+fecha");
  const firmas = leer("escritorio/firmas.mjs");
  const inicio = firmas.indexOf("const firma =");
  assert.notEqual(inicio, -1, "firma no está en firmas.mjs");
  const fin = firmas.indexOf("};", inicio);
  const firma = firmas.slice(inicio, fin === -1 ? undefined : fin + 2);
  // La firma debe salir del contenido (hash) o de una verificación
  // de firma, no solo del tamaño y la fecha de modificación.
  assert.ok(/createHash|sha256|sha512|verify\(/.test(firma),
    "firma debe calcular un hash del contenido (createHash/sha256) o verificar una firma, no solo tamaño+fecha");
  // y el hash esperado viene de actualizar.json (lo graba copiar_scripts.mjs): sin él no se actualiza
  assert.match(fuente, /nueva !== sha256/, "el app.asar de la origen debe coincidir con el sha256 grabado");
  assert.match(leer("escritorio/copiar_scripts.mjs"), /sha256/, "copiar_scripts.mjs debe grabar el sha256 esperado");
});

test("R7-9: fuentesGrabacion no entrega títulos ni miniaturas sin gesto del usuario", () => {
  const fuente = leer("escritorio/principal.mjs");
  const c = cuerpoManejador(fuente, "codestudio:fuentesGrabacion");
  // Vale cualquiera de las dos correcciones: exigir gesto del
  // usuario (o diálogo de grabación abierto) antes de listar, o
  // no devolver miniaturas antes de la elección.
  const exigeGesto = /gesto|userGesture|dialogoGrabacion|grabacionAbierta|grabando/.test(c);
  const sinMiniaturas = !/miniatura/.test(c);
  assert.ok(exigeGesto || sinMiniaturas,
    "fuentesGrabacion debe exigir un gesto del usuario (o diálogo abierto) o no devolver miniaturas antes de la elección");
});

test("R7-10: micrófono/cámara y lectura del portapapeles no se conceden en silencio", () => {
  const fuente = leer("escritorio/principal.mjs");
  const inicio = fuente.indexOf("setPermissionRequestHandler");
  assert.notEqual(inicio, -1, "setPermissionRequestHandler no está en principal.mjs");
  const manejadores = fuente.slice(inicio, fuente.indexOf("setDisplayMediaRequestHandler", inicio));
  // Vale cualquiera de las dos correcciones: pedir confirmación
  // al usuario (diálogo) o sacar media/clipboard-read del
  // conjunto que se aprueba automáticamente.
  const pideConfirmacion = /showMessageBox|dialog\./.test(manejadores);
  const conjunto = (fuente.match(/const permitidos = new Set\(\[([\s\S]*?)\]\)/) || [])[1] || "";
  const fueraDelConjunto = !/"media"/.test(conjunto) && !/"clipboard-read"/.test(conjunto);
  assert.ok(pideConfirmacion || fueraDelConjunto,
    "media y clipboard-read deben pedir confirmación al usuario, no aprobarse en silencio");
});

test("R7-11: ia_local rechaza cuerpos demasiado grandes antes de leerlos", () => {
  const fuente = leer("escritorio/ia_local.mjs");
  // El límite debe comprobarse antes de leer el cuerpo (cabecera
  // content-length o constante de tamaño máximo del cuerpo).
  assert.ok(/content-length/i.test(fuente) || /MAX_(CUERPO|TAMANO|BODY)|LIMITE_CUERPO/.test(fuente),
    "atenderIaLocal debe rechazar cuerpos por encima de un límite antes de json()/arrayBuffer()");
});

test("R7-12: CODESTUDIO_URL solo acepta https: (y http://127.0.0.1 en pruebas)", async () => {
  const fuente = leer("escritorio/principal.mjs");
  // La validación vive en escritorio/sitio.mjs (sin Electron, para probarla de verdad):
  // principal.mjs debe tomar SITIO de elegirSitio y nunca de la variable a secas.
  assert.match(fuente, /const SITIO = elegirSitio\(process\.env\.CODESTUDIO_URL, \{ prueba: PRUEBA \}\)/,
    "SITIO debe salir de elegirSitio(process.env.CODESTUDIO_URL)");
  assert.ok(!/process\.env\.CODESTUDIO_URL\s*\|\|/.test(fuente), "CODESTUDIO_URL no debe usarse sin validar");
  assert.ok(JSON.parse(leer("escritorio/package.json")).build.files.includes("sitio.mjs"), "sitio.mjs debe ir en el paquete");
  const { elegirSitio, SITIO_PREDETERMINADO } = await import("../escritorio/sitio.mjs");
  const registro = [], registrar = l => registro.push(l);
  assert.equal(elegirSitio(undefined, { registrar }), SITIO_PREDETERMINADO);
  assert.equal(elegirSitio("https://otro.example/app", { registrar }), "https://otro.example/app");
  for (const malo of ["file:///etc/passwd", "data:text/html,hola", "http://evil.example", "javascript:alert(1)", "no es url", "https://u:p@otro.example"]) {
    assert.equal(elegirSitio(malo, { registrar }), SITIO_PREDETERMINADO, malo);
    assert.equal(elegirSitio(malo, { prueba: true, registrar }), SITIO_PREDETERMINADO, malo);
  }
  // http local solo en pruebas
  assert.equal(elegirSitio("http://127.0.0.1:8787", { registrar }), SITIO_PREDETERMINADO);
  assert.equal(elegirSitio("http://127.0.0.1:8787", { prueba: true, registrar }), "http://127.0.0.1:8787/");
  assert.equal(elegirSitio("http://localhost:8787", { prueba: true, registrar }), "http://localhost:8787/");
  assert.ok(registro.some(l => /rechazada/.test(l)) && registro.some(l => /abriendo/.test(l)), "el uso y el rechazo quedan en el registro");
});

test("el programa muestra el motivo del cierre bloqueado y conserva cambios por defecto", () => {
  const fuente = leer("escritorio/principal.mjs");
  const [handler] = fuente.match(/  sitio\.webContents\.on\("will-prevent-unload",[\s\S]*?^  \}\);/m);
  const ejecutar = eleccion => {
    let mostrar, permitir = false;
    runInNewContext(handler, {
      sitio: { webContents: { on: (_tipo, cb) => cb({ preventDefault: () => { permitir = true; } }) } },
      ventana: {},
      dialog: { showMessageBoxSync: (_ventana, opciones) => { mostrar = opciones; return eleccion; } },
    });
    return { mostrar, permitir };
  };
  const quedarse = ejecutar(0);
  assert.equal(quedarse.mostrar.defaultId, 0);
  assert.equal(quedarse.mostrar.cancelId, 0);
  assert.equal(quedarse.permitir, false);
  assert.equal(ejecutar(1).permitir, true);
});
