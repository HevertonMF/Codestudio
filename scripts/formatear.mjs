// «Formatar documento» para Python, Java y JS/CSS/HTML.
// POST /pc/formatear {proyecto, ruta, texto, tabulacion?} → {texto, cambiado}
//  - se formatea el TEXTO recibido (lo que hay en el editor), nunca el archivo del disco, siempre por stdin;
//  - la ruta tiene que ser relativa y de dentro del proyecto (sin «..» ni absoluta): nunca se formatea
//    un archivo que no es del proyecto abierto;
//  - .py/.pyi con black y .java con google-java-format, ambos de ~/.local/share/codestudio-lsp
//    (los instala scripts/instalar_formateadores.sh);
//  - .js/.jsx/.mjs/.cjs/.css/.html/.htm con el prettier instalado en el PC (PATH del sistema, ruta
//    absoluta resuelta aquí; nunca el de node_modules/.bin del proyecto, que sería código de un
//    proyecto descargado ejecutándose solo por formatear);
//  - opciones fijas: no se lee la configuración del proyecto (pyproject.toml, .prettierrc, plugins…)
//    y nada del proyecto se ejecuta: el formateador corre en una carpeta temporal vacía;
//  - error de sintaxis → 422 {error:"formato", detalle}; formateador ausente → 404 {error:"lenguaje",
//    detalle:"black"|"google-java-format"|"prettier"} (la pantalla dice cómo instalarlo); extensión
//    sin formateador → 404 {error:"lenguaje"}; más de 20 s → 504 {error:"formato", detalle:"tempo esgotado"}.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HERRAMIENTAS = path.join(os.homedir(), ".local/share/codestudio-lsp");
const DIR_BLACK = path.join(HERRAMIENTAS, "black");
const JAR_GJF = path.join(HERRAMIENTAS, "google-java-format/google-java-format.jar");
const TIEMPO_MAX = 20_000, MAX_TEXTO = 2_000_000;
// como en requisitos_pc: la puente puede arrancar sin ~/.local/bin en el PATH (npm install -g va ahí)
const PATH_SISTEMA = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
const error = (m, status, detalle) => Object.assign(new Error(m), { status, detalle });

export const blackDisponible = () => fs.existsSync(path.join(DIR_BLACK, "black"));
export const gjfDisponible = () => fs.existsSync(JAR_GJF);

const PARSERS_PRETTIER = { ".js": "babel", ".jsx": "babel", ".mjs": "babel", ".cjs": "babel", ".css": "css", ".html": "html", ".htm": "html" };
// prettier solo del PATH (del proceso y del sistema), resuelto a ruta absoluta y sin entradas
// relativas («.» incluido): el binario del proyecto nunca entra
export function rutaPrettier() {
  for (const dir of [...String(process.env.PATH || "").split(path.delimiter), ...PATH_SISTEMA.split(":")]) {
    if (!dir || !path.isAbsolute(dir)) continue;
    const candidato = path.join(dir, "prettier");
    try { fs.accessSync(candidato, fs.constants.X_OK); if (fs.statSync(candidato).isFile()) return candidato; } catch {}
  }
  return null;
}
export const prettierDisponible = () => rutaPrettier() !== null;

// black se importa desde su carpeta con -I (sin PYTHONPATH, sin site del usuario, sin la carpeta actual en sys.path)
// --config apunta a un archivo vacío: así black no busca pyproject.toml del proyecto ni la configuración del usuario
function comandoBlack(pyi, config) {
  const args = ["-q", "--config", config, "--line-length", "88", ...(pyi ? ["--pyi"] : []), "-"];
  const codigo = `import sys; sys.path.insert(0, ${JSON.stringify(DIR_BLACK)}); sys.argv = ["black"] + ${JSON.stringify(args)}; import black; black.patched_main()`;
  return ["python3", ["-I", "-c", codigo]];
}
const comandoGjf = () => ["java", ["-jar", JAR_GJF, "-"]];
// las mismas opciones que el Prettier de la pantalla (printWidth 110 y la sangría del archivo);
// sin --stdin-filepath ni --config: en la carpeta temporal vacía no hay configuración que cargar
function comandoPrettier(parser, tabulacion) {
  const sangria = tabulacion === "tab" ? ["--use-tabs"] : ["--tab-width", tabulacion === 4 ? "4" : "2"];
  return [rutaPrettier(), ["--parser", parser, "--print-width", "110", ...sangria]];
}

