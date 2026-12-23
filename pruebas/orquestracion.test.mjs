// Pruebas del «Painel de Orquestração» (scripts/orquestracion.mjs, por atenderPuente): GET/POST /pc/orquestacion.
// HOME falso (la puente lee ~/.config/codestudio al importar, por eso el import es dinámico), TAREFAS.md falso,
// Orca falso (un script en ~/.config/orca/linux-orca-cli-shim/orca del HOME falso) y Ollama falso en 127.0.0.1.
import { before, after, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sha256 = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
let puente, orq, casa, token, ollama, tareasMd, orcaJson, orcaExe, binFalso;
const antes = {};

const TAREFAS = `# Quadro de tarefas

## Em andamento
- [ ] Ritmo do **vídeo** automático — Claude worker — scripts/demo_local.mjs
- [x] Correções do vídeo — GPT — feito com \`ffmpeg\`
- [x] Seletor do arquivo final — Claude — ok

## A fazer
- [ ] Testar o app no [emulador](https://exemplo.invalid) Android — Gemini — precisa do SDK
- [ ] Gerar rascunhos de perguntas — Local — volume
- [ ] Tarefa sem dono nenhum
- [ ] Revisar os textos — Muse — docs
- [ ] Painel de Orquestração — ponte com dados reais — GPT — scripts/orquestracion.mjs
- [ ] Uma tarefa com observação — observação comprida que não é um nome de agente mas cita o claude no meio

## Pedidos de ajuda
- [ ] @GPT: revisar scripts/orquestracion.mjs — de Claude

## Feito
${Array.from({ length: 20 }, (_, i) => `- [x] Feita ${i + 1} — Codex — resultado ${i + 1}`).join("\n")}
`;

const agenteOrca = (id, agent, state, title, updatedAt, extra = {}) => ({ orcaSessionId: id, kind: "chat", agent, state, workspace: "ws-" + id, title, lastAssistantMessage: null, updatedAt, ...extra });
const escribirOrca = (agents) => fs.writeFileSync(orcaJson, JSON.stringify({ id: "x", ok: true, result: { agents } }));

function peticion({ metodo = "GET", rota = "/pc/orquestacion", tk = token, corpo }) {
  return {
    method: metodo, url: rota, headers: { host: "127.0.0.1:8790", ...(tk ? { "x-codestudio-token": tk } : {}) }, on: () => {},
    async *[Symbol.asyncIterator]() { if (corpo !== undefined) yield Buffer.from(typeof corpo === "string" ? corpo : JSON.stringify(corpo)); },
  };
}
async function llamar(opciones = {}) {
  orq.olvidarCache();
  const res = { status: null, corpo: "", writeHead(c) { this.status = c; }, write(d) { this.corpo += d; }, end(d) { if (d) this.corpo += d; } };
  await puente.atenderPuente(peticion(opciones), res, {});
  return { status: res.status, cuerpo: JSON.parse(res.corpo) };
}
const accion = (corpo) => llamar({ metodo: "POST", corpo });
const agente = (v, id) => v.agentes.find((a) => a.id === id);

before(async () => {
  for (const k of ["GROQ_API_KEY", "HOME", "XDG_CONFIG_HOME", "PATH", "CODESTUDIO_ORQ_TAREAS", "CODESTUDIO_ORQ_OLLAMA_PUERTO"]) antes[k] = process.env[k];
  casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orquestacion-casa-"));
  delete process.env.GROQ_API_KEY;
  process.env.HOME = casa;
  process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
  // solo «codex» instalado (claude, gemini: no); PATH controlado con enlaces
  // a sh/cat/git, nunca /usr/bin ni /bin enteros (podrían traer una CLI real)
  binFalso = path.join(casa, "bin"); fs.mkdirSync(binFalso);
  fs.writeFileSync(path.join(binFalso, "codex"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
  const binSistema = path.join(casa, "bin-sistema"); fs.mkdirSync(binSistema);
  for (const herramienta of ["sh", "bash", "cat", "git", "env"]) {
    for (const carpeta of (antes.PATH || "").split(path.delimiter).filter(Boolean)) {
      const ruta = path.join(carpeta, herramienta);
      try { fs.accessSync(ruta, fs.constants.X_OK); fs.symlinkSync(ruta, path.join(binSistema, herramienta)); break; } catch {}
    }
  }
  process.env.PATH = [binFalso, binSistema, path.dirname(process.execPath)].join(path.delimiter);
  tareasMd = path.join(casa, "TAREFAS.md"); fs.writeFileSync(tareasMd, TAREFAS);
  process.env.CODESTUDIO_ORQ_TAREAS = tareasMd;
  orcaJson = path.join(casa, "orca.json");
  orcaExe = path.join(casa, ".config", "orca", "linux-orca-cli-shim", "orca");
  fs.mkdirSync(path.dirname(orcaExe), { recursive: true });
  fs.writeFileSync(orcaExe, `#!/bin/sh\n[ "$1 $2 $3" = "agent list --json" ] || exit 2\ncat '${orcaJson}'\n`, { mode: 0o755 });
  // Ollama falso con dos modelos
  ollama = http.createServer((req, res) => {
    if (req.url === "/api/tags") { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ models: [{ name: "qwen2.5-coder:7b" }, { name: "llama3" }] })); }
    else { res.writeHead(404); res.end(); }
  });
  await new Promise((ok) => ollama.listen(0, "127.0.0.1", ok));
  process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO = String(ollama.address().port);
  token = crypto.randomBytes(32).toString("base64url");
  const config = path.join(casa, ".config", "codestudio", "puente.json");
  fs.mkdirSync(path.dirname(config), { recursive: true });
  fs.writeFileSync(config, JSON.stringify({ tokens: [{ h: sha256(token), creado: Date.now() }], proyectos: {} }), { mode: 0o600 });
  puente = await import("../scripts/puente_pc.mjs");
  orq = await import("../scripts/orquestracion.mjs");
});

