// «Repetir pedido» e «Continuar» (item 6 das melhorias da Orquestração): repetir lança um pedido
// novo igual (mesmo texto guardado, mesmo agente/agentes, worktree e branch novos, sem pisar a
// entrega original — vale juntada ou descartada); continuar é o «Pedir ajuste» do item 2 com esse
// nome (mesmo agente, mesmo worktree; equipe pelo mecanismo existente). Os dois gastam cota:
// exigem confirmação e o segundo lançamento da mesma entrega é recusado (duplo clique não duplica).
// HOME e repositório git temporários; agentes falsos; nunca o HOME real.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test, after } from "node:test";

const casaReal = os.homedir();
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orq-repetir-casa-"));
assert.ok(casa.startsWith(os.tmpdir()) && casa !== casaReal, "HOME temporário");
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
process.env.GIT_CONFIG_GLOBAL = path.join(casa, ".gitconfig");
const binFalso = path.join(casa, "bin");
fs.mkdirSync(binFalso, { recursive: true });
// agentes falsos: leem o pedido por stdin e deixam um arquivo no worktree
fs.writeFileSync(path.join(binFalso, "codex"), `#!/bin/sh
cat > /dev/null
echo "feito" >> feito.txt
while [ $# -gt 0 ]; do if [ "$1" = "-o" ]; then echo "pronto" > "$2"; fi; shift; done
`, { mode: 0o755 });
fs.writeFileSync(path.join(binFalso, "gemini"), `#!/bin/sh
cat > /dev/null
echo "feito" >> feito-gemini.txt
echo "pronto"
`, { mode: 0o755 });
process.env.PATH = binFalso + path.delimiter + (process.env.PATH || "");

const { vistaRepetirEntrega, repetirEntrega, continuarEntrega, historialPedidos } =
  await import("../scripts/orquestracion_ejecutar.mjs");
const { leerGuardado } = await import("../scripts/orquestracion.mjs");

const git = (cwd, ...args) => execFileSync("git",
  ["-c", "user.name=Prueba", "-c", "user.email=prueba@ejemplo.invalid", "-c", "commit.gpgsign=false", ...args],
  { cwd, encoding: "utf8" }).trim();
let serie = 0;
function repoNuevo() {
  const n = ++serie;
  const repo = path.join(casa, `proyecto-${n}`);
  fs.mkdirSync(repo);
  git(repo, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(repo, "a.txt"), "linha um\n");
  git(repo, "add", "."); git(repo, "commit", "-q", "-m", "inicio");
  return { repo, baseSha: git(repo, "rev-parse", "HEAD"), n };
}
function guardar(parcial) {
  const archivo = path.join(casa, ".config", "codestudio", "orquestacion.json");
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify({ manuales: [], movidas: {}, posiciones: {}, registro: [],
    ejecuciones: [], flujos: [], flujos_ejec: [], revisiones_equipo: [], historial: [], ...parcial }),
    { mode: 0o600 });
}
const proyectosDe = repo => () => ({ "p-1": { id: "p-1", nombre: "Projeto de teste", ruta: repo } });
async function esperar(fn, limite = 30000) {
  const inicio = Date.now();
  for (;;) {
    const r = fn();
    if (r) return r;
    if (Date.now() - inicio > limite) throw new Error("tempo esgotado à espera");
    await new Promise(ok => setTimeout(ok, 100));
  }
}
const ejecucionTerminada = id => esperar(() => {
  const ej = leerGuardado().ejecuciones.find(x => x.id === id);
  return ej && ["terminado", "error", "cancelado"].includes(ej.estado) ? ej : null;
});
after(() => {
  assert.ok(casa.startsWith(os.tmpdir()) && casa !== casaReal, "só apaga o HOME temporário");
  fs.rmSync(casa, { recursive: true, force: true });
});

