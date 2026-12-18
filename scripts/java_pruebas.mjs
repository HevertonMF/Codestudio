// Pruebas JUnit de una clase Java en el PC (panel Pruebas del editor): compila el proyecto con javac y ejecuta la consola de JUnit 5.
// JUnit va en la carpeta de herramientas de Codestudio (~/.local/share/codestudio-lsp/junit, descargado de Maven Central con su SHA-1).
// El resultado tiene el mismo formato que /pc/pytest: { resultados: [{ nombre, nodo, ruta, linea, ms, estado, mensaje }], compilacion?, salida }.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dentroReal } from "./puente_disco.mjs";

const JAR = path.join(os.homedir(), ".local/share/codestudio-lsp/junit/junit-standalone.jar");
// JaCoCo para la cobertura (scripts/instalar_cobertura.sh): el agente mide al correr las pruebas y la cli arma el informe XML
const JACOCO = path.join(os.homedir(), ".local/share/codestudio-lsp/jacoco");
const AGENTE_JACOCO = path.join(JACOCO, "jacocoagent.jar"), CLI_JACOCO = path.join(JACOCO, "jacococli.jar");
const IGNORAR = new Set([".git", "node_modules", "target", "build", "out", "bin", ".idea", ".gradle", ".codestudio"]);
const ejecutar = (exe, args, cwd, max = 180_000) => new Promise(ok => execFile(exe, args, { cwd, timeout: max, maxBuffer: 20_000_000 },
  (e, out, err) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, salida: (String(out || "") + String(err || "")).slice(-6000) })));
const desescapar = t => String(t || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const atributo = (cab, n) => desescapar((cab.match(new RegExp(`\\s${n}="([^"]*)"`)) || [])[1]);

export const junitDisponible = () => fs.existsSync(JAR);

function archivosJava(raiz) {
  const java = [], jars = [];
  const ir = (dir, n) => {
    if (n > 30 || java.length > 3000) return;
    let entradas; try { entradas = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entradas) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { if (!IGNORAR.has(e.name)) ir(abs, n + 1); }
      else if (e.isFile() && e.name.endsWith(".java")) java.push(abs);
      else if (e.isFile() && e.name.endsWith(".jar") && /(^|\/)(lib|libs)$/.test(path.dirname(abs))) jars.push(abs);
    }
  };
  ir(raiz, 0);
  return { java, jars };
}

// raíces de código para -sourcepath: las de siempre que existan y la raíz del paquete del archivo de prueba
// (src/test/java/a/b/PruebaX.java con «package a.b» -> src/test/java)
function raicesFuente(raiz, abs, paquete) {
  const raices = ["src/main/java", "src/test/java", "src", "test"].map(d => path.join(raiz, d)).filter(d => fs.existsSync(d));
  const partes = paquete ? paquete.split(".") : [];
  let dir = path.dirname(abs);
  for (let i = partes.length - 1; i >= 0 && dir; i--) dir = path.basename(dir) === partes[i] ? path.dirname(dir) : null;
  if (dir && (dir === raiz || dir.startsWith(raiz + path.sep))) raices.unshift(dir);
  return [...new Set(raices)];
}

