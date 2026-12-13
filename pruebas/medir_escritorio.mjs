// Medida reproducible del Inicio del programa: GET /pc/escritorio de scripts/puente_pc.mjs.
// No es una prueba de la suite (no termina en .test.mjs): se corre a mano, antes y después de un cambio.
//   node pruebas/medir_escritorio.mjs [proyectos=30] [archivosSinCommit=600]
// Nunca toca el HOME real: crea un HOME temporal con puente.json propio y proyectos falsos
// (repositorios git con archivos sin commit, algunos con carpeta borrada) en una carpeta temporal,
// y lo borra todo al terminar. Sin red, sin zenity.
// Mide: la primera llamada, dos llamadas a la vez (lo que hacía la pantalla), una llamada repetida,
// el retraso máximo del event loop mientras se calcula y cuánto tarda un /pc/fs/leer pequeño en medio.
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";

const N = Number(process.argv[2]) || 30, ARCHIVOS = Number(process.argv[3]) || 600;
const base = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-medir-"));
const casa = path.join(base, "casa");
fs.mkdirSync(path.join(casa, ".config", "codestudio"), { recursive: true });
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
const entornoGit = { ...process.env, GIT_CONFIG_NOSYSTEM: "1", GIT_TERMINAL_PROMPT: "0" };
const git = (cwd, args) => execFileSync("git", ["-c", "user.email=prueba@local", "-c", "user.name=Prueba", ...args], { cwd, env: entornoGit, stdio: "ignore" });

const token = crypto.randomBytes(32).toString("base64url"), proyectos = {};
for (let i = 0; i < N; i++) {
  const raiz = path.join(base, "proyectos", "p" + i);
  fs.mkdirSync(path.join(raiz, "src"), { recursive: true });
  fs.mkdirSync(path.join(raiz, "notas"));
  fs.writeFileSync(path.join(raiz, "notas", "2026-12-01.md"), "# Nota\n- [ ] hacer algo\n");
  fs.writeFileSync(path.join(raiz, "leeme.md"), "hola\n");
  git(raiz, ["init", "-q", "-b", "main"]); git(raiz, ["add", "."]); git(raiz, ["commit", "-q", "-m", "inicial"]);
  for (let j = 0; j < ARCHIVOS; j++) fs.writeFileSync(path.join(raiz, "src", `a${j}.txt`), String(j));   // sin commit
  proyectos["id" + i] = { nombre: "Proyecto " + i, ruta: i % 10 === 9 ? raiz + "-borrado" : raiz };
}
fs.writeFileSync(path.join(casa, ".config", "codestudio", "puente.json"),
  JSON.stringify({ tokens: [{ h: crypto.createHash("sha256").update(token).digest("hex"), creado: Date.now() }], proyectos }), { mode: 0o600 });

const puente = await import("../scripts/puente_pc.mjs");
function llamar(ruta, { metodo = "GET", cuerpo, modulo = puente } = {}) {
  const req = { method: metodo, url: ruta, headers: { host: "127.0.0.1:8790", "x-codestudio-token": token }, on() {},
    async *[Symbol.asyncIterator]() { if (cuerpo !== undefined) yield Buffer.from(JSON.stringify(cuerpo)); } };
  let texto = "", estado = 0;
  const res = { writeHead(c) { estado = c; }, write(d) { texto += d; }, end(d) { if (d) texto += d; } };
  const inicio = performance.now();
  return modulo.atenderPuente(req, res, {}).then(() => ({ estado, ms: performance.now() - inicio, cuerpo: texto ? JSON.parse(texto) : null }));
}
const ms = x => x.toFixed(0).padStart(6) + " ms";
const retraso = monitorEventLoopDelay({ resolution: 5 });

try {
  // 1) cálculo completo en frío: el precálculo del ayudante al arrancar (si existe) o la primera llamada,
  //    con un /pc/fs/leer pequeño en medio y el retraso del event loop medido mientras tanto
  retraso.enable();
  const t0 = performance.now();
  const calculo = puente.precalentarEscritorio ? puente.precalentarEscritorio() : llamar("/pc/escritorio");
  // un /pc/fs/leer pequeño cada 50 ms mientras dura el cálculo (lo que hace el Editor al abrirse)
  let sigue = true; const lecturas = [];
  const lector = (async () => { while (sigue) { lecturas.push(await llamar("/pc/fs/leer", { metodo: "POST", cuerpo: { proyecto: "id0", ruta: "leeme.md" } })); await new Promise(ok => setTimeout(ok, 50)); } })();
  await calculo;
  const total = performance.now() - t0;
  sigue = false; await lector;
  const l = { estado: lecturas[0]?.estado, ms: Math.max(...lecturas.map(x => x.ms)) };
  retraso.disable();
  console.log(`cálculo completo en frío   ${ms(total)}  (${puente.precalentarEscritorio ? "precálculo al arrancar" : "primera llamada"})`);
  console.log(`/pc/fs/leer en medio (máx) ${ms(l.ms)}  (${lecturas.length} lecturas, estado ${l.estado})`);
  console.log(`retraso máx. event loop    ${ms(retraso.max / 1e6)}`);
  // 2) lo que ve la pantalla al abrir el programa
  const a = await llamar("/pc/escritorio");
  console.log(`abrir el Inicio            ${ms(a.ms)}  (estado ${a.estado}, ${a.cuerpo.proyectos.length} proyectos, ${a.cuerpo.proyectos.filter(p => p.existe).length} existen)`);
  const t1 = performance.now(), dos = await Promise.all([llamar("/pc/escritorio"), llamar("/pc/escritorio")]);
  console.log(`dos llamadas a la vez      ${ms(performance.now() - t1)}  (estados ${dos.map(x => x.estado).join(", ")})`);
  // 3) servicio reiniciado: una instancia nueva del módulo, sin precálculo, con lo guardado en disco (si existe)
  await new Promise(ok => setTimeout(ok, 1300));
  const reiniciado = await import("../scripts/puente_pc.mjs?reiniciado");
  const c = await llamar("/pc/escritorio", { modulo: reiniciado });
  console.log(`abrir tras reiniciar       ${ms(c.ms)}  (${c.cuerpo.proyectos.filter(p => p.existe).length} proyectos con datos)`);
  if (reiniciado.precalentarEscritorio) await reiniciado.precalentarEscritorio();   // que acabe antes de borrar las carpetas
} finally {
  await new Promise(ok => setTimeout(ok, 300));
  fs.rmSync(base, { recursive: true, force: true });
}
process.exit(0);
