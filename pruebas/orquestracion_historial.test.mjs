// Histórico de pedidos (item 4 das melhorias da Orquestração): registo durável em «historial» do mesmo
// orquestacion.json, derivado das execuções/fluxos/equipes guardados e fundido em cada escrita e leitura —
// os pedidos antigos aparecem (resultado inferido sem juntada_en/descartada_en) e os podados das listas
// atuais ficam com o último resultado. Resumo por agente para comparar. HOME temporário; nunca o real.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test, after } from "node:test";

const casaReal = os.homedir();
const casa = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-orq-historial-casa-"));
assert.ok(casa.startsWith(os.tmpdir()) && casa !== casaReal, "HOME temporário");
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");

const { historialDeEstado, registrarHistorial, resumenHistorial, historialPedidos, normalizarEjecutar } =
  await import("../scripts/orquestracion_ejecutar.mjs");
const { leerGuardado, guardarOrquestacion } = await import("../scripts/orquestracion.mjs");

const html = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const panel = html.slice(html.indexOf("      function crearOrquestacion("), html.indexOf("      let sincronizarOrquestacion;"));
const es = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

const vacio = () => ({ ejecuciones: [], flujos_ejec: [], revisiones_equipo: [], historial: [] });
const ej = (extra = {}) => ({ id: "ej-1", agente: "claude", titulo: "Tarefa", estado: "terminado",
  inicio: 1000, fin: 61000, duracion_ms: 60000, ...extra });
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

test("resultado derivado: juntado, descartado, conflito, falhou, cancelado, concluído, em curso", () => {
  const resultado = extra => historialDeEstado({ ...vacio(), ejecuciones: [ej(extra)] })[0].resultado;
  assert.equal(resultado({ juntada_en: 70000 }), "juntado");
  assert.equal(resultado({ descartada_en: 70000 }), "descartado");
  assert.equal(resultado({ conflictos_juntar: ["a.txt"] }), "conflicto");
  assert.equal(resultado({ estado: "error" }), "fallo");
  assert.equal(resultado({ estado: "cancelado" }), "cancelado");
  assert.equal(resultado({}), "terminado");   // dados antigos, sem juntada_en/descartada_en
  assert.equal(resultado({ estado: "trabajando", fin: undefined, duracion_ms: undefined }), "en_curso");
  // juntado manda sobre o estado; descartado também
  assert.equal(resultado({ estado: "error", juntada_en: 1 }), "juntado");
});

test("duração do pedido e por agente; título resumido sem prompt nem arquivos", () => {
  const [entrada] = historialDeEstado({ ...vacio(), ejecuciones: [ej({
    titulo: "x".repeat(300), prompt: "segredo que não entra", inicio: 1000, fin: 91000, duracion_ms: 90000 })] });
  assert.equal(entrada.duracion_ms, 90000);
  assert.deepEqual(entrada.agentes, [{ agente: "claude", duracion_ms: 90000 }]);
  assert.ok(entrada.titulo.length <= 140);
  assert.ok(!JSON.stringify(entrada).includes("segredo"));
});

