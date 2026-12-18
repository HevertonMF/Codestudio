// Puente con el PC, parte 3: servidores de lenguaje (los mismos «motores» del VS Code) y cliente de MySQL.
// Lo usa scripts/puente_pc.mjs, que ya comprobó el token.
//  - LSP: el servidor corre en el PC sobre la carpeta vinculada; el editor habla JSON-RPC con él (POST para enviar, SSE para recibir).
//  - MySQL: cada consulta usa el cliente «mysql» del sistema; la contraseña va por la variable MYSQL_PWD (nunca en la línea de órdenes)
//    y no se guarda: el editor la manda en cada petición.
import { spawn, execFile } from "node:child_process";
import net from "node:net";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";
import { pythonDelProyecto } from "./venv_python.mjs";   // el .venv del proyecto, si lo hay
import { entornoProceso } from "./entorno_agente.mjs";

const BIN_LSP = path.join(os.homedir(), ".local/share/codestudio-lsp/node_modules/.bin");
const error = (codigo, status, detalle) => Object.assign(new Error(codigo), { status, detalle });
const existe = ruta => { try { fs.accessSync(ruta, fs.constants.X_OK); return true; } catch { return false; } };
const pathCompleto = () => [BIN_LSP, path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(path.delimiter);
// Bloco 4 (SEC-13): entorno mínimo por tipo de proceso, con el PATH de las herramientas de lenguaje
const entornoLenguaje = (tipo, extra = {}) => entornoProceso(tipo, { PATH: pathCompleto(), ...extra });

// ---- qué servidor usar para cada lenguaje ----
function comandoLsp(lenguaje, raiz) {
  const bin = n => path.join(BIN_LSP, n);
  switch (lenguaje) {
    case "python": return [bin("pyright-langserver"), ["--stdio"]];
    case "javascript": case "typescript": return [bin("typescript-language-server"), ["--stdio"]];
    case "html": return [bin("vscode-html-language-server"), ["--stdio"]];
    case "css": return [bin("vscode-css-language-server"), ["--stdio"]];
    case "json": return [bin("vscode-json-language-server"), ["--stdio"]];
    case "java": {   // Eclipse JDT LS: necesita el JDK y la carpeta de jdtls en ~/.local/share/codestudio-lsp/jdtls
      const jdtls = path.join(os.homedir(), ".local/share/codestudio-lsp/jdtls/bin/jdtls");
      const datos = path.join(os.homedir(), ".cache/codestudio/jdtls", crypto.createHash("sha1").update(raiz).digest("hex").slice(0, 12));
      return [jdtls, ["-data", datos]];
    }
    default: return null;
  }
}
function lenguajesDisponibles() {
  const r = {};
  for (const l of ["python", "javascript", "typescript", "html", "css", "json", "java"]) { const c = comandoLsp(l, "/"); r[l] = !!c && existe(c[0]); }
  r.depurarNode = fs.existsSync(JS_DEBUG);
  r.depurarPython = fs.existsSync(path.join(DEBUGPY, "debugpy"));
  return r;
}

// ---- Python (Pyright): abrir un .py nunca ejecuta un intérprete del proyecto ----
// El Pyright ejecuta un python para saber sus rutas de búsqueda: el de «python.pythonPath» de la configuración del cliente o,
// sin él, «python3» del PATH. Un proyecto bajado puede traer .venv/bin/python, pyrightconfig.json o [tool.pyright] con
// venvPath/venv. Por eso:
//  - la puente contesta ella misma «workspace/configuration» con python.pythonPath = el python3 del sistema (ruta absoluta,
//    buscada solo en carpetas del sistema; el Pyright ignora «python3» sin ruta) y sin venvPath; el editor no lo puede cambiar.
//    Esta opción del cliente gana a los archivos del proyecto (pyrightconfig.json/pyproject.toml no tienen pythonPath; su
//    venvPath/venv solo hace que el Pyright LEA la carpeta site-packages de ese venv, nunca ejecuta su bin/python).
//  - los paquetes del .venv del proyecto entran como extraPaths: solo la ruta de su site-packages, leída como carpeta.
//  - el proceso del Pyright corre sin VIRTUAL_ENV/PYTHONPATH/PYTHONHOME y con PYTHONSAFEPATH=1 (en Python 3.11+ el python3
//    del sistema no pone su cwd en sys.path).
//  - el proceso del Pyright arranca con cwd en una carpeta vacía propia, fuera del proyecto (cwdNeutro), por si en Python
//    3.10 o anterior (sin PYTHONSAFEPATH) algo se lanzara con ese cwd. (El Pyright 1.1.x, además, hace chdir a su carpeta
//    dist al arrancar.) El proyecto sigue llegando por rootUri/workspaceFolders del initialize, que es la raíz del análisis.
//    La consulta de rutas el Pyright la lanza con cwd = raíz del proyecto, pero su código quita "" y el cwd de sys.path antes
//    de importar nada, y sitecustomize/usercustomize se buscan al arrancar, cuando el cwd todavía no está en sys.path; la
//    consulta de versión va con -I. Probado sin PYTHONSAFEPATH: un sitecustomize.py/json.py en el proyecto no se importa.
//    Los otros servidores (Node, y el lanzador de JDT LS, que corre como script: sys.path[0] es su carpeta, no el cwd) no
//    importan código del proyecto por el cwd; siguen con cwd = raíz.
const PYTHON_SISTEMA = ["/usr/bin/python3", "/usr/local/bin/python3", "/bin/python3"].find(existe) || null;
function entornoPyright() {
  const entorno = entornoLenguaje("lsp", { PYTHONSAFEPATH: "1", PYTHONNOUSERSITE: "1", PYTHONDONTWRITEBYTECODE: "1" });
  for (const v of ["VIRTUAL_ENV", "CONDA_PREFIX", "CONDA_DEFAULT_ENV", "PYTHONPATH", "PYTHONHOME", "PYTHONSTARTUP", "PYTHONEXECUTABLE", "PYTHONUSERBASE"]) delete entorno[v];
  return entorno;
}
let carpetaNeutra = null;
function cwdNeutro() {   // carpeta vacía propia (0700) en el tmp del sistema, creada una vez y borrada al salir
  if (carpetaNeutra && fs.existsSync(carpetaNeutra)) return carpetaNeutra;
  carpetaNeutra = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-pyright-"));
  const borrar = carpetaNeutra;
  process.once("exit", () => { try { fs.rmSync(borrar, { recursive: true, force: true }); } catch {} });
  return carpetaNeutra;
}
// carpetas site-packages del .venv del proyecto (.venv/lib*/python3.*/site-packages), solo si quedan dentro del proyecto
function sitiosDelVenv(raiz) {
  const sitios = new Set();
  for (const lib of ["lib", "lib64"]) {
    const base = path.join(raiz, ".venv", lib);
    let entradas = []; try { entradas = fs.readdirSync(base, { withFileTypes: true }); } catch { continue; }
    for (const e of entradas) {
      if (!/^python3\.\d+$/.test(e.name)) continue;
      try {
        const real = fs.realpathSync(path.join(base, e.name, "site-packages"));
        if ((real + path.sep).startsWith(raiz + path.sep) && fs.statSync(real).isDirectory()) sitios.add(real);
      } catch {}
    }
  }
  return [...sitios];
}
function configuracionPyright(raiz, items) {
  return (Array.isArray(items) ? items : []).map(item => {
    const seccion = String(item?.section || "");
    const analisis = { autoSearchPaths: true, extraPaths: sitiosDelVenv(raiz) };
    if (seccion === "python") return { pythonPath: PYTHON_SISTEMA, analysis: analisis };
    if (seccion === "python.analysis") return analisis;
    return null;
  });
}

// Bloco 1 (SEC-01/SEC-05): Java y JavaScript/TypeScript pueden disparar build (Maven/Gradle) o cargar plugins del
// proyecto solo al abrir un archivo, y depurar ejecuta el código del proyecto. Sin la confianza del proyecto
// (huella aprobada, la misma de las tareas) no se abre ese LSP ni se arranca la depuración: 409 «no_confiable».
// Python/HTML/CSS/JSON siguen como hoy (Pyright ya está neutralizado arriba).
const LENGUAJES_CON_CONFIANZA = new Set(["java", "javascript", "typescript"]);
const exigirConfiable = (confiable, proyecto) => {
  if (!confiable(String(proyecto || ""))) throw error("no_confiable", 409,
    "Confia neste projeto antes de abrir Java/TypeScript ou depurar (isso pode executar código dele).");
};

// ---- sesiones LSP: mensajes con cabecera Content-Length en los dos sentidos ----
const sesiones = new Map();
function abrirLsp(raiz, lenguaje, proyecto, confiable = () => true) {
  if (LENGUAJES_CON_CONFIANZA.has(String(lenguaje))) exigirConfiable(confiable, proyecto);
  const c = comandoLsp(String(lenguaje), raiz);
  if (!c || !existe(c[0])) throw error("lenguaje", 404);
  if ([...sesiones.values()].filter(s => !s.fin).length >= 8) throw error("ocupado", 409);
  const python = String(lenguaje) === "python";
  if (python && !PYTHON_SISTEMA) throw error("python3", 404);
  const hijo = spawn(c[0], c[1], { cwd: python ? cwdNeutro() : raiz, env: python ? entornoPyright() : entornoLenguaje("lsp") });
  const id = crypto.randomBytes(12).toString("base64url"), s = { hijo, cola: [], oyentes: new Set(), fin: false, buf: Buffer.alloc(0), raiz, lenguaje: String(lenguaje), proyecto: String(proyecto || "") };
  const escribir = m => { const t = JSON.stringify(m); hijo.stdin.write(`Content-Length: ${Buffer.byteLength(t, "utf8")}\r\n\r\n${t}`); };
  const emitir = ev => { s.cola.push(ev); if (s.cola.length > 2000) s.cola.splice(0, 500); for (const o of s.oyentes) o(ev); };
  hijo.stdout.on("data", d => {
    s.buf = Buffer.concat([s.buf, d]);
    for (;;) {
      const fin = s.buf.indexOf("\r\n\r\n"); if (fin < 0) break;
      const m = /Content-Length:\s*(\d+)/i.exec(s.buf.subarray(0, fin).toString("ascii"));
      if (!m) { s.buf = s.buf.subarray(fin + 4); continue; }
      const largo = Number(m[1]); if (s.buf.length < fin + 4 + largo) break;
      const cuerpo = s.buf.subarray(fin + 4, fin + 4 + largo).toString("utf8"); s.buf = s.buf.subarray(fin + 4 + largo);
      let msg; try { msg = JSON.parse(cuerpo); } catch { continue; }
      // Python: la configuración la contesta la puente (python3 del sistema), no el editor; ver configuracionPyright
      if (python && msg?.method === "workspace/configuration" && msg.id != null) { escribir({ jsonrpc: "2.0", id: msg.id, result: configuracionPyright(raiz, msg.params?.items) }); continue; }
      // Java: el puerto que devuelve vscode.java.startDebugSession pasa a ser un puerto DAP permitido (ver conectarDap)
      if (msg?.id != null && s.pedidosDepurar?.delete(msg.id)) registrarPuertoJava(msg.result, s.proyecto);
      emitir({ t: "msg", m: msg });
    }
  });
  hijo.stderr.on("data", d => emitir({ t: "log", d: d.toString("utf8").slice(0, 2000) }));
  hijo.on("error", e => emitir({ t: "log", d: String(e.message) }));
  hijo.on("close", codigo => { s.fin = true; emitir({ t: "fin", codigo }); setTimeout(() => sesiones.delete(id), 60_000); });
  sesiones.set(id, s);
  return { id, raiz: "file://" + raiz };   // el editor arma las URIs de los archivos con esta raíz
}
const PLUGIN_DEPURAR_JAVA = path.join(os.homedir(), ".local/share/codestudio-lsp/java-debug/java-debug.jar");
function enviarLsp(id, mensaje, confiable = () => true) {
  const s = sesiones.get(String(id || "")); if (!s || s.fin) throw error("sesion", 404);
  // Java: el plugin de depuración del VS Code (java-debug) se carga en el JDT LS al iniciar
  if (s.lenguaje === "java" && mensaje?.method === "initialize" && fs.existsSync(PLUGIN_DEPURAR_JAVA)) {
    mensaje.params ||= {}; const op = (mensaje.params.initializationOptions ||= {});
    op.bundles = [...new Set([...(op.bundles || []), PLUGIN_DEPURAR_JAVA])];
  }
  // Java sin Maven/Gradle/Eclipse (los proyectos de clase): decirle al JDT LS dónde está el código (src/…) y qué .jar usar
  // (los de lib/ y el JUnit de las herramientas), para que no marque «package no coincide» ni los imports de JUnit como error
  if (s.lenguaje === "java" && mensaje?.method === "initialize") {
    const r = s.raiz, hay = (...p) => fs.existsSync(path.join(r, ...p));
    if (!hay("pom.xml") && !hay("build.gradle") && !hay("build.gradle.kts") && !hay(".classpath")) {
      const fuentes = ["src/main/java", "src/test/java", "src", "test"].filter(d => hay(d) && !(d === "src" && hay("src/main/java")));
      const op = ((mensaje.params ||= {}).initializationOptions ||= {});
      const java = (((op.settings ||= {}).java ||= {}).project ||= {});
      if (fuentes.length) java.sourcePaths = fuentes;
      java.referencedLibraries = [...new Set([...(java.referencedLibraries || []), "lib/**/*.jar", "libs/**/*.jar",
        path.join(os.homedir(), ".local/share/codestudio-lsp/junit/junit-standalone.jar")])];
    }
  }
  // Java: se apunta el id del pedido que abre la sesión de depuración, para permitir el puerto de la respuesta
  if (s.lenguaje === "java" && mensaje?.method === "workspace/executeCommand" && mensaje.params?.command === "vscode.java.startDebugSession") {
    exigirConfiable(confiable, s.proyecto);   // depurar ejecuta el código del proyecto
  }
  if (s.lenguaje === "java" && mensaje?.method === "workspace/executeCommand" && mensaje.params?.command === "vscode.java.startDebugSession" && mensaje.id != null) {
    (s.pedidosDepurar ||= new Set()).add(mensaje.id);
    if (s.pedidosDepurar.size > 20) s.pedidosDepurar.delete(s.pedidosDepurar.values().next().value);
  }
  // Python: el Pyright debe pedir la configuración (workspace/configuration), que contesta la puente con el python3 del sistema
  if (s.lenguaje === "python" && mensaje?.method === "initialize") {
    const cap = ((mensaje.params ||= {}).capabilities ||= {});
    (cap.workspace ||= {}).configuration = true;
  }
  const texto = JSON.stringify(mensaje); s.hijo.stdin.write(`Content-Length: ${Buffer.byteLength(texto, "utf8")}\r\n\r\n${texto}`);
  return { ok: true };
}

// ---- depuración (DAP): el editor habla con el adaptador de depuración por esta puente ----
// Java: el JDT LS con java-debug abre un puerto (vscode.java.startDebugSession) y aquí se conecta a él, solo en 127.0.0.1.
const depuraciones = new Map();
// Puertos de java-debug abiertos por el JDT LS a pedido del editor (puerto -> hora); valen una hora.
const puertosJava = new Map(), PUERTO_JAVA_VALE = 3600_000;
function registrarPuertoJava(resultado, proyecto) {
  const n = Number(resultado); if (!Number.isInteger(n) || n < 1024 || n > 65535) return;
  const ahora = Date.now();
  for (const [p, v] of puertosJava) if (ahora - v.hora > PUERTO_JAVA_VALE) puertosJava.delete(p);
  puertosJava.set(n, { hora: ahora, proyecto: String(proyecto || "") });
}
// Solo se conecta a puertos que abrió la propia puente: js-debug (servidoresNode), debugpy (servidoresPython)
// o el java-debug que pidió el editor por el LSP. Así la puente no hace de proxy TCP a cualquier puerto local (R7-2).
function dapPermitido(n) {
  if (servidoresPython.has(String(n)) || servidoresNode.has(String(n))) return true;
  const v = puertosJava.get(n); return v != null && Date.now() - v.hora <= PUERTO_JAVA_VALE;
}
function conectarDap(puerto, confiable = () => true) {
  const n = Number(puerto); if (!Number.isInteger(n) || n < 1024 || n > 65535) throw error("datos", 400);
  if (!dapPermitido(n)) throw error("puerto", 403);
  const puertoJava = puertosJava.get(n);
  if (puertoJava) exigirConfiable(confiable, puertoJava.proyecto);
  if ([...depuraciones.values()].filter(d => !d.fin).length >= 4) throw error("ocupado", 409);
  return new Promise((ok, mal) => {
    const sock = net.connect(n, "127.0.0.1"), id = crypto.randomBytes(12).toString("base64url"), d = { sock, cola: [], oyentes: new Set(), fin: false, buf: Buffer.alloc(0), puerto: n };
    marcarUso(n);
    const emitir = ev => { d.cola.push(ev); if (d.cola.length > 3000) d.cola.splice(0, 500); for (const o of d.oyentes) o(ev); };
    sock.once("connect", () => { depuraciones.set(id, d); ok({ id }); });
    sock.once("error", e => { if (!depuraciones.has(id)) mal(error("dap", 502, e.message)); else emitir({ t: "log", d: e.message }); });
    sock.on("data", trozo => {
      d.buf = Buffer.concat([d.buf, trozo]);
      for (;;) {
        const fin = d.buf.indexOf("\r\n\r\n"); if (fin < 0) break;
        const m = /Content-Length:\s*(\d+)/i.exec(d.buf.subarray(0, fin).toString("ascii"));
        if (!m) { d.buf = d.buf.subarray(fin + 4); continue; }
        const largo = Number(m[1]); if (d.buf.length < fin + 4 + largo) break;
        try { emitir({ t: "msg", m: JSON.parse(d.buf.subarray(fin + 4, fin + 4 + largo).toString("utf8")) }); } catch {}
        d.buf = d.buf.subarray(fin + 4 + largo);
      }
    });
    sock.on("close", () => { d.fin = true; emitir({ t: "fin" }); setTimeout(() => depuraciones.delete(id), 60_000); });
    setTimeout(() => { if (!depuraciones.has(id)) { sock.destroy(); mal(error("dap", 504)); } }, 10_000);
  });
}
// Node: el depurador de JavaScript del VS Code (js-debug) como servidor DAP en un puerto propio, en la carpeta del proyecto.
// El editor se conecta con /pc/dap/conectar; js-debug pide después una sesión «hija» (startDebugging) que el editor abre igual.
const JS_DEBUG = path.join(os.homedir(), ".local/share/codestudio-lsp/js-debug/src/dapDebugServer.js");
const servidoresNode = new Map();
// servidores de depuración (js-debug y debugpy): se despejan por el último uso, no por la edad.
// Cada mensaje /pc/dap/* de ese puerto (conectar, enviar, salida, cerrar) actualiza «ultimoUso».
const SIN_USO_DESPEJAR = 10 * 60_000, SIN_USO_CERRAR = 2 * 3600_000;
function marcarUso(puerto) {
  const v = servidoresNode.get(String(puerto)) || servidoresPython.get(String(puerto));
  if (v) v.ultimoUso = Date.now();
}
// cierra los que llevan 2 h sin uso y, si sigue lleno, el que más tiempo lleva sin uso (más de 10 min); si todos están en uso, 409
function despejar(servidores) {
  for (const [k, v] of servidores) if (Date.now() - v.ultimoUso > SIN_USO_CERRAR) { v.hijo.kill(); servidores.delete(k); }
  if (servidores.size < 3) return;
  const viejo = [...servidores].sort((a, b) => a[1].ultimoUso - b[1].ultimoUso).find(([, v]) => Date.now() - v.ultimoUso > SIN_USO_DESPEJAR);
  if (!viejo) throw error("ocupado", 409);
  viejo[1].hijo.kill(); servidores.delete(viejo[0]);
}
function iniciarServidorNode(raiz) {
  if (!fs.existsSync(JS_DEBUG)) throw error("lenguaje", 404);
  despejar(servidoresNode);
  const hijo = spawn(process.execPath, [JS_DEBUG, "0", "127.0.0.1"], { cwd: raiz, env: entornoLenguaje("dap", { ELECTRON_RUN_AS_NODE: "1" }) });
  return new Promise((ok, mal) => {
    const reloj = setTimeout(() => { hijo.kill(); mal(error("dap", 504)); }, 15_000);
    hijo.stdout.on("data", d => { const m = /127\.0\.0\.1:(\d+)/.exec(String(d)); if (m) { clearTimeout(reloj); servidoresNode.set(m[1], { hijo, inicio: Date.now(), ultimoUso: Date.now() }); ok({ puerto: Number(m[1]) }); } });
    hijo.on("exit", () => { for (const [k, v] of servidoresNode) if (v.hijo === hijo) servidoresNode.delete(k); });
    hijo.on("error", e => { clearTimeout(reloj); mal(error("dap", 502, e.message)); });
  });
}
// Python (y Flask): el adaptador DAP de debugpy en un puerto propio. Devuelve también la configuración de «launch»:
// Flask arranca con «flask --app <archivo> run» en otro puerto libre (sin recarga ni depurador de Werkzeug) para poder parar en las rutas.
// En los dos casos el cwd es la raíz del proyecto (como en Node): los open("datos/x.txt") del código se leen desde ahí;
// con Flask, --app lleva el camino del archivo desde la raíz (src/app.py) y Flask pone esa carpeta en sys.path para importarlo.
const DEBUGPY = path.join(os.homedir(), ".local/share/codestudio-lsp/debugpy");
const servidoresPython = new Map();
const puertoLibre = () => new Promise((ok, mal) => { const s = net.createServer(); s.on("error", mal); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
const puertoSigueLibre = p => new Promise(ok => { const s = net.createServer(); s.once("error", () => ok(false)); s.listen(p, "127.0.0.1", () => s.close(() => ok(true))); });
async function iniciarServidorPython(raiz, c) {
  if (!fs.existsSync(path.join(DEBUGPY, "debugpy"))) throw error("lenguaje", 404);
  despejar(servidoresPython);
  const archivo = dentroReal(raiz, c.archivo, { debeExistir: true });
  const relativo = path.relative(raiz, archivo).split(path.sep).join("/");
  const flask = !!c.flask, args = Array.isArray(c.args) ? c.args.map(String).slice(0, 30) : [];
  // el puerto libre se reserva y se suelta antes de usarlo: otro proceso puede tomarlo en ese instante.
  // Si el adaptador no llega a escuchar (sale antes o no abre el puerto a tiempo), se prueba otra vez con otros puertos (hasta 3 veces)
  for (let intento = 1; intento <= 3; intento++) {
    const puerto = await puertoLibre();
    if (!(await arrancarAdaptadorPython(puerto, intento === 3 ? 10_000 : 8_000))) continue;
    // el puerto de Flask se elige con el adaptador ya escuchando (no pueden coincidir) y se comprueba que siga libre
    let puertoApp = null;
    if (flask) for (let i = 0; i < 3 && !puertoApp; i++) { const p = await puertoLibre(); if (p !== puerto && await puertoSigueLibre(p)) puertoApp = p; }
    if (flask && !puertoApp) { cerrarServidorPython(puerto); continue; }
    // el programa corre con el python del .venv del proyecto si existe (sus paquetes); el adaptador sigue con el python3 que tiene debugpy
    // PYTHONSAFEPATH: null lo quita del entorno del programa (debugpy borra las variables en null): el adaptador lo lleva (R7-1),
    // pero el programa depurado debe tener su carpeta en sys.path como al correrlo sin depurar (import de sus propios módulos)
    const python = pythonDelProyecto(raiz) || "python3";
    const configuracion = flask
      ? { type: "python", request: "launch", module: "flask", args: ["--app", relativo, "run", "--no-debugger", "--no-reload", "--port", String(puertoApp), ...args],
          cwd: raiz, jinja: true, justMyCode: true, console: "internalConsole", python: [python], env: { PYTHONUNBUFFERED: "1", PYTHONSAFEPATH: null } }
      : { type: "python", request: "launch", program: archivo, args, cwd: raiz, justMyCode: true, console: "internalConsole", python: [python], env: { PYTHONUNBUFFERED: "1", PYTHONSAFEPATH: null } };
    const servidor = servidoresPython.get(String(puerto)); if (servidor && puertoApp) servidor.puertoApp = puertoApp;
    return { puerto, puertoApp, archivo: relativo, configuracion, pythonVenv: python !== "python3" };
  }
  throw error("dap", 504);
}
// puertos del Flask que arrancó la depuración (vivos): /pc/http los deja pasar sin pedir permiso (R4-7)
export const puertosDepuracion = () => [...servidoresPython.values()].map(x => x.puertoApp).filter(Boolean);
// lanza «python3 -m debugpy.adapter» en ese puerto y espera a que escuche; false si sale antes o no escucha en «espera» ms.
// Sin conectarse: debugpy acepta un solo cliente y se cierra si ese se va, así que se mira la lista de puertos en escucha (ss)
// R7-1: «python3 -m debugpy.adapter» pone el cwd primero en sys.path; con el cwd en el proyecto, una carpeta debugpy/ del
// proyecto haría sombra al debugpy real y se ejecutaría al arrancar. Por eso el adaptador corre con PYTHONSAFEPATH=1
// (Python 3.11+) y, además, con cwd en la carpeta vacía propia (cwdNeutro), que también protege en Python 3.10 o anterior.
// El programa depurado sigue con cwd = raíz del proyecto (lo dice la configuración del launch, no el cwd del adaptador).
function entornoAdaptadorPython() {
  return entornoLenguaje("dap", { PYTHONPATH: DEBUGPY, PYTHONSAFEPATH: "1" });
}
async function arrancarAdaptadorPython(puerto, espera) {
  const hijo = spawn(COMANDO_DEBUGPY[0], [...COMANDO_DEBUGPY.slice(1), "--host", "127.0.0.1", "--port", String(puerto)],
    { cwd: cwdNeutro(), env: entornoAdaptadorPython(), stdio: ["ignore", "pipe", "pipe"] });
  hijo.on("error", () => {});
  const ahora = Date.now();
  servidoresPython.set(String(puerto), { hijo, inicio: ahora, ultimoUso: ahora });
  hijo.on("exit", () => { if (servidoresPython.get(String(puerto))?.hijo === hijo) servidoresPython.delete(String(puerto)); });
  const escuchando = () => new Promise(ok => execFile("ss", ["-ltnH", `sport = :${puerto}`], { timeout: 3000 }, (e, out) => ok(!e && String(out).trim().length > 0)));
  for (const limite = Date.now() + espera; Date.now() < limite;) {
    if (hijo.exitCode != null || hijo.signalCode != null) break;
    // escucha alguien en ese puerto y el adaptador sigue vivo (si fuera otro proceso, el adaptador habría salido por EADDRINUSE)
    if (await escuchando()) { await new Promise(r => setTimeout(r, 150)); if (hijo.exitCode == null && hijo.signalCode == null) return true; break; }
    await new Promise(r => setTimeout(r, 200));
  }
  hijo.kill(); if (servidoresPython.get(String(puerto))?.hijo === hijo) servidoresPython.delete(String(puerto));
  return false;
}
// se puede cambiar en las pruebas
export const COMANDO_DEBUGPY = ["python3", "-m", "debugpy.adapter"];
function cerrarServidorPython(puerto) { const v = servidoresPython.get(String(puerto)); if (v) { v.hijo.kill(); servidoresPython.delete(String(puerto)); } return { ok: true }; }
function cerrarServidorNode(puerto) { const v = servidoresNode.get(String(puerto)); if (v) { v.hijo.kill(); servidoresNode.delete(String(puerto)); } return { ok: true }; }
function enviarDap(id, mensaje) {
  const d = depuraciones.get(String(id || "")); if (!d || d.fin) throw error("sesion", 404);
  marcarUso(d.puerto);
  const texto = JSON.stringify(mensaje); d.sock.write(`Content-Length: ${Buffer.byteLength(texto, "utf8")}\r\n\r\n${texto}`);
  return { ok: true };
}

// ---- MySQL ----
// crudo: false deja que el cliente escape \n y \t dentro de los valores (lo necesita SHOW CREATE TABLE, que tiene varias líneas)
// --binary-mode: el SQL llega de archivos y de la pantalla, así que se apagan los comandos del cliente (\! / system, source,
// tee, pager…) que ejecutarían cosas en el PC; DELIMITER y charset siguen funcionando
export function ejecutarMysql(c, sql, { tabla = true, crudo = true } = {}) {
  // --skip-commands: el texto SQL nunca ejecuta comandos del cliente (\! / system ejecutan en la shell, tee escribe archivos,
  // source lee archivos, pager lanza un programa); DELIMITER sigue funcionando (volcados con procedimientos)
  const args = ["--skip-commands", "--batch", "--binary-mode", ...(crudo ? ["--raw"] : []), "--column-names", "--default-character-set=utf8mb4", "--connect-timeout=5",
    // Bloco 4 (SEC-07): fuera de este PC, TLS obligatorio (la contraseña y los datos no viajan en claro)
    ...(esHostLocal(c.host) ? [] : ["--ssl-mode=REQUIRED"]),
    "-h", String(c.host || "127.0.0.1"), "-P", String(Number(c.puerto) || 3306), "-u", String(c.usuario || "root")];
  if (c.base) args.push("-D", String(c.base));
  if (!/^[\w.@-]{1,80}$/.test(String(c.usuario || "root")) || !/^[\w.-]{1,255}$/.test(String(c.host || "127.0.0.1")) || (c.base && !/^[\w$-]{1,64}$/.test(String(c.base))))
    return Promise.reject(error("datos", 400));
  return new Promise((ok, mal) => {
    const hijo = execFile("mysql", args, { timeout: 30_000, maxBuffer: 30_000_000, env: entornoLenguaje("mysql", { MYSQL_PWD: String(c.clave ?? "") }) }, (e, stdout, stderr) => {
      if (e) return mal(error("mysql", 422, String(stderr || e.message).replace(/^mysql: \[Warning\].*\n?/m, "").trim().slice(0, 1000)));
      ok(stdout);
    });
    hijo.stdin.end(String(sql));
  });
}
export function leerTsv(texto) {   // salida --batch: columnas separadas por tab; \n \t \\ escapados; NULL literal
  const des = v => v === "NULL" ? null : v.replace(/\\(.)/g, (m, x) => (x === "n" ? "\n" : x === "t" ? "\t" : x === "0" ? "\0" : x));
  const lineas = texto.split("\n").filter((l, i, a) => !(i === a.length - 1 && l === ""));
  if (!lineas.length) return { columnas: [], filas: [] };
  const columnas = lineas[0].split("\t"), filas = lineas.slice(1).map(l => l.split("\t").map(des));
  return { columnas, filas };
}
// ---- consulta de solo lectura (R4-4): soloLectura:true -> la sesión y la transacción en READ ONLY y ROLLBACK al final ----
// MySQL rechaza dentro (error 1792) INSERT/UPDATE/DELETE, DDL, TRUNCATE y hasta las tablas TEMPORARY; lo único que lo saltaría
// es volver a READ WRITE (SET … TRANSACTION READ WRITE, transaction_read_only, START TRANSACTION READ WRITE), así que eso se
// rechaza antes de mandar nada. Se mira el texto tal cual y también sin comentarios (READ/*x*/WRITE) ni cadenas '…', leído de
// las dos maneras posibles (con y sin «\» como escape, según NO_BACKSLASH_ESCAPES): lo que el servidor ejecute aparece en
// alguna de ellas. Lo que va entre comillas dobles o `…` se deja a la vista (con ANSI_QUOTES es un nombre).
// DELIMITER tampoco: una consulta de lectura no lo necesita y cambiaría dónde acaba el ROLLBACK.
function sqlSinCadenasNiComentarios(sql, barraEscapa) {
  let salida = "", i = 0;
  while (i < sql.length) {
    const ch = sql[i], dos = sql.slice(i, i + 2);
    if (ch === "'" || ch === '"' || ch === "`") {
      let j = i + 1;
      while (j < sql.length) {
        if (barraEscapa && sql[j] === "\\" && ch !== "`") { j += 2; continue; }
        if (sql[j] === ch) { if (sql[j + 1] === ch) { j += 2; continue; } break; }
        j++;
      }
      salida += ch === "'" ? " ? " : " " + sql.slice(i + 1, j) + " ";
      i = j + 1; continue;
    }
    if (dos === "/*") {   // /*!NNNNN …*/ y /*+ …*/ se ejecutan: queda lo de dentro; los demás comentarios, un espacio
      const fin = sql.indexOf("*/", i + 2), dentro = sql.slice(i + 2, fin < 0 ? sql.length : fin);
      salida += /^[!+]/.test(dentro) ? " " + dentro.replace(/^!\d*|^\+/, "") + " " : " ";
      i = fin < 0 ? sql.length : fin + 2; continue;
    }
    if (ch === "#" || (dos === "--" && /\s/.test(sql[i + 2] ?? " "))) { const fin = sql.indexOf("\n", i); salida += " "; i = fin < 0 ? sql.length : fin; continue; }
    salida += ch; i++;
  }
  return salida;
}
// Bloco 4 (SEC-07): en solo lectura tampoco se leen ni escriben archivos del servidor MySQL
const ESCAPA_SOLO_LECTURA = /\bREAD\s+WRITE\b|\b(transaction_read_only|tx_read_only|delimiter)\b|\\d|\bLOAD_FILE\s*\(|\bINTO\s+(OUTFILE|DUMPFILE)\b/i;
export function sqlSoloLectura(sql) {
  if ([sql, sqlSinCadenasNiComentarios(sql, true), sqlSinCadenasNiComentarios(sql, false)].some(t => ESCAPA_SOLO_LECTURA.test(t)))
    throw error("datos", 400, "soloLectura");
  const fin = /;\s*$/.test(sql) ? "" : "\n;";   // en otra línea: un «-- comentario» final no se come el ;
  return `SET SESSION TRANSACTION READ ONLY;\nSTART TRANSACTION READ ONLY;\n${sql}${fin}\nROLLBACK;\n`;
}
async function consultaMysql(c) {
  const sql = String(c.sql || "").trim();
  if (!sql) throw error("datos", 400);
  // Bloco 4 (SEC-07): la puente impone la confirmación, no solo la pantalla. Con permiso de escritura
  // (soloLectura no es true) o con host remoto hace falta confirmado:true; si no, 428 «confirmar».
  if (c.soloLectura !== true || !esHostLocal(c.host)) exigirConfirmacion(c);
  const inicio = Date.now(), salida = await ejecutarMysql(c, c.soloLectura === true ? sqlSoloLectura(sql) : sql);
  const { columnas, filas } = leerTsv(salida);
  return { columnas, filas: filas.slice(0, 1000), total: filas.length, truncado: filas.length > 1000, ms: Date.now() - inicio };
}
async function esquemaMysql(c) {
  if (!esHostLocal(c.host)) exigirConfirmacion(c);
  const sql = c.base
    ? `SELECT TABLE_NAME, COLUMN_NAME, COLUMN_TYPE, COLUMN_KEY FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION;`
    : `SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME NOT IN ('information_schema','performance_schema','mysql','sys') ORDER BY 1;`;
  const { filas } = leerTsv(await ejecutarMysql(c, sql));
  const local = esHostLocal(c.host);   // la pantalla avisa cuando la base no está en este PC
  if (!c.base) return { bases: filas.map(f => f[0]), local };
  const tablas = {};
  for (const [tabla, col, tipo, clave] of filas) (tablas[tabla] ||= []).push({ nombre: col, tipo, clave });
  return { tablas, local };
}

// Claves foráneas de la base (para que el constructor de consultas sugiera JOINs): { relaciones: [{ tabla, columna, refTabla, refColumna }] }
async function relacionesMysql(c) {
  if (!esHostLocal(c.host)) exigirConfirmacion(c);
  if (!c.base) throw error("datos", 400);
  const sql = `SELECT TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME, REFERENCED_COLUMN_NAME FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL ORDER BY TABLE_NAME, CONSTRAINT_NAME, ORDINAL_POSITION;`;
  const { filas } = leerTsv(await ejecutarMysql(c, sql));
  return { relaciones: filas.map(([tabla, columna, refTabla, refColumna]) => ({ tabla, columna, refTabla, refColumna })) };
}

// Estructura de una base MySQL como CREATE TABLE (para el generador «Ida e volta»): SHOW CREATE TABLE de cada tabla
async function ddlMysql(c) {
  if (!esHostLocal(c.host)) exigirConfirmacion(c);
  if (!c.base) throw error("datos", 400);
  const { filas } = leerTsv(await ejecutarMysql(c, "SHOW FULL TABLES WHERE Table_type = 'BASE TABLE';"));
  const sentencias = [];
  for (const [tabla] of filas.slice(0, 60)) {
    if (!/^[\w$]{1,64}$/.test(tabla)) continue;
    const r = leerTsv(await ejecutarMysql(c, "SHOW CREATE TABLE `" + tabla + "`;", { crudo: false }));
    if (r.filas[0]?.[1]) sentencias.push(r.filas[0][1].replace(/ AUTO_INCREMENT=\d+/, "") + ";");
  }
  return { sql: sentencias.join("\n\n"), tablas: sentencias.length };
}

// Exportar una base MySQL a un .sql del proyecto (mysqldump) e importar un .sql del proyecto (cliente mysql).
// La contraseña va solo en MYSQL_PWD, como en las demás llamadas.
export const esHostLocal = host => ["localhost", "127.0.0.1", "::1"].includes(String(host || "127.0.0.1").toLowerCase());
// importar y migraciones cambian la base: la persona tiene que confirmarlo (confirmado: true) viendo a qué host y base va
export function exigirConfirmacion(c) {
  if (c.confirmado !== true) throw Object.assign(new Error("confirmar"), { status: 428, host: String(c.host || "127.0.0.1"), base: String(c.base || ""), local: esHostLocal(c.host) });
}
export function validarConexion(c) {
  if (!/^[\w.@-]{1,80}$/.test(String(c.usuario || "root")) || !/^[\w.-]{1,255}$/.test(String(c.host || "127.0.0.1")) || !/^[\w$-]{1,64}$/.test(String(c.base || "")))
    throw error("datos", 400);
}
async function exportarMysql(raiz, c) {
  validarConexion(c);
  if (!esHostLocal(c.host)) exigirConfirmacion(c);
  const destino = dentroReal(raiz, String(c.destino || ""));
  if (!/\.sql$/i.test(destino)) throw error("datos", 400);
  if (fs.existsSync(destino) && !c.sobrescribir) throw error("existe", 409);
  const args = ["--no-tablespaces", "--single-transaction", "--skip-comments", "--default-character-set=utf8mb4",
    ...(esHostLocal(c.host) ? [] : ["--ssl-mode=REQUIRED"]),
    "-h", String(c.host || "127.0.0.1"), "-P", String(Number(c.puerto) || 3306), "-u", String(c.usuario || "root"), "--databases", String(c.base)];
  const sql = await new Promise((ok, mal) => execFile("mysqldump", args, { timeout: 120_000, maxBuffer: 200_000_000, env: entornoLenguaje("mysql", { MYSQL_PWD: String(c.clave ?? "") }) },
    (e, out, err) => (e ? mal(error("mysql", 422, String(err || e.message).replace(/^mysqldump: \[Warning\].*\n?/m, "").trim().slice(0, 1000))) : ok(out))));
  fs.writeFileSync(destino, sql);
  return { archivo: path.relative(raiz, destino).split(path.sep).join("/"), tamano: Buffer.byteLength(sql) };
}
async function importarMysql(raiz, c) {
  validarConexion(c);
  exigirConfirmacion(c);
  const origen = dentroReal(raiz, String(c.origen || ""), { debeExistir: true });
  if (!/\.sql$/i.test(origen) || fs.statSync(origen).size > 50_000_000) throw error("datos", 400);
  await ejecutarMysql(c, fs.readFileSync(origen, "utf8"));
  return { ok: true };
}

// ---- rutas /pc/lsp/… y /pc/mysql/… ----
export async function atenderLenguajes({ req, res, ruta, url, responder, leerCuerpo, carpetaDe, cabeceras, confiable = () => true }) {
  if (!ruta.startsWith("/pc/lsp/") && !ruta.startsWith("/pc/mysql/") && !ruta.startsWith("/pc/dap/")) return false;
  if (req.method === "GET" && ruta === "/pc/lsp/lenguajes") return responder(200, { lenguajes: lenguajesDisponibles(), java: !!(await new Promise(ok => execFile("bash", ["-lc", "command -v java"], { env: entornoLenguaje("herramienta") }, e => ok(!e)))) }), true;
  if (req.method === "GET" && (ruta === "/pc/lsp/salida" || ruta === "/pc/dap/salida")) {
    const s = (ruta === "/pc/dap/salida" ? depuraciones : sesiones).get(url.searchParams.get("id") || ""); if (!s) return responder(404, { error: "sesion" }), true;
    if (ruta === "/pc/dap/salida") marcarUso(s.puerto);
    res.writeHead(200, { ...cabeceras, "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    const enviar = ev => res.write(`data: ${JSON.stringify(ev)}\n\n`);
    for (const ev of s.cola) enviar(ev);
    if (s.fin) return res.end(), true;
    const oyente = ev => { enviar(ev); if (ev.t === "fin") res.end(); };
    s.oyentes.add(oyente); req.on("close", () => s.oyentes.delete(oyente));
    return true;
  }
  if (req.method !== "POST") return false;
  const c = await leerCuerpo(req);
  try {
  switch (ruta) {
    case "/pc/lsp/abrir": return responder(200, abrirLsp(fs.realpathSync(carpetaDe(c.proyecto)), c.lenguaje, c.proyecto, confiable)), true;
    case "/pc/lsp/enviar": return responder(200, enviarLsp(c.id, c.mensaje, confiable)), true;
    case "/pc/lsp/cerrar": { const s = sesiones.get(String(c.id || "")); if (s && !s.fin) s.hijo.kill("SIGTERM"); return responder(200, { ok: true }), true; }
    case "/pc/dap/node": exigirConfiable(confiable, c.proyecto); return responder(200, await iniciarServidorNode(fs.realpathSync(carpetaDe(c.proyecto)))), true;
    case "/pc/dap/node/cerrar": return responder(200, cerrarServidorNode(c.puerto)), true;
    case "/pc/dap/python": exigirConfiable(confiable, c.proyecto); return responder(200, await iniciarServidorPython(fs.realpathSync(carpetaDe(c.proyecto)), c)), true;
    case "/pc/dap/python/cerrar": return responder(200, cerrarServidorPython(c.puerto)), true;
    case "/pc/dap/conectar": return responder(200, await conectarDap(c.puerto, confiable)), true;
    case "/pc/dap/enviar": return responder(200, enviarDap(c.id, c.mensaje)), true;
    case "/pc/dap/cerrar": { const d = depuraciones.get(String(c.id || "")); if (d) marcarUso(d.puerto); if (d && !d.fin) d.sock.end(); return responder(200, { ok: true }), true; }
    case "/pc/mysql/consulta": return responder(200, await consultaMysql(c)), true;
    case "/pc/mysql/esquema": return responder(200, await esquemaMysql(c)), true;
    case "/pc/mysql/ddl": return responder(200, await ddlMysql(c)), true;
    case "/pc/mysql/relaciones": return responder(200, await relacionesMysql(c)), true;
    case "/pc/mysql/exportar": return responder(200, await exportarMysql(fs.realpathSync(carpetaDe(c.proyecto)), c)), true;
    case "/pc/mysql/importar": return responder(200, await importarMysql(fs.realpathSync(carpetaDe(c.proyecto)), c)), true;
  }
  } catch (e) {
    if (e.message === "confirmar") return responder(428, { error: "confirmar", host: e.host, base: e.base, local: e.local }), true;
    throw e;
  }
  return false;
}
