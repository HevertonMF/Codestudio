// «Formatar documento» para Python y Java (el de JavaScript sigue con Prettier en el editor).
// POST /pc/formatear {proyecto, ruta, texto} → {texto, cambiado}
//  - se formatea el TEXTO recibido (lo que hay en el editor), nunca el archivo del disco, siempre por stdin;
//  - .py/.pyi con black y .java con google-java-format, ambos de ~/.local/share/codestudio-lsp
//    (los instala scripts/instalar_formateadores.sh);
//  - opciones fijas: no se lee la configuración del proyecto (pyproject.toml, etc.) y nada del proyecto se ejecuta:
//    el formateador corre en una carpeta temporal vacía;
//  - error de sintaxis → 422 {error:"formato", detalle}; formateador ausente o extensión sin formateador → 404 {error:"lenguaje"};
//    más de 20 s → 504 {error:"formato", detalle:"tempo esgotado"}.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const HERRAMIENTAS = path.join(os.homedir(), ".local/share/codestudio-lsp");
const DIR_BLACK = path.join(HERRAMIENTAS, "black");
const JAR_GJF = path.join(HERRAMIENTAS, "google-java-format/google-java-format.jar");
const TIEMPO_MAX = 20_000, MAX_TEXTO = 2_000_000;
const error = (m, status, detalle) => Object.assign(new Error(m), { status, detalle });

export const blackDisponible = () => fs.existsSync(path.join(DIR_BLACK, "black"));
export const gjfDisponible = () => fs.existsSync(JAR_GJF);

// black se importa desde su carpeta con -I (sin PYTHONPATH, sin site del usuario, sin la carpeta actual en sys.path)
// --config apunta a un archivo vacío: así black no busca pyproject.toml del proyecto ni la configuración del usuario
function comandoBlack(pyi, config) {
  const args = ["-q", "--config", config, "--line-length", "88", ...(pyi ? ["--pyi"] : []), "-"];
  const codigo = `import sys; sys.path.insert(0, ${JSON.stringify(DIR_BLACK)}); sys.argv = ["black"] + ${JSON.stringify(args)}; import black; black.patched_main()`;
  return ["python3", ["-I", "-c", codigo]];
}
const comandoGjf = () => ["java", ["-jar", JAR_GJF, "-"]];

function correr(exe, args, entrada, cwd) {
  return new Promise((ok, mal) => {
    const hijo = spawn(exe, args, { cwd, stdio: ["pipe", "pipe", "pipe"],
      env: { PATH: process.env.PATH || "/usr/bin:/bin", HOME: cwd, LANG: "C.UTF-8", LC_ALL: "C.UTF-8" } });
    const salida = [], errores = []; let tamano = 0, vencido = false;
    const reloj = setTimeout(() => { vencido = true; hijo.kill("SIGKILL"); }, TIEMPO_MAX);
    hijo.stdout.on("data", d => { tamano += d.length; if (tamano <= MAX_TEXTO * 2) salida.push(d); });
    hijo.stderr.on("data", d => { if (errores.length < 200) errores.push(d); });
    hijo.on("error", e => { clearTimeout(reloj); mal(e.code === "ENOENT" ? error("lenguaje", 404) : e); });
    hijo.on("close", codigo => {
      clearTimeout(reloj);
      if (vencido) return mal(error("formato", 504, "tempo esgotado (20 s)"));
      ok({ codigo, stdout: Buffer.concat(salida).toString("utf8"), stderr: Buffer.concat(errores).toString("utf8") });
    });
    hijo.stdin.on("error", () => {});   // si el proceso sale antes de leer todo
    hijo.stdin.end(entrada, "utf8");
  });
}

// mensaje de error legible: sin las rutas de la carpeta temporal ni las trazas de Java
function limpiarDetalle(texto) {
  return String(texto || "").split("\n").filter(l => l.trim() && !/^\s+at /.test(l)).slice(0, 12).join("\n")
    .replace(/<stdin>/g, "linha").replace(/^error: cannot (format|parse): -:/gm, "não foi possível ler: linha ").trim().slice(0, 1500) || "Erro de sintaxe.";
}

export async function formatear(c) {
  const ruta = String(c.ruta || ""), texto = c.texto;
  if (typeof texto !== "string" || texto.length > MAX_TEXTO) throw error("datos", 400);
  const ext = path.extname(ruta).toLowerCase();
  let comando;
  if (ext === ".py" || ext === ".pyi") { if (!blackDisponible()) throw error("lenguaje", 404); comando = "black"; }
  else if (ext === ".java") { if (!gjfDisponible()) throw error("lenguaje", 404); comando = "java"; }
  else throw error("lenguaje", 404);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-formato-"));
  try {
    let r;
    if (comando === "black") {
      const config = path.join(tmp, "vacio.toml"); fs.writeFileSync(config, "");
      const [exe, args] = comandoBlack(ext === ".pyi", config);
      r = await correr(exe, args, texto, tmp);
    } else {
      const [exe, args] = comandoGjf();
      r = await correr(exe, args, texto, tmp);
    }
    if (r.codigo !== 0) {
      // black: 123 = no se pudo analizar; google-java-format: 1 con «<stdin>:L:C: error: …»
      if (/Cannot parse|error:/i.test(r.stderr)) throw error("formato", 422, limpiarDetalle(r.stderr));
      throw error("formato", 500, limpiarDetalle(r.stderr));
    }
    const nuevo = r.stdout;
    return { texto: nuevo, cambiado: nuevo !== texto };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