test("fluxo e equipe são um pedido cada, com os agentes dos passos", () => {
  const estado = { ...vacio(),
    ejecuciones: [
      ej({ id: "ej-p1", agente: "claude", ejecucion_flujo: "fe-1", inicio: 1000, fin: 31000, duracion_ms: 30000 }),
      ej({ id: "ej-p2", agente: "codex", ejecucion_flujo: "fe-1", inicio: 31000, fin: 61000, duracion_ms: 30000 }),
      ej({ id: "ej-g1", agente: "gemini", grupo_equipo: "pa-1", pedido_equipo: "Pedido em equipe",
        inicio: 2000, fin: 32000, duracion_ms: 30000 }),
      ej({ id: "ej-g2", agente: "codex", grupo_equipo: "pa-1", pedido_equipo: "Pedido em equipe",
        inicio: 2000, fin: 122000, duracion_ms: 120000 }),
      ej({ id: "ej-corr", agente: "claude", revision_equipo: "pa-1", estado: "error" }),
    ],
    flujos_ejec: [{ id: "fe-1", nombre: "Fluxo de teste", estado: "terminado", inicio: 1000, fin: 61000,
      pasos: ["ej-p1", "ej-p2"], definicion: [{ agente: "claude", instruccion: "a" }, { agente: "codex", instruccion: "b" }],
      juntada_en: 70000 }],
    revisiones_equipo: [{ grupo: "pa-1", estado: "terminado", inicio: 122000, descartada_en: 130000 }] };
  const lista = historialDeEstado(estado);
  assert.deepEqual(lista.map(p => [p.id, p.tipo, p.resultado]),
    [["fe-1", "flujo", "juntado"], ["pa-1", "equipo", "descartado"]]);
  assert.deepEqual(lista[0].agentes, [{ agente: "claude", duracion_ms: 30000 }, { agente: "codex", duracion_ms: 30000 }]);
  assert.equal(lista[0].duracion_ms, 60000);
  assert.equal(lista[1].titulo, "Pedido em equipe");
  assert.deepEqual(lista[1].agentes.map(a => a.agente), ["gemini", "codex"]);
  // fluxo cujos passos já foram podados: agentes da definição
  const [solo] = historialDeEstado({ ...vacio(), flujos_ejec: [{ id: "fe-9", nombre: "Velho", estado: "error",
    inicio: 5, pasos: ["ej-sumiu"], definicion: [{ agente: "ollama", instruccion: "a" }] }] });
  assert.deepEqual(solo.agentes, [{ agente: "ollama" }]);
  assert.equal(solo.resultado, "fallo");
});

test("resumo por agente: pedidos, resultados e duração média/mediana", () => {
  const historial = [
    { id: "ej-1", tipo: "ejecucion", titulo: "a", inicio: 1, resultado: "juntado", agentes: [{ agente: "claude", duracion_ms: 60000 }] },
    { id: "ej-2", tipo: "ejecucion", titulo: "b", inicio: 2, resultado: "fallo", agentes: [{ agente: "claude", duracion_ms: 120000 }] },
    { id: "ej-3", tipo: "ejecucion", titulo: "c", inicio: 3, resultado: "descartado", agentes: [{ agente: "claude", duracion_ms: 180000 }] },
    { id: "pa-1", tipo: "equipo", titulo: "d", inicio: 4, resultado: "juntado",
      agentes: [{ agente: "claude", duracion_ms: 240000 }, { agente: "codex", duracion_ms: 30000 }] },
    { id: "ej-4", tipo: "ejecucion", titulo: "e", inicio: 5, resultado: "en_curso", agentes: [{ agente: "codex", duracion_ms: 999000 }] },
  ];
  const [claude, codex] = resumenHistorial(historial);
  assert.deepEqual([claude.agente, claude.pedidos, claude.juntados, claude.descartados, claude.fallos],
    ["claude", 4, 2, 1, 1]);
  assert.equal(claude.duracion_media_ms, 150000);
  assert.equal(claude.duracion_mediana_ms, 150000);
  assert.deepEqual([codex.pedidos, codex.juntados, codex.en_curso], [2, 1, 1]);
  assert.equal(codex.duracion_media_ms, 30000);   // em curso não entra na duração
  assert.deepEqual(resumenHistorial([]), []);
});

