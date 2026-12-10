// Resumen del proyecto y servidor de demostración para la publicación automática (vídeo del RESULTADO, no del editor).
//  - GET  /pc/proyecto/resumen?proyecto=        -> { entrada, tipo, titulo, descripcion, tecnologias, finalizado, guion? }
//      tipo: "web" | "flask" | "python" | "java" | "node" | "desconocido"; entrada relativa a la raíz ("" si no hay)
//      finalizado y guion vienen de .codestudio/publicacion.json (no se ejecuta nada del proyecto)
//  - POST /pc/proyecto/publicacion {proyecto, finalizado?, guion?} -> { ok, finalizado, guion? }
//      guion = { pasos:[{tipo:"abrir"|"clic"|"escribir"|"esperar"|"rolar", selector?, texto?, ms?, leyenda?}] (≤30), ruta?:"/…" };
//      guion:null lo borra; datos inválidos -> 400 { error:"datos", detalle }
//  - POST /pc/demo/iniciar {proyecto, origenPadre?} -> { url, id, tipo }   (un servidor por proyecto: si ya hay uno, devuelve ese)
//      origenPadre: origen de la página del Codestudio (http(s)://127.0.0.1|localhost[:puerto] o https://<sitio>); si no viene,
//           el ayudante inyectado no atiende a nadie; otro valor -> 400 { error:"datos", detalle:"origenPadre" }
//      SIEMPRE un servidor propio en 127.0.0.1 que pone <script src="/__codestudio_demo.js"> antes de </body> en todo text/html
//      y sirve ese ayudante (protocolo por postMessage, ver ayudanteDemo)
//      web: archivos de solo lectura (nunca .env/.git/.codestudio ni nada que empiece por «.», ni bancos .db/.sqlite,
//           ni enlaces que salgan de la carpeta); no ejecuta nada del proyecto
//      node: igual que web, con la carpeta de build (dist/, build/ o public/ con index.html); nunca ejecuta el proyecto;
//           sin build -> 409 { error:"no_soportado", detalle:"Gere o build (npm run build) e grave de novo" }
//      flask: python -m flask --app <entrada> run --host 127.0.0.1 en un puerto interno (python del .venv si existe), detrás
//           del proxy; ejecuta código del proyecto: solo confiable (huella de las tareas), si no 409 «no_confiable»;
//           espera a que el puerto escuche, sin pedirle nada a la aplicación (20 s, si no 504 «demo_tiempo»; si el proceso
//           muere antes, 502 «demo_fallo»)
//  - POST /pc/demo/parar {id} -> { ok }
//  Todo escucha solo en 127.0.0.1; cada servidor se para solo a los 15 min y cuando el ayudante sale.
//  Acceso (revisión Muse 5, R5-2): cada demo tiene un secreto aleatorio. La url devuelta lleva ?codestudio_demo=<secreto>;
//  la primera petición con el secreto correcto recibe las cookies HttpOnly (Path=/) y una redirección a la misma ruta sin el
//  parámetro. Sin cookie (o parámetro) válido -> 403, también para el estático, el proxy de Flask y /__codestudio_demo.js.
//  Dos cookies con el mismo secreto: codestudio_demo_<puerto> (SameSite=Strict, para abrir la demo directamente) y
//  codestudio_demo_<puerto>_p (SameSite=None; Secure; Partitioned): la vista previa es un iframe dentro del sitio del
//  Codestudio (otro sitio), donde una cookie Strict no se manda; la particionada solo vale dentro de ese mismo sitio padre,
//  así que otra página que meta la demo en un iframe no la tiene. 127.0.0.1 cuenta como origen seguro para «Secure».
//  Host: solo 127.0.0.1:<puerto> (contra DNS rebinding). El estático nunca sirve archivos sensibles (esSensible).
import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { dentroReal } from "./puente_disco.mjs";
import { pythonDelProyecto } from "./venv_python.mjs";
import { esSensible } from "./secretos.mjs";   // la misma lista de archivos sensibles que «Publicar site»

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
const IGNORADAS = new Set(["node_modules", "dist", "build", "out", "target", ".git", ".venv", "venv", "env", "__pycache__", ".codestudio", ".next", "coverage", "videos"]);
const DURACION_DEMO = 15 * 60_000, ESPERA_PUERTO = 20_000;
const fallo = (mensaje, status, detalle) => Object.assign(new Error(mensaje), { status, detalle });

// ---- lectura del proyecto ----
const leer = (raiz, rel, max = 400_000) => {
  try { const abs = dentroReal(raiz, rel, { debeExistir: true }); const st = fs.statSync(abs);
    return st.isFile() && st.size <= max ? fs.readFileSync(abs, "utf8") : null; } catch { return null; }
};
const leerJson = (raiz, rel) => { const t = leer(raiz, rel); if (t == null) return null; try { return JSON.parse(t); } catch { return null; } };

// archivos del proyecto (relativos, con «/»), por anchura: los menos profundos primero; sin carpetas pesadas ni ocultas
function archivosDe(raiz, { profundidad = 5, maximo = 4000 } = {}) {
  const lista = [], cola = [["", 0]];
  while (cola.length && lista.length < maximo) {
    const [rel, nivel] = cola.shift();
    let entradas; try { entradas = fs.readdirSync(path.join(raiz, rel), { withFileTypes: true }); } catch { continue; }
    entradas.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entradas) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isFile()) lista.push(r);
      else if (e.isDirectory() && nivel < profundidad && !IGNORADAS.has(e.name) && !e.name.startsWith(".")) cola.push([r, nivel + 1]);
    }
  }
  return lista;
}
const profundidadDe = r => r.split("/").length;
const usaFlask = texto => /^\s*(from\s+flask\s+import|import\s+flask\b)/m.test(texto || "");

// paquetes conocidos -> nombre que se muestra
const PAQUETES_PY = { flask: "Flask", django: "Django", fastapi: "FastAPI", sqlalchemy: "SQLAlchemy", "flask-sqlalchemy": "SQLAlchemy",
  pymysql: "MySQL", "mysql-connector-python": "MySQL", mysqlclient: "MySQL", "psycopg2": "PostgreSQL", "psycopg2-binary": "PostgreSQL",
  pandas: "pandas", numpy: "NumPy", pytest: "pytest", requests: "Requests", jinja2: "Jinja", "flask-login": "Flask-Login", streamlit: "Streamlit" };
