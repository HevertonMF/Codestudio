// Pendências com ação clara (item 1 das melhorias da Orquestração): cálculo puro a partir dos estados
// guardados (scripts/orquestracion_ejecutar.mjs) + a lista no topo da aba e os selos na tela.
// Sem HOME real: o cálculo recebe o estado fabricado; a tela é conferida no código real, como em
// orquestacion_telas.test.mjs.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { pendenciasOrquestacion } from "../scripts/orquestracion_ejecutar.mjs";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const panel = html.slice(html.indexOf("      function crearOrquestacion("), html.indexOf("      let sincronizarOrquestacion;"));
const es = JSON.parse(readFileSync(new URL("../datos/interfaz_es.json", import.meta.url), "utf8"));

const vacio = () => ({ ejecuciones: [], flujos_ejec: [], revisiones_equipo: [] });
const ej = (extra = {}) => ({ id: "ej-1", agente: "claude", titulo: "Tarefa", estado: "terminado", inicio: 1000, ...extra });
const grupo = (id, estados, extra = {}) => estados.map((estado, i) => ej({
  id: `${id}-${i}`, grupo_equipo: id, pedido_equipo: `Pedido ${id}`, paso: i, inicio: 1000 + i, estado, ...extra,
}));

test("ejecución suelta: cada estado se reduce a su acción clara", () => {
  const casos = { iniciando: "esperando", trabajando: "esperando", terminado: "revisar", error: "error" };
  for (const [estado, accion] of Object.entries(casos)) {
    const [p] = pendenciasOrquestacion({ ...vacio(), ejecuciones: [ej({ estado })] });
    assert.equal(p.accion, accion, estado);
    assert.equal(p.tipo, "ejecucion");
    assert.equal(p.agente, "claude");
  }
  // cancelada: nada que hacer, no sale
  assert.deepEqual(pendenciasOrquestacion({ ...vacio(), ejecuciones: [ej({ estado: "cancelado" })] }), []);
});

test("grupo en paralelo sin revisión: esperando, fallo o revisar según las entregas", () => {
  const accion = estados => pendenciasOrquestacion({ ...vacio(), ejecuciones: grupo("pa-a", estados) })[0]?.accion;
  assert.equal(accion(["terminado", "trabajando"]), "esperando");
  assert.equal(accion(["terminado", "error"]), "error");
  assert.equal(accion(["terminado", "terminado"]), "revisar");
  assert.equal(accion(["cancelado", "cancelado"]), undefined);
  // la sustituida no cuenta: manda el último intento
  const intentos = [...grupo("pa-b", ["error"]), ej({ id: "pa-b-nuevo", grupo_equipo: "pa-b", pedido_equipo: "Pedido", estado: "terminado", reemplaza: "pa-b-0" })];
  assert.equal(pendenciasOrquestacion({ ...vacio(), ejecuciones: intentos })[0].accion, "revisar");
});

test("con revisión manda la revisión: conflicto, error, esperando, aprobar, revisar, aprobada fuera", () => {
  const conRevision = revision => pendenciasOrquestacion({
    ...vacio(), ejecuciones: grupo("pa-a", ["terminado", "terminado"]),
    revisiones_equipo: [{ grupo: "pa-a", rama: "orq-x", inicio: 2000, ...revision }],
  })[0]?.accion;
  assert.equal(conRevision({ estado: "conflicto", conflictos: ["a.js"] }), "conflicto");
  assert.equal(conRevision({ estado: "error", error: "revision_merge" }), "error");
  assert.equal(conRevision({ estado: "reuniendo" }), "esperando");
  assert.equal(conRevision({ estado: "terminado", revision_estado: "consultando" }), "esperando");
  assert.equal(conRevision({ estado: "terminado", revision_estado: "corrigiendo" }), "esperando");
  assert.equal(conRevision({ estado: "terminado", pruebas: "aprobadas", revision_estado: "concluida" }), "aprobar");
  assert.equal(conRevision({ estado: "terminado", pruebas: "aprobadas", revision_estado: "parecer" }), "aprobar");
  assert.equal(conRevision({ estado: "terminado", pruebas: "aprobadas", revision_estado: "parecer", ajuste: "muda isto" }), "revisar");
  assert.equal(conRevision({ estado: "terminado", pruebas: "fallaron", revision_estado: "parecer" }), "revisar");
  assert.equal(conRevision({ estado: "terminado", pruebas: "aprobadas", revision_estado: "concluida", aprobada: 123 }), undefined);
});

