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
  const omitidas = numero(salida, /ℹ skipped (\d+)/) ?? numero(salida, /^# skipped (\d+)/m) ?? numero(salida, /^# skip (\d+)/m) ?? 0;
  const ok = r.codigo === 0 && (fallan === 0 || fallan === null);
  if (!ok) fallo = true;
  resumen.push({ parte: "Node (node --test)", total: total ?? "?", pasan: pasan ?? "?", fallan: fallan ?? "?", omitidas, duracion: `${duracion} s`, ok });
  if (!ok) process.stdout.write(salida);
}

if (hacerPython) {
  // Todos los *.test.py de pruebas/, cada uno en su propio proceso
  // (aislamiento: p. ej. local.test.py levanta un Ollama falso en
  // 127.0.0.1:11434). unittest imprime «Ran N tests» y «OK» por archivo.
  const archivos = fs.readdirSync(path.join(raiz, "pruebas")).filter((f) => f.endsWith(".test.py")).sort()
    .map((f) => path.join("pruebas", f));
  const inicio = Date.now();
  let total = 0, omitidas = 0, fallan = 0, okReal = archivos.length > 0, salida = "";
  for (const archivo of archivos) {
    const r = await correr("python3", [archivo]);
    const s = r.stdout + r.stderr;
    salida += `\n--- ${archivo} ---\n${s}`;
    total += numero(s, /Ran (\d+) tests?/) ?? 0;
    omitidas += numero(s, /skipped=(\d+)/) ?? 0;
    fallan += (numero(s, /failures=(\d+)/) ?? 0) + (numero(s, /errors=(\d+)/) ?? 0);
    // «OK» solo, o «OK (expected failures=N)» cuando hay fallos esperados.
    if (r.codigo !== 0 || !/^OK( \([^)]*\))?$/m.test(s)) { okReal = false; salida += `\n>>> FALLA ${archivo} (código ${r.codigo})\n`; }
  }
  const duracion = ((Date.now() - inicio) / 1000).toFixed(1);
  if (!okReal) fallo = true;
  const pasan = Math.max(0, total - omitidas - fallan);
  resumen.push({ parte: "Python (unittest)", total, pasan, fallan, omitidas, duracion: `${duracion} s`, ok: okReal });
  if (!okReal) process.stdout.write(salida);
}

console.log("\nCodestudio — resumen de pruebas");
console.log("-".repeat(60));
for (const r of resumen) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.parte.padEnd(28)} ${r.pasan}/${r.total} pasan, ${r.omitidas ?? 0} omitidas  ${r.duracion}`);
console.log("-".repeat(60));
console.log(fallo ? "Resultado: HAY FALLOS (ver arriba)" : "Resultado: TODO PASA");
process.exit(fallo ? 1 : 0);