test("repetir uma execução: confirmação exigida, mesmo texto/agente, worktree e branch novos", async () => {
  const { repo, baseSha, n } = repoNuevo();
  const rama = `orq-${String(n).padStart(6, "0")}`;
  const worktree = path.join(casa, `wt-${n}`);
  git(repo, "worktree", "add", "-q", "-b", rama, worktree, "main");
  const ej = { id: "ej-repetir1", agente: "codex", titulo: "Melhorar o editor", estado: "terminado",
    inicio: 1000, fin: 2000, prompt: "Melhore o editor e faça commit.", rama, worktree, repo,
    base: "main", base_sha: baseSha, modo: "directo", proyecto: "p-1", ruta: repo, descartada_en: 3000 };
  guardar({ ejecuciones: [ej] });
  const previa = vistaRepetirEntrega(ej.id, proyectosDe(repo));
  assert.equal(previa.puede_repetir, true, "descartada também repete: é um pedido novo");
  assert.equal(previa.puede_continuar, false, "descartada não continua");
  assert.deepEqual(previa.agentes, ["codex"]);
  assert.equal(previa.texto, ej.prompt);
  assert.equal(previa.proyecto_nombre, "Projeto de teste");
  await assert.rejects(repetirEntrega(ej.id, false, proyectosDe(repo)),
    e => e.message === "confirmacion", "sem confirmação não gasta cota");
  const r = await repetirEntrega(ej.id, true, proyectosDe(repo));
  assert.equal(r.repetido, true);
  assert.notEqual(r.nuevo.id, ej.id);
  const nueva = await ejecucionTerminada(r.nuevo.id);
  assert.equal(nueva.estado, "terminado");
  assert.equal(nueva.agente, "codex");
  assert.equal(nueva.prompt, ej.prompt, "mesmo texto guardado");
  assert.equal(nueva.proyecto, "p-1");
  assert.notEqual(nueva.rama, rama, "branch nova, sem pisar a original");
  assert.notEqual(nueva.worktree, worktree);
  const original = leerGuardado().ejecuciones.find(x => x.id === ej.id);
  assert.equal(original.descartada_en, 3000, "a entrega original fica como estava");
});

test("duplo clique não duplica: o segundo lançamento da mesma entrega é recusado", async () => {
  const { repo, baseSha } = repoNuevo();
  const ej = { id: "ej-duplo001", agente: "codex", titulo: "Tarefa", estado: "terminado", inicio: 1000,
    prompt: "Faça a tarefa.", repo, base: "main", base_sha: baseSha, modo: "directo",
    proyecto: "p-1", ruta: repo };
  guardar({ ejecuciones: [ej] });
  const resultados = await Promise.allSettled([
    repetirEntrega(ej.id, true, proyectosDe(repo)),
    repetirEntrega(ej.id, true, proyectosDe(repo)),
  ]);
  assert.equal(resultados.filter(r => r.status === "fulfilled").length, 1);
  const recusado = resultados.find(r => r.status === "rejected");
  assert.equal(recusado.reason.message, "lanzamiento_en_curso");
  const lanzada = resultados.find(r => r.status === "fulfilled").value.nuevo.id;
  await ejecucionTerminada(lanzada);
  assert.equal(leerGuardado().ejecuciones.filter(x => x.prompt === "Faça a tarefa.").length, 2,
    "original + uma repetição, nada mais");
});

test("continuar: mesmo agente no mesmo worktree; descartada ou sem worktree recusa", async () => {
  const { repo, baseSha, n } = repoNuevo();
  const rama = `orq-c${String(n).padStart(5, "0")}`;
  const worktree = path.join(casa, `wt-c${n}`);
  git(repo, "worktree", "add", "-q", "-b", rama, worktree, "main");
  const ej = { id: "ej-continu1", agente: "codex", titulo: "Entrega", estado: "terminado", inicio: 1000,
    prompt: "Faça a entrega.", rama, worktree, repo, base: "main", base_sha: baseSha, modo: "directo",
    proyecto: "p-1", ruta: repo };
  guardar({ ejecuciones: [ej] });
  await assert.rejects(continuarEntrega(ej.id, "Ajuste o título.", false),
    e => e.message === "confirmacion");
  const r = await continuarEntrega(ej.id, "Ajuste o título.", true);
  const ajuste = await ejecucionTerminada(r.id);
  assert.equal(ajuste.estado, "terminado");
  assert.equal(ajuste.agente, "codex");
  assert.equal(ajuste.worktree, worktree, "mesmo worktree");
  assert.equal(ajuste.rama, rama, "mesma branch");
  assert.match(ajuste.prompt, /Ajuste o título\./);
  // descartada: recusa clara, sem lançar nada
  guardar({ ejecuciones: [{ ...ej, descartada_en: 5000 }] });
  await assert.rejects(continuarEntrega(ej.id, "Mais um ajuste.", true),
    e => e.message === "entrega_descartada");
  // sem worktree (removido à mão): recusa clara, nunca recria à força
  guardar({ ejecuciones: [{ ...ej, worktree: path.join(casa, "nao-existe") }] });
  await assert.rejects(continuarEntrega(ej.id, "Mais um ajuste.", true),
    e => e.message === "entrega_worktree");
});