function correr(exe, args, entrada, cwd, tiempoMax = TIEMPO_MAX) {
  return new Promise((ok, mal) => {
    const hijo = spawn(exe, args, { cwd, stdio: ["pipe", "pipe", "pipe"],
      env: { PATH: PATH_SISTEMA, HOME: cwd, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } });
    const salida = [], errores = []; let tamano = 0, vencido = false, excedido = false;
    const reloj = setTimeout(() => { vencido = true; hijo.kill("SIGKILL"); }, tiempoMax);
    hijo.stdout.on("data", d => {
      tamano += d.length;
      if (tamano > MAX_TEXTO * 2) { if (!excedido) { excedido = true; hijo.kill("SIGKILL"); } return; }
      salida.push(d);
    });
    hijo.stderr.on("data", d => { if (errores.length < 200) errores.push(d); });
    hijo.on("error", e => { clearTimeout(reloj); mal(e.code === "ENOENT" ? error("lenguaje", 404) : e); });
    hijo.on("close", codigo => {
      clearTimeout(reloj);
      if (vencido) return mal(error("formato", 504, `tempo esgotado (${tiempoMax >= 1000 ? tiempoMax / 1000 + " s" : tiempoMax + " ms"})`));
      if (excedido) return mal(error("formato", 500, "a saída do formatador é grande demais; o arquivo ficou como estava"));
      ok({ codigo, stdout: Buffer.concat(salida).toString("utf8"), stderr: Buffer.concat(errores).toString("utf8") });
    });
    hijo.stdin.on("error", () => {});   // si el proceso sale antes de leer todo
    hijo.stdin.end(entrada, "utf8");
  });
}

// mensaje de error legible: sin las rutas de la carpeta temporal ni las trazas de Java
function limpiarDetalle(texto) {
  return String(texto || "").split("\n").filter(l => l.trim() && !/^\s+at /.test(l)).slice(0, 12).join("\n")
    .replace(/^\[error\]\s*/gm, "").replace(/^stdin:/gm, "linha:")
    .replace(/<stdin>/g, "linha").replace(/^error: cannot (format|parse): -:/gm, "não foi possível ler: linha ").trim().slice(0, 1500) || "Erro de sintaxe.";
}

export async function formatear(c, opciones = {}) {
  const ruta = String(c.ruta || ""), texto = c.texto;
  if (typeof texto !== "string" || texto.length > MAX_TEXTO) throw error("datos", 400);
  if (!ruta || ruta.includes("\0") || path.isAbsolute(ruta) || /^[a-zA-Z]:/.test(ruta) || ruta.split(/[\\/]/).includes(".."))
    throw error("datos", 400);   // solo archivos del proyecto abierto
  const ext = path.extname(ruta).toLowerCase();
  let comando;
  if (ext === ".py" || ext === ".pyi") { if (!blackDisponible()) throw error("lenguaje", 404, "black"); comando = "black"; }
  else if (ext === ".java") { if (!gjfDisponible()) throw error("lenguaje", 404, "google-java-format"); comando = "java"; }
  else if (PARSERS_PRETTIER[ext]) { if (!prettierDisponible()) throw error("lenguaje", 404, "prettier"); comando = "prettier"; }
  else throw error("lenguaje", 404);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-formato-"));
  try {
    let r;
    if (comando === "black") {
      const config = path.join(tmp, "vacio.toml"); fs.writeFileSync(config, "");
      const [exe, args] = comandoBlack(ext === ".pyi", config);
      r = await correr(exe, args, texto, tmp, opciones.tiempoMax);
    } else if (comando === "prettier") {
      const [exe, args] = comandoPrettier(PARSERS_PRETTIER[ext], c.tabulacion);
      r = await correr(exe, args, texto, tmp, opciones.tiempoMax);
    } else {
      const [exe, args] = comandoGjf();
      r = await correr(exe, args, texto, tmp, opciones.tiempoMax);
    }
    if (r.codigo !== 0) {
      // black: 123 = no se pudo analizar; google-java-format: 1 con «<stdin>:L:C: error: …»;
      // prettier: 2 con «[error] stdin: SyntaxError: …»
      if (/Cannot parse|error:|SyntaxError/i.test(r.stderr)) throw error("formato", 422, limpiarDetalle(r.stderr));
      throw error("formato", 500, limpiarDetalle(r.stderr));
    }
    const nuevo = r.stdout;
    return { texto: nuevo, cambiado: nuevo !== texto };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
