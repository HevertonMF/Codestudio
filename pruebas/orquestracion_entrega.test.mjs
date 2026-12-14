// Revisar a entrega dentro do programa (item 2 das melhorias da Orquestração): diff arquivo por
// arquivo contra a base, «Juntar» só se limpo (com conflito a base fica intacta e a pendência vira
// «Resolver conflito»), «Pedir ajuste» ao mesmo agente/worktree e «Descartar» recusando worktree
// sujo, nunca --force. Tudo com HOME e repositório git temporários; nunca o HOME real.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test, after } from "node:test";

const casaReal = os.homedir();
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orq-entrega-casa-"));
assert.ok(casa.startsWith(os.tmpdir()) && casa !== casaReal, "HOME temporário");
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
process.env.GIT_CONFIG_GLOBAL = path.join(casa, ".gitconfig");
const binFalso = path.join(casa, "bin");
fs.mkdirSync(binFalso, { recursive: true });
// codex falso: lê o pedido por stdin, deixa um arquivo no worktree e a última resposta em -o
fs.writeFileSync(path.join(binFalso, "codex"), `#!/bin/sh
cat > /dev/null
echo "ajuste feito" >> ajuste.txt
while [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then echo "ajuste pronto" > "$2"; fi; shift; done
`, { mode: 0o755 });
process.env.PATH = binFalso + path.delimiter + (process.env.PATH || "");

const { revisarEntrega, juntarEntrega, descartarEntrega, pedirAjusteEntrega, pendenciasOrquestacion } =
  await import("../scripts/orquestracion_ejecutar.mjs");
const { leerGuardado } = await import("../scripts/orquestracion.mjs");

const git = (cwd, ...args) => execFileSync("git",
  ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", "-c", "commit.gpgsign=false", ...args],
  { cwd, encoding: "utf8" }).trim();
let serie = 0;
// repositorio con main + worktree del agente (rama orq-…) con un commit de entrega; estado guardado
function preparar({ conflicto = false } = {}) {
  const n = ++serie;
  const repo = path.join(casa, `proyecto-${n}`);
  fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "a.txt"), "linha um\nlinha dois\n");
  git(repo, "add", "."); git(repo, "commit", "-q", "-m", "inicio");
  const baseSha = git(repo, "rev-parse", "HEAD");
  const rama = `orq-${String(n).padStart(6, "0")}`;
  const worktree = path.join(casa, `wt-${n}`);
  git(repo, "worktree", "add", "-q", "-b", rama, worktree, "main");
  if (conflicto) {
    fs.writeFileSync(path.join(worktree, "a.txt"), "linha do agente\nlinha dois\n");
    git(worktree, "add", "."); git(worktree, "commit", "-q", "-m", "entrega");
    fs.writeFileSync(path.join(repo, "a.txt"), "linha da base\nlinha dois\n");
    git(repo, "add", "."); git(repo, "commit", "-q", "-m", "base avanca");
  } else {
    fs.writeFileSync(path.join(worktree, "b.txt"), "novo arquivo\n");
    fs.writeFileSync(path.join(worktree, "a.txt"), "linha um\nlinha dois\nlinha tres\n");
    git(worktree, "add", "."); git(worktree, "commit", "-q", "-m", "entrega");
  }
  const ej = { id: `ej-${String(n).padStart(10, "0")}`, agente: "codex", titulo: "Entrega de teste",
    estado: "terminado", inicio: 1000, rama, worktree, repo, base: "main", base_sha: baseSha, modo: "directo" };
  guardar({ ejecuciones: [ej] });
  return { repo, worktree, rama, ej, baseSha };
}
function guardar(parcial) {
  const archivo = path.join(casa, ".config", "codestudio", "orquestacion.json");
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify({ manuales: [], movidas: {}, posiciones: {}, registro: [],
    ejecuciones: [], flujos: [], flujos_ejec: [], revisiones_equipo: [], ...parcial }), { mode: 0o600 });
}
after(() => {
  assert.ok(casa.startsWith(os.tmpdir()) && casa !== casaReal, "só apaga o HOME temporário");
  fs.rmSync(casa, { recursive: true, force: true });
});