export async function correrJunit(raiz, archivo, metodo, { cobertura = false } = {}) {
  if (!junitDisponible()) throw Object.assign(new Error("lenguaje"), { status: 404 });
  if (cobertura && !(fs.existsSync(AGENTE_JACOCO) && fs.existsSync(CLI_JACOCO))) throw Object.assign(new Error("lenguaje"), { status: 404, detalle: "cobertura" });
  const abs = dentroReal(raiz, archivo, { debeExistir: true });
  if (!abs.endsWith(".java")) throw Object.assign(new Error("datos"), { status: 400 });
  const paquete = (fs.readFileSync(abs, "utf8").match(/^\s*package\s+([\w.]+)\s*;/m) || [])[1];
  const clase = (paquete ? paquete + "." : "") + path.basename(abs, ".java");
  if (metodo && !/^[A-Za-z_$][\w$]{0,200}$/.test(String(metodo))) throw Object.assign(new Error("datos"), { status: 400 });
  const { java, jars } = archivosJava(raiz);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-junit-"));
  try {
    const salidaClases = path.join(tmp, "clases"), informes = path.join(tmp, "informes"), lista = path.join(tmp, "archivos.txt");
    fs.writeFileSync(lista, java.map(f => `"${f.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join("\n"));
    const cp = [JAR, ...jars].join(path.delimiter);
    // -proc:none: no ejecutar annotation processors que vengan en los .jar del proyecto
    const base = ["-d", salidaClases, "-cp", cp, "-proc:none", "-encoding", "UTF-8", "-nowarn"];
    // primero solo el archivo de prueba: javac busca en -sourcepath lo que use y compila solo eso
    // (un archivo roto que la prueba no usa ya no impide correrla); si falla, el modo de antes con todos los .java
    const raices = raicesFuente(raiz, abs, paquete);
    let comp = raices.length ? await ejecutar("javac", [...base, "-sourcepath", raices.join(path.delimiter), abs], raiz) : { codigo: 1 };
    if (comp.codigo !== 0) {
      fs.rmSync(salidaClases, { recursive: true, force: true });
      const todo = await ejecutar("javac", [...base, `@${lista}`], raiz);
      if (todo.codigo === 0 || !raices.length) comp = todo;   // si los dos fallan, se muestra el error del modo corto (el del archivo de la prueba)
    }
    if (comp.codigo !== 0) return { resultados: [], compilacion: comp.salida.replaceAll(raiz + "/", ""), codigo: comp.codigo };
    const seleccion = metodo ? ["--select-method", `${clase}#${metodo}`] : ["--select-class", clase];
    const exec = path.join(tmp, "jacoco.exec");
    // la ruta del .exec va en las opciones del agente (separadas por coma): el temporal no lleva comas ni «=»
    const agente = cobertura ? [`-javaagent:${AGENTE_JACOCO}=destfile=${exec},output=file,dumponexit=true`] : [];
    const r = await ejecutar("java", [...agente, "-jar", JAR, "execute", "--class-path", [salidaClases, ...jars].join(path.delimiter), ...seleccion,
      "--reports-dir", informes, "--disable-banner", "--details=none"], raiz);
    const resultados = leerInformes(informes, () => path.relative(raiz, abs).split(path.sep).join("/"));
    const respuesta = { resultados, codigo: r.codigo, salida: r.salida };
    if (cobertura) respuesta.cobertura = await coberturaJava(raiz, tmp, exec, salidaClases, raices, java);
    return respuesta;
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

// .exec de JaCoCo -> informe XML -> { "<ruta .java>": { cubiertas, noCubiertas, porcentaje } } (mismo formato que /pc/pytest)
// una línea está cubierta si ejecutó alguna instrucción (ci > 0) y no cubierta si tiene instrucciones y ninguna corrió
async function coberturaJava(raiz, tmp, exec, salidaClases, raices, java) {
  if (!fs.existsSync(exec)) return {};
  const xml = path.join(tmp, "jacoco.xml");
  const fuentes = [...new Set([...raices, ...java.map(f => path.dirname(f))])].flatMap(d => ["--sourcefiles", d]);
  const r = await ejecutar("java", ["-jar", CLI_JACOCO, "report", exec, "--classfiles", salidaClases, ...fuentes, "--xml", xml, "--quiet"], raiz);
  if (r.codigo !== 0 || !fs.existsSync(xml)) return {};
  const texto = fs.readFileSync(xml, "utf8"), salida = {};
  // archivo del proyecto para «paquete/Nombre.java»: el que termina así (preferible dentro de una raíz de código)
  const rutaDe = sufijo => {
    const candidatos = java.filter(f => f.split(path.sep).join("/").endsWith("/" + sufijo));
    return candidatos.length ? path.relative(raiz, candidatos[0]).split(path.sep).join("/") : null;
  };
  for (const pq of texto.matchAll(/<package\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/package>/g)) {
    for (const sf of pq[2].matchAll(/<sourcefile\b[^>]*\bname="([^"]*)"[^>]*>([\s\S]*?)<\/sourcefile>/g)) {
      const ruta = rutaDe((pq[1] ? pq[1] + "/" : "") + desescapar(sf[1]));
      if (!ruta) continue;
      const cubiertas = [], noCubiertas = [];
      for (const l of sf[2].matchAll(/<line\b([^>]*)\/>/g)) {
        const nr = Number(atributo(l[1], "nr")), mi = Number(atributo(l[1], "mi")), ci = Number(atributo(l[1], "ci"));
        if (ci > 0) cubiertas.push(nr); else if (mi > 0) noCubiertas.push(nr);
      }
      const total = cubiertas.length + noCubiertas.length;
      salida[ruta] = { cubiertas, noCubiertas, porcentaje: total ? Math.round(cubiertas.length / total * 1000) / 10 : 0 };
    }
  }
  return salida;
}

// resultados de los informes XML de la consola de JUnit; «rutaDe(clase)» da el archivo de cada clase
function leerInformes(informes, rutaDe) {
  const resultados = [];
  for (const nombre of fs.existsSync(informes) ? fs.readdirSync(informes) : []) {
    if (!nombre.endsWith(".xml")) continue;
    const xml = fs.readFileSync(path.join(informes, nombre), "utf8");
    for (const m of xml.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
      const cab = m[1], cuerpo = m[2] || "";
      const metodoCaso = atributo(cab, "name").replace(/\(.*\)$/, ""), claseCaso = atributo(cab, "classname");
      const fallo = cuerpo.match(/<(failure|error)\b([^>]*)>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/\1>/);
      const traza = fallo ? fallo[3] : "";
      const linea = Number((traza.match(new RegExp(`at ${claseCaso.replace(/[.$]/g, "\\$&")}\\.${metodoCaso}\\([^:]+:(\\d+)\\)`)) || [])[1]) || null;
      resultados.push({ nombre: `${claseCaso.split(".").pop()}.${metodoCaso}`, nodo: metodoCaso, ruta: rutaDe(claseCaso), linea,
        ms: Math.round(Number(atributo(cab, "time") || 0) * 1000), estado: fallo ? "fallo" : /<skipped\b/.test(cuerpo) ? "omitido" : "ok",
        mensaje: fallo ? (atributo(fallo[2], "message") || traza.split("\n")[0]).slice(0, 3000) : "" });
    }
  }
  return resultados;
}

// todas las clases de prueba del proyecto (archivos *Test.java / *Tests.java), compilando una sola vez (portão antes de publicar)
export const archivosDePrueba = raiz => archivosJava(raiz).java.filter(f => /Tests?\.java$/.test(f));
export async function correrJunitTodas(raiz) {
  if (!junitDisponible()) throw Object.assign(new Error("lenguaje"), { status: 404 });
  const { java, jars } = archivosJava(raiz);
  const pruebas = java.filter(f => /Tests?\.java$/.test(f)), rutas = {};
  const clases = pruebas.map(f => {
    const paquete = (fs.readFileSync(f, "utf8").match(/^\s*package\s+([\w.]+)\s*;/m) || [])[1];
    const clase = (paquete ? paquete + "." : "") + path.basename(f, ".java");
    rutas[clase] = path.relative(raiz, f).split(path.sep).join("/");
    return clase;
  }).filter(c => /^[\w$.]+$/.test(c));
  if (!clases.length) return { resultados: [], codigo: 0, salida: "" };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-junit-"));
  try {
    const salidaClases = path.join(tmp, "clases"), informes = path.join(tmp, "informes"), lista = path.join(tmp, "archivos.txt");
    fs.writeFileSync(lista, java.map(f => `"${f.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`).join("\n"));
    const comp = await ejecutar("javac", ["-d", salidaClases, "-cp", [JAR, ...jars].join(path.delimiter), "-proc:none", "-encoding", "UTF-8", "-nowarn", `@${lista}`], raiz);
    if (comp.codigo !== 0) return { resultados: [], compilacion: comp.salida.replaceAll(raiz + "/", ""), codigo: comp.codigo };
    const r = await ejecutar("java", ["-jar", JAR, "execute", "--class-path", [salidaClases, ...jars].join(path.delimiter),
      ...clases.flatMap(c => ["--select-class", c]), "--reports-dir", informes, "--disable-banner", "--details=none"], raiz, 600_000);
    return { resultados: leerInformes(informes, clase => rutas[clase] || ""), codigo: r.codigo, salida: r.salida };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
