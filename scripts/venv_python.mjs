// Entorno virtual de Python por proyecto (.venv en la carpeta del proyecto).
//  - POST /pc/venv {proyecto, accion:"estado"}    -> { existe, python, pythonVenv, paquetes:[{nombre, version}], requirements }
//  - POST /pc/venv {proyecto, accion:"crear"}     -> { ok, salida }            (python3 -m venv .venv)
//  - POST /pc/venv {proyecto, accion:"instalar"}  -> { ok, codigo, salida }    (.venv/bin/python -m pip install -r requirements.txt, hasta 10 min)
// Si el proyecto tiene .venv/bin/python, la depuración Python y /pc/pytest lo usan en lugar del python3 del sistema.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
export const PYTHON_VENV = ".venv/bin/python";   // relativo a la carpeta del proyecto (lo usan los perfiles de la pantalla)
const instalando = new Set();

const ejecutar = (exe, args, cwd, max) => new Promise(ok => execFile(exe, args, { cwd, timeout: max, maxBuffer: 50_000_000,
  env: { ...process.env, PATH: PATH_COMPLETO, PIP_DISABLE_PIP_VERSION_CHECK: "1", PYTHONDONTWRITEBYTECODE: "1" } },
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

async function estado(raiz) {
  const venv = pythonDelProyecto(raiz);
  const version = await ejecutar(venv || "python3", ["--version"], raiz, 10_000);
  let paquetes = [];
  if (venv) {
    const [exe, base] = await comandoPip(raiz, venv);
    const r = await ejecutar(exe, [...base, "list", "--format=json", "--disable-pip-version-check"], raiz, 60_000);
    try { paquetes = JSON.parse(r.stdout).map(p => ({ nombre: String(p.name), version: String(p.version) })); } catch {}
  }
  return { existe: !!venv, python: (version.salida.match(/\d+\.\d+(\.\d+)?/) || [""])[0] || null, pythonVenv: venv ? PYTHON_VENV : null,
    paquetes, requirements: fs.existsSync(path.join(raiz, "requirements.txt")) };
}

async function crear(raiz) {
  if (fs.existsSync(path.join(raiz, ".venv"))) return { ok: false, salida: "A pasta .venv já existe." };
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
  if (!venv) return { ok: false, codigo: 1, salida: "Crie o ambiente (.venv) primeiro." };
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
    case "crear": return crear(raiz);
    case "instalar": return instalar(raiz);
    default: throw Object.assign(new Error("datos"), { status: 400 });
  }
}
