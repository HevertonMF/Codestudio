// Corre toda la suite de Codestudio (Node + Python) e imprime un resumen.
//   node pruebas/correr.mjs            -> todo
//   node pruebas/correr.mjs --node     -> solo los tests de Node
//   node pruebas/correr.mjs --python   -> solo los tests de Python
// Sale con código 0 si todo pasa, 1 si algo falla o falta.
// Sin red, sin tocar el HOME real: cada archivo de test ya se encarga
// de aislarse (HOME temporal, 127.0.0.1, bases temporales).
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const soloNode = process.argv.includes("--node");
const soloPython = process.argv.includes("--python");
const hacerNode = !soloPython;
const hacerPython = !soloNode;

const correr = (exe, args, { timeout = 600_000 } = {}) => new Promise((ok) => {
  execFile(exe, args, { cwd: raiz, timeout, maxBuffer: 64_000_000 }, (e, stdout, stderr) => {
    ok({ codigo: e ? (typeof e.code === "number" ? e.code : 1) : 0, stdout: String(stdout || ""), stderr: String(stderr || "") });
  });
});
const numero = (texto, patron) => { const m = texto.match(patron); return m ? Number(m[1]) : null; };

const resumen = [];
let fallo = false;

if (hacerNode) {
  const archivos = fs.readdirSync(path.join(raiz, "pruebas")).filter((f) => f.endsWith(".test.mjs")).sort()
    .map((f) => path.join("pruebas", f));
  const inicio = Date.now();
  // --test-reporter=spec explícito: sin él, Node 22 con la salida por
  // pipe usa el reporter TAP («# tests N») y el resumen salía «?/?»
  // aunque todo pasara; Node 24 usa spec por defecto en ese caso.
  const r = await correr(process.execPath, ["--test", "--test-reporter=spec", ...archivos]);
  const duracion = ((Date.now() - inicio) / 1000).toFixed(1);
  const salida = r.stdout + r.stderr;
  // Formato spec («ℹ tests N») o TAP («# tests N»), por si el flag
  // no existiera en un Node más viejo y cayera al formato por defecto.
  const total = numero(salida, /ℹ tests (\d+)/) ?? numero(salida, /^# tests (\d+)/m);
  const pasan = numero(salida, /ℹ pass (\d+)/) ?? numero(salida, /^# pass (\d+)/m);
  const fallan = numero(salida, /ℹ fail (\d+)/) ?? numero(salida, /^# fail (\d+)/m);
  const ok = r.codigo === 0 && (fallan === 0 || fallan === null);
  if (!ok) fallo = true;
  resumen.push({ parte: "Node (node --test)", total: total ?? "?", pasan: pasan ?? "?", fallan: fallan ?? "?", duracion: `${duracion} s`, ok });
  if (!ok) process.stdout.write(salida);
}

if (hacerPython) {
  const archivo = path.join(raiz, "pruebas", "sqlite_puente.test.py");
  const inicio = Date.now();
  const r = await correr("python3", [archivo]);
  const duracion = ((Date.now() - inicio) / 1000).toFixed(1);
  const salida = r.stdout + r.stderr;
  const total = numero(salida, /Ran (\d+) tests?/);
  // unittest imprime «OK» en su propia línea cuando todo pasa.
  const okReal = r.codigo === 0 && /^OK$/m.test(salida);
  if (!okReal) fallo = true;
  resumen.push({ parte: "Python (sqlite_puente)", total: total ?? "?", pasan: okReal ? total : 0, fallan: okReal ? 0 : "?", duracion: `${duracion} s`, ok: okReal });
  if (!okReal) process.stdout.write(salida);
}

console.log("\nCodestudio — resumen de pruebas");
console.log("-".repeat(60));
for (const r of resumen) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.parte.padEnd(28)} ${r.pasan}/${r.total} pasan  ${r.duracion}`);
console.log("-".repeat(60));
console.log(fallo ? "Resultado: HAY FALLOS (ver arriba)" : "Resultado: TODO PASA");
process.exit(fallo ? 1 : 0);
