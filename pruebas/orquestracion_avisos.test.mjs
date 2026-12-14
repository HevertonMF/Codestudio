// Avisos da Orquestração (item 3 das melhorias): notificação do sistema quando um agente termina, falha ou
// fica parado muito tempo, com o tempo que levou. Corre o código real da tela (detectarAvisosOrquestacion,
// textoAvisoOrquestacion e duracionAvisoOrquestacion de web/index.html, em node:vm) e confere no HTML e no
// servidor o resto: vigia só no programa, preferência para desligar, limiar de parado e o campo novo
// «ultima_actividad» que a ponte passa a expor. Sem rede, sem navegador e sem HOME real.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const HTML = fs.readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const SERVIDOR = fs.readFileSync(new URL("../scripts/orquestracion_ejecutar.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ES = JSON.parse(fs.readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

// uma função de primeiro nível do script (6 espaços de sangria) até ao seu «}» de fecho
function funcion(nombre) {
  const inicio = HTML.search(new RegExp(`\\n      (async )?function ${nombre}\\(`));
  assert.ok(inicio >= 0, `não se encontrou ${nombre} em web/index.html`);
  return HTML.slice(inicio, HTML.indexOf("\n      }\n", inicio) + 9);
}

const t = (texto, vars = {}) => texto.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);
const contexto = { console, t };
vm.createContext(contexto);
const { detectarAvisosOrquestacion, textoAvisoOrquestacion, duracionAvisoOrquestacion } = vm.runInContext(
  funcion("duracionAvisoOrquestacion") + "\n" + funcion("detectarAvisosOrquestacion") + "\n" +
  funcion("textoAvisoOrquestacion") +
  "\n;({ detectarAvisosOrquestacion, textoAvisoOrquestacion, duracionAvisoOrquestacion })", contexto);

const MIN = 60_000, LIMIAR = 10 * MIN;
const ej = (extra = {}) => ({ id: "ej-1", agente: "codex", titulo: "Revisar o editor", estado: "trabajando",
  inicio: 0, ultima_actividad: 0, ...extra });
// JSON: os objetos nascem dentro do vm e deepStrictEqual olha o protótipo
const tipos = avisos => JSON.parse(JSON.stringify(avisos.map(a => [a.tipo, a.id])));

test("terminou e falhou: um aviso por transição, com duração; poll repetido não duplica", () => {
  let foto = detectarAvisosOrquestacion(null, [ej()], 1000, LIMIAR, 0).estados;
  let r = detectarAvisosOrquestacion(foto, [ej({ estado: "terminado", fin: 4 * MIN, duracion_ms: 4 * MIN })], 4 * MIN, LIMIAR, 0);
  assert.deepEqual(tipos(r.avisos), [["terminado", "ej-1"]]);
  assert.equal(r.avisos[0].duracionMs, 4 * MIN);
  foto = r.estados;
  r = detectarAvisosOrquestacion(foto, [ej({ estado: "terminado", fin: 4 * MIN, duracion_ms: 4 * MIN })], 5 * MIN, LIMIAR, 0);
  assert.equal(r.avisos.length, 0);
  // falhou, e a duração sai de fin − inicio quando não há duracion_ms
  foto = detectarAvisosOrquestacion(null, [ej({ id: "ej-2", agente: "claude" })], 1000, LIMIAR, 0).estados;
  r = detectarAvisosOrquestacion(foto, [ej({ id: "ej-2", agente: "claude", estado: "error", fin: 90_000 })], 90_000, LIMIAR, 0);
  assert.deepEqual(tipos(r.avisos), [["error", "ej-2"]]);
  assert.equal(r.avisos[0].duracionMs, 90_000);
  // cancelado por ele: sem aviso
  foto = detectarAvisosOrquestacion(null, [ej()], 1000, LIMIAR, 0).estados;
  r = detectarAvisosOrquestacion(foto, [ej({ estado: "cancelado", fin: MIN })], MIN, LIMIAR, 0);
  assert.equal(r.avisos.length, 0);
});