test("diff arquivo por arquivo contra a base, só leitura", async () => {
  const { ej, repo } = preparar();
  const r = await revisarEntrega(ej.id);
  assert.equal(r.rama, ej.rama);
  assert.equal(r.base, "main");
  assert.equal(r.commits, 1);
  assert.deepEqual(r.archivos.map(a => [a.ruta, a.adicoes, a.remocoes]),
    [["a.txt", 1, 0], ["b.txt", 1, 0]]);
  assert.deepEqual(r.sucio, []);
  const conDiff = await revisarEntrega(ej.id, "b.txt");
  assert.match(conDiff.diff, /\+novo arquivo/);
  await assert.rejects(revisarEntrega(ej.id, "../fora.txt"), e => e.message === "no_existe");
  await assert.rejects(revisarEntrega("ej-ffffffffff"), e => e.message === "no_existe");
  // ver o diff não tocou no repositório
  assert.equal(git(repo, "status", "--porcelain"), "");
});

test("juntar limpo faz merge na base e a pendência some", async () => {
  const { ej, repo } = preparar();
  const r = await juntarEntrega(ej.id);
  assert.equal(r.juntada, true);
  assert.ok(fs.existsSync(path.join(repo, "b.txt")), "o arquivo da entrega chegou à base");
  assert.match(git(repo, "log", "--oneline", "-1"), /Junta la entrega/);
  assert.equal(leerGuardado().ejecuciones[0].conflictos_juntar.length, 0);
  assert.ok(leerGuardado().ejecuciones[0].juntada_en > 0);
  assert.deepEqual(pendenciasOrquestacion(leerGuardado()), []);
  // juntar outra vez: já estava, sem merge novo
  const otra = await juntarEntrega(ej.id);
  assert.equal(otra.ya_estaba, true);
});

test("juntar com conflito não toca na base e marca «Resolver conflito»", async () => {
  const { ej, repo } = preparar({ conflicto: true });
  const antes = git(repo, "rev-parse", "HEAD");
  const r = await juntarEntrega(ej.id);
  assert.equal(r.juntada, false);
  assert.equal(r.conflicto, true);
  assert.deepEqual(r.archivos, ["a.txt"]);
  assert.equal(git(repo, "rev-parse", "HEAD"), antes, "a base ficou como estava");
  assert.equal(git(repo, "status", "--porcelain"), "", "sem merge a meio");
  assert.throws(() => git(repo, "rev-parse", "--verify", "MERGE_HEAD"));
  const [p] = pendenciasOrquestacion(leerGuardado());
  assert.equal(p.accion, "conflicto");
  assert.deepEqual(leerGuardado().ejecuciones[0].conflictos_juntar, ["a.txt"]);
});

test("juntar recusa base suja, outra branch e worktree sujo", async () => {
  const { ej, repo, worktree } = preparar();
  fs.writeFileSync(path.join(repo, "solto.txt"), "x\n");
  await assert.rejects(juntarEntrega(ej.id), e => e.message === "base_sucia" && /solto\.txt/.test(e.detalle));
  fs.rmSync(path.join(repo, "solto.txt"));
  git(repo, "checkout", "-q", "-b", "outra");
  await assert.rejects(juntarEntrega(ej.id), e => e.message === "entrega_base");
  git(repo, "checkout", "-q", "main");
  fs.writeFileSync(path.join(worktree, "b.txt"), "mudança sem commit\n");
  await assert.rejects(juntarEntrega(ej.id), e => e.message === "entrega_sucia");
});

test("descartar exige confirmação, recusa worktree sujo e conserva a branch não juntada", async () => {
  const { ej, repo, worktree, rama } = preparar();
  await assert.rejects(descartarEntrega(ej.id, false), e => e.message === "confirmacion");
  fs.writeFileSync(path.join(worktree, "b.txt"), "sem commit\n");
  await assert.rejects(descartarEntrega(ej.id, true), e => e.message === "entrega_sucia" && /b\.txt/.test(e.detalle));
  assert.ok(fs.existsSync(worktree), "o worktree sujo não foi removido");
  git(worktree, "checkout", "--", "b.txt");
  const r = await descartarEntrega(ej.id, true);
  assert.equal(r.descartada, true);
  assert.equal(r.worktree_removido, true);
  assert.ok(!fs.existsSync(worktree));
  assert.equal(r.rama_conservada, true, "trabalho não juntado: a branch fica para recuperar");
  assert.ok(git(repo, "branch", "--list", rama).includes(rama));
  assert.deepEqual(pendenciasOrquestacion(leerGuardado()), []);
});

