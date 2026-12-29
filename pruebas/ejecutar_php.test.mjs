import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Executar en un .php del PC: el servidor del propio proyecto (php -S) en un puerto libre y el sitio en el Navegador
// del editor; en Projetos (copia del programa) solo un aviso.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const fuente = nombre => html.match(new RegExp("      function " + nombre + "\\([^]*?\\n      }"))[0];
const citarBashIde = texto => "'" + texto.replaceAll("'", "'\\''") + "'";

function contexto(extra = {}) {
  const c = { citarBashIde, ...extra };
  runInNewContext(fuente("servidorPhpIde") + fuente("comandoServidorPhpIde") + fuente("detectarPhpTerminalIde"), c);
  return c;
}

test("la raíz del sitio, el router y la página que se abre", () => {
  const c = contexto();
  const samara = ["app/admin.php", "public/index.php", "public/router.php", "public/site.css", "bin/create-admin.php"];
  assert.deepEqual({ ...c.servidorPhpIde(samara, "app/admin.php") }, { raiz: "public", router: "public/router.php", camino: "/" });
  assert.deepEqual({ ...c.servidorPhpIde(["index.php", "a.php"], "index.php") }, { raiz: ".", router: "", camino: "/" });
  assert.deepEqual({ ...c.servidorPhpIde(["index.php", "a.php"], "a.php") }, { raiz: ".", router: "", camino: "/a.php" });
  assert.deepEqual({ ...c.servidorPhpIde(["sub/x.php", "sub/index.php"], "sub/x.php") }, { raiz: "sub", router: "", camino: "/x.php" });
  assert.deepEqual({ ...c.servidorPhpIde(["sub/index.php"], "sub/index.php") }, { raiz: "sub", router: "", camino: "/" });
});