beforeEach(() => {
  fs.rmSync(orq.rutaOrquestacion(), { force: true });
  fs.writeFileSync(tareasMd, TAREFAS);
  fs.writeFileSync(orcaExe, `#!/bin/sh\n[ "$1 $2 $3" = "agent list --json" ] || exit 2\ncat '${orcaJson}'\n`, { mode: 0o755 });
  escribirOrca([
    agenteOrca("a1", "claude", "working", "Ritmo do vídeo automático (teste real…", 300),
    agenteOrca("a2", "codex", "done", "Levas 5 e 6 do layout", 200, { lastAssistantMessage: "Unifiquei o **rodapé**" }),
    agenteOrca("a3", "opencode", "working", "Outro agente", 100),
    ...Array.from({ length: 12 }, (_, i) => agenteOrca("d" + i, "gemini", "done", "Antiga " + i, i)),
  ]);
});

after(async () => {
  await new Promise((ok) => ollama.close(ok));
  for (const [k, v] of Object.entries(antes)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  fs.rmSync(casa, { recursive: true, force: true });
});

test("pide token (GET y POST)", async () => {
  assert.equal((await llamar({ tk: null })).status, 401);
  assert.equal((await llamar({ tk: "x".repeat(40) })).status, 401);
  assert.equal((await llamar({ metodo: "POST", tk: null, corpo: { accion: "reponer" } })).status, 401);
  assert.equal(fs.existsSync(orq.rutaOrquestacion()), false, "sin token no se escribe nada");
});

test("GET: forma del contrato", async () => {
  const r = await llamar();
  assert.equal(r.status, 200);
  const v = r.cuerpo;
  assert.deepEqual(Object.keys(v).sort(), ["actualizado", "agentes", "posiciones", "registro", "tareas"]);
  assert.deepEqual(v.agentes.map((a) => a.id), ["code", "claude", "codex", "gemini", "ollama", "muse", "groq"]);
  const groq = v.agentes.find(a => a.id === "groq");
  assert.deepEqual([groq.estado, groq.detalle], ["inactivo", "sem chave"]);
  for (const a of v.agentes) {
    assert.ok(["espera", "trabajando", "inactivo"].includes(a.estado), a.id);
    assert.equal(typeof a.nombre, "string"); assert.equal(typeof a.detalle, "string");
  }
  for (const t of v.tareas) {
    assert.equal(typeof t.id, "string"); assert.ok(t.titulo.length > 0 && t.titulo.length <= 140);
    assert.ok(["code", "claude", "codex", "gemini", "ollama", "muse", "groq"].includes(t.agente), t.titulo);
    assert.ok(["fila", "delegando", "ejecutando", "resuelto"].includes(t.fase));
    assert.ok(["tareas_md", "orca", "manual"].includes(t.origen));
  }
  assert.equal(new Set(v.tareas.map((t) => t.id)).size, v.tareas.length, "ids únicos");
  assert.deepEqual(v.posiciones, {}); assert.deepEqual(v.registro, []);
  assert.ok(Math.abs(v.actualizado - Date.now()) < 5000);
});

test("TAREFAS.md: fila, resueltas (15 más recientes), títulos y dueños", async () => {
  const md = (await llamar()).cuerpo.tareas.filter((t) => t.origen === "tareas_md");
  const titulo = (s) => md.find((t) => t.titulo.startsWith(s));
  const ritmo = titulo("Ritmo do");
  assert.equal(ritmo.titulo, "Ritmo do vídeo automático", "sin markdown, hasta el « — »");
  assert.equal(ritmo.agente, "claude"); assert.equal(ritmo.fase, "fila"); assert.equal(ritmo.detalle, "scripts/demo_local.mjs");
  assert.equal(titulo("Testar o app").titulo, "Testar o app no emulador Android");
  assert.equal(titulo("Testar o app").agente, "gemini");
  assert.equal(titulo("Gerar rascunhos").agente, "ollama");
  assert.equal(titulo("Tarefa sem dono").agente, "code");
  assert.equal(titulo("Revisar os textos").agente, "code", "Muse → code");
  assert.equal(titulo("Uma tarefa com").agente, "code", "una observación larga no es un dueño");
  assert.equal(titulo("revisar scripts/orquestracion.mjs").agente, "codex", "pedido de ayuda: el de la @");
  assert.equal(md.filter((t) => t.fase === "fila").length, 8);
  const painel = titulo("Painel de");
  assert.deepEqual({ titulo: painel.titulo, agente: painel.agente, detalle: painel.detalle },
    { titulo: "Painel de Orquestração", agente: "codex", detalle: "ponte com dados reais — scripts/orquestracion.mjs" }, "dono depois de um subtítulo");
  const hechas = md.filter((t) => t.fase === "resuelto");
  assert.equal(hechas.length, 15);
  // las de arriba de cada sección primero
  assert.deepEqual(hechas.slice(0, 4).map((t) => t.titulo), ["Correções do vídeo", "Feita 1", "Seletor do arquivo final", "Feita 2"]);
  assert.ok(!hechas.some((t) => t.titulo === "Feita 20"), "las viejas del fondo no entran");
  assert.equal(titulo("Correções").agente, "codex"); assert.equal(titulo("Correções").detalle, "feito com ffmpeg");
  // títulos largos se cortan a 140
  fs.writeFileSync(tareasMd, `- [ ] ${"x".repeat(300)} — Claude\n`);
  const largo = (await llamar()).cuerpo.tareas.find((t) => t.origen === "tareas_md");
  assert.equal(largo.titulo.length, 140); assert.ok(largo.titulo.endsWith("…"));
  // sin TAREFAS.md: se ignora
  fs.rmSync(tareasMd);
  const r = await llamar();
  assert.equal(r.status, 200); assert.equal(r.cuerpo.tareas.filter((t) => t.origen === "tareas_md").length, 0);
});

test("Orca: working → ejecutando y agente trabajando; done → resuelto (hasta 10)", async () => {
  const v = (await llamar()).cuerpo;
  const orca = v.tareas.filter((t) => t.origen === "orca");
  const a1 = orca.find((t) => t.id === "orca-a1");
  assert.deepEqual({ fase: a1.fase, agente: a1.agente, titulo: a1.titulo }, { fase: "ejecutando", agente: "claude", titulo: "Ritmo do vídeo automático (teste real…" });
  assert.equal(orca.find((t) => t.id === "orca-a3").agente, "code", "agentes desconocidos → code");
  const hechas = orca.filter((t) => t.fase === "resuelto");
  assert.equal(hechas.length, 10);
  assert.equal(hechas[0].id, "orca-a2", "los más recientes primero");
  assert.equal(hechas[0].detalle, "ws-a2 · Unifiquei o rodapé");
  assert.ok(!hechas.some((t) => t.id === "orca-d0" || t.id === "orca-d1"));
  assert.equal(agente(v, "claude").estado, "trabajando", "trabaja aunque la CLI no esté en el PATH");
  assert.match(agente(v, "claude").detalle, /^Ritmo do vídeo/);
  assert.equal(agente(v, "codex").estado, "espera");
  assert.equal(agente(v, "code").estado, "trabajando", "el Code trabaja si otro trabaja");
  assert.match(agente(v, "code").detalle, /Claude/);
});

test("Orca ausente, roto o con JSON inválido: se ignora", async () => {
  fs.writeFileSync(orcaExe, "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  let v = (await llamar()).cuerpo;
  assert.equal(v.tareas.filter((t) => t.origen === "orca").length, 0);
  assert.equal(agente(v, "claude").estado, "inactivo", "sin Orca ni CLI");
  assert.equal(agente(v, "code").estado, "espera");
  fs.writeFileSync(orcaExe, "#!/bin/sh\necho 'no es json'\n", { mode: 0o755 });
  assert.equal((await llamar()).cuerpo.tareas.filter((t) => t.origen === "orca").length, 0);
  fs.rmSync(orcaExe);
  const r = await llamar();
  assert.equal(r.status, 200); assert.equal(r.cuerpo.tareas.filter((t) => t.origen === "orca").length, 0);
});

test("Ollama: espera con nº de modelos; inactivo si no responde", async () => {
  let v = (await llamar()).cuerpo;
  assert.equal(agente(v, "ollama").estado, "espera");
  assert.match(agente(v, "ollama").detalle, /^2 modelos locais/);
  const puertoAntes = process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO;
  const libre = http.createServer(); await new Promise((ok) => libre.listen(0, "127.0.0.1", ok));
  const puerto = libre.address().port; await new Promise((ok) => libre.close(ok));
  process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO = String(puerto);
  try { v = (await llamar()).cuerpo; } finally { process.env.CODESTUDIO_ORQ_OLLAMA_PUERTO = puertoAntes; }
  assert.equal(agente(v, "ollama").estado, "inactivo");
});

test("POST crear / mover / borrar manuales, con registro", async () => {
  let r = await accion({ accion: "crear", titulo: "  Revisar **o** painel  ", agente: "gemini" });
  assert.equal(r.status, 200);
  const t = r.cuerpo.tareas.find((x) => x.origen === "manual");
  assert.deepEqual({ titulo: t.titulo, agente: t.agente, fase: t.fase }, { titulo: "Revisar o painel", agente: "gemini", fase: "fila" });
  assert.match(t.id, /^man-[0-9a-f]{12}$/);
  assert.equal(r.cuerpo.registro.length, 1); assert.match(r.cuerpo.registro[0].texto, /Gemini.*Revisar o painel/);
  r = await accion({ accion: "mover", id: t.id, fase: "ejecutando" });
  assert.equal(r.cuerpo.tareas.find((x) => x.id === t.id).fase, "ejecutando");
  assert.equal(agente(r.cuerpo, "gemini").estado, "inactivo", "CLI no instalada: el movimiento manual no la despierta");
  r = await accion({ accion: "crear", titulo: "Para o Codex", agente: "codex" });
  const t2 = r.cuerpo.tareas.find((x) => x.titulo === "Para o Codex");
  r = await accion({ accion: "mover", id: t2.id, fase: "delegando" });
  assert.equal(agente(r.cuerpo, "codex").estado, "trabajando");
  r = await accion({ accion: "borrar", id: t.id });
  assert.equal(r.status, 200); assert.ok(!r.cuerpo.tareas.some((x) => x.id === t.id));
  assert.equal(r.cuerpo.registro.length, 5);
  assert.ok(r.cuerpo.registro.every((e) => Number.isFinite(e.t) && typeof e.texto === "string"));
  // archivo 0600
  assert.equal(fs.statSync(orq.rutaOrquestacion()).mode & 0o777, 0o600);
  assert.equal(fs.readdirSync(path.dirname(orq.rutaOrquestacion())).filter((n) => n.includes(".tmp-")).length, 0, "sin restos de la escritura atómica");
});

test("POST mover una tarea de TAREFAS.md u Orca: la fuente no cambia; borrar no se permite", async () => {
  const v = (await llamar()).cuerpo;
  const md = v.tareas.find((t) => t.titulo === "Tarefa sem dono nenhum");
  let r = await accion({ accion: "mover", id: md.id, fase: "delegando" });
  assert.equal(r.status, 200);
  assert.equal(r.cuerpo.tareas.find((t) => t.id === md.id).fase, "delegando");
  assert.equal(fs.readFileSync(tareasMd, "utf8"), TAREFAS, "TAREFAS.md intacto");
  r = await accion({ accion: "mover", id: "orca-a1", fase: "resuelto" });
  assert.equal(r.cuerpo.tareas.find((t) => t.id === "orca-a1").fase, "resuelto");
  assert.equal((await accion({ accion: "borrar", id: md.id })).status, 403);
  assert.equal((await accion({ accion: "borrar", id: "orca-a1" })).status, 403);
  assert.equal((await accion({ accion: "borrar", id: "man-000000000000" })).status, 404);
  assert.equal((await accion({ accion: "mover", id: "md-inexistente", fase: "fila" })).status, 404);
  // reponer: las fases vuelven a las de la fuente
  r = await accion({ accion: "reponer" });
  assert.equal(r.cuerpo.tareas.find((t) => t.id === md.id).fase, "fila");
  assert.equal(r.cuerpo.tareas.find((t) => t.id === "orca-a1").fase, "ejecutando");
  assert.equal(r.cuerpo.registro.at(-1).texto, "Painel reposto");
});

test("POST posiciones y reponer", async () => {
  let r = await accion({ accion: "posiciones", posiciones: { claude: { x: 10, y: -20.5 }, ollama: { x: 1, y: 2 }, intruso: { x: 1, y: 1 }, codex: { x: "1", y: 2 } } });
  assert.equal(r.status, 200);
  assert.deepEqual(r.cuerpo.posiciones, { claude: { x: 10, y: -20.5 }, ollama: { x: 1, y: 2 } });
  assert.deepEqual((await llamar()).cuerpo.posiciones, { claude: { x: 10, y: -20.5 }, ollama: { x: 1, y: 2 } }, "persisten");
  await accion({ accion: "crear", titulo: "Fica depois de repor", agente: "claude" });
  r = await accion({ accion: "reponer" });
  assert.deepEqual(r.cuerpo.posiciones, {});
  assert.ok(r.cuerpo.tareas.some((t) => t.titulo === "Fica depois de repor"), "las manuales se quedan");
});

test("POST inválidos: 400 sin escribir nada", async () => {
  const casos = [
    { accion: "crear", titulo: "", agente: "claude" },
    { accion: "crear", titulo: "x", agente: "agente-inexistente" },
    { accion: "mover", id: "man-x", fase: "hecho" },
    { accion: "posiciones", posiciones: [1, 2] },
    { accion: "otra" },
    {},
  ];
  for (const c of casos) assert.equal((await accion(c)).status, 400, JSON.stringify(c));
  assert.equal((await llamar({ metodo: "POST", corpo: "{roto" })).status, 400);
  assert.equal(fs.existsSync(orq.rutaOrquestacion()), false);
  assert.equal((await llamar({ metodo: "DELETE" })).status, 405);
});

test("registro: solo los últimos 50; archivo roto → copia .corrompido y vacío", async () => {
  for (let i = 0; i < 27; i++) {
    const r = await accion({ accion: "crear", titulo: "T" + i, agente: "code" });
    await accion({ accion: "borrar", id: r.cuerpo.tareas.find((t) => t.titulo === "T" + i).id });
  }
  const v = (await llamar()).cuerpo;
  assert.equal(v.registro.length, 50);
  assert.match(v.registro.at(-1).texto, /T26/);
  fs.writeFileSync(orq.rutaOrquestacion(), "{ roto");
  const r = await llamar();
  assert.equal(r.status, 200); assert.deepEqual(r.cuerpo.registro, []);
  assert.ok(fs.existsSync(orq.rutaOrquestacion() + ".corrompido"));
});

test("sin red fuera de 127.0.0.1 y empaquetado en el programa", () => {
  const fuente = fs.readFileSync(path.join(raiz, "scripts", "orquestracion.mjs"), "utf8");
  const urls = fuente.match(/https?:\/\/[^\s"'`)]+/g) || [];
  assert.ok(urls.length > 0 && urls.every((u) => u.startsWith("http://127.0.0.1")), urls.join(", "));
  assert.match(fs.readFileSync(path.join(raiz, "escritorio", "copiar_scripts.mjs"), "utf8"), /"orquestracion\.mjs"/);
  assert.match(fs.readFileSync(path.join(raiz, "scripts", "puente_pc.mjs"), "utf8"), /atenderOrquestacion\(/);
});
