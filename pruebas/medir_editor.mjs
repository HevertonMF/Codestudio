// Medida reproducible del Editor del programa: cuánto espera la lectura del archivo que la persona abre
// mientras la carga en masa de los textos del proyecto está en marcha.
// No es una prueba de la suite (no termina en .test.mjs): se corre a mano, antes y después de un cambio.
//   node pruebas/medir_editor.mjs [antes|despues] [proyectos=3] [archivos=200]
// MEDIR_LENTO_MS (por omisión 3) imita el NTFS por FUSE: cada operación del disco en el puente cuesta esos ms.
// MEDIR_COMMIT_ANTES (por omisión a77e499) es la versión de web/index.html que se mide como «antes».
// Nunca toca el HOME real ni la puerta 8790: crea un HOME temporal con puente.json propio y proyectos falsos
// en una carpeta temporal, levanta scripts/puente_pc.mjs (el del árbol de trabajo) en un proceso aparte en 127.0.0.1
// con una puerta libre (la cabecera Host se manda como 127.0.0.1:8790, la única que el puente acepta) y lo borra todo
// al terminar. El código de la pantalla es el real (pruebas/ayuda_editor_pc.mjs lo corre en node:vm): «despues» el
// web/index.html actual y «antes» el del commit MEDIR_COMMIT_ANTES. El navegador se imita con un agente HTTP de
// 6 conexiones por host (como el Chromium) y un flujo /pc/fs/vigilar abierto por proyecto, como la pantalla.
// Mide: el archivo activo pedido justo al abrir el espacio (con la carga en masa de los 3 proyectos ya pedida),
// clics en archivos aún sin cargar durante la carga, el tiempo total y el retraso máximo del event loop del puente.
// Para medir el puente antiguo también, cambie scripts/ por los de ese commit (git worktree) y corra allí.
import { execFileSync, fork } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { monitorEventLoopDelay, performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { cargarEditorPc, espacioPc } from "./ayuda_editor_pc.mjs";

// ---- proceso hijo: el puente ----
if (process.argv[2] === "--servidor") {
  imitarDiscoLento(Number(process.env.MEDIR_LENTO_MS) || 0);
  const { atenderPuente } = await import("../scripts/puente_pc.mjs");
  const retraso = monitorEventLoopDelay({ resolution: 5 });
  const servidor = http.createServer((req, res) => atenderPuente(req, res, {}));
  servidor.listen(0, "127.0.0.1", () => process.send({ puerta: servidor.address().port }));
  process.on("message", m => {
    if (m === "empezar") { retraso.reset(); retraso.enable(); }
    if (m === "retraso") { retraso.disable(); process.send({ retrasoMs: retraso.max / 1e6 }); }
  });
} else {
  await medir();
}

// Disco lento como el NTFS montado por FUSE (~/SSD): cada operación cuesta «ms» milisegundos. Las síncronas bloquean
// el hilo (como de verdad) y las asíncronas esperan en un pool de 4 hilos, como el de libuv.
function imitarDiscoLento(ms) {
  if (!ms) return;
  const bloquear = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
  for (const n of ["readFileSync", "statSync", "lstatSync", "readdirSync", "realpathSync", "existsSync"]) {
    const original = fs[n];
    fs[n] = function (...a) { bloquear(); return original.apply(this, a); };
    if (n === "realpathSync") fs[n].native = original.native;
  }
  let libres = 4; const espera = [];
  const turno = async tarea => {
    if (libres > 0) libres--; else await new Promise(ok => espera.push(ok));
    try { await new Promise(ok => setTimeout(ok, ms)); return await tarea(); } finally { const s = espera.shift(); if (s) s(); else libres++; }
  };
  for (const n of ["readFile", "stat", "lstat", "readdir", "realpath", "open", "access"]) {
    const original = fs.promises[n];
    fs.promises[n] = function (...a) { return turno(() => original.apply(this, a)); };
  }
}

async function medir() {
  const CUAL = process.argv[2] === "antes" ? "antes" : "despues";
  const N = Number(process.argv[3]) || 3, ARCHIVOS = Number(process.argv[4]) || 200;
  const commitAntes = process.env.MEDIR_COMMIT_ANTES || "a77e499";
  const html = CUAL === "antes"
    ? execFileSync("git", ["show", `${commitAntes}:web/index.html`], { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8", maxBuffer: 64e6 })
    : undefined;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-medir-editor-"));
  const casa = path.join(base, "casa");
  fs.mkdirSync(path.join(casa, ".config", "codestudio"), { recursive: true });
  const token = crypto.randomBytes(32).toString("base64url"), proyectos = {};
  for (let i = 0; i < N; i++) {
    const raiz = path.join(base, "proyectos", "p" + i);
    for (let j = 0; j < ARCHIVOS; j++) {
      const rel = `src/m${j % 10}/archivo${j}.js`;
      fs.mkdirSync(path.join(raiz, path.dirname(rel)), { recursive: true });
      // entre 8 y 160 KB: hay de todo en un proyecto real
      fs.writeFileSync(path.join(raiz, rel), `// archivo ${j}\n` + "const x = 1; // relleno de prueba\n".repeat(250 + (j * 97) % 4500));
    }
    fs.writeFileSync(path.join(raiz, "leeme.md"), "# Proyecto\n");
    proyectos["id" + i] = { nombre: "Proyecto " + i, ruta: raiz };
  }
  fs.writeFileSync(path.join(casa, ".config", "codestudio", "puente.json"),
    JSON.stringify({ tokens: [{ h: crypto.createHash("sha256").update(token).digest("hex"), creado: Date.now() }], proyectos }), { mode: 0o600 });

  const hijo = fork(fileURLToPath(import.meta.url), ["--servidor"],
    { env: { ...process.env, MEDIR_LENTO_MS: process.env.MEDIR_LENTO_MS ?? "3", HOME: casa, XDG_CONFIG_HOME: path.join(casa, ".config") }, stdio: ["ignore", "inherit", "inherit", "ipc"] });
  const puerta = await new Promise(ok => hijo.once("message", m => ok(m.puerta)));
  const agente = new http.Agent({ keepAlive: true, maxSockets: 6 });   // el límite de conexiones por host del Chromium

  // hace de solicitarPuenteIde: mismo cuerpo, mismos errores (message = código, rutaAusente)
  function pedir(ruta, datos) {
    return new Promise((ok, mal) => {
      const cuerpo = datos === undefined ? null : JSON.stringify(datos);
      const req = http.request({ host: "127.0.0.1", port: puerta, path: "/pc" + ruta, agent: agente, method: cuerpo ? "POST" : "GET",
        headers: { host: "127.0.0.1:8790", "x-codestudio-token": token, ...(cuerpo ? { "content-type": "application/json" } : {}) } }, res => {
        const trozos = []; res.on("data", t => trozos.push(t));
        res.on("end", () => {
          const r = JSON.parse(Buffer.concat(trozos).toString() || "{}");
          res.statusCode < 400 ? ok(r) : mal(Object.assign(new Error(r.error || "operacion"), { estado: res.statusCode, rutaAusente: res.statusCode === 404 && r.error === "ruta" }));
        });
      });
      req.on("error", mal); req.end(cuerpo);
    });
  }
  // flujo SSE abierto: ocupa una conexión del agente todo el tiempo, como en la pantalla
  async function vigilar(id) {
    const { bilhete } = await pedir("/bilhete", { canal: "/pc/fs/vigilar" });
    return new Promise(ok => {
      const req = http.request({ host: "127.0.0.1", port: puerta, agent: agente, headers: { host: "127.0.0.1:8790" },
        path: "/pc/fs/vigilar?" + new URLSearchParams({ proyecto: id, bilhete }) }, res => { res.resume(); ok(req); });
      req.end();
    });
  }
  // el navegador ocioso: el requestIdleCallback llega en seguida
  const editor = cargarEditorPc({ pedir, html, requestIdleCallback: fn => setTimeout(fn, 0) });
  const cronometro = async promesa => { const t0 = performance.now(); await promesa; return performance.now() - t0; };

  const ms = x => x.toFixed(0).padStart(6) + " ms";
  try {
    const ids = Object.keys(proyectos);
    await Promise.all(ids.map(vigilar));
    hijo.send("empezar");
    const t0 = performance.now();
    const arboles = await Promise.all(ids.map(id => pedir("/fs/arbol?" + new URLSearchParams({ proyecto: id }))));
    const tArbol = performance.now() - t0;
    // el activo es el último de la lista: «leeme.md», el primero en orden alfabético, la carga lo pediría primero igual
    const ACTIVO = arboles[0].archivos.at(-1).ruta;
    const espacios = ids.map((id, i) => espacioPc(editor, id, arboles[i], { activo: i === 0 ? ACTIVO : null }));
    // al abrir el espacio: la carga en masa de cada proyecto (actualizarArbolPcIde) y el archivo activo (mostrarArchivoIde)
    const t1 = performance.now();
    const carga = Promise.all(espacios.map(est => editor.cargarTextosPcIde(est, true, { fondo: true })));
    const activo = await cronometro(editor.leerArchivoPcIde(espacios[0], espacios[0].archivos.find(a => a.ruta === ACTIVO)));
    // clics de la persona en archivos que todavía no se cargaron, mientras la carga sigue
    const clics = [];
    for (const [pausa, i] of [[60, 0], [150, 1], [300, 2], [500, 0]]) {
      await new Promise(ok => setTimeout(ok, pausa));
      const est = espacios[i % N], a = est.archivos.findLast(x => x.pendientePc && !x.binario);
      if (a) clics.push(await cronometro(editor.leerArchivoPcIde(est, a)));
    }
    await carga;
    const tCarga = performance.now() - t1;
    const cargados = espacios.reduce((n, est) => n + est.archivos.filter(a => !a.pendientePc).length, 0);
    hijo.send("retraso");
    const { retrasoMs } = await new Promise(ok => hijo.once("message", ok));
    console.log(`pantalla ${CUAL === "antes" ? "antes (" + commitAntes + ")" : "después (web/index.html actual)"}, ${N} proyectos × ${ARCHIVOS} archivos, disco ${process.env.MEDIR_LENTO_MS ?? 3} ms/operación`);
    console.log(`árbol de los proyectos       ${ms(tArbol)}`);
    console.log(`archivo activo al abrir      ${ms(activo)}`);
    console.log(`clics durante la carga       ${clics.map(ms).join(" ")}  (máx ${ms(Math.max(...clics)).trim()})`);
    console.log(`carga en masa completa       ${ms(tCarga)}  (${cargados} archivos)`);
    console.log(`retraso máx. event loop      ${ms(retrasoMs)}`);
  } finally {
    agente.destroy();
    await new Promise(ok => { hijo.once("exit", ok); hijo.kill(); });
    fs.rmSync(base, { recursive: true, force: true });
  }
  process.exit(0);
}
