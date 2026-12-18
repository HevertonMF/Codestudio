import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");

function funcion(nombre, entorno) {
  const codigo = html.match(new RegExp(`^      ((?:async )?function ${nombre}\\([\\s\\S]*?^      })`, "m"));
  assert.ok(codigo, `Falta la función ${nombre}`);
  return runInNewContext(`(${codigo[1]})`, entorno);
}

test("histórico de posts: publicados com link, copiar e republicar sem publicar sozinho", () => {
  const caja = { innerHTML: "", querySelector: () => null, onclick: null };
  const entorno = {
    adm: { sel: "pc:1" },
    planAdmin: { agenda: [
      { id: "a", clave: "pc:1", proyecto: "Uno", red: "LinkedIn", fecha: "2026-12-10", hora: "10:00", publicada: true, texto: "Texto viejo", enlace: "https://www.linkedin.com/posts/uno" },
      { id: "b", clave: "pc:1", proyecto: "Uno", red: "Instagram", fecha: "2026-12-12", publicada: true },
      { id: "c", clave: "pc:1", proyecto: "Uno", red: "LinkedIn", fecha: "2026-12-20", publicada: false },
    ] },
    comoLista: v => Array.isArray(v) ? v : [],
    borradorAdmin: () => "Borrador LinkedIn", borradorIgAdmin: () => "Borrador Instagram",
    leerAjusteIde: () => "", URL,
    escaparHtml: v => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
    idiomaActual: "pt",
    t: (texto, valores = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? ""),
    $: () => caja,
  };
  entorno.historialPostsAdmin = funcion("historialPostsAdmin", entorno);
  const filas = entorno.historialPostsAdmin();
  assert.deepEqual(Array.from(filas, f => f.id), ["b", "a"]);
  assert.equal(filas[1].texto, "Texto viejo");
  assert.match(filas[1].enlace, /linkedin/);
  assert.equal(filas[0].texto, "Borrador Instagram");
  const pintar = funcion("pintarHistorialPostsPcAdmin", entorno);
  for (let vez = 0; vez < 2; vez++) {
    pintar();
    assert.equal((caja.innerHTML.match(/data-copiar-post=/g) || []).length, 2);
    assert.equal((caja.innerHTML.match(/data-republicar-post=/g) || []).length, 2);
    assert.match(caja.innerHTML, /https:\/\/www\.linkedin\.com\/posts\/uno/);
    assert.doesNotMatch(caja.innerHTML, /2026-12-20/);
  }
  assert.match(html, /data-republicar-post[^]*?guardarBorrador/);
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Histórico de posts"], "Historial de publicaciones");
  assert.equal(local["Republicar"], "Volver a publicar");
});

test("prévia do X em Publicações: texto, contador 280 e vídeo, pintando duas vezes", () => {
  const caja = { innerHTML: "" }, midia = { dataset: {}, innerHTML: "" };
  const limite = { textContent: "", classList: { toggle() {} } };
  const elementos = { "#admPostTextoX": caja, "#admPostMidiaX": midia,
    "#admTextoX": { value: "Olá #codestudio" }, "#admLimiteX": limite };
  const entorno = {
    $: selector => elementos[selector], adm: { video: { url: "blob:video" } },
    t: texto => texto, escaparHtml: texto => String(texto).replace(/</g, "&lt;")
  };
  for (const nombre of ["pesoPostXIde", "pintarLimitePostAdmin", "pintarPreviaXAdmin"])
    entorno[nombre] = funcion(nombre, entorno);
  entorno.pintarPreviaXAdmin();
  const primera = caja.innerHTML;
  entorno.pintarPreviaXAdmin();
  assert.equal(caja.innerHTML, primera);
  assert.match(caja.innerHTML, /Olá/);
  assert.match(limite.textContent, /^\d+\/280$/);
  assert.match(midia.innerHTML, /blob:video/);
  assert.match(html, /id="admPostTextoX"/);
  assert.match(html, /codestudioPostX:/);
});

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

