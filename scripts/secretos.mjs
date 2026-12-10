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

// en el texto entero de un archivo: [{ archivo, linea, tipo }]
export function buscarSecretosEnTexto(archivo, texto, max = 20) {
  const hallados = [], lineas = String(texto).split("\n");
  for (let i = 0; i < lineas.length && hallados.length < max; i++) {
    const tipo = tipoSecreto(lineas[i].slice(0, 20_000));   // líneas enormes (JS minificado): se mira el principio
    if (tipo) hallados.push({ archivo, linea: i + 1, tipo });
  }
  return hallados;
}
