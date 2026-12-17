import fs from "node:fs";
import { StringDecoder } from "node:string_decoder";

// Lo que suele ser una clave o contraseña puesta en el código. Lo usan la revisión antes del commit (puente_claude.mjs)
// y «Publicar site» (publicar_web.mjs), con las mismas reglas.
const PATRONES = [
  ["groq", /gsk_[A-Za-z0-9]{20,}/], ["openai_anthropic", /sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/], ["aws", /AKIA[0-9A-Z]{16}/],
  ["github", /ghp_[A-Za-z0-9]{30,}/], ["google", /AIza[0-9A-Za-z_-]{30,}/], ["llave_privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["stripe", /\b[sr]k_live_[A-Za-z0-9]{20,}/], ["slack", /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ["contrasena", /\b(?:password|passwd|contrase(?:ñ|n)a|senha|secret|api[_-]?key|token)\b\s*[:=]\s*["'][^"'\s]{6,}["']/i],
  // Bloco 4 (SEC-10): formatos que faltaban. Solo se guarda archivo:línea:tipo, nunca el valor.
  ["github", /github_pat_[A-Za-z0-9_]{20,}/], ["gitlab", /glpat-[A-Za-z0-9_-]{20,}/], ["npm", /npm_[A-Za-z0-9]{30,}/],
  ["jwt", /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/],
  ["bearer", /\bBearer\s+[A-Za-z0-9._~+/=-]{24,}/i],
  ["url_con_clave", /\b[a-z][a-z0-9+.-]*:\/\/[^\s/@:"']+:[^\s/@:"']{4,}@/i],
  // clave=valor sin comillas (configuración, .env copiado en código): valor largo con letras y números,
  // para no marcar código normal («token = hash(…)», «secret: process.env…»)
  ["contrasena", /\b(?:password|passwd|contrase(?:ñ|n)a|senha|clave|secret|api[_-]?key|access[_-]?token|auth[_-]?token|token)\b\s*[:=]\s*(?=[A-Za-z0-9._~+/=-]*[A-Za-z])(?=[A-Za-z0-9._~+/=-]*\d)[A-Za-z0-9][A-Za-z0-9._~+/=-]{11,}/i],
];
// Archivos que nunca salen del PC: ni al publicar (publicar_web.mjs) ni en el servidor de demostración (demo_local.mjs).
// Se mira cada parte de la ruta: una carpeta .ssh/.aws/.gnupg o un nombre de esta lista basta.
const SENSIBLE_DIR = new Set([".aws", ".ssh", ".gnupg"]);
const SENSIBLE = new RegExp("^(" + [
  "\\.env(\\..*)?", "\\.envrc", "\\.npmrc", "\\.pypirc", "\\.netrc", "_netrc", "\\.htpasswd", "\\.git-credentials",
  "credentials.*", "secrets?(\\..*|[-_].*)?", "token.*", "id_(rsa|dsa|ecdsa|ed25519)(_sk)?.*",
  // Bloco 4 (SEC-10): nombres de clave/contraseña en español y portugués (clave.txt, password.txt, secreto.*…)
  "(clave|claves|password|passwd|contrasena|contraseña|senha|secreto|secretos)(\\..*)?",
  ".*\\.(pem|key|p12|pfx|kdbx|keystore|jks|ppk|asc|gpg)", ".*-(wal|shm|journal)",
].join("|") + ")$", "i");
export const esSensible = rel => String(rel).split("/").some(p => SENSIBLE_DIR.has(p.toLowerCase()) || SENSIBLE.test(p));
export const PATRONES_SECRETO = PATRONES.map(([, p]) => p);
// tipo del primer patrón que aparece en la línea, o null
export const tipoSecreto = linea => (PATRONES.find(([, p]) => p.test(linea)) || [])[0] || null;

// en un diff unificado: solo las líneas añadidas, con su número en el archivo nuevo
export function buscarSecretos(diff) {
  const hallados = []; let archivo = "", linea = 0;
  for (const l of diff.split("\n")) {
    if (l.startsWith("+++ b/")) { archivo = l.slice(6); continue; }
    const m = l.match(/^@@ -\d+(?:,\d+)? \+(\d+)/); if (m) { linea = Number(m[1]) - 1; continue; }
    if (l.startsWith("+") && !l.startsWith("+++")) { linea++; const tipo = tipoSecreto(l); if (tipo) hallados.push({ archivo, linea, tipo, texto: "Parece uma chave ou senha no código." }); }
    else if (!l.startsWith("-")) linea++;
  }
  return hallados.slice(0, 20);
}

// Las líneas muy largas (JS minificado, JSON en una línea) se miran en ventanas que se solapan: una clave que cae en el corte
// entre dos ventanas entra entera en una de ellas (el solape es mayor que cualquier clave que buscan los patrones).
const VENTANA = 20_000, SOLAPE = 4_096;
function tipoEnLinea(linea) {
  if (linea.length <= VENTANA) return tipoSecreto(linea);
  for (let i = 0; i < linea.length; i += VENTANA - SOLAPE) {
    const tipo = tipoSecreto(linea.slice(i, i + VENTANA));
    if (tipo || i + VENTANA >= linea.length) return tipo;
  }
  return null;
}

// en el texto entero de un archivo: [{ archivo, linea, tipo }]
export function buscarSecretosEnTexto(archivo, texto, max = 20) {
  const hallados = [], lineas = String(texto).split("\n");
  for (let i = 0; i < lineas.length && hallados.length < max; i++) {
    const tipo = tipoEnLinea(lineas[i]);
    if (tipo) hallados.push({ archivo, linea: i + 1, tipo });
  }
  return hallados;
}

// un archivo del disco leído en trozos (sin cargarlo entero): los de texto, sea cual sea su tamaño; los binarios (un byte 0 en
// los primeros 8 KB) también, como latin1 para ver las claves escritas en ASCII, hasta LIMITE_BINARIO.
// Una línea sin fin (archivo minificado enorme) se va mirando por ventanas sin guardar más que la última ventana.
export const LIMITE_BINARIO = 200_000_000;
const TROZO = 1 << 20;
export function buscarSecretosEnArchivo(abs, archivo, max = 20) {
  const hallados = [];
  let fd;
  // Bloco 4 (SEC-10): lo que no se puede revisar no sale como «limpio»: se devuelve como hallazgo
  // (tipo «ilegible»/«binario_grande», sin valores) y publicar/commitear queda bloqueado hasta revisarlo.
  try { fd = fs.openSync(abs, "r"); } catch { return [{ archivo, linea: 1, tipo: "ilegible" }]; }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return [{ archivo, linea: 1, tipo: "ilegible" }];
    const buf = Buffer.alloc(TROZO);
    let n = fs.readSync(fd, buf, 0, TROZO, null);
    const binario = buf.subarray(0, Math.min(n, 8000)).includes(0);
    if (binario && st.size > LIMITE_BINARIO) return [{ archivo, linea: 1, tipo: "binario_grande" }];
    const decodificador = new StringDecoder(binario ? "latin1" : "utf8");
    let resto = "", linea = 1, yaEnLinea = false;
    const mirar = texto => {
      if (yaEnLinea || hallados.length >= max) return;
      const tipo = tipoEnLinea(texto);
      if (tipo) { hallados.push({ archivo, linea, tipo }); yaEnLinea = true; }
    };
    const procesar = (texto, final) => {
      const partes = (resto + texto).split("\n");
      resto = final ? "" : partes.pop();
      for (const l of partes) { mirar(l); linea++; yaEnLinea = false; if (hallados.length >= max) return; }
      // línea todavía abierta y muy larga: se mira lo que hay y se guarda solo el solape para la ventana siguiente
      if (resto.length > 2 * VENTANA) { mirar(resto); resto = resto.slice(-SOLAPE); }
    };
    while (n > 0 && hallados.length < max) {
      procesar(decodificador.write(buf.subarray(0, n)), false);
      n = fs.readSync(fd, buf, 0, TROZO, null);
    }
    if (hallados.length < max) procesar(decodificador.end(), true);
  } catch { if (hallados.length < max) hallados.push({ archivo, linea: 1, tipo: "ilegible" }); }
  finally { fs.closeSync(fd); }
  return hallados;
}
