// Entorno virtual de Python por proyecto (.venv en la carpeta del proyecto).
//  - POST /pc/venv {proyecto, accion:"estado"}    -> { existe, python, pythonVenv, paquetes:[{nombre, version}], requirements }
//      (lee .venv/pyvenv.cfg y las carpetas *.dist-info; no ejecuta el python del proyecto)
//  - POST /pc/venv {proyecto, accion:"crear", recrear?} -> { ok, salida }      (python3 -m venv .venv)
//      recrear: true borra antes la .venv, pero solo si es un venv (tiene pyvenv.cfg) o está rota (sin bin/python);
//      nunca sigue un enlace: si .venv es un enlace u otra cosa, no se toca
//  - POST /pc/venv {proyecto, accion:"instalar"}  -> { ok, codigo, salida }    (.venv/bin/python -m pip install -r requirements.txt, hasta 10 min)
//      .venv que existe pero sin python ejecutable: 409 { error: "venv_roto" } (la pantalla ofrece recrear)
// Si el proyecto tiene .venv/bin/python, la depuración Python y /pc/pytest lo usan en lugar del python3 del sistema.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { entornoProceso } from "./entorno_agente.mjs";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(path.delimiter);
export const PYTHON_VENV = ".venv/bin/python";   // relativo a la carpeta del proyecto (lo usan los perfiles de la pantalla)
const instalando = new Set();

const ejecutar = (exe, args, cwd, max) => new Promise(ok => execFile(exe, args, { cwd, timeout: max, maxBuffer: 50_000_000,
  env: entornoProceso("pruebas", { PATH: PATH_COMPLETO, PIP_DISABLE_PIP_VERSION_CHECK: "1", PYTHONDONTWRITEBYTECODE: "1" }) },
  (e, out, err) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, stdout: String(out || ""), salida: String(out || "") + String(err || "") })));

// el python del .venv del proyecto (ruta absoluta) o null; el enlace del .venv apunta fuera del proyecto, eso es normal
export function pythonDelProyecto(raiz) {
  const p = path.join(raiz, PYTHON_VENV);
  try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile() ? p : null; } catch { return null; }
}

// pip para el .venv: el suyo; si se creó sin pip (falta ensurepip en el sistema), el pip del sistema con --python apuntando al .venv
async function comandoPip(raiz, venv) {
  if ((await ejecutar(venv, ["-m", "pip", "--version"], raiz, 20_000)).codigo === 0) return [venv, ["-m", "pip"]];
  return ["python3", ["-m", "pip", "--python", venv]];
}

// lo que dice .venv/pyvenv.cfg (clave = valor) o null si no existe
function leerPyvenv(raiz) {
  let texto;
  try { texto = fs.readFileSync(path.join(raiz, ".venv", "pyvenv.cfg"), "utf8"); } catch { return null; }
  const cfg = {};
  for (const linea of texto.split(/\r?\n/)) { const m = linea.match(/^\s*([\w.-]+)\s*=\s*(.*?)\s*$/); if (m) cfg[m[1].toLowerCase()] = m[2]; }
  return cfg;
}

// paquetes del .venv leyendo las carpetas *.dist-info (nombre y versión del METADATA o, si falta, del nombre de la carpeta);
// nunca ejecuta el python del proyecto: mirar el estado no debe correr código de la carpeta
function paquetesDelVenv(raiz) {
  const sitios = [];
  for (const lib of ["lib", "lib64", "Lib"]) {
    const base = path.join(raiz, ".venv", lib);
    let entradas = [];
    try { entradas = fs.readdirSync(base, { withFileTypes: true }); } catch { continue; }
    if (lib === "Lib") sitios.push(path.join(base, "site-packages"));
    else for (const e of entradas) if (e.isDirectory() && /^python\d/.test(e.name)) sitios.push(path.join(base, e.name, "site-packages"));
  }
  const vistos = new Map();
  for (const sitio of sitios) {
    let entradas = [];
    try { entradas = fs.readdirSync(sitio, { withFileTypes: true }); } catch { continue; }
    for (const e of entradas) {
      if (!e.isDirectory() || !e.name.endsWith(".dist-info")) continue;
      let nombre = null, version = null;
      try {
        const meta = fs.readFileSync(path.join(sitio, e.name, "METADATA"), "utf8").slice(0, 20_000);
        nombre = (meta.match(/^Name:\s*(.+?)\s*$/m) || [])[1] || null;
        version = (meta.match(/^Version:\s*(.+?)\s*$/m) || [])[1] || null;
      } catch {}
      const m = e.name.slice(0, -".dist-info".length).match(/^(.+?)-(\d[^-]*)$/);
      nombre = nombre || (m ? m[1] : e.name.slice(0, -".dist-info".length));
      version = version || (m ? m[2] : "");
      const clave = nombre.toLowerCase().replace(/[-_.]+/g, "-");
      if (!vistos.has(clave)) vistos.set(clave, { nombre, version });
    }
  }
  return [...vistos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "en", { sensitivity: "base" }));
}