test("El guion automático del PC usa la ruta de la nueva versión y admite el puente anterior", async () => {
  let error;
  const datos = { guion: { ruta: "/", pasos: [] }, paginas: [], tipo: "web", consola: null, explicacion: "" };
  const generar = funcion("generarGuionPcAdmin", {
    URLSearchParams,
    solicitarPuenteIde: async ruta => {
      assert.equal(ruta, "/proyecto/roteiro-auto?proyecto=uno+dos");
      if (error) throw error;
      return datos;
    }
  });
  assert.equal(await generar({ proyecto: "uno dos" }), datos);
  error = { estado: 404 };
  assert.equal(await generar({ proyecto: "uno dos" }), null);
  error = { estado: 500 };
  await assert.rejects(generar({ proyecto: "uno dos" }), error);
});

test("El diálogo del programa genera y carga pasos editables y conserva el guion guardado", () => {
  const cuerpo = html.match(/^      async function abrirGuionAdmin\([\s\S]*?^      }/m)?.[0];
  assert.match(cuerpo, /pcAdmin\(sel\)/);
  assert.match(cuerpo, /\(modo === "todo" \|\| alternativa\) && !guardado && automatico\?\.guion/);
  assert.match(cuerpo, /t\("Gerar roteiro completo"\)[\s\S]*?await generarGuionPcAdmin\(x, alternativa\)/);
  assert.match(cuerpo, /guion\.pasos = datos\.guion\.pasos;\s*dibujar\(\)/);
  assert.match(cuerpo, /datos\.explicacion/);
  assert.match(cuerpo, /of datos\.paginas/);
  assert.match(cuerpo, /guardarPublicacionPcAdmin\(x, \{ guion: leerGuion\(\), \.\.\.\(alternativa \? \{ entrada: alternativa \}/);
});

test("El recorrido baja en tramos y conserva el progreso y las leyendas de cada paso", async () => {
  const acciones = [], progreso = [], leyendas = [];
  const entorno = {
    urlDemoPcAdmin: (base, ruta) => base + ruta,
    t: (_, { n, total }) => `Paso ${n} de ${total}`,
    leyendaDemo: texto => leyendas.push(texto),
    focoDemo() {}
  };
  entorno.recorrerPaginaGuionAdmin = funcion("recorrerPaginaGuionAdmin", entorno);
  const ejecutar = funcion("ejecutarGuionAdmin", entorno);
  await ejecutar({
    marco: { getBoundingClientRect: () => ({ height: 100, width: 200, top: 0, left: 0 }) },
    pedir: async (accion, datos) => {
      if (accion === "rect") return { alto: 325 };
      acciones.push(datos.y ?? datos.selector);
    }
  }, "http://127.0.0.1:8080", { ruta: "/", pasos: [
    { tipo: "rolar", leyenda: "Página completa" },
    { tipo: "rolar", selector: "#pie", leyenda: "Pie de página" }
  ] }, () => true, async () => {}, texto => progreso.push(texto));
  assert.deepEqual(acciones, [0, 72, 144, 216, 225, 1_000_000_000, "#pie"]);
  assert.deepEqual(progreso, ["Paso 1 de 2", "Paso 2 de 2"]);
  assert.deepEqual(leyendas, ["Página completa", "Pie de página"]);
});

test("La grabación de consola espera las solicitudes de entrada y el fin del programa", async () => {
  const est = { esperandoEntrada: false };
  const campo = { value: "" }, enviadas = [];
  let terminar;
  const grabar = funcion("grabarConsolaGuionAdmin", {
    ide: est, t: texto => texto, adm: {},
    $: selector => selector === ".ide-terminal-entrada" && est.esperandoEntrada ? campo : null,
    ejecutarConSalidaPcIde: (estado, comando, entrada, opciones) => {
      assert.equal(estado, est);
      assert.equal(comando, "python3 main.py");
      assert.equal(entrada, "");
      assert.equal(opciones.grabacion, true);
      return new Promise(resolver => { terminar = resolver; });
    },
    responderTerminal: async (estado, linea) => {
      assert.equal(estado, est);
      assert.ok(est.esperandoEntrada);
      assert.equal(campo.value, linea);
      enviadas.push(linea);
      est.esperandoEntrada = false;
      return true;
    }
  });
  await grabar(est, { comando: "python3 main.py", entradas: ["Ana", ""] }, () => true, async ms => {
    if (ms !== 150) return;
    if (enviadas.length === 2) terminar(true);
    else est.esperandoEntrada = true;
  }, () => {});
  assert.deepEqual(enviadas, ["Ana", ""]);
});

test("La captura nativa abre con dos segundos de tarjeta y termina con tres segundos de plano general", () => {
  const cuerpo = html.match(/^      async function grabarResultadoPcAdmin\([\s\S]*?^      }/m)?.[0];
  assert.match(cuerpo, /setTimeout\(detener, 180000\)/);
  assert.match(cuerpo, /rec\.start\(1000\)[\s\S]*?await esperar\(2000\);\s*if \(vivo\(\)\) \{\s*tarjetaDemo\(null\)/);
  assert.match(cuerpo, /await Promise\.race\(\[recorrido, cancelado\]\)[\s\S]*?focoDemo\(cuadro\.x, cuadro\.y, true\);\s*await esperar\(3000\)/);
  assert.match(cuerpo, /capaDemo\(\)\.classList\.add\("demo-corte-directo"\)/);
  assert.match(html, /\.demo-corte-directo \.demo-tarjeta \{ transition: none; \}/);
  assert.match(cuerpo, /ponerModoIde\("ejecutar"\)/);
  assert.match(cuerpo, /alternarMaximoPanelIde\(\)/);
  assert.match(cuerpo, /detenerSalidaPcIde\(editor, editor\.procesoSalidaPc\)/);
  assert.match(html, /grabacion && codigo === 0 \? t\("✓ Programa terminou\."\)/);
});

test("El archivo final se puede cambiar y debe ser confirmado por el puente", async () => {
  const entrada = "011-Buscador de videojuegos.py";
  let confirma = true;
  const generar = funcion("generarGuionPcAdmin", {
    URLSearchParams,
    solicitarPuenteIde: async ruta => {
      const consulta = new URL(ruta, "http://127.0.0.1").searchParams;
      assert.equal(consulta.get("proyecto"), "videojuegos");
      assert.equal(consulta.get("entrada"), entrada);
      return confirma ? { entrada, guion: { ruta: "/", pasos: [] } } : { guion: { ruta: "/", pasos: [] } };
    }
  });
  assert.equal((await generar({ proyecto: "videojuegos" }, entrada)).entrada, entrada);
  confirma = false;
  await assert.rejects(generar({ proyecto: "videojuegos" }, entrada), { message: "entrada_demo" });
  const cuerpo = html.match(/^      async function abrirGuionAdmin\([\s\S]*?^      }/m)?.[0];
  assert.match(cuerpo, /campo\("Arquivo final", archivoFinal\)/);
  assert.match(cuerpo, /iniciarDemoPcAdmin\(x, alternativa\)/);
  assert.match(cuerpo, /demo\.entrada !== entrada/);
  assert.match(cuerpo, /\(resumen\.guion\.entrada \|\| resumen\.entrada\) === entrada/);
});

test("El selector del archivo final excluye el banco y ordena los nombres por número", async () => {
  const listar = funcion("listarEntradasGuionAdmin", {
    comoLista: valor => valor,
    rutaValida: valor => !valor.startsWith("../"),
    arbolPcIde: async () => ({ archivos: [
      { ruta: "011-Buscador de videojuegos.py" },
      { ruta: "9-Ejemplo.py" },
      { ruta: "1-Estudio.py" },
      { ruta: "videojuegos20261125.db", binario: true },
      { ruta: "../ejemplo.sh" }
    ] })
  });
  assert.deepEqual(Array.from(await listar({ proyecto: "videojuegos" }, "011-Buscador de videojuegos.py")),
    ["1-Estudio.py", "9-Ejemplo.py", "011-Buscador de videojuegos.py"]);
});

test("Preparar tudo: confirmar «Projeto finalizado» marca e continua o fluxo sozinho; cancelar para", async () => {
  const crear = () => {
    const oyentes = [], guardados = [];
    let aceptar = null;
    const dialogo = { addEventListener: (tipo, fn) => { if (tipo === "close") oyentes.push(fn); } };
    const cerrar = () => setTimeout(() => oyentes.splice(0).forEach(fn => fn()), 0);   // «close» llega en otra tarea
    const entorno = {
      t: texto => texto,
      $: selector => ({ "#confirmDialog": dialogo, "#admAutoEstado": { textContent: "" } }[selector]),
      resumenProyectoAdmin: async () => ({ finalizado: false }),
      guardarPublicacionPcAdmin: async (x, campos) => { guardados.push(campos); },
      cargarResumenVisibleAdmin: async () => {},
      mensajePublicacionPcAdmin: () => "erro",
      confirm: (titulo, texto, fn) => { aceptar = () => { cerrar(); fn(); }; }
    };
    return { entorno, guardados, confirmar: () => aceptar(), cancelar: cerrar };
  };
  const ya = crear();
  assert.equal(await funcion("exigirFinalizadoAdmin", ya.entorno)({}, { finalizado: true }), true);

  const si = crear();
  const promesa = funcion("exigirFinalizadoAdmin", si.entorno)({}, { finalizado: false });
  si.confirmar();
  assert.equal(await promesa, true);
  assert.equal(JSON.stringify(si.guardados), JSON.stringify([{ finalizado: true }]));

  const no = crear();
  const cancelada = funcion("exigirFinalizadoAdmin", no.entorno)({}, { finalizado: false });
  no.cancelar();
  assert.equal(await cancelada, false);
  assert.equal(no.guardados.length, 0);

  const falla = crear();
  falla.entorno.guardarPublicacionPcAdmin = async () => { throw new Error("x"); };
  const fallida = funcion("exigirFinalizadoAdmin", falla.entorno)({}, { finalizado: false });
  falla.confirmar();
  assert.equal(await fallida, false);

  // quien llama sigue con el flujo después de confirmar (no hay un «return false» fijo)
  assert.match(html, /modo === "todo" && \(!await exigirFinalizadoAdmin\(x, resumen\) \|\| adm\.sel !== sel\)/);
});

test("Sólo el iframe de la demo del proyecto añade permiso para formularios", () => {
  const cuerpo = html.match(/^      function zonaDemoPcAdmin\([\s\S]*?^      }/m)?.[0];
  assert.match(cuerpo, /marco\.setAttribute\("sandbox", "allow-scripts allow-same-origin allow-forms"\)/);
  assert.equal(html.match(/allow-scripts allow-same-origin allow-forms/g)?.length, 1);
});

function escenarioGuion(fallos, paginaViva = true) {
  const visitados = [], registro = [];
  let omitidos = 0, salud = 0;
  const entorno = {
    urlDemoPcAdmin: (base, ruta) => base + ruta,
    t: texto => texto, leyendaDemo() {}, focoDemo() {},
    console: { warn: (_, dato) => registro.push(dato.error) }
  };
  entorno.comprobarPaginaDemoAdmin = funcion("comprobarPaginaDemoAdmin", entorno);
  const ejecutar = funcion("ejecutarGuionAdmin", entorno);
  const vista = {
    marco: { getBoundingClientRect: () => ({ height: 100, width: 200, top: 0, left: 0 }) },
    pedir: async (accion, { selector }) => {
      if (accion === "hola") {
        salud++;
        if (!paginaViva) throw new Error("timeout");
        return;
      }
      const indice = Number(selector.slice(1));
      visitados.push(indice);
      if (fallos[indice]) throw new Error(fallos[indice]);
    }
  };
  const guion = { ruta: "/", pasos: fallos.map((_, i) => ({ tipo: "rolar", selector: "#" + i })) };
  return {
    ejecutar: () => ejecutar(vista, "http://127.0.0.1:8080", guion, () => true, async () => {}, () => {}, () => { omitidos++; }),
    resultado: () => ({ visitados, registro, omitidos, salud })
  };
}

test("El guion sigue tras un selector ausente y un timeout con la página viva", async () => {
  const escenario = escenarioGuion(["no_encontrado", "timeout", null, "no_encontrado", null]);
  await escenario.ejecutar();
  assert.deepEqual(escenario.resultado(), {
    visitados: [0, 1, 2, 3, 4], registro: ["no_encontrado", "timeout", "no_encontrado"], omitidos: 3, salud: 1
  });
  assert.match(html, /video\?\.pasosOmitidos[\s\S]*?estado\.textContent = omitidos \? resumen \+ " " \+ avisoPasos/);
});

test("El guion se interrumpe con tres fallos seguidos o al perder la página", async () => {
  const seguidos = escenarioGuion(["no_encontrado", "no_encontrado", null, "no_encontrado", "no_encontrado", "no_encontrado", null]);
  await assert.rejects(seguidos.ejecutar(), { message: "pasos_seguidos_demo" });
  assert.deepEqual(seguidos.resultado().visitados, [0, 1, 2, 3, 4, 5]);
  const caida = escenarioGuion(["timeout", null], false);
  await assert.rejects(caida.ejecutar(), { message: "demo_sin_respuesta" });
  assert.deepEqual(caida.resultado().visitados, [0]);
});

test("Recientes abre la carpeta vinculada aunque siga cargando la reapertura cancelada", async () => {
  const proyecto = { id: "abc", nombre: "videojuegos", ruta: "/proyectos/videojuegos" };
  const datos = { actual: { proyectos: [proyecto], nombre: null }, recientes: [], guardados: [] };
  const reapertura = { datos }, editor = { inert: false };
  let liberar, cargas = 0, aplicado;
  const bloqueado = new Promise(resolver => { liberar = resolver; });
  const entorno = {
    espaciosOcupadosIde: null, reaperturaPcIde: reapertura, espacioLocal: null,
    tokenPuenteIde: () => true,
    $: () => editor,
    cargarRaizEspacioIde: async () => { if (++cargas === 1) await bloqueado; return {}; },
    solicitarPuenteIde: async (ruta, opciones) => {
      assert.equal(ruta, "/espacios");
      if (opciones.datos) assert.equal(opciones.datos.proyectos.join(","), proyecto.id);
      return datos;
    },
    aplicarConjuntoIde: (_, cargados, preferido) => { aplicado = preferido; assert.ok(cargados.has(preferido)); },
    mostrarAperturaEditor: () => {}, ocultarAperturaEditor: () => {},
    cancelarReaperturaPcIde: () => { entorno.reaperturaPcIde = null; },
    confirmarSalidaEspacioIde: (_, abrir) => abrir(),
    mensajePuenteIde: error => { throw error; }
  };
  entorno.operarConjuntoIde = funcion("operarConjuntoIde", entorno);
  const codigo = html.match(/^      (function abrirConjuntoIde\([\s\S]*?^      })/m)?.[1];
  assert.ok(codigo);
  entorno.abrirConjuntoIde = runInNewContext("(" + codigo + ")", entorno);
  const carga = entorno.abrirConjuntoIde([proyecto], null, { reapertura });
  const recientes = await funcion("carpetasRecientesIde", entorno)();
  assert.equal(recientes[0].nombre, proyecto.nombre);
  const apertura = recientes[0].abrir();
  assert.equal(cargas, 1);
  assert.equal(editor.inert, true);
  liberar();
  await Promise.all([carga, apertura]);
  assert.equal(cargas, 2);
  assert.equal(aplicado, proyecto.id);
  assert.equal(editor.inert, false);
});

test("Cada carga del iframe recupera el plano general y bloquea focos por 1500 ms", () => {
  const zona = html.match(/^      function zonaDemoPcAdmin\([\s\S]*?^      }/m)?.[0];
  const grabar = html.match(/^      async function grabarResultadoPcAdmin\([\s\S]*?^      }/m)?.[0];
  const guion = html.match(/^      async function ejecutarGuionAdmin\([\s\S]*?^      }/m)?.[0];
  assert.match(zona, /marco\.addEventListener\("load", alCargar\)/);
  assert.match(zona, /marco\.removeEventListener\("load", alCargar\)/);
  assert.match(grabar, /zonaDemoPcAdmin\(urlDemoPcAdmin\(demo\.url, guion\.ruta\), encuadrar\)/);
  assert.match(guion, /vista\.encuadrar\?\.\(\);\s*await vista\.navegar[^;]+;\s*await esperar\(1500\)/);
  let ahora = 2000;
  const entorno = { DEMO: { activo: true, t0: 1000, focos: [] }, performance: { now: () => ahora } };
  entorno.focoDemo = funcion("focoDemo", entorno);
  funcion("encuadrarDemoPcAdmin", entorno)({ left: 0, top: 0, width: 800, height: 600 });
  ahora = 3499;
  entorno.focoDemo(22, 33, false, true);
  ahora = 3500;
  entorno.focoDemo(44, 55, false, true);
  assert.deepEqual(JSON.parse(JSON.stringify(entorno.DEMO.focos)), [
    { t: 1000, x: 400, y: 300, todo: true },
    { t: 2500, x: 44, y: 55, todo: false, clic: true }
  ]);
});

test("El final deja tres segundos de plano general incluso al detener la captura", () => {
  const cerrar = funcion("cerrarFocosDemoPcAdmin", {});
  const cuadro = { x: 400, y: 300, todo: true };
  const focos = [
    { t: 0, ...cuadro },
    { t: 70000, x: 750, y: 500, todo: false, clic: true },
    { t: 76000, x: 700, y: 550, todo: false, clic: true }
  ];
  assert.deepEqual(Array.from(cerrar(focos, cuadro, 77000), punto => ({ ...punto })), [
    ...focos.slice(0, 2), { t: 74000, ...cuadro }
  ]);
  assert.deepEqual(Array.from(cerrar(focos, cuadro, 2000), punto => ({ ...punto })), [{ t: 0, ...cuadro }]);
});

test("rascunhos mostram estado: agendado, falta texto, texto pronto e vídeo só quando conhecido", () => {
  const caja = { innerHTML: "", querySelector: () => null };
  const textos = { "pc:1": ["li", "ig"], "pc:2": ["li", "ig"], "pc:3": ["li", ""], "pc:4": ["li", "ig"] };
  const entorno = {
    adm: { proyectosPc: [1, 2, 3, 4].map(n => ({ id: String(n), nombre: "Projeto " + n })), sel: "pc:2", video: { nombre: "v.mp4" } },
    planAdmin: { agenda: [{ clave: "pc:1", fecha: "2026-12-20", hora: "10:00", publicada: false },
      { clave: "pc:4", fecha: "2026-12-01", publicada: false }] },
    comoLista: v => Array.isArray(v) ? v : [],
    leerTextoVideo: () => "2026-12-18T09:00:00",
    borradorAdmin: id => textos[id][0], borradorIgAdmin: id => textos[id][1],
    fechaLocalAdmin: () => "2026-12-18",
    escaparHtml: v => String(v), idiomaActual: "pt",
    t: (texto, valores = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => valores[k] ?? ""),
    $: () => caja,
  };
  entorno.estadoBorradorPcAdmin = funcion("estadoBorradorPcAdmin", entorno);
  assert.match(entorno.estadoBorradorPcAdmin("pc:1"), /Agendado para 20\/12\/2026/);
  assert.match(entorno.estadoBorradorPcAdmin("pc:2"), /Texto pronto.*[Vv]ídeo pronto/);
  assert.match(entorno.estadoBorradorPcAdmin("pc:3"), /Falta texto do Instagram/);
  assert.equal(entorno.estadoBorradorPcAdmin("pc:4"), "Texto pronto", "sem afirmar vídeo de projeto não selecionado");
  const pintar = funcion("pintarBorradoresPcAdmin", entorno);
  for (let vez = 0; vez < 2; vez++) {
    pintar();
    assert.equal((caja.innerHTML.match(/data-borrador=/g) || []).length, 4);
    assert.match(caja.innerHTML, /Agendado para/);
    assert.match(caja.innerHTML, /Falta texto do Instagram/);
  }
  const local = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  assert.equal(local["Falta texto do Instagram"], "Falta el texto de Instagram");
  assert.equal(local["Texto pronto"], "Texto listo");
});

test("Las leyendas consecutivas iguales comparten un solo evento y los pasos vacíos ocultan el globo", () => {
  const cambios = [];
  const elemento = { textContent: "", classList: { toggle: (_, visible) => cambios.push(visible) } };
  let ahora = 100;
  const DEMO = { activo: true, t0: 50, leyendas: [] };
  const leyenda = funcion("leyendaDemo", { $: () => elemento, DEMO, performance: { now: () => ahora } });
  leyenda("Guardar");
  ahora += 100;
  leyenda(" Guardar ");
  ahora += 100;
  leyenda(undefined);
  assert.equal(elemento.textContent, "");
  leyenda("");
  ahora += 100;
  leyenda("Guardar");
  assert.deepEqual(cambios, [true, false, true]);
  assert.deepEqual(Array.from(DEMO.leyendas, evento => ({ ...evento })), [
    { t: 50, texto: "Guardar" }, { t: 250, texto: "" }, { t: 350, texto: "Guardar" }
  ]);
});