test("arranque não avisa do passado; execução que nasce e acaba entre polls avisa", () => {
  const velhas = [ej({ estado: "terminado", fin: 100 }), ej({ id: "ej-2", estado: "error", fin: 200 }),
    ej({ id: "ej-3", ultima_actividad: 0 })];
  const primeira = detectarAvisosOrquestacion(null, velhas, 60 * MIN, LIMIAR, 60 * MIN);
  assert.equal(primeira.avisos.length, 0);   // nem terminado/falhou antigos, nem o parado há uma hora
  // continua parado sem se mexer: continua sem avisar (já estava assim ao abrir)
  let r = detectarAvisosOrquestacion(primeira.estados, velhas, 61 * MIN, LIMIAR, 60 * MIN);
  assert.equal(r.avisos.length, 0);
  // mexeu-se e voltou a parar: agora sim
  r = detectarAvisosOrquestacion(r.estados, [ej({ id: "ej-3", ultima_actividad: 62 * MIN })], 62 * MIN, LIMIAR, 60 * MIN);
  assert.equal(r.avisos.length, 0);
  r = detectarAvisosOrquestacion(r.estados, [ej({ id: "ej-3", ultima_actividad: 62 * MIN })], 73 * MIN, LIMIAR, 60 * MIN);
  assert.deepEqual(tipos(r.avisos), [["parado", "ej-3"]]);
  // nasceu e acabou entre duas consultas (fin depois do arranque da vigia): avisa; fin antigo, não
  const foto = detectarAvisosOrquestacion(null, [], 1000, LIMIAR, 1000).estados;
  r = detectarAvisosOrquestacion(foto, [ej({ estado: "terminado", inicio: 2000, fin: 3000, duracion_ms: 1000 })], 4000, LIMIAR, 1000);
  assert.deepEqual(tipos(r.avisos), [["terminado", "ej-1"]]);
  r = detectarAvisosOrquestacion(foto, [ej({ estado: "terminado", inicio: 0, fin: 500, duracion_ms: 500 })], 4000, LIMIAR, 1000);
  assert.equal(r.avisos.length, 0);
});

test("parado: dispara uma vez passado o limiar, limpa ao mexer e pode disparar outra vez", () => {
  let foto = detectarAvisosOrquestacion(null, [ej()], 0, LIMIAR, 0).estados;
  let r = detectarAvisosOrquestacion(foto, [ej()], LIMIAR - 1, LIMIAR, 0);
  assert.equal(r.avisos.length, 0);
  r = detectarAvisosOrquestacion(r.estados, [ej({ atencion: true })], LIMIAR + 1, LIMIAR, 0);
  assert.deepEqual(tipos(r.avisos), [["parado", "ej-1"]]);
  assert.equal(r.avisos[0].paradoMs, LIMIAR + 1);
  assert.equal(r.avisos[0].atencion, true);
  foto = r.estados;
  r = detectarAvisosOrquestacion(foto, [ej()], LIMIAR + 5 * MIN, LIMIAR, 0);
  assert.equal(r.avisos.length, 0);   // sem repetir a cada poll
  // atividade nova limpa; parar outra vez avisa outra vez
  r = detectarAvisosOrquestacion(r.estados, [ej({ ultima_actividad: 20 * MIN })], 20 * MIN, LIMIAR, 0);
  assert.equal(r.avisos.length, 0);
  r = detectarAvisosOrquestacion(r.estados, [ej({ ultima_actividad: 20 * MIN })], 31 * MIN, LIMIAR, 0);
  assert.deepEqual(tipos(r.avisos), [["parado", "ej-1"]]);
  // sem ultima_actividad (ponte antiga): conta desde o início
  foto = detectarAvisosOrquestacion(null, [ej({ ultima_actividad: undefined })], 0, LIMIAR, 0).estados;
  r = detectarAvisosOrquestacion(foto, [ej({ ultima_actividad: undefined })], LIMIAR + 1, LIMIAR, 0);
  assert.deepEqual(tipos(r.avisos), [["parado", "ej-1"]]);
});

test("duração e texto do aviso em português, curtos e com o agente", () => {
  assert.equal(duracionAvisoOrquestacion(45_000), "45 s");
  assert.equal(duracionAvisoOrquestacion(4 * MIN), "4 min");
  assert.equal(duracionAvisoOrquestacion(65 * MIN), "1 h 05 min");
  assert.equal(duracionAvisoOrquestacion(null), "0 s");
  const texto = aviso => JSON.parse(JSON.stringify(textoAvisoOrquestacion(aviso)));
  assert.deepEqual(texto({ tipo: "terminado", agente: "codex", titulo: "Revisar o editor", duracionMs: 4 * MIN }),
    { titulo: "Codex terminou em 4 min", cuerpo: "Revisar o editor — Revisar o resultado" });
  assert.deepEqual(texto({ tipo: "error", agente: "claude", titulo: "Arranjar o login", duracionMs: 90_000 }),
    { titulo: "Claude falhou após 2 min", cuerpo: "Arranjar o login" });
  assert.deepEqual(texto({ tipo: "parado", agente: "gemini", titulo: "Migrar a base", paradoMs: 12 * MIN, atencion: true }),
    { titulo: "Gemini está parado há 12 min", cuerpo: "Migrar a base — pode estar esperando você" });
});