test("repetir um fluxo usa a definição tal qual foi executada, não a guardada depois", async () => {
  const { repo, baseSha } = repoNuevo();
  const definicion = [{ agente: "codex", instruccion: "Primeiro passo." },
    { agente: "codex", instruccion: "Segundo passo." }];
  const fe = { id: "fe-repetir1", flujo_id: "fl-1", nombre: "Fluxo de teste", estado: "terminado",
    paso_actual: 1, pasos: [], inicio: 1000, fin: 2000, tarea: "Tarefa do fluxo.", definicion,
    proyecto: "p-1", ruta: repo, repo, base: "main", base_sha: baseSha };
  // o fluxo guardado mudou depois: repetir não pode usar a definição nova
  guardar({ flujos_ejec: [fe],
    flujos: [{ id: "fl-1", nombre: "Fluxo mudado", pasos: [{ agente: "gemini", instruccion: "Outra coisa." }] }] });
  const previa = vistaRepetirEntrega(fe.id, proyectosDe(repo));
  assert.equal(previa.tipo, "flujo");
  assert.equal(previa.texto, "Tarefa do fluxo.");
  assert.deepEqual(previa.agentes, ["codex", "codex"]);
  const r = await repetirEntrega(fe.id, true, proyectosDe(repo));
  assert.notEqual(r.nuevo.ejecucion_flujo, fe.id);
  const nuevo = await esperar(() => {
    const f = leerGuardado().flujos_ejec.find(x => x.id === r.nuevo.ejecucion_flujo);
    return f && ["terminado", "error"].includes(f.estado) ? f : null;
  });
  assert.equal(nuevo.estado, "terminado");
  assert.equal(nuevo.tarea, "Tarefa do fluxo.");
  assert.deepEqual(nuevo.definicion, definicion, "definição original, não a guardada depois");
  assert.equal(nuevo.pasos.filter(Boolean).length, 2);
});

test("repetir uma equipe relança os mesmos agentes com as mesmas instruções", async () => {
  const { repo, baseSha } = repoNuevo();
  const intentos = [
    { id: "ej-eq000001", agente: "codex", titulo: "Parte 1", estado: "terminado", inicio: 1000, fin: 2000,
      grupo_equipo: "pa-repetir1", paso: 0, total_equipo: 2, pedido_equipo: "Pedido em equipe.",
      instruccion_equipo: "Cuide da parte um.", proyecto: "p-1", ruta: repo, repo, base: "main",
      base_sha: baseSha, modo: "directo" },
    { id: "ej-eq000002", agente: "gemini", titulo: "Parte 2", estado: "terminado", inicio: 1000, fin: 2000,
      grupo_equipo: "pa-repetir1", paso: 1, total_equipo: 2, pedido_equipo: "Pedido em equipe.",
      instruccion_equipo: "Cuide da parte dois.", proyecto: "p-1", ruta: repo, repo, base: "main",
      base_sha: baseSha, modo: "directo" },
  ];
  guardar({ ejecuciones: intentos,
    revisiones_equipo: [{ grupo: "pa-repetir1", estado: "terminado", descartada_en: 9000 }] });
  const previa = vistaRepetirEntrega("pa-repetir1", proyectosDe(repo));
  assert.equal(previa.tipo, "equipo");
  assert.deepEqual(previa.agentes, ["codex", "gemini"]);
  assert.equal(previa.puede_repetir, true, "equipe descartada também repete como pedido novo");
  assert.equal(previa.puede_continuar, false);
  await assert.rejects(continuarEntrega("pa-repetir1", "Ajuste.", true),
    e => e.message === "entrega_descartada", "continuar equipe descartada recusa");
  const r = await repetirEntrega("pa-repetir1", true, proyectosDe(repo));
  assert.notEqual(r.nuevo.grupo, "pa-repetir1", "grupo novo");
  const nuevos = await esperar(() => {
    const lista = leerGuardado().ejecuciones.filter(x => x.grupo_equipo === r.nuevo.grupo);
    return lista.length === 2 && lista.every(x => ["terminado", "error"].includes(x.estado)) ? lista : null;
  });
  assert.deepEqual(nuevos.map(x => x.agente).sort(), ["codex", "gemini"]);
  assert.ok(nuevos.every(x => x.pedido_equipo === "Pedido em equipe."));
  assert.ok(nuevos.some(x => x.instruccion_equipo === "Cuide da parte um."));
  assert.ok(nuevos.some(x => x.instruccion_equipo === "Cuide da parte dois."));
});

