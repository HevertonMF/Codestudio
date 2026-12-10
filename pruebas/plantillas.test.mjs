// Pruebas de scripts/plantillas.mjs (modelos de «Novo projeto»).
// Funciones puras: listaPlantillas y crearPlantilla no tocan el
// disco ni la red; los archivos generados se escriben en una
// carpeta temporal solo para comprobar que el proyecto queda bien
// formado. Sin HOME real, sin zenity/Electron.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { listaPlantillas, crearPlantilla } from "../scripts/plantillas.mjs";
import { dirTemporal } from "./ayuda.mjs";

const IDS_ESPERADOS = ["flask-sqlite", "flask-mysql", "sitio", "api", "vite-react", "pwa"];

// Escribe en disco los archivos de una plantilla y devuelve la raíz.
function escribirProyecto(t, plantilla) {
  const raiz = dirTemporal(t, "codestudio-plantilla-");
  for (const [ruta, contenido] of Object.entries(plantilla.archivos)) {
    const abs = path.join(raiz, ruta);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, contenido);
  }
  return raiz;
}

// Todas las rutas de archivos deben ser relativas y sin «..».
function rutasSeguras(archivos) {
  for (const ruta of Object.keys(archivos)) {
    assert.ok(!path.isAbsolute(ruta), `ruta absoluta: ${ruta}`);
    assert.ok(!ruta.split("/").includes(".."), `ruta con ..: ${ruta}`);
    assert.ok(!ruta.startsWith("/"), `ruta con / inicial: ${ruta}`);
  }
}

test("listaPlantillas: devuelve los 6 modelos con id y nombre", () => {
  const lista = listaPlantillas();
  assert.equal(lista.length, IDS_ESPERADOS.length);
  assert.deepEqual(lista.map(p => p.id).sort(), [...IDS_ESPERADOS].sort());
  for (const p of lista) {
    assert.equal(typeof p.id, "string");
    assert.ok(p.nombre.length > 0, `modelo ${p.id} sin nombre`);
  }
});

test("crearPlantilla: id desconocido -> error 400", () => {
  assert.throws(() => crearPlantilla("no-existe", "Mi App"), e => e.status === 400 && e.message === "datos");
  assert.throws(() => crearPlantilla("", "Mi App"), e => e.status === 400);
});

for (const id of IDS_ESPERADOS) {
  test(`plantilla ${id}: principal existe, rutas seguras y .gitignore presente`, () => {
    const p = crearPlantilla(id, "Mi Proyecto");
    assert.equal(typeof p.principal, "string");
    assert.ok(p.archivos[p.principal] !== undefined, `principal ${p.principal} no está en archivos`);
    assert.ok(p.archivos[".gitignore"] !== undefined, "falta .gitignore");
    assert.ok(p.archivos[".gitignore"].includes(".env"), ".gitignore debe ignorar .env");
    assert.ok(p.archivos["README.md"] !== undefined, "falta README.md");
    rutasSeguras(p.archivos);
    for (const [ruta, contenido] of Object.entries(p.archivos)) {
      assert.equal(typeof contenido, "string", `contenido de ${ruta} no es texto`);
      assert.ok(contenido.length > 0, `archivo vacío: ${ruta}`);
    }
  });
}

test("flask-sqlite: proyecto en disco con app.py, esquema.sql y tareas", (t) => {
  const p = crearPlantilla("flask-sqlite", "Mi Lista");
  const raiz = escribirProyecto(t, p);
  assert.equal(p.principal, "app.py");
  const app = fs.readFileSync(path.join(raiz, "app.py"), "utf8");
  assert.ok(app.includes("Flask"), "app.py debe importar Flask");
  assert.ok(app.includes("CREATE TABLE") || fs.existsSync(path.join(raiz, "esquema.sql")), "falta el esquema");
  const esquema = fs.readFileSync(path.join(raiz, "esquema.sql"), "utf8");
  assert.ok(esquema.includes("CREATE TABLE IF NOT EXISTS elementos"), "esquema sin tabla elementos");
  assert.ok(fs.existsSync(path.join(raiz, "templates", "index.html")), "falta templates/index.html");
  assert.ok(fs.existsSync(path.join(raiz, "requirements.txt")), "falta requirements.txt");
  const tareas = JSON.parse(fs.readFileSync(path.join(raiz, ".codestudio", "tareas.json"), "utf8"));
  assert.ok(Array.isArray(tareas) && tareas.length > 0, "tareas.json debe ser una lista no vacía");
  assert.ok(tareas.some(x => x.comando === "python3 app.py"), "falta la tarea de ejecutar");
  assert.ok(fs.readFileSync(path.join(raiz, "README.md"), "utf8").includes("Mi Lista"), "README sin el nombre");
});

test("flask-mysql: contraseña solo como marcador y base derivada del nombre", (t) => {
  const p = crearPlantilla("flask-mysql", "Mi App!");
  const app = p.archivos["app.py"];
  assert.ok(app.includes('CONTRASENA = "SUA_SENHA_AQUI"'), "la contraseña debe ser solo el marcador");
  assert.ok(app.includes('BASE_DATOS = "mi_app"'), `base esperada mi_app, app.py dice: ${app.match(/BASE_DATOS = "([^"]*)"/)?.[1]}`);
  const esquema = p.archivos["esquema.sql"];
  assert.ok(esquema.includes("CREATE DATABASE IF NOT EXISTS mi_app;"), "esquema con otra base");
  assert.ok(p.archivos["requirements.txt"].includes("mysql-connector-python"), "falta mysql-connector-python");
});

