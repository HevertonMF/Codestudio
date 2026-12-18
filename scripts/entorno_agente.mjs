// Entorno mínimo de los agentes (Bloco 1, SEC-02): antes heredaban TODO el entorno del ayudante (claves, tokens,
// SSH_AUTH_SOCK, GIT_*…). Ahora solo pasa lo necesario para funcionar y para la cuenta ya iniciada en el PC
// (HOME/XDG: la autenticación de las CLIs vive en archivos del HOME), más las variables de autenticación de cada
// agente si ya existen. Nada de ELECTRON_*, NODE_OPTIONS, GIT_* ni CODESTUDIO_*.
import os from "node:os";
import path from "node:path";

const VARIABLES_BASE = ["HOME", "LANG", "LC_ALL", "TZ", "TMPDIR", "USER", "LOGNAME",
  // Windows: las CLIs buscan su sesión en USERPROFILE/APPDATA y los procesos necesitan SystemRoot/COMSPEC/PATHEXT
  "USERPROFILE", "APPDATA", "LOCALAPPDATA", "SystemRoot", "COMSPEC", "PATHEXT", "TEMP", "TMP",
  "XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_STATE_HOME", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS",
  "HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy",
  "SSL_CERT_FILE", "SSL_CERT_DIR", "NODE_EXTRA_CA_CERTS"];
const VARIABLES_AGENTE = {
  claude: ["CLAUDE_CONFIG_DIR", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_BASE_URL"],
  codex: ["CODEX_HOME", "OPENAI_API_KEY", "CODEX_ACCESS_TOKEN"],
  gemini: ["GEMINI_API_KEY", "GOOGLE_API_KEY", "GOOGLE_APPLICATION_CREDENTIALS"],
};

function entornoBase(variables, preservarPath = false) {
  const casa = os.homedir();
  const delProceso = String(process.env.PATH || "").split(path.delimiter).filter(r => path.isAbsolute(r));
  const propias = process.platform === "win32" ? []
    : [path.join(casa, ".local/bin"), path.join(casa, ".npm-global/bin"), "/usr/local/bin", "/usr/bin", "/bin"];
  const rutasPath = preservarPath ? [...delProceso, ...propias] : [...propias, ...delProceso];
  const e = { PATH: [...new Set(rutasPath)].join(path.delimiter), TERM: "dumb", GIT_TERMINAL_PROMPT: "0" };
  if (process.platform !== "win32") e.SHELL = "/bin/bash";
  for (const k of [...VARIABLES_BASE, ...variables]) {
    if (process.env[k] !== undefined) e[k] = process.env[k];
  }
  if (!e.HOME) e.HOME = casa;
  return e;
}

export function entornoAgente(agente) {
  return entornoBase(VARIABLES_AGENTE[agente] || []);
}

// Bloco 4 (SEC-13): el mismo entorno mínimo para el resto de procesos que la puente lanza sobre el proyecto
// (terminal, PTY, LSP/DAP, MySQL, demo, pruebas, build…). Antes heredaban TODO el entorno del ayudante: si el
// servicio tenía claves, cualquier código del proyecto las leía. Solo pasa lo necesario por tipo de proceso:
// base (HOME/XDG, locale, proxies/CA) y, según el tipo, lo gráfico o las rutas de herramientas conocidas.
// Nunca NODE_OPTIONS, ELECTRON_*, GIT_*, CODESTUDIO_* ni claves ajenas; las variables concretas de cada
// llamada (MYSQL_PWD, PYTHONPATH de las herramientas…) las añade quien lanza, encima de este entorno.
const VARIABLES_GRAFICAS = ["DISPLAY", "WAYLAND_DISPLAY", "XDG_SESSION_TYPE", "XDG_CURRENT_DESKTOP", "DESKTOP_SESSION"];
const VARIABLES_POR_TIPO = {
  // la terminal es de la persona: gráfico y su agente SSH (git por SSH sigue funcionando); sin claves del ayudante
  terminal: [...VARIABLES_GRAFICAS, "SSH_AUTH_SOCK"],
  pty: [...VARIABLES_GRAFICAS, "SSH_AUTH_SOCK"],
  lsp: ["JAVA_HOME", "JDK_HOME", "ANDROID_HOME", "ANDROID_SDK_ROOT", "GRADLE_USER_HOME"],
  dap: ["JAVA_HOME", "JDK_HOME", "ANDROID_HOME", "ANDROID_SDK_ROOT"],
  mysql: [],
  demo: VARIABLES_GRAFICAS,
  pruebas: [],
  build: [],
  // wrangler es la herramienta de publicación de la persona: su sesión vive en el HOME y, si usa token, en estas
  wrangler: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_API_KEY", "CLOUDFLARE_EMAIL"],
  herramienta: VARIABLES_GRAFICAS,   // zenity y demás ventanas del PC
};
export function entornoProceso(tipo = "herramienta", extra = {}) {
  const e = entornoBase(VARIABLES_POR_TIPO[tipo] || [], ["terminal", "pty", "herramienta", "mysql"].includes(tipo));
  if ((tipo === "terminal" || tipo === "pty") && path.isAbsolute(process.env.SHELL || "")) e.SHELL = process.env.SHELL;
  return { ...e, ...extra };
}
