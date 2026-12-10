import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function funcion(nombre, entorno) {
  const codigo = html.match(new RegExp(`^      (async function ${nombre}\\([\\s\\S]*?^      })`, "m"));
  assert.ok(codigo, `Falta la función ${nombre}`);
  return runInNewContext(`(${codigo[1]})`, entorno);
}

test("Publicaciones abre el panel sin pedir cuenta ni contraseña de admin en Linux", async () => {
  const caja = { querySelector: () => ({}), innerHTML: "" };
  const nav = { hidden: true };
  const entorno = {
    window: { codestudioNativo: {} },
    $: selector => ({ "#admin": caja, "#navAdmin": nav }[selector]),
    adm: { estado: null, elegidas: [], ayudante: null, proyectosPc: [], proyectosPcActualizado: Date.now() },
    cuenta: null, PUEDE_DISCO: false, espacioLocal: null, accesoNativoIde: Promise.resolve(),
    aplazarRedibujoAdmin: () => false, carpetasOcultasAdmin: () => [],
    htmlEntrarAdmin: () => assert.fail("El programa no debe renderizar el formulario"),
    api: () => assert.fail("Abrir Publicaciones no requiere el servidor"),
    htmlAdmin: () => "<div>Publicaciones</div>",
    conectarAdmin() {}, pintarPreviaAdmin() {}, cargarResumenVisibleAdmin() {}
  };
  entorno.consultarAdmin = funcion("consultarAdmin", entorno);
  await entorno.consultarAdmin();
  await funcion("mostrarAdmin", entorno)();
  assert.equal(nav.hidden, false);
  assert.equal(caja.innerHTML, "<div>Publicaciones</div>");

  entorno.window.codestudioNativo = undefined;
  entorno.adm.estado = false;
  entorno.htmlEntrarAdmin = () => "<form>Administración</form>";
  entorno.conectarEntrarAdmin = () => {};
  await funcion("mostrarAdmin", entorno)();
  assert.equal(caja.innerHTML, "<form>Administración</form>");
});

test("El dueño usa Groq y sólo el programa recurre a la IA del PC", async () => {
  const datos = { red: "instagram", titulo: "Proyecto" };
  const error = Object.assign(new Error("admin"), { status: 401 });
  const peticiones = [];
  let autorizado = true;
  const entorno = {
    window: { codestudioNativo: {} },
    cuenta: "dueño", cuentaAdmin: true,
    accesoNativoIde: Promise.resolve(),
    api: async (ruta, opciones) => {
      peticiones.push(ruta);
      assert.deepEqual(JSON.parse(opciones.body), datos);
      if (!autorizado) throw error;
      return { texto: "Groq" };
    },
    tokenPuenteIde: () => true,
    solicitarPuenteIde: async (ruta, opciones) => {
      peticiones.push(ruta);
      assert.equal(opciones.datos.accion, "publicacion");
      assert.equal(opciones.datos.red, datos.red);
      return { texto: "IA del PC" };
    }
  };
  const solicitar = funcion("solicitarTextoAdmin", entorno);
  assert.equal(await solicitar(datos), "Groq");
  autorizado = false;
  assert.equal(await solicitar(datos), "IA del PC");
  entorno.cuenta = null;
  assert.equal(await solicitar(datos), "IA del PC");
  entorno.tokenPuenteIde = () => false;
  await assert.rejects(solicitar(datos), { error: "sin_ia_pc" });
  entorno.window.codestudioNativo = undefined;
  await assert.rejects(solicitar(datos), error);
  assert.deepEqual(peticiones, ["/api/admin/linkedin", "/api/admin/linkedin", "/ia", "/ia", "/api/admin/linkedin"]);
});

test("Las instrucciones locales de LinkedIn e Instagram coinciden con el Worker", () => {
  const bloque = /const SISTEMA_LINKEDIN = `[\s\S]*?const SISTEMA_INSTAGRAM = `[\s\S]*?`;/;
  const worker = readFileSync(new URL("../worker.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const puente = readFileSync(new URL("../scripts/puente_pc.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const esperado = worker.match(bloque);
  assert.ok(esperado);
  assert.equal(puente.match(bloque)?.[0], esperado[0]);
});
