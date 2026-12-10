// Modelos de «Novo projeto» del editor: cada uno devuelve { archivos: { "ruta": "contenido" }, principal }.
// Código en español (como en las clases de DAM); textos de la interfaz del proyecto en el idioma del usuario.
// Nada de contraseñas reales: donde hace falta una, va SUA_SENHA_AQUI.

const comun = (nombre, extra = "") => ({
  ".gitignore": `__pycache__/\n*.pyc\nvenv/\n.venv/\nnode_modules/\ndist/\n.env\n*.log\n${extra}`,
  "CLAUDE.md": `# Regras do projeto ${nombre}\n\n- Código (variáveis, funções, comentários) em espanhol.\n- (escreva aqui as regras do professor e do trabalho; o Claude lê isto em toda conversa)\n`,
});
const titulo = n => n.replace(/[<>&"]/g, "");

const PLANTILLAS = {
  "flask-sqlite": {
    nombre: "Flask + SQLite",
    crear: n => ({ principal: "app.py", archivos: { ...comun(n, "*.db\n"),
      "app.py": `from flask import Flask, render_template, request, redirect, url_for
import sqlite3
import os

app = Flask(__name__)
BASE_DATOS = os.path.join(os.path.dirname(__file__), "datos.db")


def conectar():
    conexion = sqlite3.connect(BASE_DATOS)
    conexion.row_factory = sqlite3.Row
    return conexion


def crear_tablas():
    with conectar() as conexion, open(os.path.join(os.path.dirname(__file__), "esquema.sql"), encoding="utf-8") as f:
        conexion.executescript(f.read())


# las tablas se crean al cargar el módulo: así existen también con «flask run» y en la depuración, no solo con «python app.py»
crear_tablas()


@app.route("/")
def inicio():
    with conectar() as conexion:
        elementos = conexion.execute("SELECT id, nombre, descripcion FROM elementos ORDER BY id DESC").fetchall()
    return render_template("index.html", elementos=elementos)


@app.route("/nuevo", methods=["POST"])
def nuevo():
    nombre = request.form.get("nombre", "").strip()
    descripcion = request.form.get("descripcion", "").strip()
    if nombre:
        with conectar() as conexion:
            conexion.execute("INSERT INTO elementos (nombre, descripcion) VALUES (?, ?)", (nombre, descripcion))
    return redirect(url_for("inicio"))


@app.route("/borrar/<int:id_elemento>", methods=["POST"])
def borrar(id_elemento):
    with conectar() as conexion:
        conexion.execute("DELETE FROM elementos WHERE id = ?", (id_elemento,))
    return redirect(url_for("inicio"))


if __name__ == "__main__":
    # Solo en este PC (127.0.0.1). El depurador de Werkzeug (consola que ejecuta código) queda apagado:
    # para encenderlo mientras programas, arranca con FLASK_DEBUG=1 python3 app.py
    app.run(host="127.0.0.1", debug=os.environ.get("FLASK_DEBUG") == "1")
`,
      "esquema.sql": `CREATE TABLE IF NOT EXISTS elementos (\n    id INTEGER PRIMARY KEY AUTOINCREMENT,\n    nombre TEXT NOT NULL,\n    descripcion TEXT\n);\n`,
      "templates/base.html": `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>{% block titulo %}${titulo(n)}{% endblock %}</title>\n  <link rel="stylesheet" href="{{ url_for('static', filename='estilo.css') }}">\n</head>\n<body>\n  <main>{% block contenido %}{% endblock %}</main>\n</body>\n</html>\n`,
      "templates/index.html": `{% extends "base.html" %}\n{% block contenido %}\n<h1>${titulo(n)}</h1>\n<form method="post" action="{{ url_for('nuevo') }}">\n  <input name="nombre" placeholder="Nombre" required>\n  <input name="descripcion" placeholder="Descripción">\n  <button>Guardar</button>\n</form>\n<ul>\n  {% for e in elementos %}\n  <li><strong>{{ e.nombre }}</strong> {{ e.descripcion }}\n    <form method="post" action="{{ url_for('borrar', id_elemento=e.id) }}"><button>Borrar</button></form></li>\n  {% else %}\n  <li>Todavía no hay elementos.</li>\n  {% endfor %}\n</ul>\n{% endblock %}\n`,
      "static/estilo.css": `body { font-family: system-ui, sans-serif; margin: 0; background: #f5f6f8; color: #1d2330; }\nmain { max-width: 720px; margin: 40px auto; padding: 0 16px; }\nform { display: flex; gap: 8px; margin: 16px 0; flex-wrap: wrap; }\ninput { padding: 8px 10px; border: 1px solid #c8ccd4; border-radius: 6px; }\nbutton { padding: 8px 14px; border: 0; border-radius: 6px; background: #2f5bd3; color: #fff; cursor: pointer; }\nli { display: flex; gap: 12px; align-items: center; padding: 6px 0; }\nli form { margin: 0; }\n`,
      "requirements.txt": "flask\n",
      "README.md": `# ${n}\n\nApp Flask con SQLite.\n\n## Ejecutar\n\n\`\`\`bash\npython3 -m pip install -r requirements.txt\npython3 app.py\n\`\`\`\n\nAbre http://127.0.0.1:5000\n`,
      ".codestudio/tareas.json": JSON.stringify([{ nombre: "Executar o app", comando: "python3 app.py" }, { nombre: "Instalar dependências", comando: "python3 -m pip install -r requirements.txt" }], null, 2) + "\n",
    } }),
  },
  "flask-mysql": {
    nombre: "Flask + MySQL",
    crear: n => ({ principal: "app.py", archivos: { ...comun(n),
      "app.py": `from flask import Flask, render_template, request, redirect, url_for
import mysql.connector
import os

app = Flask(__name__)

# Datos de conexión (no subas tu contraseña real al Git)
SERVIDOR = "localhost"
USUARIO = "root"
CONTRASENA = "SUA_SENHA_AQUI"
BASE_DATOS = "${n.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_|_$/g, "") || "proyecto"}"


def conectar():
    return mysql.connector.connect(host=SERVIDOR, user=USUARIO, password=CONTRASENA, database=BASE_DATOS)


@app.route("/")
def inicio():
    conexion = conectar()
    cursor = conexion.cursor(dictionary=True)
    cursor.execute("SELECT id, nombre, descripcion FROM elementos ORDER BY id DESC")
    elementos = cursor.fetchall()
    conexion.close()
    return render_template("index.html", elementos=elementos)


@app.route("/nuevo", methods=["POST"])
def nuevo():
    nombre = request.form.get("nombre", "").strip()
    descripcion = request.form.get("descripcion", "").strip()
    if nombre:
        conexion = conectar()
        cursor = conexion.cursor()
        cursor.execute("INSERT INTO elementos (nombre, descripcion) VALUES (%s, %s)", (nombre, descripcion))
        conexion.commit()
        conexion.close()
    return redirect(url_for("inicio"))


if __name__ == "__main__":
    # Solo en este PC (127.0.0.1). El depurador de Werkzeug (consola que ejecuta código) queda apagado:
    # para encenderlo mientras programas, arranca con FLASK_DEBUG=1 python3 app.py
    app.run(host="127.0.0.1", debug=os.environ.get("FLASK_DEBUG") == "1")
`,
      "esquema.sql": `CREATE DATABASE IF NOT EXISTS ${n.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_|_$/g, "") || "proyecto"};\nUSE ${n.toLowerCase().replace(/[^a-z0-9_]+/g, "_").replace(/^_|_$/g, "") || "proyecto"};\n\nCREATE TABLE IF NOT EXISTS elementos (\n    id INT AUTO_INCREMENT PRIMARY KEY,\n    nombre VARCHAR(100) NOT NULL,\n    descripcion VARCHAR(255)\n);\n`,
      "templates/index.html": `<!doctype html>\n<html lang="es">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${titulo(n)}</title>\n<link rel="stylesheet" href="{{ url_for('static', filename='estilo.css') }}"></head>\n<body><main>\n<h1>${titulo(n)}</h1>\n<form method="post" action="{{ url_for('nuevo') }}">\n  <input name="nombre" placeholder="Nombre" required>\n  <input name="descripcion" placeholder="Descripción">\n  <button>Guardar</button>\n</form>\n<ul>{% for e in elementos %}<li><strong>{{ e.nombre }}</strong> {{ e.descripcion }}</li>{% else %}<li>Todavía no hay elementos.</li>{% endfor %}</ul>\n</main></body>\n</html>\n`,
      "static/estilo.css": `body { font-family: system-ui, sans-serif; margin: 0; background: #f5f6f8; color: #1d2330; }\nmain { max-width: 720px; margin: 40px auto; padding: 0 16px; }\nform { display: flex; gap: 8px; margin: 16px 0; flex-wrap: wrap; }\ninput { padding: 8px 10px; border: 1px solid #c8ccd4; border-radius: 6px; }\nbutton { padding: 8px 14px; border: 0; border-radius: 6px; background: #2f5bd3; color: #fff; }\n`,
      "requirements.txt": "flask\nmysql-connector-python\n",
      "README.md": `# ${n}\n\nApp Flask con MySQL.\n\n1. Crea la base: abre \`esquema.sql\` en el panel MySQL del Codestudio y ejecútalo.\n2. Pon tu contraseña en \`app.py\` (CONTRASENA) — no la subas al Git.\n3. Ejecuta \`python3 app.py\` y abre http://127.0.0.1:5000\n`,
      ".codestudio/tareas.json": JSON.stringify([{ nombre: "Executar o app", comando: "python3 app.py" }, { nombre: "Instalar dependências", comando: "python3 -m pip install -r requirements.txt" }], null, 2) + "\n",
    } }),
  },
  "sitio": {
    nombre: "Site (HTML, CSS e JS)",
    crear: n => ({ principal: "index.html", archivos: { ...comun(n),
      "index.html": `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${titulo(n)}</title>\n  <link rel="stylesheet" href="estilo.css">\n</head>\n<body>\n  <header><h1>${titulo(n)}</h1></header>\n  <main>\n    <p id="mensaje">Hola. Edita index.html, estilo.css y script.js.</p>\n    <button id="boton">Probar</button>\n  </main>\n  <script src="script.js"></script>\n</body>\n</html>\n`,
      "estilo.css": `body { font-family: system-ui, sans-serif; margin: 0; color: #1d2330; }\nheader { padding: 24px 16px; background: #1d2330; color: #fff; }\nmain { max-width: 720px; margin: 32px auto; padding: 0 16px; }\nbutton { padding: 8px 14px; border: 0; border-radius: 6px; background: #2f5bd3; color: #fff; }\n`,
      "script.js": `const boton = document.getElementById("boton");\nconst mensaje = document.getElementById("mensaje");\nlet clics = 0;\nboton.addEventListener("click", () => {\n  clics++;\n  mensaje.textContent = "Has pulsado " + clics + " vez/veces.";\n});\n`,
      "README.md": `# ${n}\n\nSitio estático. Abre index.html en el editor y pulsa Ejecutar para verlo.\nPara publicarlo, usa «Publicar site» en el Codestudio.\n`,
    } }),
  },
  "api": {
    nombre: "API REST (Flask, JSON)",
    crear: n => ({ principal: "app.py", archivos: { ...comun(n, "*.db\n"),
      "app.py": `from flask import Flask, jsonify, request
import sqlite3
import os

app = Flask(__name__)
BASE_DATOS = os.path.join(os.path.dirname(__file__), "datos.db")


def conectar():
    conexion = sqlite3.connect(BASE_DATOS)
    conexion.row_factory = sqlite3.Row
    conexion.execute("CREATE TABLE IF NOT EXISTS tareas (id INTEGER PRIMARY KEY AUTOINCREMENT, titulo TEXT NOT NULL, hecha INTEGER DEFAULT 0)")
    return conexion


@app.get("/api/tareas")
def listar():
    with conectar() as conexion:
        return jsonify([dict(f) for f in conexion.execute("SELECT * FROM tareas")])


@app.post("/api/tareas")
def crear():
    datos = request.get_json(silent=True) or {}
    titulo = str(datos.get("titulo", "")).strip()
    if not titulo:
        return jsonify(error="Falta el título"), 400
    with conectar() as conexion:
        cursor = conexion.execute("INSERT INTO tareas (titulo) VALUES (?)", (titulo,))
        return jsonify(id=cursor.lastrowid, titulo=titulo, hecha=0), 201


@app.put("/api/tareas/<int:id_tarea>")
def actualizar(id_tarea):
    datos = request.get_json(silent=True) or {}
    with conectar() as conexion:
        conexion.execute("UPDATE tareas SET hecha = ? WHERE id = ?", (1 if datos.get("hecha") else 0, id_tarea))
    return jsonify(ok=True)


@app.delete("/api/tareas/<int:id_tarea>")
def borrar(id_tarea):
    with conectar() as conexion:
        conexion.execute("DELETE FROM tareas WHERE id = ?", (id_tarea,))
    return "", 204


if __name__ == "__main__":
    # Solo en este PC (127.0.0.1). El depurador de Werkzeug (consola que ejecuta código) queda apagado:
    # para encenderlo mientras programas, arranca con FLASK_DEBUG=1 python3 app.py
    app.run(host="127.0.0.1", debug=os.environ.get("FLASK_DEBUG") == "1")
`,
      "requirements.txt": "flask\n",
      "README.md": `# ${n}\n\nAPI REST con Flask y SQLite.\n\n| Método | Ruta | Qué hace |\n|---|---|---|\n| GET | /api/tareas | lista |\n| POST | /api/tareas | crea (\`{"titulo": "..."}\`) |\n| PUT | /api/tareas/<id> | marca hecha (\`{"hecha": true}\`) |\n| DELETE | /api/tareas/<id> | borra |\n\nPruébala en la pestaña Requisições del Codestudio.\n`,
      ".codestudio/tareas.json": JSON.stringify([{ nombre: "Executar a API", comando: "python3 app.py" }], null, 2) + "\n",
    } }),
  },
  "vite-react": {
    nombre: "App web (Vite + React)",
    crear: n => ({ principal: "src/App.jsx", archivos: { ...comun(n),
      "package.json": JSON.stringify({ name: n.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "app", private: true, version: "0.1.0", type: "module",
        scripts: { dev: "vite", build: "vite build", preview: "vite preview" },
        dependencies: { react: "^18.3.1", "react-dom": "^18.3.1" }, devDependencies: { vite: "^5.4.0", "@vitejs/plugin-react": "^4.3.0" } }, null, 2) + "\n",
      "vite.config.js": `import { defineConfig } from "vite";\nimport react from "@vitejs/plugin-react";\n\nexport default defineConfig({ plugins: [react()] });\n`,
      "index.html": `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>${titulo(n)}</title>\n</head>\n<body>\n  <div id="raiz"></div>\n  <script type="module" src="/src/main.jsx"></script>\n</body>\n</html>\n`,
      "src/main.jsx": `import React from "react";\nimport { createRoot } from "react-dom/client";\nimport App from "./App.jsx";\nimport "./estilo.css";\n\ncreateRoot(document.getElementById("raiz")).render(<App />);\n`,
      "src/App.jsx": `import { useState } from "react";\n\nexport default function App() {\n  const [contador, setContador] = useState(0);\n  return (\n    <main>\n      <h1>${titulo(n)}</h1>\n      <button onClick={() => setContador(contador + 1)}>Pulsado {contador} veces</button>\n    </main>\n  );\n}\n`,
      "src/estilo.css": `body { font-family: system-ui, sans-serif; margin: 0; }\nmain { max-width: 720px; margin: 40px auto; padding: 0 16px; }\nbutton { padding: 8px 14px; border: 0; border-radius: 6px; background: #2f5bd3; color: #fff; }\n`,
      "README.md": `# ${n}\n\nApp web con Vite y React.\n\n\`\`\`bash\nnpm install\nnpm run dev     # desarrollo\nnpm run build   # genera dist/ (lo que se publica)\n\`\`\`\n`,
      ".codestudio/tareas.json": JSON.stringify([{ nombre: "Instalar dependências", comando: "npm install" }, { nombre: "Rodar em desenvolvimento", comando: "npm run dev" }, { nombre: "Gerar dist/", comando: "npm run build" }], null, 2) + "\n",
    } }),
  },
  "pwa": {
    nombre: "App de celular (PWA instalável)",
    crear: n => ({ principal: "index.html", archivos: { ...comun(n),
      "index.html": `<!doctype html>\n<html lang="es">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n  <meta name="theme-color" content="#2f5bd3">\n  <title>${titulo(n)}</title>\n  <link rel="manifest" href="manifest.webmanifest">\n  <link rel="icon" href="icono.svg" type="image/svg+xml">\n  <link rel="stylesheet" href="estilo.css">\n</head>\n<body>\n  <header><h1>${titulo(n)}</h1></header>\n  <main>\n    <form id="formulario"><input id="texto" placeholder="Nueva nota" required><button>Añadir</button></form>\n    <ul id="lista"></ul>\n  </main>\n  <script src="app.js"></script>\n</body>\n</html>\n`,
      "manifest.webmanifest": JSON.stringify({ name: n, short_name: n.slice(0, 12), start_url: "./", display: "standalone", background_color: "#ffffff", theme_color: "#2f5bd3",
        icons: [{ src: "icono.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }] }, null, 2) + "\n",
      "icono.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#2f5bd3"/><text x="50%" y="58%" font-size="260" text-anchor="middle" fill="#fff" font-family="system-ui, sans-serif">${titulo(n).slice(0, 1).toUpperCase() || "A"}</text></svg>\n`,
      "sw.js": `// Guarda los archivos de la app para que funcione sin internet\nconst CACHE = "app-v1";\nconst ARCHIVOS = ["./", "index.html", "estilo.css", "app.js", "icono.svg", "manifest.webmanifest"];\nself.addEventListener("install", e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS))));\nself.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))));\nself.addEventListener("fetch", e => e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))));\n`,
      "app.js": `const formulario = document.getElementById("formulario");\nconst texto = document.getElementById("texto");\nconst lista = document.getElementById("lista");\nconst notas = JSON.parse(localStorage.getItem("notas") || "[]");\n\nfunction pintar() {\n  lista.replaceChildren(...notas.map(nota => { const li = document.createElement("li"); li.textContent = nota; return li; }));\n}\n\nformulario.addEventListener("submit", evento => {\n  evento.preventDefault();\n  notas.unshift(texto.value.trim());\n  localStorage.setItem("notas", JSON.stringify(notas));\n  texto.value = "";\n  pintar();\n});\n\npintar();\nif ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");\n`,
      "estilo.css": `body { font-family: system-ui, sans-serif; margin: 0; background: #f5f6f8; }\nheader { padding: calc(16px + env(safe-area-inset-top)) 16px 16px; background: #2f5bd3; color: #fff; }\nh1 { margin: 0; font-size: 20px; }\nmain { padding: 16px; }\nform { display: flex; gap: 8px; }\ninput { flex: 1; padding: 12px; font-size: 16px; border: 1px solid #c8ccd4; border-radius: 8px; }\nbutton { padding: 12px 16px; font-size: 16px; border: 0; border-radius: 8px; background: #2f5bd3; color: #fff; }\nli { background: #fff; margin: 8px 0; padding: 12px; border-radius: 8px; list-style: none; }\nul { padding: 0; }\n`,
      "README.md": `# ${n}\n\nApp para celular hecha como PWA: se instala desde el navegador del móvil («Añadir a la pantalla de inicio») y funciona sin internet.\n\nPara probar en el móvil, publica con «Publicar site» del Codestudio y abre la dirección en el celular.\n`,
    } }),
  },
};

export const listaPlantillas = () => Object.entries(PLANTILLAS).map(([id, p]) => ({ id, nombre: p.nombre }));
export function crearPlantilla(id, nombre) {
  const p = PLANTILLAS[id];
  if (!p) throw Object.assign(new Error("datos"), { status: 400 });
  return p.crear(String(nombre));
}