async function estado(raiz) {
  const cfg = leerPyvenv(raiz);
  let python = null;
  if (cfg) python = ((cfg.version || cfg.version_info || "").match(/\d+\.\d+(\.\d+)?/) || [""])[0] || null;
  else python = ((await ejecutar("python3", ["--version"], raiz, 10_000)).salida.match(/\d+\.\d+(\.\d+)?/) || [""])[0] || null;   // el del sistema, no el del proyecto
  return { existe: !!cfg, python, pythonVenv: cfg && pythonDelProyecto(raiz) ? PYTHON_VENV : null,
    paquetes: cfg ? paquetesDelVenv(raiz) : [], requirements: fs.existsSync(path.join(raiz, "requirements.txt")) };
}

// ¿se puede borrar esta .venv para crearla de nuevo? Solo una carpeta de verdad (no un enlace) que sea un venv (pyvenv.cfg)
// o que esté rota (sin bin/python ejecutable). Devuelve el motivo para no borrarla o null
function motivoParaNoBorrar(raiz) {
  const carpeta = path.join(raiz, ".venv");
  const st = fs.lstatSync(carpeta);
  if (st.isSymbolicLink()) return "A .venv é um link; ela não é apagada pelo Codestudio.";
  if (!st.isDirectory()) return "A .venv não é uma pasta; ela não é apagada pelo Codestudio.";
  let cfg = null; try { cfg = fs.lstatSync(path.join(carpeta, "pyvenv.cfg")); } catch {}
  if (cfg?.isFile()) return null;   // un venv de verdad
  if (!pythonDelProyecto(raiz)) return null;   // rota: sin bin/python que se pueda ejecutar
  return "A pasta .venv não parece um ambiente virtual (não tem pyvenv.cfg); ela não é apagada pelo Codestudio.";
}

async function crear(raiz, recrear) {
  let hay = false; try { fs.lstatSync(path.join(raiz, ".venv")); hay = true; } catch {}
  if (hay && !recrear) return { ok: false, salida: "A pasta .venv já existe." };
  if (hay) {
    const motivo = motivoParaNoBorrar(raiz);
    if (motivo) return { ok: false, salida: motivo };
    fs.rmSync(path.join(raiz, ".venv"), { recursive: true, force: true });   // rm no sigue los enlaces de dentro (bin/python → /usr/bin)
  }
  const r = await ejecutar("python3", ["-m", "venv", ".venv"], raiz, 180_000);
  if (r.codigo === 0) return { ok: true, salida: r.salida.slice(-6000) || "ok" };
  // sin ensurepip (Debian/Ubuntu sin python3-venv) queda un .venv a medias: se quita y se crea sin pip; el pip del sistema instala en él
  fs.rmSync(path.join(raiz, ".venv"), { recursive: true, force: true });
  if (/ensurepip/.test(r.salida)) {
    const sinPip = await ejecutar("python3", ["-m", "venv", "--without-pip", ".venv"], raiz, 180_000);
    if (sinPip.codigo === 0) return { ok: true, salida: "Ambiente criado sem o pip próprio (falta o pacote python3-venv no sistema); o pip do sistema instala nele." };
    fs.rmSync(path.join(raiz, ".venv"), { recursive: true, force: true });
    return { ok: false, salida: (sinPip.salida || r.salida).slice(-6000) };
  }
  return { ok: false, salida: r.salida.slice(-6000) };
}

async function instalar(raiz) {
  const venv = pythonDelProyecto(raiz);
  if (!venv) {
    let hay = false; try { fs.lstatSync(path.join(raiz, ".venv")); hay = true; } catch {}
    if (hay) throw Object.assign(new Error("venv_roto"), { status: 409 });   // existe pero sin python: hay que recrearla
    return { ok: false, codigo: 1, salida: "Crie o ambiente (.venv) primeiro." };
  }
  if (!fs.existsSync(path.join(raiz, "requirements.txt"))) return { ok: false, codigo: 1, salida: "O projeto não tem requirements.txt." };
  if (instalando.has(raiz)) throw Object.assign(new Error("ocupado"), { status: 409 });
  instalando.add(raiz);
  try {
    const [exe, base] = await comandoPip(raiz, venv);
    const r = await ejecutar(exe, [...base, "install", "-r", "requirements.txt"], raiz, 600_000);
    return { ok: r.codigo === 0, codigo: r.codigo, salida: r.salida.slice(-6000) };
  } finally { instalando.delete(raiz); }
}

export async function accionVenv(raiz, c) {
  switch (c.accion) {
    case "estado": return estado(raiz);
    case "crear": return crear(raiz, c.recrear === true);
    case "instalar": return instalar(raiz);
    default: throw Object.assign(new Error("datos"), { status: 400 });
  }
}
