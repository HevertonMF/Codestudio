import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const panel = html.slice(html.indexOf("function crearOrquestacion("));
function nodo(tipo, texto = "") {
  return { tipo, textContent: texto, hijos: [], dataset: {}, elements: [], style: { setProperty() {} },
    toggleAttribute() {}, setAttribute() {}, remove() { this.eliminado = true; },
    append(...hijos) { this.hijos.push(...hijos); },
    replaceChildren(...hijos) { this.hijos = hijos; } };
}
const todos = n => [n, ...n.hijos.flatMap(todos)];
const textos = n => todos(n).map(h => h.textContent).join(" ");
const buscar = (n, texto) => todos(n).find(h => h.textContent === texto);
const boton = (texto, click) => ({ ...nodo("button", texto), click });
function entorno(...nombres) {
  const contexto = { nodo, svg: nodo, t: x => x, comoLista: x => x || [], fecha: String, idiomaActual: "pt",
    botonPanel: boton, botonEnviar: boton, estadoLocal: nodo, conectarVozIde() {}, serieNodo: 0,
    nombreAgente: id => id === "groq" ? "Groq" : "Codex", trabajadores: ["codex", "groq"],
    opciones: (n, lista, valor) => { n.value = valor; }, consultarEjecuciones() {}, consultarEquipe() {},
    errorOrquestacion: e => { throw e; }, solicitudes: [],
    pedirPuente: async (ruta, { datos }) => {
      contexto.solicitudes.push({ ruta, datos });
      return { flujo: { id: "f" }, encolado: true };
    }, abrirHistorial() {} };
  for (const nombre of nombres) {
    const fuente = panel.match(new RegExp("        (?:async )?function " + nombre + "\\([^]*?\\n        }"))[0];
    runInNewContext(fuente, contexto);
  }
  return contexto;
}

test("Groq muestra el estado, el detalle y la cuota del puente", () => {
  const c = entorno("pintarNodos", "identidad", "textoCuota");
  const groq = runInNewContext(panel.slice(panel.indexOf("const SIMBOLOS_AGENTES"), panel.indexOf("// Las versiones del puente")) + "agentes.groq");
  assert.ok(groq.simbolo.trazo);
  assert.match(panel, /const trabajadores = .*"groq"/);
  groq.tipo = "groq";
  groq.principal = nodo("button");
  Object.assign(c, { agentes: { groq }, datos: { tareas: [] }, esMuse: () => false, avisoCuota: () => "",
    document: { body: { classList: { contains: () => true } } }, estados: { inactivo: "Inativo" },
    porAgente: () => ({ estado: "inactivo", detalle: "sem chave", cuotas: [{ restante: 42 }] }),
    t: (x, v) => x.replace("{porcentaje}", v?.porcentaje) });
  for (let i = 0; i < 2; i++) {
    c.pintarNodos();
    assert.match(textos(groq.principal), /Groq Grátis · textos, revisão e testes 42%.*Inativo · sem chave/);
  }
});

test("el plan conserva dependencias y envía el piloto solo con jefe", async () => {
  const c = entorno("campo", "montarPlanoEquipe", "textoPresupuesto", "textoPresupuestoJefe", "ejecutarFlujoDialogo");
  for (const chefe of ["groq", "muse", null]) {
    const plan = { chefe, local: !chefe, resumen: "Plan", paralelo: !!chefe, pasos: [
      { agente: "groq", instruccion: "Texto" }, { agente: "codex", instruccion: "Editar", criterio: "Visible", depende_de: [1] }] };
    for (let i = 0; i < 2; i++) {
      const editor = c.montarPlanoEquipe({ plan, proyecto: "p" });
      const piloto = buscar(editor, "Piloto automático");
      if (chefe) {
        assert.match(textos(editor), /Critério de aceite · Visible Depende de · 1/);
        assert.ok(buscar(editor, chefe === "groq" ? "Plano do Groq" : "Plano do Muse"));
        assert.equal(piloto.hijos[0].checked, true);
        piloto.hijos[0].checked = !i;
      } else assert.equal(piloto, undefined);
      await editor.onsubmit({ preventDefault() {} });
      const { ruta, datos } = c.solicitudes.at(-1);
      assert.equal(ruta, "/flujos/ejecutar");
      assert.equal(datos.chefe, chefe ? true : undefined);
      assert.equal(datos.piloto, chefe ? !i : undefined);
      if (chefe) assert.equal(c.solicitudes.at(-2).datos.pasos[1].depende_de[0], 1);
    }
  }
});

test("rondas, presupuesto y decisión manual conservan el borrador al actualizar", async () => {
  const c = entorno("pintarJefe", "campo");
  for (const aplicar of [true, false]) {
    const vista = { seguimiento: nodo(), propuesta: nodo() };
    const decisiones = ["aceitar", "corrigir", "reatribuir", "novo_passo", "concluir"].map(decision =>
      ({ paso: 1, decision, motivo: "Motivo", agente: "groq" }));
    const flujo = { id: "e", chefe: { origen: "groq", rodada: 5, decisiones, pendiente: decisiones[1],
      presupuesto: { usado: { intentos: 5, agentes: ["groq"], tiempo_ms: 60000 }, limite: { max_intentos: 8 } } } };
    const pintar = () => c.pintarJefe(vista, flujo, [{ agente: "codex", entrega: "Informe" }]);
    pintar();
    buscar(vista.propuesta, "Ajustar instrução").hijos[0].value = "Ajuste";
    pintar();
    assert.match(textos(vista.seguimiento), /5\/8.*1\/120.*Agentes usados.*sem limite.*Informe.*aceitou.*pediu correção.*passou.*contratou.*concluiu.*Motivo/);
    await buscar(vista.propuesta, aplicar ? "Aplicar" : "Descartar").click();
    const { ruta, datos } = c.solicitudes.at(-1);
    assert.equal(ruta, "/chefe/decidir");
    assert.equal(datos.ejecucion_flujo, "e");
    assert.equal(datos.aplicar, aplicar);
    assert.equal(datos.instruccion, aplicar ? "Ajuste" : undefined);
  }
});

test("las instancias temporales no duplican nodos ni dejan conexiones", () => {
  const c = entorno("pintarInstancias");
  Object.assign(c, { temporales: new Map(), plano: nodo(), conexiones: nodo(), identidad: (_, nombre) => nodo("span", nombre),
    agentes: { codex: { actual: { x: 0 }, boton: { offsetWidth: 244 } } }, activa: i => i.estado === "trabajando" });
  const instancia = { agente: "codex", rotulo: "Codex 2", ejecucion_id: "2", estado: "trabajando" };
  const pintar = () => c.pintarInstancias([{ chefe: { origen: "groq" }, instancias: [instancia] }]);
  pintar();
  pintar();
  assert.equal(c.temporales.get("2").origen, "groq");
  assert.match(textos(c.plano), /Codex 2/);
  instancia.estado = "terminado";
  pintar();
  pintar();
  for (const contenedor of [c.plano, c.conexiones]) {
    assert.equal(contenedor.hijos.length, 1);
    assert.ok(contenedor.hijos[0].eliminado);
  }
});