test("el comando elige el puerto con PHP, avisa la dirección y sirve solo en 127.0.0.1", () => {
  const c = contexto();
  const comando = c.comandoServidorPhpIde({ raiz: "public", router: "public/router.php", camino: "/" });
  assert.match(comando, /^p=\$\(php -r '\$s=stream_socket_server\("tcp:\/\/127\.0\.0\.1:0"\);/);
  assert.match(comando, /&& echo "Codestudio: servidor PHP em http:\/\/127\.0\.0\.1:\$p"'\/' && exec php -d display_errors=1 -S "127\.0\.0\.1:\$p" -t 'public' 'public\/router\.php'$/);
  // rutas con comillas quedan citadas para bash
  assert.match(c.comandoServidorPhpIde({ raiz: "it's", router: "", camino: "/a b.php" }), /'\/a b\.php' && exec php .* -t 'it'\\''s'$/);
});

test("solo la línea del propio Executar abre el Navegador, una vez, aunque llegue partida", async () => {
  const abiertas = [], autorizadas = [];
  const est = { phpPendiente: true };
  const sesion = {};
  est.procesoSalidaPc = sesion;
  const c = contexto({ ide: est, abrirNavegadorIde: url => abiertas.push(url),
    apiNavweb: () => ({ direccion: async url => { autorizadas.push(url); return url; } }) });
  for (let vez = 0; vez < 2; vez++) {
    c.detectarPhpTerminalIde(est, sesion, "[Tue] PHP 8.5 Development Server (http://127.0.0.1:9999) started\n");
    assert.equal(est.phpPendiente, true, "la línea de PHP sola no cuenta");
  }
  c.detectarPhpTerminalIde(est, sesion, "Codestudio: servidor PHP em http://127.0.0.1:3");
  c.detectarPhpTerminalIde(est, sesion, "4641/\n");
  await new Promise(r => setImmediate(r));
  assert.equal(est.phpPendiente, false);
  assert.deepEqual(autorizadas, ["http://127.0.0.1:34641/"]);
  assert.deepEqual(abiertas, ["http://127.0.0.1:34641/"]);
});

test("Executar manda el .php del PC al servidor y en Projetos a la carpeta vinculada", () => {
  const ejecutar = html.match(/      async function ejecutarIde\([^]*?\n      }/)[0];
  assert.match(ejecutar, /if \(window\.codestudioNativo && !comprobar && !depuracion && ext\(rutaEjecutar\) === "php"\) \{\n\s*if \(est\.pc\) return ejecutarArchivoPcIde\(rutaEjecutar\);\n\s*return ejecutarPhpProyectoIde\(est, rutaEjecutar\);/);
  assert.match(html, /else if \(extension === "php" && window\.codestudioNativo && est\.pc\) \{\n\s*const servidor = servidorPhpIde\(est\.archivos\.map\(x => x\.ruta\), ruta\);\n\s*comando = comandoServidorPhpIde\(servidor\);\n\s*est\.phpPendiente = true;/);
  assert.match(html, /detectarFlaskTerminalIde\(est, proceso, evento\.d\);\n\s*if \(!grabacion && !proceso\.detener && est\.phpPendiente\) detectarPhpTerminalIde\(est, proceso, evento\.d\);/);
});

// ---- Projetos ----
const fuenteAsync = nombre => html.match(new RegExp("      async function " + nombre + "\\([^]*?\\n      }"))[0];
function nodo(etiqueta, texto = "", clase = "") {
  return { etiqueta, textContent: texto, className: clase, hijos: [], oyentes: {}, append(...h) { this.hijos.push(...h); },
    addEventListener(tipo, f) { this.oyentes[tipo] = f; }, showModal() { this.abierto = true; }, close() { this.abierto = false; this.oyentes.close?.(); } };
}
const todos = n => [n, ...(n.hijos || []).flatMap(todos)];
function proyecto({ ej = { id: 7, slug: "orquestrador-p1", titulo: "web-samara" }, vinculo = null, disco = {}, proyectos = [], archivos } = {}) {
  const est = { ej, archivos: archivos || [{ ruta: "public/index.php", contenido: "<?php echo 1;" }, { ruta: "public/router.php", contenido: "<?php" },
    { ruta: "app/nuevo.php", contenido: "<?php // nuevo" }, { ruta: "logo.png", binario: true, contenido: "" }] };
  if (vinculo) est.vinculoPuente = vinculo;
  const llamadas = [], guardados = {}, estados = [], dialogos = [];
  const c = { URLSearchParams, est, llamadas, guardados, estados, dialogos, ide: est, comoLista: v => Array.isArray(v) ? v : [],
    t: (x, v) => x.replace(/\{(\w+)\}/g, (_, k) => v?.[k] ?? ""), tokenPuenteIde: () => "tk", abrirPuenteIde() { c.puente = true; },
    vinculoPuenteIde: e => e.vinculoPuente || null, claveVinculoPuenteIde: e => "vinculo:" + e.ej.id, guardarAjusteIde: (k, v) => { guardados[k] = v; return true; },
    pintarTerminalPuenteIde() {}, sincronizarDocs() {}, estadoIde: m => estados.push(m), mensajePuenteIde: e => "erro " + e.message,
    mostrarPanelIde() {}, abrirPanelEjecucionIde() {}, citarBashIde,
    ejecutarConSalidaPcIde: async (e, comando) => { c.comando = comando; c.pendiente = e.phpPendiente; return true; },
    textoFaseIde: (etiqueta, texto, clase) => nodo(etiqueta, texto, clase),
    botonFaseIde: (texto, accion) => Object.assign(nodo("button", texto), { onclick: accion }),
    dialogoFaseIde: titulo => { const d = nodo("dialog", titulo); dialogos.push(d); return d; },
    solicitarPuenteIde: async (ruta, opciones = {}) => {
      llamadas.push({ ruta, datos: opciones.datos });
      if (ruta === "/proyectos") return { proyectos };
      if (ruta.startsWith("/fs/arbol?")) return { archivos: Object.keys(disco).map(r => ({ ruta: r })) };
      if (ruta === "/fs/leer-varios") return { archivos: Object.fromEntries(opciones.datos.rutas.map(r => [r, { texto: disco[r] }])) };
      return { ok: true };
    } };
  runInNewContext(fuente("servidorPhpIde") + fuente("comandoServidorPhpIde") + fuenteAsync("ejecutarPhpProyectoIde")
    + fuenteAsync("vincularOrquestadorIde") + fuenteAsync("diferenciasProyectoPcIde") + fuente("preguntarLlevarPhpIde"), c);
  return c;
}
const SAMARA = { id: "p1", nombre: "web-samara", ruta: "/home/x/Codestudio/projetos/web-samara" };
const responder = async (c, texto) => {
  for (let i = 0; i < 20 && !c.dialogos.length; i++) await new Promise(r => setImmediate(r));
  const d = c.dialogos.at(-1);
  todos(d).find(n => n.etiqueta === "button" && n.textContent === texto).onclick();
};

test("Projetos: sin carpeta, el proyecto del orquestador se vincula a su carpeta y corre igual que en el Editor", async () => {
  const disco = { "public/index.php": "<?php echo 1;", "public/router.php": "<?php", "app/nuevo.php": "<?php // nuevo" };
  const c = proyecto({ disco, proyectos: [{ id: "otro", nombre: "x", ruta: "/home/x/repos/x" }, SAMARA] });
  await c.ejecutarPhpProyectoIde(c.est, "app/nuevo.php");
  assert.deepEqual({ ...c.est.vinculoPuente }, SAMARA);
  assert.deepEqual({ ...c.guardados["vinculo:7"] }, SAMARA);
  assert.equal(c.dialogos.length, 0, "todo igual: sin pregunta");
  assert.equal(c.pendiente, true);
  assert.match(c.comando, /-t 'public' 'public\/router\.php'$/);
  assert.ok(!c.llamadas.some(l => l.ruta === "/fs/escribir"));
});

test("Projetos: con diferencias pregunta (dos veces seguidas); «levar» guarda un punto y graba solo lo distinto", async () => {
  const disco = { "public/index.php": "<?php echo 0;", "public/router.php": "<?php" };
  for (let vez = 0; vez < 2; vez++) {
    const c = proyecto({ disco, vinculo: SAMARA });
    const corrida = c.ejecutarPhpProyectoIde(c.est, "public/index.php");
    await responder(c, "Levar para a pasta e executar");
    await corrida;
    const texto = todos(c.dialogos[0]).map(n => n.textContent).join(" | ");
    assert.match(texto, /2 arquivo\(s\) de Projetos estão diferentes da pasta \/home\/x\/Codestudio\/projetos\/web-samara/);
    assert.match(texto, /public\/index\.php \| app\/nuevo\.php · novo/);
    const rutas = c.llamadas.map(l => l.ruta);
    assert.ok(rutas.indexOf("/copias/ahora") < rutas.indexOf("/fs/escribir"));
    assert.deepEqual(c.llamadas.filter(l => l.ruta === "/fs/escribir").map(l => [l.datos.ruta, l.datos.texto]),
      [["public/index.php", "<?php echo 1;"], ["app/nuevo.php", "<?php // nuevo"]]);
    assert.match(c.comando, /exec php .* -t 'public' 'public\/router\.php'$/);
  }
});

test("Projetos: «como está» corre sin grabar; cerrar no corre; sin carpeta ni orquestador avisa", async () => {
  const disco = { "public/index.php": "<?php echo 0;" };
  const c = proyecto({ disco, vinculo: SAMARA });
  const corrida = c.ejecutarPhpProyectoIde(c.est, "public/index.php");
  await responder(c, "Executar a pasta como está");
  await corrida;
  assert.ok(!c.llamadas.some(l => l.ruta === "/fs/escribir" || l.ruta === "/copias/ahora"));
  assert.ok(c.comando);
  const cerrado = proyecto({ disco, vinculo: SAMARA });
  const otra = cerrado.ejecutarPhpProyectoIde(cerrado.est, "public/index.php");
  for (let i = 0; i < 20 && !cerrado.dialogos.length; i++) await new Promise(r => setImmediate(r));
  cerrado.dialogos[0].close();
  await otra;
  assert.equal(cerrado.comando, undefined);
  const suelto = proyecto({ ej: { id: 9, slug: "mi-ejercicio", titulo: "Otro" }, proyectos: [SAMARA] });
  await suelto.ejecutarPhpProyectoIde(suelto.est, "index.php");
  assert.deepEqual(suelto.estados, ["Para rodar PHP em Projetos, vincule uma pasta do PC (PC → Vincular pasta)."]);
  assert.equal(suelto.comando, undefined);
});