test("descartar depois de juntar remove worktree e branch (branch -d)", async () => {
  const { ej, repo, worktree, rama } = preparar();
  await juntarEntrega(ej.id);
  const r = await descartarEntrega(ej.id, true);
  assert.equal(r.rama_borrada, true);
  assert.ok(!fs.existsSync(worktree));
  assert.equal(git(repo, "branch", "--list", rama), "");
});

test("pedir ajuste manda o texto ao mesmo agente no mesmo worktree", async () => {
  const { ej, worktree } = preparar();
  await assert.rejects(pedirAjusteEntrega(ej.id, "  "), e => e.message === "pedido");
  const r = await pedirAjusteEntrega(ej.id, "troca o título para português");
  assert.equal(r.agente, "codex");
  assert.equal(r.entrega, ej.id);
  const limite = Date.now() + 20_000;
  let nueva;
  while (Date.now() < limite) {
    nueva = leerGuardado().ejecuciones.find(e => e.id === r.id);
    if (nueva && ["terminado", "error"].includes(nueva.estado)) break;
    await new Promise(ok => setTimeout(ok, 100));
  }
  assert.equal(nueva.estado, "terminado", nueva.error || "");
  assert.equal(nueva.rama, ej.rama);
  assert.equal(nueva.worktree, worktree);
  assert.match(nueva.prompt, /troca o título para português/);
  assert.ok(fs.existsSync(path.join(worktree, "ajuste.txt")), "o agente trabalhou no mesmo worktree");
});

test("entrega da equipe (pa-): revisar e juntar a branch de revisão", async () => {
  const { ej, repo, worktree, rama, baseSha } = preparar();
  guardar({
    ejecuciones: [
      { ...ej, id: "ej-aaaaaaaaa1", grupo_equipo: "pa-teste", pedido_equipo: "Pedido", paso: 0 },
      { ...ej, id: "ej-aaaaaaaaa2", grupo_equipo: "pa-teste", pedido_equipo: "Pedido", paso: 1, agente: "claude" },
    ],
    revisiones_equipo: [{ grupo: "pa-teste", estado: "terminado", rama, worktree, repo,
      base_sha: baseSha, inicio: 2000, pruebas: "aprobadas", revision_estado: "concluida" }],
  });
  const r = await revisarEntrega("pa-teste");
  assert.equal(r.tipo, "equipo");
  assert.equal(r.base, "main");
  const j = await juntarEntrega("pa-teste");
  assert.equal(j.juntada, true);
  assert.ok(fs.existsSync(path.join(repo, "b.txt")));
  assert.deepEqual(pendenciasOrquestacion(leerGuardado()), []);
});

test("a tela tem a vista de revisão só no programa, com botões grandes e traduções", () => {
  const html = readFileSyncSeguro();
  const panel = html.slice(html.indexOf("      function crearOrquestacion("), html.indexOf("      let sincronizarOrquestacion;"));
  assert.match(panel, /function revisarEntregaDialogo\(id, origen\)/);
  assert.match(panel, /pedirPuente\(`\/entrega\?\$\{query\}`/);
  for (const rota of ["/entrega/juntar", "/entrega/ajuste", "/entrega/descartar"])
    assert.ok(panel.includes(rota), rota);
  for (const rotulo of ["Revisar entrega", "Juntar", "Pedir ajuste", "Descartar"])
    assert.ok(panel.includes(`t("${rotulo}")`), rotulo);
  // descartar pede confirmação dizendo o que se perde; nunca --force na ponte
  assert.match(panel, /confirmado: true/);
  const ponte = fs.readFileSync(new URL("../scripts/orquestracion_ejecutar.mjs", import.meta.url), "utf8");
  assert.ok(!/worktree", "remove", "--force|branch", "-D/.test(ponte), "nunca --force nem branch -D");
  assert.match(ponte, /merge-tree", "--write-tree", "--name-only"/);
  // letra grande, diff legível e foco visível, só no programa
  assert.match(html, /\.es-programa #orquestacion \.orq-entrega-archivo \{[^}]*min-height:52px[^}]*font-size:17px/s);
  assert.match(html, /\.es-programa #orquestacion \.orq-entrega-diff \{[^}]*font-size:16px/s);
  assert.match(html, /\.es-programa #orquestacion \.orq-entrega-archivo:focus-visible \{ outline:3px solid/);
  const es = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  for (const rotulo of ["Revisar entrega", "Juntar", "Descartar", "Arquivos alterados", "Entrega juntada em {base}."])
    assert.ok(es[rotulo], `tradução ES: ${rotulo}`);
});
function readFileSyncSeguro() {
  return fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
}
