// Pruebas de scripts/secretos.mjs: patrones, varredura en ventanas
// solapadas, lista de archivos sensibles y lectura por trozos de 1 MB.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  esSensible, tipoSecreto, buscarSecretos, buscarSecretosEnTexto,
  buscarSecretosEnArchivo, LIMITE_BINARIO,
} from "../scripts/secretos.mjs";
import { dirTemporal } from "./ayuda.mjs";

const GROQ = "gsk_" + "A".repeat(30);
const OPENAI = "sk-" + "B".repeat(30);
const AWS = "AKIA" + "C".repeat(16);
const GITHUB = "ghp_" + "D".repeat(36);
const GOOGLE = "AIza" + "E".repeat(35);

test("tipoSecreto detecta cada patrón conocido", () => {
  assert.equal(tipoSecreto(`const k = "${GROQ}";`), "groq");
  assert.equal(tipoSecreto(`key = "${OPENAI}"`), "openai_anthropic");
  assert.equal(tipoSecreto(`aws = "${AWS}"`), "aws");
  assert.equal(tipoSecreto(`token = "${GITHUB}"`), "github");
  assert.equal(tipoSecreto(`clave = "${GOOGLE}"`), "google");
  assert.equal(tipoSecreto("-----BEGIN PRIVATE KEY-----"), "llave_privada");
  assert.equal(tipoSecreto("-----BEGIN RSA PRIVATE KEY-----"), "llave_privada");
  assert.equal(tipoSecreto(`k = "sk_live_${"F".repeat(24)}"`), "stripe");
  assert.equal(tipoSecreto(`k = "xoxb-123456789012-abcdef"`), "slack");
  assert.equal(tipoSecreto(`password: "secreta123"`), "contrasena");
  assert.equal(tipoSecreto(`api_key = 'minha-chave-secreta'`), "contrasena");
  assert.equal(tipoSecreto(`const token="abc123456"`), "contrasena");
});

test("tipoSecreto no dispara con valores cortos, ejemplos ni texto inocente", () => {
  assert.equal(tipoSecreto("gsk_curta"), null);
  assert.equal(tipoSecreto("sk-abc"), null);
  assert.equal(tipoSecreto("AKIA123"), null);
  assert.equal(tipoSecreto("// pon tu clave aquí, sin comillas ni valor"), null);
  assert.equal(tipoSecreto("const saludo = 'hola mundo';"), null);
  assert.equal(tipoSecreto("password: ''"), null);
  assert.equal(tipoSecreto("password: 'curta'"), null);
});

test("buscarSecretos: solo líneas añadidas, con número de línea y archivo", () => {
  const diff = [
    "diff --git a/a.js b/a.js",
    "+++ b/a.js",
    "@@ -1,3 +1,4 @@",
    " const a = 1;",
    `-const vieja = "${GROQ}";`,
    `+const nueva = "${GROQ}";`,
    " const b = 2;",
    `+// comentario sin secreto`,
  ].join("\n");
  const hallados = buscarSecretos(diff);
  assert.equal(hallados.length, 1);
  assert.equal(hallados[0].archivo, "a.js");
  assert.equal(hallados[0].linea, 2);
  assert.equal(hallados[0].tipo, "groq");
});

test("buscarSecretos: ignora el contexto y limita a 20 hallazgos", () => {
  const lineas = ["+++ b/x.js", "@@ -0,0 +1,25 @@"];
  for (let i = 0; i < 25; i++) lineas.push(`+const k${i} = "${GROQ}";`);
  assert.equal(buscarSecretos(lineas.join("\n")).length, 20);
  assert.equal(buscarSecretos("").length, 0);
  assert.equal(buscarSecretos(`-const k = "${GROQ}";\n const x = 1;\n`).length, 0);
});

test("buscarSecretosEnTexto: línea correcta, varios tipos, límite", () => {
  const texto = ["const a = 1;", `const k = "${GROQ}";`, "const b = 2;", `const aws = "${AWS}";`].join("\n");
  const h = buscarSecretosEnTexto("a.js", texto);
  assert.deepEqual(h.map((x) => [x.linea, x.tipo]), [[2, "groq"], [4, "aws"]]);
  assert.equal(buscarSecretosEnTexto("a.js", "nada aqui\ntampoco\n").length, 0);
  const muchos = Array.from({ length: 30 }, () => `k = "${GROQ}"`).join("\n");
  assert.equal(buscarSecretosEnTexto("a.js", muchos).length, 20);
  assert.equal(buscarSecretosEnTexto("a.js", muchos, 3).length, 3);
});

