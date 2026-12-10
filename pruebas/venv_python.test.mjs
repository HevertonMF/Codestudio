// Pruebas de scripts/venv_python.mjs: pythonDelProyecto,
// estado (solo leer, nunca ejecuta el python del proyecto),
// crear (nunca borra un .venv que no sea un venv) e instalar.
// Crear un venv real solo se prueba una vez (python3 -m venv);
// en sistemas sin python3-venv el código cae a --without-pip.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pythonDelProyecto, accionVenv, PYTHON_VENV } from "../scripts/venv_python.mjs";
import { dirTemporal } from "./ayuda.mjs";

function proyecto(t, archivos = {}) {
  const raiz = dirTemporal(t, "codestudio-venv-");
  for (const [rel, contenido] of Object.entries(archivos)) {
    const abs = path.join(raiz, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}
function venvFalso(raiz, { version = "3.12.3", paquetes = [] } = {}) {
  fs.mkdirSync(path.join(raiz, ".venv", "bin"), { recursive: true });
  fs.writeFileSync(path.join(raiz, ".venv", "pyvenv.cfg"), `home = /usr\nversion = ${version}\n`);
  fs.symlinkSync(process.execPath === "/usr/bin/node" ? "/usr/bin/python3" : "/usr/bin/python3", path.join(raiz, ".venv", "bin", "python"));
  for (const [nombre, versionPkg] of paquetes) {
    const dir = path.join(raiz, ".venv", "lib", "python3.12", "site-packages", `${nombre}-${versionPkg}.dist-info`);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "METADATA"), `Metadata-Version: 2.1\nName: ${nombre}\nVersion: ${versionPkg}\n`);
  }
}

test("pythonDelProyecto: sin .venv da null; con bin/python ejecutable da la ruta; sin ser archivo da null", (t) => {
  const raiz = proyecto(t);
  assert.equal(pythonDelProyecto(raiz), null);
  venvFalso(raiz);
  assert.equal(pythonDelProyecto(raiz), path.join(raiz, PYTHON_VENV));
  const raiz2 = proyecto(t);
  fs.mkdirSync(path.join(raiz2, ".venv", "bin"), { recursive: true });
  fs.mkdirSync(path.join(raiz2, ".venv", "bin", "python"));
  assert.equal(pythonDelProyecto(raiz2), null);
});

test("estado: sin venv, existe=false, paquetes vacíos y python del sistema", async (t) => {
  const raiz = proyecto(t);
  const r = await accionVenv(raiz, { accion: "estado" });
  assert.equal(r.existe, false);
  assert.equal(r.pythonVenv, null);
  assert.deepEqual(r.paquetes, []);
  assert.equal(r.requirements, false);
  assert.match(r.python, /^\d+\.\d+/);
  fs.writeFileSync(path.join(raiz, "requirements.txt"), "flask\n");
  assert.equal((await accionVenv(raiz, { accion: "estado" })).requirements, true);
});

test("estado: con .venv lee pyvenv.cfg y los paquetes de dist-info sin ejecutar nada", async (t) => {
  const raiz = proyecto(t);
  venvFalso(raiz, { paquetes: [["requests", "2.32.0"], ["Flask", "3.0.0"]] });
  const r = await accionVenv(raiz, { accion: "estado" });
  assert.equal(r.existe, true);
  assert.equal(r.python, "3.12.3");
  assert.equal(r.pythonVenv, PYTHON_VENV);
  assert.deepEqual(r.paquetes.map((p) => p.nombre), ["Flask", "requests"]);
  assert.equal(r.paquetes.find((p) => p.nombre === "requests").version, "2.32.0");
});

test("estado: .venv sin pyvenv.cfg no es un venv (existe=false)", async (t) => {
  const raiz = proyecto(t);
  fs.mkdirSync(path.join(raiz, ".venv", "bin"), { recursive: true });
  fs.symlinkSync("/usr/bin/python3", path.join(raiz, ".venv", "bin", "python"));
  const r = await accionVenv(raiz, { accion: "estado" });
  assert.equal(r.existe, false);
  // Pero pythonDelProyecto sí lo ve: es un python ejecutable, aunque no sea un venv declarado.
  assert.equal(pythonDelProyecto(raiz), path.join(raiz, PYTHON_VENV));
});

test("crear: con .venv existente sin recrear no hace nada; recrear un enlace no lo borra", async (t) => {
  const raiz = proyecto(t);
  venvFalso(raiz);
  assert.deepEqual(await accionVenv(raiz, { accion: "crear" }), { ok: false, salida: "A pasta .venv já existe." });
  const raiz2 = proyecto(t);
  fs.symlinkSync("/tmp", path.join(raiz2, ".venv"));
  const r = await accionVenv(raiz2, { accion: "crear", recrear: true });
  assert.equal(r.ok, false);
  assert.match(r.salida, /link/);
  assert.ok(fs.lstatSync(path.join(raiz2, ".venv")).isSymbolicLink());
  // Una carpeta .venv que no es venv ni está rota tampoco se borra.
  const raiz3 = proyecto(t);
  fs.mkdirSync(path.join(raiz3, ".venv", "bin"), { recursive: true });
  fs.symlinkSync("/usr/bin/python3", path.join(raiz3, ".venv", "bin", "python"));
  const r3 = await accionVenv(raiz3, { accion: "crear", recrear: true });
  assert.equal(r3.ok, false);
  assert.match(r3.salida, /não parece um ambiente virtual/);
});

test("crear: crea un venv real en una carpeta vacía", { timeout: 180_000 }, async (t) => {
  const raiz = proyecto(t);
  const r = await accionVenv(raiz, { accion: "crear" });
  assert.equal(r.ok, true, r.salida);
  assert.ok(fs.existsSync(path.join(raiz, ".venv", "pyvenv.cfg")));
  assert.equal((await accionVenv(raiz, { accion: "estado" })).existe, true);
});

test("instalar: sin venv da ok=false; .venv rota (sin bin/python) da 409 venv_roto; sin requirements da ok=false", async (t) => {
  const raiz = proyecto(t);
  assert.deepEqual(await accionVenv(raiz, { accion: "instalar" }), { ok: false, codigo: 1, salida: "Crie o ambiente (.venv) primeiro." });
  const raiz2 = proyecto(t);
  fs.mkdirSync(path.join(raiz2, ".venv"), { recursive: true });
  await assert.rejects(accionVenv(raiz2, { accion: "instalar" }), (e) => e.status === 409 && e.message === "venv_roto");
  const raiz3 = proyecto(t);
  venvFalso(raiz3);
  const r3 = await accionVenv(raiz3, { accion: "instalar" });
  assert.equal(r3.ok, false);
  assert.match(r3.salida, /requirements\.txt/);
});

test("accionVenv: acción desconocida da 400", async (t) => {
  const raiz = proyecto(t);
  await assert.rejects(accionVenv(raiz, { accion: "voar" }), (e) => e.status === 400);
});