test("flujo en secuencia y sin duplicar pasos ni correcciones", () => {
  const flujo = estado => ({ id: "fe-1", nombre: "Fluxo", estado, inicio: 500, pasos: ["ej-paso"], definicion: [] });
  for (const [estado, accion] of Object.entries({ ejecutando: "esperando", error: "error", terminado: "revisar" })) {
    const lista = pendenciasOrquestacion({ ...vacio(), flujos_ejec: [flujo(estado)],
      ejecuciones: [ej({ id: "ej-paso", ejecucion_flujo: "fe-1", estado: "error" })] });
    assert.deepEqual(lista.map(p => [p.tipo, p.accion]), [["flujo", accion]], estado);
  }
  assert.deepEqual(pendenciasOrquestacion({ ...vacio(), flujos_ejec: [flujo("cancelado")] }), []);
  // la corrección de una revisión no sale suelta: sale por su grupo
  const lista = pendenciasOrquestacion({ ...vacio(),
    ejecuciones: [...grupo("pa-a", ["terminado"]), ej({ id: "ej-corr", revision_equipo: "pa-a", estado: "error" })],
    revisiones_equipo: [{ grupo: "pa-a", estado: "terminado", pruebas: "fallaron", correccion: "ej-corr" }] });
  assert.deepEqual(lista.map(p => p.id), ["pa-a"]);
});

test("orden: conflictos y fallos, revisiones, aprobaciones, esperando; dentro, lo más antiguo", () => {
  const estado = { ...vacio(),
    ejecuciones: [
      ej({ id: "ej-espera", estado: "trabajando", inicio: 10 }),
      ej({ id: "ej-aprobar-grupo", grupo_equipo: "pa-ap", pedido_equipo: "Aprovar isto", estado: "terminado", inicio: 20 }),
      ej({ id: "ej-revisar", estado: "terminado", inicio: 30 }),
      ej({ id: "ej-error-nuevo", estado: "error", inicio: 40 }),
      ej({ id: "ej-error-viejo", estado: "error", inicio: 5 }),
      ej({ id: "ej-conflicto", grupo_equipo: "pa-co", pedido_equipo: "Conflito aqui", estado: "terminado", inicio: 50 }),
    ],
    revisiones_equipo: [
      { grupo: "pa-ap", estado: "terminado", pruebas: "aprobadas", revision_estado: "concluida" },
      { grupo: "pa-co", estado: "conflicto", conflictos: ["x.js"], agente: "codex" },
    ] };
  assert.deepEqual(pendenciasOrquestacion(estado).map(p => [p.id, p.accion]), [
    ["pa-co", "conflicto"], ["ej-error-viejo", "error"], ["ej-error-nuevo", "error"],
    ["ej-revisar", "revisar"], ["pa-ap", "aprobar"], ["ej-espera", "esperando"],
  ]);
});