test("gravado e relido: sobrevive, inclui dados antigos e o podado fica", () => {
  // dados de antes do item 4: sem campo historial, sem juntada_en
  guardar({ ejecuciones: [ej({ id: "ej-velha", agente: "gemini", titulo: "Pedido antigo" })] });
  let r = historialPedidos();
  assert.deepEqual(r.historial.map(p => [p.id, p.resultado]), [["ej-velha", "terminado"]]);
  assert.equal(r.limite, 500);
  // ficou gravado no mesmo arquivo, junto dos dados atuais
  const archivo = path.join(casa, ".config", "codestudio", "orquestacion.json");
  assert.equal(JSON.parse(fs.readFileSync(archivo, "utf8")).historial[0].id, "ej-velha");
  // a execução sai das listas podadas: o histórico mantém-na com o último resultado
  guardar({ ejecuciones: [], historial: leerGuardado().historial });
  r = historialPedidos();
  assert.deepEqual(r.historial.map(p => p.id), ["ej-velha"]);
  assert.equal(r.resumen[0].agente, "gemini");
  // resultado novo manda sobre o guardado (juntar depois de concluído)
  guardar({ ejecuciones: [ej({ id: "ej-velha", agente: "gemini", titulo: "Pedido antigo", juntada_en: 99000 })],
    historial: leerGuardado().historial });
  r = historialPedidos();
  assert.equal(r.historial[0].resultado, "juntado");
  assert.equal(r.historial.length, 1);
});

test("teto de 500: ficam os mais recentes, sem crescer sem fim", () => {
  const e = { ...vacio(), historial: Array.from({ length: 520 }, (_, i) => ({
    id: `ej-${i}`, tipo: "ejecucion", titulo: `Pedido ${i}`, inicio: i, resultado: "terminado",
    agentes: [{ agente: "claude" }] })) };
  registrarHistorial(e);
  assert.equal(e.historial.length, 500);
  assert.equal(e.historial[0].id, "ej-20");
  assert.equal(e.historial.at(-1).id, "ej-519");
  // normalizar também poda e descarta registos inválidos
  const normalizado = normalizarEjecutar({ historial: [...e.historial,
    { id: "xx-1", tipo: "ejecucion", resultado: "juntado" },
    { id: "ej-mau", tipo: "outro", resultado: "juntado" },
    { id: "ej-mau2", tipo: "ejecucion", resultado: "inventado" }] });
  assert.equal(normalizado.historial.length, 500);
  assert.ok(normalizado.historial.every(h => h.id.startsWith("ej-")));
});

test("escrever pela ponte regista o histórico (cambiar)", async () => {
  guardar({ ejecuciones: [ej({ id: "ej-escrita", agente: "ollama", titulo: "Pela escrita" })] });
  const e = leerGuardado();
  assert.deepEqual(e.historial, []);
  guardarOrquestacion(e);   // guardar direto não deriva; quem deriva é cambiar/historialPedidos
  assert.deepEqual(leerGuardado().historial, []);
  assert.equal(historialPedidos().historial[0].id, "ej-escrita");
});

test("tela: resumo, resultado em texto, filtros e só no programa", () => {
  assert.match(panel, /pedirPuente\("\/historial"\)/);
  assert.match(panel, /resultadosHistorial = \{/);
  assert.match(panel, /juntado: "Juntado", descartado: "Descartado", conflicto: "Conflito ao juntar", fallo: "Falhou"/);
  assert.match(panel, /orq-historial-sello/);
  assert.match(panel, /Resumo por agente/);
  assert.match(panel, /duração média \{duracao\}/);
  assert.match(panel, /Guardados os últimos \{limite\} pedidos\./);
  // no site fica o histórico de sempre (filtros por estado); o novo é só do programa
  assert.match(panel, /document\.body\.classList\.contains\("es-programa"\) && datosHistorial/);
  assert.match(html, /\.es-programa #orquestacion \.orq-historial-resumen \{[^}]*font-size:17px/);
  assert.match(html, /\.es-programa #orquestacion \.orq-historial-sello\[data-resultado="juntado"\]/);
  for (const texto of ["Juntado", "Descartado", "Conflito ao juntar", "Falhou", "Concluído, por juntar",
    "Em curso", "Equipe", "Resumo por agente", "{pedidos} pedidos", "{n} juntados", "{n} descartados",
    "{n} falhados", "duração média {duracao}", "mediana {duracao}", "Ainda não há pedidos no histórico.",
    "Guardados os últimos {limite} pedidos.", "Nenhum pedido neste filtro."])
    assert.ok(es[texto], `tradução ES: ${texto}`);
});