test("ventanas solapadas: secreto cortado en el borde de 20 000 caracteres", () => {
  // El secreto empieza justo antes del corte de la primera ventana
  // (20 000) y termina dentro de la siguiente: sin solape se perdería.
  for (const inicio of [19980, 19990, 19999, 20000, 15999, 16000]) {
    const linea = "x".repeat(inicio) + GROQ + "y".repeat(5000);
    const h = buscarSecretosEnTexto("larga.js", linea);
    assert.equal(h.length, 1, `secreto en ${inicio} no detectado`);
    assert.equal(h[0].tipo, "groq");
    assert.equal(h[0].linea, 1);
  }
});

test("ventanas solapadas: secreto al final de una línea muy larga", () => {
  const linea = "z".repeat(60000) + GROQ;
  const h = buscarSecretosEnTexto("larga.js", linea);
  assert.equal(h.length, 1);
  assert.equal(h[0].tipo, "groq");
});

test("esSensible: archivos y carpetas que nunca salen del PC", () => {
  for (const rel of [
    ".env", ".env.local", ".env.production", ".npmrc", ".pypirc", ".netrc",
    "credentials.json", "credentials.yaml", "secret.txt", "secrets.json",
    "token.json", "id_rsa", "id_ed25519", "id_ecdsa_sk",
    "clave.pem", "cert.key", "banco.p12", "tienda.jks",
    ".ssh/id_ed25519", "proyecto/.aws/credentials", ".gnupg/pubring.gpg",
    "a/b/.env", "docs/.git-credentials", "x/.htpasswd", "db.sqlite-wal",
    // `token.*` bloquea por prefijo: también un nombre inocente
    // como tokenizador.js nunca sale del PC (conservador, por diseño).
    "tokenizador.js",
  ]) assert.ok(esSensible(rel), rel);
});

test("esSensible: archivos normales no son sensibles", () => {
  for (const rel of [
    "index.html", "app.js", "datos.json", "README.md", "imagen.png",
    "notas.txt", "secretaria.md", "credenciales.md",
  ]) assert.ok(!esSensible(rel), rel);
});

test("buscarSecretosEnArchivo: texto, binario y archivo inexistente", (t) => {
  const dir = dirTemporal(t);
  const texto = path.join(dir, "a.js");
  fs.writeFileSync(texto, `const a = 1;\nconst k = "${GROQ}";\n`);
  assert.deepEqual(buscarSecretosEnArchivo(texto, "a.js").map((x) => [x.linea, x.tipo]), [[2, "groq"]]);
  const limpio = path.join(dir, "limpio.js");
  fs.writeFileSync(limpio, "const a = 1;\n");
  assert.equal(buscarSecretosEnArchivo(limpio, "limpio.js").length, 0);
  // Bloco 4 (SEC-10): lo que no se puede revisar no sale como limpio
  assert.deepEqual(buscarSecretosEnArchivo(path.join(dir, "no-existe.js"), "no-existe.js").map(x => x.tipo), ["ilegible"]);
  assert.deepEqual(buscarSecretosEnArchivo(dir, "carpeta").map(x => x.tipo), ["ilegible"]);
  // Binario: byte 0 en los primeros 8 KB, secreto en ASCII después.
  const bin = path.join(dir, "bin.dat");
  const buf = Buffer.concat([Buffer.from([0, 1, 2, 0]), Buffer.from(`clave ${GROQ} fin`)]);
  fs.writeFileSync(bin, buf);
  assert.equal(buscarSecretosEnArchivo(bin, "bin.dat").length, 1);
});

test("buscarSecretosEnArchivo: secreto cortado en la borda de 1 MB", (t) => {
  const dir = dirTemporal(t);
  const archivo = path.join(dir, "grande.js");
  // 1 MB = 1 048 576 bytes. El secreto empieza 10 bytes antes del corte.
  const trozo = 1 << 20;
  const inicio = trozo - 10;
  const contenido = Buffer.alloc(inicio + GROQ.length + 100, "a".charCodeAt(0));
  contenido.write(GROQ, inicio, "utf8");
  contenido.write("\n", inicio + GROQ.length, "utf8");
  fs.writeFileSync(archivo, contenido);
  assert.ok(fs.statSync(archivo).size > trozo);
  const h = buscarSecretosEnArchivo(archivo, "grande.js");
  assert.equal(h.length, 1, "secreto en la borda de 1 MB no detectado");
  assert.equal(h[0].tipo, "groq");
  assert.equal(h[0].linea, 1);
});

test("buscarSecretosEnArchivo: secreto después de una línea larguísima sin fin", (t) => {
  const dir = dirTemporal(t);
  const archivo = path.join(dir, "min.js");
  fs.writeFileSync(archivo, "x".repeat(100000) + GROQ + "\nsegunda linea\n");
  const h = buscarSecretosEnArchivo(archivo, "min.js");
  assert.equal(h.length, 1);
  assert.equal(h[0].tipo, "groq");
});

test("LIMITE_BINARIO es 200 MB (los binarios mayores no se leen)", () => {
  assert.equal(LIMITE_BINARIO, 200_000_000);
});
