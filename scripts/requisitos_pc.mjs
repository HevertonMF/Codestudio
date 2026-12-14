// Panel de requisitos del PC (GET /pc/requisitos): qué programas y herramientas del Codestudio hay en este ordenador.
// Responde { items: [{ id, nombre, ok, version?, detalle?, instalar }] }.
//  - cada sonda corre en paralelo, sin shell, con 5 s como máximo y en la raíz «/» (nunca la carpeta de un proyecto);
//  - sin red, salvo el Ollama de este mismo PC (127.0.0.1:11434);
//  - «instalar» es solo un texto con el comando o el paso sugerido para Ubuntu: la puente NUNCA instala nada.
import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ESPERA = 5000;
const PATH_COMPLETO = [path.join(os.homedir(), ".local/bin"), "/usr/local/bin", "/usr/bin", "/bin", process.env.PATH || ""].join(":");
const HERRAMIENTAS = path.join(os.homedir(), ".local/share/codestudio-lsp");

// ejecuta un programa del PATH y devuelve { codigo, texto (stdout + stderr), agotado }; nunca lanza
function sondear(exe, args) {
  return new Promise(ok => {
    try {
      execFile(exe, args, { cwd: "/", timeout: ESPERA, killSignal: "SIGKILL", maxBuffer: 200_000, windowsHide: true,
        env: { ...process.env, PATH: PATH_COMPLETO, CI: "1", NO_COLOR: "1", WRANGLER_SEND_METRICS: "false", PYTHONSAFEPATH: "1" } },
      (e, out, err) => ok({ codigo: e ? (typeof e.code === "number" ? e.code : -1) : 0, ausente: e?.code === "ENOENT", agotado: !!e?.killed,
        texto: (String(out || "") + "\n" + String(err || "")).trim() }));
    } catch { ok({ codigo: -1, ausente: true, agotado: false, texto: "" }); }
  });
}
const primeraVersion = t => (String(t).match(/\d+(?:\.\d+)+(?:[-_.\w]*)?/) || [])[0];

// programa con «--version»: ok si responde con código 0
async function programa(id, nombre, exe, args, instalar, extraer = primeraVersion) {
  const r = await sondear(exe, args);
  if (r.codigo === 0) return { id, nombre, ok: true, version: extraer(r.texto) || undefined, instalar };
  return { id, nombre, ok: false, detalle: r.ausente ? "não encontrado" : r.agotado ? "não respondeu em 5 s" : r.texto.split("\n")[0].slice(0, 200) || "erro", instalar };
}

// Java: «java -version» escribe en stderr «openjdk version "21.0.5"» (o «1.8.0_…» en los antiguos); ok desde la 21
async function java() {
  const instalar = "sudo apt install openjdk-21-jdk";
  const r = await sondear("java", ["-version"]);
  if (r.codigo !== 0) return { id: "java", nombre: "Java (JDK 21 ou mais novo)", ok: false, detalle: r.ausente ? "não encontrado" : r.agotado ? "não respondeu em 5 s" : "erro", instalar };
  const version = (r.texto.match(/version\s+"([^"]+)"/) || [])[1] || primeraVersion(r.texto);
  const partes = String(version || "").split(/[._-]/).map(Number);
  const mayor = partes[0] === 1 ? partes[1] : partes[0];
  const ok = Number.isFinite(mayor) && mayor >= 21;
  return { id: "java", nombre: "Java (JDK 21 ou mais novo)", ok, version, ...(ok ? {} : { detalle: `versão ${mayor || "?"}: o Codestudio precisa da 21 ou mais nova` }), instalar };
}

// python3-venv: en Ubuntu, ensurepip solo existe con el paquete python3.X-venv (sin él, «python3 -m venv» falla)
async function venv() {
  const instalar = "sudo apt install python3-venv";
  const r = await sondear("python3", ["-I", "-c", "import ensurepip, venv; print(ensurepip.version())"]);
  return r.codigo === 0 ? { id: "python3-venv", nombre: "python3-venv (ensurepip)", ok: true, version: primeraVersion(r.texto), instalar }
    : { id: "python3-venv", nombre: "python3-venv (ensurepip)", ok: false, detalle: r.ausente ? "python3 não encontrado" : r.agotado ? "não respondeu em 5 s" : "ensurepip indisponível", instalar };
}

