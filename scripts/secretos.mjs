import fs from "node:fs";
import { StringDecoder } from "node:string_decoder";

// Lo que suele ser una clave o contraseña puesta en el código. Lo usan la revisión antes del commit (puente_claude.mjs)
// y «Publicar site» (publicar_web.mjs), con las mismas reglas.
const PATRONES = [
  ["groq", /gsk_[A-Za-z0-9]{20,}/], ["openai_anthropic", /sk-(?:ant-|proj-)?[A-Za-z0-9_-]{20,}/], ["aws", /AKIA[0-9A-Z]{16}/],
  ["github", /ghp_[A-Za-z0-9]{30,}/], ["google", /AIza[0-9A-Za-z_-]{30,}/], ["llave_privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["stripe", /\b[sr]k_live_[A-Za-z0-9]{20,}/], ["slack", /\bxox[abpr]-[A-Za-z0-9-]{10,}/],
  ["contrasena", /\b(?:password|passwd|contrase(?:ñ|n)a|senha|secret|api[_-]?key|token)\b\s*[:=]\s*["'][^"'\s]{6,}["']/i],
];
// Archivos que nunca salen del PC: ni al publicar (publicar_web.mjs) ni en el servidor de demostración (demo_local.mjs).
// Se mira cada parte de la ruta: una carpeta .ssh/.aws/.gnupg o un nombre de esta lista basta.
const SENSIBLE_DIR = new Set([".aws", ".ssh", ".gnupg"]);
const SENSIBLE = new RegExp("^(" + [
  "\\.env(\\..*)?", "\\.npmrc", "\\.pypirc", "\\.netrc", "_netrc", "\\.htpasswd", "\\.git-credentials",
  "credentials.*", "secrets?(\\..*|[-_].*)?", "token.*", "id_(rsa|dsa|ecdsa|ed25519)(_sk)?.*",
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
  try { fd = fs.openSync(abs, "r"); } catch { return hallados; }
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile()) return hallados;
    const buf = Buffer.alloc(TROZO);
    let n = fs.readSync(fd, buf, 0, TROZO, null);
    const binario = buf.subarray(0, Math.min(n, 8000)).includes(0);
    if (binario && st.size > LIMITE_BINARIO) return hallados;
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
  } catch { /* archivo que desaparece o no se puede leer: lo que se encontró hasta ahí */ }
  finally { fs.closeSync(fd); }
  return hallados;
}