const PAQUETES_NODE = { react: "React", "react-dom": "React", vue: "Vue", svelte: "Svelte", "@angular/core": "Angular", next: "Next.js",
  express: "Express", vite: "Vite", typescript: "TypeScript", tailwindcss: "Tailwind CSS", "better-sqlite3": "SQLite", sqlite3: "SQLite",
  mysql: "MySQL", mysql2: "MySQL", pg: "PostgreSQL", mongoose: "MongoDB", "socket.io": "Socket.IO", electron: "Electron", jest: "Jest",
  vitest: "Vitest", "chart.js": "Chart.js", three: "Three.js", bootstrap: "Bootstrap", "react-native": "React Native", expo: "Expo" };

function tecnologiasDe(raiz, archivos, pkg) {
  const t = [], poner = n => { if (n && !t.includes(n)) t.push(n); };
  const ext = new Set(archivos.map(a => (a.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase()));
  if (archivos.some(a => a.endsWith(".py"))) poner("Python");
  const req = leer(raiz, "requirements.txt");
  if (req) for (const linea of req.split(/\r?\n/)) {
    const nombre = linea.trim().split(/[\s<>=!~;\[#]/)[0].toLowerCase();
    poner(PAQUETES_PY[nombre]);
  }
  for (const a of archivos.filter(a => a.endsWith(".py")).slice(0, 60)) {   // imports (solo leer, nunca ejecutar)
    const texto = leer(raiz, a, 200_000) || "";
    if (usaFlask(texto)) poner("Flask");
    if (/^\s*import\s+sqlite3|^\s*from\s+sqlite3\s+import/m.test(texto)) poner("SQLite");
    if (/^\s*(import|from)\s+(pymysql|mysql\.connector|MySQLdb)\b/m.test(texto)) poner("MySQL");
  }
  if (pkg) {
    poner("Node.js");
    for (const n of Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) })) poner(PAQUETES_NODE[n]);
  }
  if (ext.has("java") || archivos.includes("pom.xml")) poner("Java");
  if (archivos.includes("pom.xml")) poner("Maven");
  if (archivos.some(a => /(^|\/)build\.gradle(\.kts)?$/.test(a))) poner("Gradle");
  if (ext.has("ts") || ext.has("tsx")) poner("TypeScript");
  if (ext.has("html")) poner("HTML");
  if (ext.has("css")) poner("CSS");
  if (ext.has("js") || ext.has("mjs") || ext.has("jsx")) poner("JavaScript");
  if (ext.has("db") || ext.has("sqlite") || ext.has("sqlite3")) poner("SQLite");
  if (ext.has("sql") && !t.includes("MySQL") && !t.includes("SQLite") && !t.includes("PostgreSQL")) poner("SQL");
  return t.slice(0, 20);
}

// entrada y tipo: Flask > Node (start/main) > web (index.html) > Python > Java
function entradaDe(raiz, archivos, pkg) {
  const py = archivos.filter(a => a.endsWith(".py")).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  const preferidos = ["app.py", "main.py", "run.py", "wsgi.py", "server.py", "src/app.py", "app/__init__.py"];
  for (const a of [...preferidos.filter(p => py.includes(p)), ...py.slice(0, 40)])
    if (usaFlask(leer(raiz, a, 200_000)) && /Flask\s*\(/.test(leer(raiz, a, 200_000) || "")) return { tipo: "flask", entrada: a };
  if (pkg) {
    const main = typeof pkg.main === "string" ? pkg.main.replace(/^\.\//, "") : "";
    if (pkg.scripts?.start || (main && /\.(c|m)?js$/.test(main) && archivos.includes(main)))
      return { tipo: "node", entrada: main && archivos.includes(main) ? main : "package.json" };
  }
  const html = archivos.filter(a => /(^|\/)index\.html?$/i.test(a)).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  if (html.length) return { tipo: "web", entrada: html[0] };
  const pyPrincipal = preferidos.find(p => py.includes(p)) || py.find(a => /__name__\s*==\s*["']__main__["']/.test(leer(raiz, a, 200_000) || "")) || py[0];
  if (pyPrincipal) return { tipo: "python", entrada: pyPrincipal };
  const java = archivos.filter(a => a.endsWith(".java")).sort((a, b) => profundidadDe(a) - profundidadDe(b));
  const main = java.find(a => /(^|\/)Main\.java$/.test(a)) || java.find(a => /public\s+static\s+void\s+main\s*\(/.test(leer(raiz, a, 200_000) || ""));
  if (main || archivos.includes("pom.xml")) return { tipo: "java", entrada: main || "pom.xml" };
  const otroHtml = archivos.filter(a => /\.html?$/i.test(a)).sort((a, b) => profundidadDe(a) - profundidadDe(b))[0];
  if (otroHtml) return { tipo: "web", entrada: otroHtml };
  return { tipo: "desconocido", entrada: "" };
}

// título y descripción: README (primer «# » y primer párrafo), si no package.json, si no el nombre de la carpeta
const limpiarMd = s => String(s).replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
  .replace(/[*_`]+/g, "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
function textosDe(raiz, archivos, pkg) {
  const nombreReadme = archivos.find(a => /^readme(\.(md|markdown|txt))?$/i.test(a));
  let titulo = "", descripcion = "";
  const readme = nombreReadme ? leer(raiz, nombreReadme, 200_000) : null;
  if (readme) {
    const lineas = readme.replace(/\r/g, "").split("\n");
    const iTitulo = lineas.findIndex(l => /^#\s+\S/.test(l));
    if (iTitulo >= 0) titulo = limpiarMd(lineas[iTitulo].replace(/^#\s+/, ""));
    const parrafo = [];
    for (const l of lineas.slice(iTitulo + 1)) {
      const s = l.trim();
      if (!s) { if (parrafo.length) break; continue; }
      if (/^(#|```|[-*_]{3,}$|\||>)/.test(s) || /^(\[!\[|!\[|<img|<p\b|<div\b)/i.test(s)) { if (parrafo.length) break; continue; }
      parrafo.push(s);
    }
    descripcion = limpiarMd(parrafo.join(" "));
  }
  if (!titulo && typeof pkg?.name === "string") titulo = pkg.name;
  if (!descripcion && typeof pkg?.description === "string") descripcion = pkg.description.trim();
  if (!titulo) titulo = path.basename(raiz);
  return { titulo: titulo.slice(0, 200), descripcion: descripcion.slice(0, 1000) };
}

// ---- .codestudio/publicacion.json ----
const TIPOS_PASO = new Set(["abrir", "clic", "escribir", "esperar", "rolar"]);
function validarGuion(g) {
  if (!g || typeof g !== "object" || Array.isArray(g)) throw fallo("datos", 400, "guion");
  if (!Array.isArray(g.pasos) || g.pasos.length > 30) throw fallo("datos", 400, "pasos");
  const texto = (v, max, campo) => { if (v == null) return undefined; if (typeof v !== "string" || v.length > max) throw fallo("datos", 400, campo); return v; };
  const pasos = g.pasos.map((p, i) => {
    if (!p || typeof p !== "object" || !TIPOS_PASO.has(p.tipo)) throw fallo("datos", 400, `pasos[${i}].tipo`);
    const paso = { tipo: p.tipo, selector: texto(p.selector, 500, `pasos[${i}].selector`), texto: texto(p.texto, 2000, `pasos[${i}].texto`),
      leyenda: texto(p.leyenda, 300, `pasos[${i}].leyenda`) };
    if (p.ms != null) { if (!Number.isInteger(p.ms) || p.ms < 0 || p.ms > 60_000) throw fallo("datos", 400, `pasos[${i}].ms`); paso.ms = p.ms; }
    if ((p.tipo === "clic" || p.tipo === "escribir") && !paso.selector) throw fallo("datos", 400, `pasos[${i}].selector`);
    if (p.tipo === "escribir" && paso.texto == null) throw fallo("datos", 400, `pasos[${i}].texto`);
    return Object.fromEntries(Object.entries(paso).filter(([, v]) => v !== undefined));
  });
  const guion = { pasos };
  if (g.ruta != null) {   // camino de la página dentro del mismo servidor: «/…», nunca «//otro-sitio» ni un esquema
    if (typeof g.ruta !== "string" || g.ruta.length > 500 || !/^\/(?![\/\\])[^\s]*$/.test(g.ruta)) throw fallo("datos", 400, "ruta");
    guion.ruta = g.ruta;
  }
  return guion;
}
function leerPublicacion(raiz) {
  const j = leerJson(raiz, ".codestudio/publicacion.json") || {};
  let guion; try { if (j.guion) guion = validarGuion(j.guion); } catch {}   // un archivo editado a mano con errores: sin guion
  return { finalizado: j.finalizado === true, ...(guion ? { guion } : {}) };
}
function guardarPublicacion(raiz, c) {
  const actual = leerPublicacion(raiz), nuevo = { ...actual };
  if (c.finalizado !== undefined) { if (typeof c.finalizado !== "boolean") throw fallo("datos", 400, "finalizado"); nuevo.finalizado = c.finalizado; }
  if (c.guion === null) delete nuevo.guion; else if (c.guion !== undefined) nuevo.guion = validarGuion(c.guion);
  const carpeta = dentroReal(raiz, ".codestudio");
  if (fs.lstatSync(carpeta, { throwIfNoEntry: false })?.isSymbolicLink()) throw fallo("ruta", 400);
  fs.mkdirSync(carpeta, { recursive: true });
  const destino = dentroReal(raiz, ".codestudio/publicacion.json");
  // temporal con O_EXCL y rename: si publicacion.json es un enlace, se reemplaza el enlace, nunca se escribe en su destino
  const tmp = path.join(carpeta, `.publicacion-${crypto.randomBytes(6).toString("hex")}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(nuevo, null, 2) + "\n", { flag: "wx", mode: 0o644 });
  fs.renameSync(tmp, destino);
  return { ok: true, ...nuevo };
}

export function resumenProyecto(raiz) {
  const archivos = archivosDe(raiz), pkg = archivos.includes("package.json") ? leerJson(raiz, "package.json") : null;
  return { ...entradaDe(raiz, archivos, pkg), ...textosDe(raiz, archivos, pkg), tecnologias: tecnologiasDe(raiz, archivos, pkg), ...leerPublicacion(raiz) };
}

// ---- ayudante inyectado en la página de la demostración ----
// Se sirve en /__codestudio_demo.js como «(ayudanteDemo)(origenPadre)». Corre DENTRO del iframe (otra origen que el
// Codestudio) y habla con la ventana padre solo por postMessage: ignora mensajes de otra origen o de otra ventana y
// responde solo a ORIGEN_PADRE. Selectores y textos son datos: querySelector con try/catch, nunca eval ni innerHTML.
// Protocolo: {codestudioDemo:1, id, accion, ...} -> {codestudioDemo:1, id, ok, error?, ...}; al cargar: {codestudioDemo:1, evento:"listo", url}
/* eslint-disable no-var */
function ayudanteDemo(ORIGEN_PADRE) {
  "use strict";
  if (window.__codestudioDemo) return;
  window.__codestudioDemo = true;
  var padre = window.parent !== window ? window.parent : null;

  // -- seguridad: ningún formulario se envía y ningún enlace sale de esta origen (vale también para la persona) --
  window.addEventListener("submit", function (e) { e.preventDefault(); e.stopImmediatePropagation(); }, true);
  try { HTMLFormElement.prototype.submit = function () {}; } catch (_) {}
  var hrefDe = function (a) { try { return new URL(a.getAttribute("href"), location.href); } catch (_) { return null; } };
  window.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a[href], area[href]") : null;
    if (!a) return;
    var u = hrefDe(a);
    if (!u || u.origin !== location.origin) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  var PELIGROSO = /pag(ar|o|amento)|compr(ar|a)\b|checkout|carrinho|carrito|cart[aã]o|tarjeta|\bcard\b|credit|cr[eé]dit|payment|\bpay\b|paypal|\bbuy\b|purchase|login|log[ -]?in|sign[ -]?in|\bentrar\b|iniciar sesi[oó]n|acceder|\bsenha\b|contrase[nñ]a|password/i;
  var clicable = function (el) { return el.closest("button, a, [role=button], input[type=submit], input[type=button], input[type=image], summary, label") || el; };
  var textoDe = function (el) { return String(el.innerText || el.textContent || el.value || "").replace(/\s+/g, " ").trim(); };
  var formConSenha = function (el) { var f = el.closest("form"); return !!(f && f.querySelector("input[type=password]")); };
  function motivoBloqueo(el) {
    if (el.matches("input[type=password]") || formConSenha(el)) return "senha";
    var c = clicable(el), partes = [textoDe(c).slice(0, 200)];
    ["value", "aria-label", "title", "name", "id", "href", "formaction", "action", "alt"].forEach(function (n) { var v = c.getAttribute(n); if (v) partes.push(v); });
    return PELIGROSO.test(partes.join(" ")) ? "pago_o_login" : null;
  }

  // -- selectores: CSS normal o «css >> texto="Etiqueta"» (texto visible del elemento, JSON) --
  function resolver(selector) {
    if (typeof selector !== "string" || !selector || selector.length > 500) return { error: "selector" };
    var css = selector, texto = null, k = selector.lastIndexOf(" >> texto=");
    if (k >= 0) { css = selector.slice(0, k); try { texto = JSON.parse(selector.slice(k + 10)); } catch (_) { return { error: "selector" }; } if (typeof texto !== "string") return { error: "selector" }; }
    var lista;
    try { lista = Array.prototype.slice.call(document.querySelectorAll(css)); } catch (_) { return { error: "selector" }; }
    if (texto != null) lista = lista.filter(function (el) { return textoDe(el) === texto; });
    return { lista: lista };
  }
  function buscar(selector) {
    var r = resolver(selector);
    if (r.error) return r;
    var visible = r.lista.filter(function (el) { return el.getClientRects().length; });
    var el = visible[0] || r.lista[0];
    return el ? { el: el } : { error: "no_encontrado" };
  }
  var unico = function (sel, el) { var r = resolver(sel); return !r.error && r.lista.length === 1 && r.lista[0] === el; };
  var esc = function (v) { return window.CSS && CSS.escape ? CSS.escape(v) : String(v).replace(/[^\w-]/g, "\\$&"); };
  var comillas = function (v) { return JSON.stringify(String(v)); };
  function paso(el) {
    var tag = el.tagName.toLowerCase(), p = el.parentElement;
    if (!p) return tag;
    var iguales = Array.prototype.filter.call(p.children, function (h) { return h.tagName === el.tagName; });
    return iguales.length > 1 ? tag + ":nth-of-type(" + (iguales.indexOf(el) + 1) + ")" : tag;
  }
  function caminoCorto(el) {
    var partes = [], n = el;
    for (var i = 0; n && n.nodeType === 1 && i < 5; i++) {
      if (n.id && unico("#" + esc(n.id), n)) { partes.unshift("#" + esc(n.id)); break; }
      partes.unshift(paso(n));
      var sel = partes.join(" > ");
      if (unico(sel, el)) return sel;
      n = n.parentElement;
      if (n === document.body || n === document.documentElement) { partes.unshift(n.tagName.toLowerCase()); break; }
    }
    return partes.join(" > ");
  }
  function selectorEstable(el) {
    var tag = el.tagName.toLowerCase();
    if (el.id && unico("#" + esc(el.id), el)) return "#" + esc(el.id);
    for (var i = 0; i < el.attributes.length; i++) {
      var at = el.attributes[i];
      if (/^data-[\w-]+$/.test(at.name) && at.value && at.value.length <= 80) {
        var s = tag + "[" + at.name + "=" + comillas(at.value) + "]";
        if (unico(s, el)) return s;
      }
    }
    var nombre = el.getAttribute("name");
    if (nombre && nombre.length <= 80 && /^(input|select|textarea|button)$/.test(tag) && unico(tag + "[name=" + comillas(nombre) + "]", el)) return tag + "[name=" + comillas(nombre) + "]";
    var t = textoDe(el);
    if (t && t.length <= 80 && /^(button|a|summary|label|option)$/.test(tag) || (t && t.length <= 80 && el.getAttribute("role") === "button")) {
      var porTexto = tag + " >> texto=" + comillas(t);
      if (unico(porTexto, el)) return porTexto;
      var conCamino = caminoCorto(el) + " >> texto=" + comillas(t);
      if (unico(conCamino, el)) return conCamino;
    }
    return caminoCorto(el);
  }
  var rectDe = function (el) { var r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), ancho: Math.round(r.width), alto: Math.round(r.height) }; };
  function aLaVista(el) {
    var r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) el.scrollIntoView({ block: "center", inline: "nearest" });
  }

  // -- modo «elegir»: resalta al pasar el ratón; el clic devuelve el selector sin ejecutarse --
  var eligiendo = null;   // { id, marco, quitar }
  function terminarEleccion(resultado) {
    if (!eligiendo) return;
    var e = eligiendo; eligiendo = null; e.quitar();
    responder(e.id, resultado);
  }
  function empezarEleccion(id) {
    terminarEleccion({ ok: false, error: "cancelado" });
    var marco = document.createElement("div");
    marco.setAttribute("aria-hidden", "true");
    var st = marco.style;
    st.position = "fixed"; st.pointerEvents = "none"; st.zIndex = "2147483647"; st.border = "2px solid #e8a33d";
    st.background = "rgba(232,163,61,.15)"; st.borderRadius = "3px"; st.display = "none"; st.boxSizing = "border-box";
    document.documentElement.appendChild(marco);
    var mover = function (e) {
      var el = e.target; if (!el || el.nodeType !== 1 || el === marco) return;
      var r = el.getBoundingClientRect();
      st.display = "block"; st.left = r.left + "px"; st.top = r.top + "px"; st.width = r.width + "px"; st.height = r.height + "px";
    };
    var parar = function (e) { e.preventDefault(); e.stopImmediatePropagation(); };
    var clic = function (e) {
      parar(e);
      var el = e.target; if (!el || el.nodeType !== 1) return;
      terminarEleccion({ ok: true, selector: selectorEstable(el), texto: textoDe(clicable(el)).slice(0, 120), etiqueta: el.tagName.toLowerCase(), rect: rectDe(el) });
    };
    var tecla = function (e) { if (e.key === "Escape") { parar(e); terminarEleccion({ ok: false, error: "cancelado" }); } };
    var EVENTOS = ["pointerdown", "pointerup", "mousedown", "mouseup", "dblclick", "auxclick", "contextmenu", "touchstart", "touchend"];
    window.addEventListener("mouseover", mover, true);
    window.addEventListener("click", clic, true);
    window.addEventListener("keydown", tecla, true);
    EVENTOS.forEach(function (n) { window.addEventListener(n, parar, true); });
    eligiendo = { id: id, quitar: function () {
      window.removeEventListener("mouseover", mover, true); window.removeEventListener("click", clic, true);
      window.removeEventListener("keydown", tecla, true);
      EVENTOS.forEach(function (n) { window.removeEventListener(n, parar, true); });
      marco.remove();
    } };
  }

  // -- acciones --
  function escribir(el, texto) {
    var tag = el.tagName.toLowerCase(), tipo = String(el.getAttribute("type") || "text").toLowerCase();
    var auto = String(el.getAttribute("autocomplete") || "").toLowerCase();
    if (tag === "input" && (tipo === "password" || /^(file|hidden|checkbox|radio|submit|button|image|reset)$/.test(tipo))) return tipo === "password" ? "senha" : "no_editable";
    if (/^cc-|password/.test(auto)) return "senha";
    if (tag === "input" || tag === "textarea") {
      var proto = tag === "input" ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
      el.focus();
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, texto);   // también con React (valor controlado)
    } else if (el.isContentEditable) { el.focus(); el.textContent = texto; }
    else return "no_editable";
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return null;
  }
  function atender(m) {
    var b;
    switch (m.accion) {
      case "hola": return { ok: true, url: location.href };
      case "clic":
        b = buscar(m.selector); if (b.error) return { ok: false, error: b.error };
        var motivo = motivoBloqueo(b.el); if (motivo) return { ok: false, error: "bloqueado", motivo: motivo };
        aLaVista(b.el); if (b.el.focus) b.el.focus({ preventScroll: true });
        b.el.click();
        return { ok: true };
      case "escribir":
        if (typeof m.texto !== "string" || m.texto.length > 2000) return { ok: false, error: "texto" };
        b = buscar(m.selector); if (b.error) return { ok: false, error: b.error };
        aLaVista(b.el);
        var e = escribir(b.el, m.texto);
        return e ? { ok: false, error: "bloqueado", motivo: e } : { ok: true };
      case "rolar":
        if (m.selector != null) { b = buscar(m.selector); if (b.error) return { ok: false, error: b.error }; b.el.scrollIntoView({ behavior: "smooth", block: "center" }); return { ok: true }; }
        if (typeof m.y !== "number" || !isFinite(m.y)) return { ok: false, error: "y" };
        window.scrollTo({ top: Math.max(0, m.y), behavior: "smooth" });
        return { ok: true };
      case "rect":   // coordenadas en la ventana del iframe (CSS px); trae el elemento a la vista si está fuera
        b = buscar(m.selector); if (b.error) return { ok: false, error: b.error };
        aLaVista(b.el);
        return Object.assign({ ok: true }, rectDe(b.el));
      case "elegir": empezarEleccion(m.id); return null;   // responde al elegir o al cancelar
      case "cancelar": terminarEleccion({ ok: false, error: "cancelado" }); return { ok: true };
      default: return { ok: false, error: "accion" };
    }
  }
  function responder(id, r) {
    if (!padre || !ORIGEN_PADRE) return;
    var msg = { codestudioDemo: 1, id: id };
    for (var k in r) if (Object.prototype.hasOwnProperty.call(r, k)) msg[k] = r[k];
    padre.postMessage(msg, ORIGEN_PADRE);
  }
  window.addEventListener("message", function (ev) {
    if (!ORIGEN_PADRE || !padre || ev.origin !== ORIGEN_PADRE || ev.source !== padre) return;
    var m = ev.data;
    if (!m || typeof m !== "object" || m.codestudioDemo !== 1 || typeof m.accion !== "string") return;
    var id = typeof m.id === "string" || typeof m.id === "number" ? m.id : null, r;
    try { r = atender({ id: id, accion: m.accion, selector: m.selector, texto: m.texto, y: m.y }); }
    catch (_) { r = { ok: false, error: "interno" }; }
    if (r) responder(id, r);
  });
  if (padre && ORIGEN_PADRE) padre.postMessage({ codestudioDemo: 1, evento: "listo", url: location.href }, ORIGEN_PADRE);
}

// origen de la página del Codestudio que puede mandar órdenes al ayudante: 127.0.0.1/localhost (cualquier puerto) o el sitio
const SITIO = "treino-entrevista.hmfapps.workers.dev";
function validarOrigenPadre(v) {
  if (v == null || v === "") return null;
  let u; try { u = new URL(String(v)); } catch { throw fallo("datos", 400, "origenPadre"); }
  const local = (u.hostname === "127.0.0.1" || u.hostname === "localhost") && (u.protocol === "http:" || u.protocol === "https:");
  const sitio = u.hostname === SITIO && u.protocol === "https:";
  if (!(local || sitio) || u.origin !== String(v).replace(/\/$/, "") || u.username || u.password) throw fallo("datos", 400, "origenPadre");
  return u.origin;
}
const RUTA_AYUDANTE = "/__codestudio_demo.js";
const ETIQUETA_AYUDANTE = Buffer.from(`<script src="${RUTA_AYUDANTE}"></script>`);
const textoAyudante = origen => `(${ayudanteDemo.toString()})(${JSON.stringify(origen)});\n`;
// pone la etiqueta antes del último </body> (o al final); trabaja en bytes, sirve para cualquier codificación ASCII-compatible
function inyectar(buf) {
  const i = buf.toString("latin1").toLowerCase().lastIndexOf("</body");
  return i < 0 ? Buffer.concat([buf, ETIQUETA_AYUDANTE]) : Buffer.concat([buf.subarray(0, i), ETIQUETA_AYUDANTE, buf.subarray(i)]);
}
const MAX_HTML = 20_000_000;

// ---- servidores de demostración ----
const arrancando = new Map();   // proyecto -> promesa del arranque en curso
const demos = new Map();   // id -> { proyecto, tipo, url, puerto, puertoInterno?, base?, origenPadre, hijo?, servidor, reloj, salida }
const puertoLibre = () => new Promise((ok, mal) => {
  const s = net.createServer(); s.unref(); s.on("error", mal);
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); });
});
// ¿ya escucha el servidor del proyecto? Sin pedir nada a la aplicación (un GET / real ejecutaría la ruta y sus efectos):
// se mira la tabla de sockets con «ss»; si no hay ss, una conexión TCP que se cierra sin mandar ni un byte.
const escuchaConSs = puerto => new Promise(ok => execFile("ss", ["-ltnH", `sport = :${puerto}`], { timeout: 3000 },
  (e, out) => ok(e ? null : String(out).trim().length > 0)));
const aceptaConexion = puerto => new Promise(ok => {
  const s = net.connect({ host: "127.0.0.1", port: puerto });
  const fin = v => { s.destroy(); ok(v); };
  s.setTimeout(1500, () => fin(false)); s.on("connect", () => fin(true)); s.on("error", () => fin(false));
});
const responde = async puerto => (await escuchaConSs(puerto)) ?? aceptaConexion(puerto);

const TIPOS_MIME = { html: "text/html; charset=utf-8", htm: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  mjs: "text/javascript; charset=utf-8", json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  gif: "image/gif", webp: "image/webp", avif: "image/avif", ico: "image/x-icon", woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf",
  mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", txt: "text/plain; charset=utf-8", map: "application/json",
  wasm: "application/wasm", xml: "application/xml", pdf: "application/pdf", md: "text/plain; charset=utf-8", csv: "text/csv; charset=utf-8" };
const PROHIBIDO = /\.(db|sqlite3?|db-journal|db-wal|db-shm|env|pem|key|p12|pfx|crt|sql)$/i;
const prohibido = rel => PROHIBIDO.test(rel) || esSensible(rel);
const SALTO = ["connection", "keep-alive", "proxy-connection", "proxy-authorization", "proxy-authenticate", "te", "trailer", "transfer-encoding", "upgrade"];

// archivos de solo lectura: GET/HEAD, nada oculto ni fuera de la carpeta; el HTML sale con el ayudante
function servirEstatico(d, req, res, cabeceras, negar) {
  if (req.method !== "GET" && req.method !== "HEAD") return negar(405, "solo lectura");
  let rel;
  try { rel = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname).replace(/^\/+/, ""); } catch { return negar(400, "ruta"); }
  const partes = rel.split("/").filter(Boolean);
  if (rel.includes("\0") || partes.some(p => p.startsWith(".") || p === "..") || prohibido(partes.join("/"))) return negar(404, "no encontrado");
  let abs;
  try {
    abs = dentroReal(d.base, partes.join("/"), { debeExistir: true });
    if (fs.statSync(abs).isDirectory()) abs = dentroReal(d.base, [...partes, "index.html"].join("/"), { debeExistir: true });
    // el destino real también (un enlace «foto.png» -> id_rsa dentro de la carpeta)
    if (!fs.statSync(abs).isFile() || prohibido(path.relative(d.base, abs).split(path.sep).join("/"))) throw new Error();
  } catch { return negar(404, "no encontrado"); }
  const ext = (abs.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase(), tamano = fs.statSync(abs).size;
  if ((ext === "html" || ext === "htm") && tamano <= MAX_HTML) {
    let cuerpo; try { cuerpo = inyectar(fs.readFileSync(abs)); } catch { return negar(404, "no encontrado"); }
    res.writeHead(200, { ...cabeceras, "Content-Type": TIPOS_MIME[ext], "Content-Length": cuerpo.length });
    return res.end(req.method === "HEAD" ? undefined : cuerpo);
  }
  res.writeHead(200, { ...cabeceras, "Content-Type": TIPOS_MIME[ext] || "application/octet-stream", "Content-Length": tamano });
  if (req.method === "HEAD") return res.end();
  fs.createReadStream(abs).on("error", () => res.destroy()).pipe(res);
}

// proxy hacia el servidor del proyecto (Flask en 127.0.0.1:puertoInterno); en las respuestas text/html pone el ayudante
function servirProxy(d, req, res, negar) {
  if (!req.url.startsWith("/")) return negar(400, "ruta");
  const cab = { ...req.headers };
  for (const n of SALTO) delete cab[n];
  cab["accept-encoding"] = "identity";
  // ninguna cookie de acceso llega al Flask, tampoco las de otras demos (las cookies no se separan por puerto)
  const sinNuestras = String(cab.cookie || "").split(/;\s*/).filter(c => c && !c.trim().startsWith(`${PARAMETRO}_`));
  if (sinNuestras.length) cab.cookie = sinNuestras.join("; "); else delete cab.cookie;
  const sub = http.request({ host: "127.0.0.1", port: d.puertoInterno, method: req.method, path: req.url, headers: cab }, r => {
    const h = { ...r.headers };
    for (const n of SALTO) delete h[n];
    // el iframe vive en otra origen: sin X-Frame-Options/frame-ancestors; y sin CSP, que podría bloquear el ayudante
    delete h["x-frame-options"]; delete h["content-security-policy"]; delete h["content-security-policy-report-only"];
    // con «no-referrer» el navegador manda «Origin: null» en los POST y la comprobación de origen los rechazaría
    if (/(^|,)\s*no-referrer\s*$/i.test(String(h["referrer-policy"] || ""))) h["referrer-policy"] = "same-origin";
    if (typeof h.location === "string") h.location = h.location.replace(new RegExp(`^https?://(127\\.0\\.0\\.1|localhost):${d.puertoInterno}(?=/|$)`), "");
    const esHtml = /^\s*text\/html/i.test(String(h["content-type"] || "")) && req.method !== "HEAD" && ![204, 304].includes(r.statusCode);
    if (!esHtml) { res.writeHead(r.statusCode, h); return r.pipe(res); }
    const trozos = []; let total = 0, paso = false;
    r.on("data", t => {
      if (paso) return;
      trozos.push(t); total += t.length;
      if (total > MAX_HTML) {   // demasiado grande: pasa tal cual, sin ayudante
        paso = true; res.writeHead(r.statusCode, h);
        for (const x of trozos) res.write(x);
        r.pipe(res);
      }
    });
    r.on("end", () => {
      if (paso) return;
      let cuerpo = Buffer.concat(trozos);
      const cod = String(h["content-encoding"] || "identity").toLowerCase();
      try {
        if (cod === "gzip" || cod === "x-gzip") cuerpo = zlib.gunzipSync(cuerpo);
        else if (cod === "deflate") cuerpo = zlib.inflateSync(cuerpo);
        else if (cod === "br") cuerpo = zlib.brotliDecompressSync(cuerpo);
        else if (cod !== "identity") throw new Error();
        cuerpo = inyectar(cuerpo); delete h["content-encoding"];
      } catch { cuerpo = Buffer.concat(trozos); }
      h["content-length"] = cuerpo.length;
      res.writeHead(r.statusCode, h); res.end(cuerpo);
    });
    r.on("error", () => res.destroy());
  });
  sub.on("error", () => { if (!res.headersSent) negar(502, "el servidor del proyecto no responde"); else res.destroy(); });
  req.pipe(sub);
}

// ---- acceso con el secreto de cada demo ----
const PARAMETRO = "codestudio_demo";
const nombreCookie = d => `${PARAMETRO}_${d.puerto}`;
const igualSeguro = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
function cookiesDe(req) {
  const lista = {};
  for (const c of String(req.headers.cookie || "").split(/;\s*/)) { const i = c.indexOf("="); if (i > 0) (lista[c.slice(0, i)] ||= []).push(c.slice(i + 1)); }
  return lista;
}
// "ok" (cookie válida) | "parametro" (secreto en la url: poner cookie y redirigir) | null (403)
function acceso(d, req, url) {
  const cookies = cookiesDe(req);
  if ([...(cookies[nombreCookie(d)] || []), ...(cookies[`${nombreCookie(d)}_p`] || [])].some(v => igualSeguro(v, d.secreto))) return "ok";
  const p = url.searchParams.getAll(PARAMETRO);
  return p.length === 1 && igualSeguro(p[0], d.secreto) ? "parametro" : null;
}

function servidorDemo(d) {
  const servidor = http.createServer((req, res) => {
    const cabeceras = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };
    const negar = (codigo, texto) => { res.writeHead(codigo, { ...cabeceras, "Content-Type": "text/plain; charset=utf-8" }); res.end(texto); };
    if (String(req.headers.host || "") !== `127.0.0.1:${d.puerto}`) return negar(403, "host");
    if (!req.url.startsWith("/")) return negar(400, "ruta");
    let url; try { url = new URL(req.url, `http://127.0.0.1:${d.puerto}`); } catch { return negar(400, "ruta"); }
    const permiso = acceso(d, req, url);
    if (!permiso) return negar(403, "demo");
    // pedidos que cambian algo: solo desde la propia página de la demo (otra demo en otro puerto lleva las mismas cookies)
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && req.headers.origin !== `http://127.0.0.1:${d.puerto}`) return negar(403, "origen");
    if (permiso === "parametro") {   // cookies y la misma ruta sin el secreto (no queda en el historial ni en el Referer)
      url.searchParams.delete(PARAMETRO);
      const comun = `${d.secreto}; Path=/; HttpOnly; Max-Age=${Math.ceil(DURACION_DEMO / 1000) + 600}`;
      res.writeHead(303, { ...cabeceras, Location: url.pathname + url.search, "Content-Length": 0,
        "Set-Cookie": [`${nombreCookie(d)}=${comun}; SameSite=Strict`, `${nombreCookie(d)}_p=${comun}; SameSite=None; Secure; Partitioned`] });
      return res.end();
    }
    if (req.url.split("?")[0] === RUTA_AYUDANTE) {
      if (req.method !== "GET" && req.method !== "HEAD") return negar(405, "solo lectura");
      const js = Buffer.from(textoAyudante(d.origenPadre));
      res.writeHead(200, { ...cabeceras, "Content-Type": "text/javascript; charset=utf-8", "Content-Length": js.length });
      return res.end(req.method === "HEAD" ? undefined : js);
    }
    if (d.base) return servirEstatico(d, req, res, cabeceras, negar);
    servirProxy(d, req, res, negar);
  });
  return new Promise((ok, mal) => { servidor.on("error", mal); servidor.listen(d.puerto, "127.0.0.1", () => ok(servidor)); });
}

// puertos de las demos vivas (el proxy y el Flask de dentro): /pc/http los deja pasar sin pedir permiso (R4-7)
export const puertosDemo = () => [...demos.values()].flatMap(d => [d.puerto, d.puertoInterno]).filter(Boolean);

function pararDemo(id) {
  const d = demos.get(id); if (!d) return false;
  demos.delete(id); clearTimeout(d.reloj);
  if (d.servidor) { d.servidor.close(); d.servidor.closeAllConnections?.(); }
  if (d.hijo && d.hijo.exitCode == null) { try { process.kill(-d.hijo.pid, "SIGTERM"); } catch { try { d.hijo.kill("SIGTERM"); } catch {} }
    const h = d.hijo; setTimeout(() => { try { process.kill(-h.pid, "SIGKILL"); } catch {} }, 3000).unref(); }
  return true;
}
// al salir el ayudante (reinicio por scripts cambiados, cierre del programa) no queda ningún servidor colgado
process.on("exit", () => { for (const d of demos.values()) if (d.hijo) { try { process.kill(-d.hijo.pid, "SIGKILL"); } catch {} } });
// y si al ayudante lo paran con una señal (el programa que se cierra), «exit» no llega sin esto
for (const [senal, n] of [["SIGTERM", 15], ["SIGINT", 2], ["SIGHUP", 1]])
  process.once(senal, () => { if (process.listenerCount(senal) === 0) process.exit(128 + n); });

// Node: nunca se ejecuta el código del proyecto (podría escuchar en 0.0.0.0); solo su build estático
function carpetaBuild(raiz) {
  for (const c of ["dist", "build", "public"]) {
    try { const idx = dentroReal(raiz, `${c}/index.html`, { debeExistir: true }); if (fs.statSync(idx).isFile()) return path.dirname(idx); } catch {}
  }
  return null;
}

async function iniciarDemo(id, raiz, confiable, origenPadre) {
  for (const [idDemo, d] of demos) if (d.proyecto === id) {   // uno por proyecto: si sigue vivo, el mismo; se renueva el plazo
    clearTimeout(d.reloj); d.reloj = setTimeout(() => pararDemo(idDemo), DURACION_DEMO); d.reloj.unref?.();
    if (origenPadre) d.origenPadre = origenPadre;
    return { url: d.url, id: idDemo, tipo: d.tipo };
  }
  const { tipo, entrada } = resumenProyecto(raiz);
  if (!["web", "flask", "node"].includes(tipo)) throw fallo("sin_servidor", 400, tipo);
  let base = null;
  if (tipo === "node" && !(base = carpetaBuild(raiz))) throw fallo("no_soportado", 409, "Gere o build (npm run build) e grave de novo");
  if (tipo === "flask" && !confiable()) throw fallo("no_confiable", 409);
  const puerto = await puertoLibre(), idDemo = crypto.randomBytes(8).toString("hex");
  const d = { proyecto: id, tipo, puerto, url: `http://127.0.0.1:${puerto}/`, origenPadre, salida: "", secreto: crypto.randomBytes(24).toString("base64url") };
  if (tipo === "web") {
    d.base = path.dirname(dentroReal(raiz, entrada, { debeExistir: true }));
    const archivo = path.basename(entrada);
    if (!/^index\.html?$/i.test(archivo)) d.url += encodeURIComponent(archivo);
  } else if (tipo === "node") d.base = base;
  else {   // flask: el propio Flask solo en 127.0.0.1 en un puerto interno; delante, el proxy que pone el ayudante
    d.puertoInterno = await puertoLibre();
    const args = ["-m", "flask", "--app", entrada, "run", "--host", "127.0.0.1", "--port", String(d.puertoInterno), "--no-debugger", "--no-reload"];
    d.hijo = spawn(pythonDelProyecto(raiz) || "python3", args, { cwd: raiz, detached: true, stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PATH: PATH_COMPLETO, FLASK_RUN_HOST: "127.0.0.1", FLASK_RUN_PORT: String(d.puertoInterno), BROWSER: "none",
        PYTHONUNBUFFERED: "1", PYTHONDONTWRITEBYTECODE: "1", FLASK_DEBUG: "0", NO_COLOR: "1", FORCE_COLOR: "0" } });
    const guardar = t => { d.salida = (d.salida + t).slice(-4000); };
    d.hijo.stdout.on("data", guardar); d.hijo.stderr.on("data", guardar); d.hijo.on("error", e => guardar(String(e.message)));
    d.hijo.on("close", () => { if (demos.get(idDemo) === d) pararDemo(idDemo); });
  }
  d.url += `?${PARAMETRO}=${d.secreto}`;   // la primera visita cambia el secreto por la cookie
  demos.set(idDemo, d);
  // una sola demo a la vez: las cookies no se separan por puerto y la página de una podría hablar con otra
  for (const otra of [...demos.keys()]) if (otra !== idDemo) pararDemo(otra);
  d.reloj = setTimeout(() => pararDemo(idDemo), DURACION_DEMO); d.reloj.unref?.();
  try { d.servidor = await servidorDemo(d); } catch (e) { pararDemo(idDemo); throw e; }
  if (!d.hijo) return { url: d.url, id: idDemo, tipo };
  const limite = Date.now() + ESPERA_PUERTO;
  while (Date.now() < limite) {
    if (await responde(d.puertoInterno)) return { url: d.url, id: idDemo, tipo };
    if (d.hijo.exitCode != null || d.hijo.signalCode != null || !demos.has(idDemo)) { pararDemo(idDemo); throw fallo("demo_fallo", 502, d.salida.slice(-1500)); }
    await new Promise(r => setTimeout(r, 300));
  }
  pararDemo(idDemo);
  throw fallo("demo_tiempo", 504, d.salida.slice(-1500));
}

// confiable(id) -> true si la huella de las tareas está aprobada (la da puente_pc.mjs)
export async function atenderDemo({ req, ruta, url, responder, leerCuerpo, carpetaDe, confiable }) {
  if (req.method === "GET" && ruta === "/pc/proyecto/resumen")
    return responder(200, resumenProyecto(fs.realpathSync(carpetaDe(url.searchParams.get("proyecto"))))), true;
  if (req.method === "POST" && ruta === "/pc/proyecto/publicacion") {
    const c = await leerCuerpo(req);
    return responder(200, guardarPublicacion(fs.realpathSync(carpetaDe(c.proyecto)), c)), true;
  }
  if (req.method === "POST" && ruta === "/pc/demo/iniciar") {
    const c = await leerCuerpo(req), id = String(c.proyecto || ""), raiz = fs.realpathSync(carpetaDe(id));
    const origenPadre = validarOrigenPadre(c.origenPadre);
    // dos pedidos a la vez para el mismo proyecto esperan el mismo arranque (nunca dos servidores)
    if (!arrancando.has(id)) arrancando.set(id, iniciarDemo(id, raiz, () => confiable(id), origenPadre).finally(() => arrancando.delete(id)));
    const r = await arrancando.get(id);
    const d = demos.get(r.id); if (d && origenPadre) d.origenPadre = origenPadre;   // quien llegó a un arranque ajeno también vale
    return responder(200, r), true;
  }
  if (req.method === "POST" && ruta === "/pc/demo/parar") {
    const c = await leerCuerpo(req);
    return responder(200, { ok: pararDemo(String(c.id || "")) }), true;
  }
  return false;
}