// Ollama: solo se pregunta al de este PC; si no responde, se mira si el programa existe para sugerir el paso correcto
async function ollama() {
  const nombre = "Ollama (rodando em 11434)";
  try {
    const r = await fetch("http://127.0.0.1:11434/api/version", { signal: AbortSignal.timeout(ESPERA), redirect: "error" });
    if (r.ok) {
      const v = await r.json().catch(() => ({}));
      return { id: "ollama", nombre, ok: true, version: typeof v.version === "string" ? v.version.slice(0, 40) : undefined, instalar: "curl -fsSL https://ollama.com/install.sh | sh" };
    }
  } catch {}
  const b = await sondear("ollama", ["--version"]);
  return b.ausente ? { id: "ollama", nombre, ok: false, detalle: "não instalado", instalar: "curl -fsSL https://ollama.com/install.sh | sh" }
    : { id: "ollama", nombre, ok: false, detalle: "instalado, mas não está rodando", instalar: "systemctl start ollama (ou: ollama serve)" };
}

// herramientas propias del Codestudio en ~/.local/share/codestudio-lsp (solo se mira si están; nada se ejecuta)
function versionDistInfo(carpeta, paquete) {
  try { const d = fs.readdirSync(carpeta).find(n => n.toLowerCase().startsWith(paquete + "-") && n.endsWith(".dist-info")); return d ? d.slice(paquete.length + 1, -".dist-info".length) : undefined; }
  catch { return undefined; }
}
function herramienta(id, nombre, relativo, instalar, version) {
  const ruta = path.join(HERRAMIENTAS, relativo);
  const ok = fs.existsSync(ruta);
  return { id, nombre, ok, ...(ok && version ? { version } : {}), ...(ok ? {} : { detalle: `falta ${ruta.replace(os.homedir(), "~")}` }), instalar };
}

export async function requisitosPc() {
  const L = "~/.local/share/codestudio-lsp";
  const items = await Promise.all([
    programa("python3", "Python 3", "python3", ["--version"], "sudo apt install python3"),
    venv(),
    programa("pip", "pip", "python3", ["-I", "-m", "pip", "--version"], "sudo apt install python3-pip"),
    programa("mysql", "Cliente MySQL", "mysql", ["--version"], "sudo apt install mysql-client"),
    programa("sqlite3", "SQLite (sqlite3)", "sqlite3", ["--version"], "sudo apt install sqlite3"),
    programa("ffmpeg", "ffmpeg e ffprobe (vídeo)", "ffmpeg", ["-hide_banner", "-version"], "sudo apt install ffmpeg"),
    java(),
    programa("javac", "Compilador Java (javac)", "javac", ["-version"], "sudo apt install openjdk-21-jdk"),
    programa("node", "Node.js", "node", ["--version"], "sudo apt install nodejs (ou a versão LTS pelo nvm: nvm install --lts)"),
    programa("npm", "npm", "npm", ["--version"], "sudo apt install npm"),
    programa("wrangler", "Wrangler (Cloudflare)", "wrangler", ["--version"], "npm install -g wrangler"),
    programa("prettier", "Prettier (formatar JS/CSS/HTML)", "prettier", ["--version"], "npm install -g prettier"),
    programa("git", "Git", "git", ["--version"], "sudo apt install git"),
    ollama(),
    programa("adb", "adb (Android)", "adb", ["version"], "sudo apt install adb (ou o Platform-Tools do Android SDK)"),
    herramienta("debugpy", "debugpy (depurar Python)", "debugpy/debugpy", `python3 -m pip install --target ${L}/debugpy debugpy`, versionDistInfo(path.join(HERRAMIENTAS, "debugpy"), "debugpy")),
    herramienta("pytest", "pytest (testes Python)", "pytest/pytest", `python3 -m pip install --target ${L}/pytest pytest`, versionDistInfo(path.join(HERRAMIENTAS, "pytest"), "pytest")),
    herramienta("junit", "JUnit 5 (testes Java)", "junit/junit-standalone.jar",
      `baixar junit-platform-console-standalone (Maven Central) e salvar como ${L}/junit/junit-standalone.jar`),
    herramienta("black", "black (formatar Python)", "black/black", "bash scripts/instalar_formateadores.sh", versionDistInfo(path.join(HERRAMIENTAS, "black"), "black")),
    herramienta("google-java-format", "google-java-format (formatar Java)", "google-java-format/google-java-format.jar", "bash scripts/instalar_formateadores.sh"),
    herramienta("cobertura-python", "coverage + pytest-cov (cobertura Python)", "cobertura/pytest_cov", "bash scripts/instalar_cobertura.sh",
      versionDistInfo(path.join(HERRAMIENTAS, "cobertura"), "coverage")),
    herramienta("jacoco", "JaCoCo (cobertura Java)", "jacoco/jacococli.jar", "bash scripts/instalar_cobertura.sh"),
    herramienta("jdtls", "Eclipse JDT LS (Java no editor)", "jdtls/bin/jdtls",
      `baixar o jdt-language-server (download.eclipse.org/jdtls) e extrair em ${L}/jdtls`),
  ]);
  return { items };
}