test("la vista del panel añade pendencias sin quitar nada de lo que ya devolvía", () => {
  const orq = readFileSync(new URL("../scripts/orquestracion.mjs", import.meta.url), "utf8");
  assert.match(orq, /pendencias: pendenciasOrquestacion\(e\)/);
  assert.match(orq, /return \{ agentes: \[code, \.\.\.agentes\], tareas, posiciones: e\.posiciones, registro:/);
});

test("la lista va a la izquierda bajo los atajos, grande y clicable, y el clic lleva a la entrega", () => {
  assert.match(panel, /<section class="orq-pendencias orq-vidrio" data-orq-pendencias hidden/);
  assert.ok(panel.indexOf("data-orq-pendencias") < panel.indexOf("orq-atajos"), "antes de los atajos en el HTML");
  assert.match(panel, /function pintarPendencias\(\)/);
  assert.match(panel, /pintarPendencias\(\);/);
  assert.match(panel, /if \(p\.tipo === "equipo"\) abrirEquipe\(boton, p\.id\);\s+else abrirEjecucion\(p\.id, p\.tipo === "flujo", boton\);/);
  assert.match(panel, /Sem pendências\. Tudo em dia\./);
  // letra grande, objetivo grande y foco visible; el estado va en texto, no solo en color
  assert.match(html, /\.es-programa #orquestacion \.orq-pendencia \{[^}]*min-height:52px[^}]*font-size:17px/s);
  assert.match(html, /\.es-programa #orquestacion \.orq-pendencia:focus-visible \{ outline:3px solid/);
  assert.match(panel, /nodo\("span", t\(accionesPendencia\[p\.accion\]\), "orq-pendencia-accion"\)/);
});

test("cada entrega/ejecución muestra su sello, solo en el programa", () => {
  assert.match(panel, /function selloPendencia\(accion\) \{\s+if \(!document\.body\.classList\.contains\("es-programa"\)/);
  assert.match(panel, /selloPendencia\(pendenciaDe\(item\.id\) \|\| accionDeEstado\(item\.estado\)\)/);       // detalle
  assert.match(panel, /selloPendencia\(pendenciaDe\(conversa\.id\)\)/);                                          // entrega del equipo
  assert.match(panel, /selloPendencia\(pendenciaDe\(e\.id\) \|\| accionDeEstado\(e\.estado\)\)/);                // historial
  assert.match(panel, /selloPendencia\(accionDeEstado\(paso\.estado\)\)/);                                      // paso del equipo
  assert.match(panel, /function pintarPendencias\(\) \{\s+const caja = control\("pendencias"\), etiqueta = etiquetaPendencias;\s+if \(!document\.body\.classList\.contains\("es-programa"\) \|\| !datos\) \{\s+caja\.hidden = true; etiqueta\.hidden = true; return;\s+\}/);
  for (const rotulo of ["Resolver conflito", "Falhou: ver erro", "Revisar o resultado", "Aprovar", "Aguardando agente"])
    assert.ok(panel.includes(`"${rotulo}"`), rotulo);
});

test("textos nuevos con traducción al español", () => {
  for (const rotulo of ["Pendências", "Resolver conflito", "Falhou: ver erro", "Revisar o resultado",
    "Aprovar", "Aguardando agente", "Sem pendências. Tudo em dia.", "Pendências: {cuantas}",
    "Recolher", "Recolher pendências", "Mostrar pendências"])
    assert.equal(typeof es[rotulo], "string", rotulo);
});

// Item 7: el panel vacío tapaba el nodo «Claude Code» (print del Heverton). Sin pendencias solo
// queda la etiqueta junto a los contadores; con pendencias el panel abre a la izquierda, bajo
// los botones +/registro, recogible, sin tapar los nodos.
test("sin pendencias no hay panel: solo la etiqueta junto a los contadores", () => {
  // la etiqueta vive dentro del resumen (Na fila/Delegando/...) y sobrevive a su repintado
  assert.match(panel, /<div class="orq-resumen orq-vidrio" data-orq-resumen hidden>\s+<button type="button" class="orq-pendencias-etiqueta" data-orq-pendencias-etiqueta/);
  assert.match(panel, /resumen\.prepend\(etiquetaPendencias\)/);
  // la referencia se toma una vez: después de resumen.replaceChildren buscarla da null
  assert.match(panel, /const etiquetaPendencias = control\("pendencias-etiqueta"\);/);
  // solo en el programa: en la web ni se vuelve a poner tras el repintado
  assert.match(panel, /if \(document\.body\.classList\.contains\("es-programa"\)\)\s+resumen\.prepend/);
  // el panel solo se abre con pendencias y sin recoger; la etiqueta dice cuántas hay
  assert.match(panel, /const abierta = lista\.length > 0 && !pendenciasRecogidas;\s+caja\.hidden = !abierta;/);
  assert.match(panel, /etiqueta\.textContent = t\("Pendências: \{cuantas\}", \{ cuantas: lista\.length \}\);/);
  assert.match(panel, /etiqueta\.dataset\.hay = lista\.length \? "si" : "no";/);
  // etiqueta legible y clicable aunque el resumen no reciba clics
  assert.match(html, /\.es-programa #orquestacion \.orq-pendencias-etiqueta \{[^}]*pointer-events:auto[^}]*font-size:15px[^}]*font-weight:700/s);
  assert.match(html, /\.es-programa #orquestacion \.orq-pendencias-etiqueta:focus-visible \{ outline:3px solid/);
  // con 0, el clic no abre panel muerto: avisa que está todo al día
  assert.match(panel, /if \(!lista\.length\) \{ indicar\(t\("Sem pendências\. Tudo em dia\."\)\); return; \}/);
});

test("con pendencias el panel va a la izquierda bajo los atajos, recogible y con scroll propio", () => {
  const caja = html.match(/\.es-programa #orquestacion \.orq-pendencias \{([^}]*)\}/s)[1];
  assert.match(caja, /top:166px; left:14px;/);            // bajo +/registro (78 + 36 + 8 + 36 + 8)
  assert.doesNotMatch(caja, /left:50%|translate/);          // ya no centrado sobre el dibujo
  assert.match(caja, /width:min\(380px,calc\(100% - 28px\)\)/);
  assert.match(caja, /max-height:min\(560px,calc\(100% - 230px\)\); overflow:auto;/);
  // botón Recolher visible en la cabecera, grande y con foco; la etiqueta también recoge/muestra
  assert.match(panel, /data-orq-pendencias-recoger\s+aria-expanded="true" data-i18n="Recolher"/);
  assert.match(html, /\.es-programa #orquestacion \.orq-pendencias-recoger \{[^}]*min-height:44px[^}]*font-size:16px/s);
  assert.match(panel, /control\("pendencias-recoger"\)\.onclick = \(\) => \{\s+pendenciasRecogidas = true;/);
  assert.match(panel, /pendenciasRecogidas = !pendenciasRecogidas;/);
  assert.match(panel, /etiqueta\.setAttribute\("aria-expanded", String\(abierta\)\);/);
  // recogido, una pendencia nueva reabre el panel; la misma lista no
  assert.match(panel, /if \(pendenciasRecogidas && lista\.some\(p => !idsAlRecoger\.has\(p\.id\)\)\) pendenciasRecogidas = false;/);
  assert.match(panel, /idsAlRecoger = new Set\(lista\.map\(p => p\.id\)\);/);
});