test("vigia só no programa, preferência desligada silencia sem perder a foto, clique abre a Orquestração", () => {
  const vigia = funcion("vigilarAvisosOrquestacion") + funcion("iniciarAvisosOrquestacion") + funcion("emitirAvisoOrquestacion");
  assert.match(vigia, /if \(!window\.codestudioNativo \|\| consultandoAvisosOrquestacion\) return;/);
  assert.match(vigia, /if \(!window\.codestudioNativo \|\| relojAvisosOrquestacion\) return;/);
  assert.match(vigia, /solicitarPuenteIde\("\/orquestacion\/ejecuciones"/);
  assert.match(vigia, /setInterval\(\(\) => void vigilarAvisosOrquestacion\(\), 15_000\)/);
  // a foto guarda-se antes do guarda da preferência: desligado não solta avisos velhos ao religar
  assert.ok(vigia.indexOf("estadosAvisosOrquestacion = estados;") <
    vigia.indexOf("if (opciones.avisosOrquestacion !== false)"));
  assert.match(vigia, /new Notification\(titulo,\s*\n?\s*\{ body: cuerpo, tag: "orquestacion-" \+ aviso\.id \+ "-" \+ aviso\.tipo \}\)/);
  assert.match(vigia, /notificacion\.onclick = \(\) => \{ window\.focus\(\); cambiarVista\("orquestacion"\); notificacion\.close\(\); \};/);
  assert.match(vigia, /avisarEscritorio\(/);   // também entra no sino de notificações
  // arranca com o escritório do programa e as preferências têm padrão ligado + 10 min, só no programa
  assert.match(HTML, /setInterval\(comprobarPuenteEscritorio, 30000\);\n        iniciarAvisosOrquestacion\(\);/);
  assert.match(HTML, /avisosOrquestacion: true, paradoOrquestacionMin: 10/);
  assert.match(HTML, /if \(window\.codestudioNativo\) \{\n          const orquestacion = seccion\(t\("Orquestração"\)\);/);
  assert.match(HTML, /campo\(orquestacion, "avisosOrquestacion",\n            t\("Avisar quando um agente terminar, falhar ou ficar parado"\), "checkbox"\);/);
  assert.match(HTML, /campo\(orquestacion, "paradoOrquestacionMin",\n            t\("Avisar se ficar parado por \(minutos\)"\), "number", \[1, 120, 1\]\);/);
});

test("servidor expõe ultima_actividad e move-a com a atividade real, sem mudar rotas", () => {
  assert.match(SERVIDOR, /ultima_actividad: "n"/);                       // campo guardado
  assert.match(SERVIDOR, /"fin", "duracion_ms", "ultima_actividad", "rama"/);   // campo público novo
  assert.match(SERVIDOR, /inicio: ahoraEj, ultima_actividad: ahoraEj/);  // nasce com a execução
  assert.match(SERVIDOR, /x\.ultima_actividad = x\.fin;/);               // terminar/falhar/cancelar
  assert.match(SERVIDOR, /actualizarEj\(id, \{ texto: t\.slice\(0, MAX_OLLAMA_GUARDADO\), ultima_actividad: ultimoGuardado \}\)/);
  assert.match(SERVIDOR, /actualizarEj\(id, \{ ultima_actividad: vivo\.actividadGuardada \}\)/);   // saída direta
  assert.match(SERVIDOR, /const actividadOrca = Number\(agente\.updatedAt\)/);                     // Orca
  assert.match(SERVIDOR, /ej\.ultima_actividad = Math\.max\(ej\.ultima_actividad \|\| 0,/);       // nunca retrocede
});

test("traduções ES dos textos novos", () => {
  for (const clave of ["{agente} terminou em {duracao}", "{agente} falhou após {duracao}",
    "{agente} está parado há {duracao}", "pode estar esperando você", "{n} s", "{n} min", "{h} h {m} min",
    "Avisar quando um agente terminar, falhar ou ficar parado", "Avisar se ficar parado por (minutos)"])
    assert.equal(typeof ES[clave], "string", clave);
});