test("sitio: index.html, estilo.css y script.js en disco con el nombre", (t) => {
  const p = crearPlantilla("sitio", "Mi Sitio");
  assert.equal(p.principal, "index.html");
  const raiz = escribirProyecto(t, p);
  const html = fs.readFileSync(path.join(raiz, "index.html"), "utf8");
  assert.ok(html.includes("<title>Mi Sitio</title>"), "título sin el nombre");
  assert.ok(html.includes("<h1>Mi Sitio</h1>"), "h1 sin el nombre");
  assert.ok(fs.readFileSync(path.join(raiz, "script.js"), "utf8").includes("addEventListener"), "script.js sin el botón");
});

test("api: rutas REST y principal app.py", (t) => {
  const p = crearPlantilla("api", "Mis Tareas");
  assert.equal(p.principal, "app.py");
  const app = p.archivos["app.py"];
  for (const ruta of ['@app.get("/api/tareas")', '@app.post("/api/tareas")', '@app.put("/api/tareas/<int:id_tarea>")', '@app.delete("/api/tareas/<int:id_tarea>")']) {
    assert.ok(app.includes(ruta), `falta la ruta ${ruta}`);
  }
  assert.ok(app.includes('jsonify(error="Falta el título"), 400'), "falta el 400 sin título");
});

test("vite-react: package.json con nombre saneado y scripts", (t) => {
  const p = crearPlantilla("vite-react", "Mi App Web!");
  const pkg = JSON.parse(p.archivos["package.json"]);
  assert.equal(pkg.name, "mi-app-web", `nombre esperado mi-app-web, salió ${pkg.name}`);
  assert.equal(pkg.scripts.dev, "vite");
  assert.equal(pkg.scripts.build, "vite build");
  assert.ok(pkg.dependencies.react, "falta react");
  assert.ok(p.archivos["src/App.jsx"].includes("Mi App Web!"), "App.jsx sin el nombre");
});

test("pwa: manifest, icono y service worker", (t) => {
  const p = crearPlantilla("pwa", "Notas");
  assert.equal(p.principal, "index.html");
  const manifiesto = JSON.parse(p.archivos["manifest.webmanifest"]);
  assert.equal(manifiesto.name, "Notas");
  assert.equal(manifiesto.display, "standalone");
  assert.ok(p.archivos["sw.js"].includes("caches.open"), "sw.js sin caché");
  assert.ok(p.archivos["index.html"].includes('rel="manifest"'), "index.html sin manifest");
});

test("el nombre no rompe el HTML: < > & \" se quitan del título", () => {
  const p = crearPlantilla("sitio", 'Mi <script> "App" & Co');
  const html = p.archivos["index.html"];
  assert.ok(!html.includes("<script>"), "el nombre metió un <script> en el HTML");
  assert.ok(html.includes("<title>Mi script App  Co</title>"), `título inesperado: ${html.match(/<title>([^<]*)<\/title>/)?.[1]}`);
});

test("el nombre con .. no crea rutas fuera del proyecto", (t) => {
  const p = crearPlantilla("sitio", "../../etc");
  rutasSeguras(p.archivos);
  const raiz = escribirProyecto(t, p);
  assert.ok(!fs.existsSync(path.join(os.tmpdir(), "etc")), "el nombre escapó de la carpeta temporal");
  assert.ok(fs.existsSync(path.join(raiz, "index.html")), "index.html no se escribió");
});

// R7-4: el depurador de Werkzeug solo con FLASK_DEBUG=1, y Flask solo en 127.0.0.1.
test("los modelos Flask arrancan sin depurador (solo con FLASK_DEBUG=1) y en 127.0.0.1", (t) => {

  for (const id of listaPlantillas().map(x => x.id)) {
    const app = crearPlantilla(id, "Prueba").archivos["app.py"];
    if (!app || !app.includes("Flask(")) continue;
    assert.ok(!/debug\s*=\s*True/.test(app), `${id}: no debe llevar debug=True`);
    assert.ok(app.includes('app.run(host="127.0.0.1", debug=os.environ.get("FLASK_DEBUG") == "1")'), `${id}: app.run sin host local o sin FLASK_DEBUG`);
    assert.match(app, /^import os$/m, `${id}: falta import os`);
    // el app.py generado es Python válido (si hay python3 en esta máquina)
    let python = true; try { execFileSync("python3", ["--version"], { stdio: "ignore" }); } catch { python = false; }
    if (python) {
      const dir = dirTemporal(t, "codestudio-plantilla-py-");
      fs.writeFileSync(path.join(dir, "app.py"), app);
      execFileSync("python3", ["-I", "-c", "import ast,sys; ast.parse(open(sys.argv[1]).read())", path.join(dir, "app.py")], { stdio: "pipe" });
    }
  }
});