test("projeto desvinculado e pedido podado: prévia diz que não dá, sem lançar nada", async () => {
  const { repo, baseSha } = repoNuevo();
  const ej = { id: "ej-semproj1", agente: "codex", titulo: "Tarefa", estado: "terminado", inicio: 1000,
    prompt: "Faça a tarefa.", repo, base: "main", base_sha: baseSha, modo: "directo", proyecto: "p-9" };
  guardar({ ejecuciones: [ej],
    historial: [{ id: "ej-podado01", tipo: "ejecucion", titulo: "Pedido antigo",
      agentes: [{ agente: "codex" }], inicio: 500, resultado: "terminado" }] });
  const previa = vistaRepetirEntrega(ej.id, proyectosDe(repo));
  assert.equal(previa.puede_repetir, false);
  assert.equal(previa.motivo, "proyecto_indisponible");
  await assert.rejects(repetirEntrega(ej.id, true, proyectosDe(repo)),
    e => e.message === "proyecto_indisponible");
  assert.throws(() => vistaRepetirEntrega("ej-podado01", proyectosDe(repo)),
    e => e.message === "pedido_no_guardado");
  const { historial } = historialPedidos();
  assert.equal(historial.find(h => h.id === ej.id)?.repetivel, true,
    "no histórico, repetir só quando o texto continua guardado");
  assert.equal(historial.find(h => h.id === "ej-podado01")?.repetivel, false);
});

test("a tela tem Repetir/Continuar com confirmação, só no programa, e traduções", () => {
  const html = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const panel = html.slice(html.indexOf("      function crearOrquestacion("),
    html.indexOf("      let sincronizarOrquestacion;"));
  assert.match(panel, /async function repetirPedido\(id, boton, aviso, alTerminar\)/);
  assert.ok(panel.includes("/entrega/repetir?id="), "vista previa antes de confirmar");
  assert.ok(panel.includes('"/entrega/repetir"'), "lançamento confirmado");
  assert.ok(panel.includes('"/entrega/continuar"'), "continuar confirmado");
  assert.match(panel, /confirm\(t\("Repetir pedido\?"\)/);
  assert.match(panel, /confirm\(t\("Continuar esta entrega\?"\)/);
  assert.match(panel, /confirm\(t\("Continuar com a equipe\?"\)/);
  for (const rotulo of ["Repetir pedido", "Continuar"])
    assert.ok(panel.includes(`t("${rotulo}")`), rotulo);
  assert.match(panel, /p\.repetivel && p\.resultado !== "en_curso"/,
    "no histórico, repetir só com texto guardado e fora de curso");
  const ponte = fs.readFileSync(new URL("../scripts/orquestracion_ejecutar.mjs", import.meta.url), "utf8");
  assert.ok(ponte.includes('"/pc/orquestacion/entrega/repetir"'));
  assert.ok(ponte.includes('"/pc/orquestacion/entrega/continuar"'));
  const es = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));
  for (const texto of ["Repetir pedido", "Repetir pedido?", "Continuar esta entrega?",
    "Continuar com a equipe?", "O texto deste pedido não está mais guardado.",
    "Já há um lançamento em andamento para esta entrega. Aguarde."])
    assert.ok(es[texto], texto);
});
