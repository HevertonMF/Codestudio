import test, { after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { setTimeout as esperar } from "node:timers/promises";
import { planearConChefe, decidirChefe, relatorioParaChefe, pideEdicionPaso } from "../scripts/orquestracion_chefe.mjs";

const casa = fs.mkdtempSync(path.join(os.tmpdir(), "chefe-"));
process.env.HOME = casa;
process.env.XDG_CONFIG_HOME = path.join(casa, ".config");
process.env.GROQ_API_KEY = "gsk_simulada";
process.env.CODESTUDIO_ORQ_INTERVALO = "20";
process.env.PATH = casa + ":" + process.env.PATH;
fs.writeFileSync(path.join(casa, "codex"), "#!/bin/sh\nexit 0\n", { mode: 0o755 });
after(() => fs.rmSync(casa, { recursive: true, force: true }));
const { atenderEjecuciones } = await import("../scripts/orquestracion_ejecutar.mjs");
const { leerGuardado } = await import("../scripts/orquestracion.mjs");
const paso = { agente: "groq", instruccion: "Redacta" };
const plan = { resumen: "Plan", pasos: [paso, { ...paso, criterio: "texto", depende_de: [1] }] };
const cerrado = () => { throw Error("sin_muse"); };

test("plan dividido con criterios, Muse primero y Groq de reserva", async () => {
  const r = await planearConChefe("x".repeat(350), {}, { preguntarMuse: () => JSON.stringify(plan) });
  assert.deepEqual(r.plan, { ...plan, chefe: "muse" });
  const g = await planearConChefe("prueba", {}, { preguntarMuse: cerrado, pedirGroq: () => ({ texto: JSON.stringify(plan) }) });
  assert.equal(g.plan.chefe, "groq");
});

test("un solo paso para pedido largo exige otra propuesta y después división por papeles", async () => {
  let n = 0;
  const r = await planearConChefe("x".repeat(301), "", { preguntarMuse: () => {
    n++;
    return JSON.stringify({ resumen: "x", pasos: [paso] });
  } });
  assert.equal(n, 2);
  assert.deepEqual(r.plan.pasos.map(p => p.agente), ["codex", "groq", "groq", "codex", "gemini"]);
});

test("dos decisiones inválidas solo permiten aceptar una entrega terminada", async () => {
  let n = 0;
  const opciones = { preguntarMuse: () => { n++; return '{"decision":"corrigir"}'; } };
  assert.equal((await decidirChefe({ estado: "terminado" }, opciones)).decision, "aceitar");
  await assert.rejects(decidirChefe({ estado: "error" }, opciones), /chefe/);
  assert.equal(n, 4);
});

// el jefe ve el comienzo de la entrega y su tamaño (no un resumen del Groq, que hacía todo parecer «solo un resumen»)
test("informe recortado: comienzo de la entrega larga y su tamaño", async () => {
  const largo = "z".repeat(4000);
  const r = await relatorioParaChefe({ pedido: largo, plan, paso: 1, estado: "terminado", entrega: largo, stat: largo },
    { pedirGroq: () => { throw new Error("no debería resumir"); } });
  assert.deepEqual([r.pedido.length, r.stat.length], [1500, 2000]);
  assert.ok(r.entrega.startsWith("z".repeat(1300)));
  assert.match(r.entrega, /la entrega completa tiene 4000 caracteres\]$/);
});

let decisiones, informes;
globalThis.fetch = async (url, opciones) => {
  if (url.startsWith("http://127.0.0.1:")) return cerrado();
  assert.equal(new URL(url).hostname, "api.groq.com");
  const mensaje = JSON.parse(opciones.body).messages[0].content;
  let content = "entrega";
  if (mensaje.startsWith("Valida")) {
    informes.push(JSON.parse(mensaje.split("\n")[1]));
    content = JSON.stringify({ motivo: "verificado", ...decisiones.shift() });
  }
  return Response.json({ choices: [{ message: { content } }] });
};

const proyectos = {};
async function ruta(nombre, datos) {
  let resultado;
  await atenderEjecuciones({ proyectos: () => proyectos, confiable: id => id === "pruebas", req: { method: datos ? "POST" : "GET" }, ruta: "/pc/orquestacion/" + nombre,
    leerCuerpo: () => datos, responder: (status, cuerpo) => { resultado = { status, cuerpo }; } });
  assert.equal(resultado?.status, 200, JSON.stringify(resultado));
  return resultado.cuerpo;
}
async function iniciar(pasos, respuestas, cambios = {}) {
  decisiones = respuestas;
  informes = [];
  const { flujo } = await ruta("flujos", { accion: "guardar", nombre: "Prueba", pasos });
  const r = await ruta("flujos/ejecutar", { id: flujo.id, tarea: "prueba", chefe: true, ...cambios });
  return r.ejecucion_flujo;
}
async function hasta(id, pendiente = false) {
  let f;
  for (let n = 0; n < 500; n++) {
    f = (await ruta("flujos/ejecuciones")).find(x => x.id === id);
    if (f.estado !== "ejecutando" || (pendiente && f.chefe.pendiente)) return f;
    await esperar(20);
  }
  assert.fail(JSON.stringify(f));
}
const aceptar = { decision: "aceitar" }, concluir = { decision: "concluir", resumen: "listo" };
const corregir = { decision: "corrigir", instruccion: "corrige" };

test("Groq sin proyecto en chat y flujo supervisado acepta, avanza y concluye", async () => {
  const chat = await ruta("chat", { agente: "groq", mensajes: [{ role: "user", content: "hola" }] });
  assert.equal(chat.respuesta, "entrega");
  const f = await hasta(await iniciar([paso, paso], [aceptar, concluir]));
  assert.equal(f.estado, "terminado");
  assert.equal(f.informe, "listo");
  assert.equal(f.chefe.origen, "groq");
  assert.deepEqual(f.chefe.decisiones.map(d => d.paso), [1, 2]);
  assert.equal(f.chefe.presupuesto.limite.max_intentos, 10);
});

test("sin piloto espera la aprobación de la persona", async () => {
  const id = await iniciar([paso], [concluir], { piloto: false });
  const f = await hasta(id, true);
  assert.equal(f.chefe.pendiente.decision, "concluir");
  const final = await ruta("chefe/decidir", { ejecucion_flujo: id, aplicar: true });
  assert.equal(final.estado, "terminado");
  assert.equal(final.chefe.pendiente, undefined);
});

test("límite de intentos impide relanzar y deja informe", async () => {
  const f = await hasta(await iniciar([paso], [corregir], { presupuesto: { max_intentos: 1 } }));
  assert.equal(f.error, "presupuesto:intentos");
  assert.match(f.informe, /Pendentes: 1/);
});

test("sin jefe conserva ejecución clásica", async () => {
  const f = await hasta(await iniciar([paso, paso], [], { chefe: false }));
  assert.equal(f.estado, "terminado");
  assert.equal(f.pasos.length, 2);
  assert.equal(f.chefe, undefined);
  assert.equal(informes.length, 0);
});

const editar = { agente: "codex", instruccion: "crea" };
function simularCodex(codigo) {
  fs.writeFileSync(path.join(casa, "codex"), '#!/bin/sh\nif [ "$1" != "exec" ]; then echo 1; exit 0; fi\npedido=$(cat)\n' + codigo, { mode: 0o755 });
}

test("un secreto impide el commit y se corrige en el mismo worktree sin enviarlo", async () => {
  const secreto = "gsk_" + "A".repeat(30);
  simularCodex('if [ -f dato ]; then echo limpio > dato; else echo ' + secreto + ' > dato; fi');
  const id = await iniciar([editar], [corregir, concluir], { proyecto: "ninguno" });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  const tareas = leerGuardado().ejecuciones.filter(e => e.ejecucion_flujo === id);
  assert.equal(tareas.length, 2);
  assert.equal(tareas[0].worktree, tareas[1].worktree);
  assert.match(informes[0].verificacion.error, /dato:1:groq/);
  assert.ok(!JSON.stringify(informes).includes(secreto));
  assert.equal(fs.readFileSync(path.join(f.ruta, "dato"), "utf8").trim(), "limpio");
});

test("contrata en rama separada e integra las dos entregas", async () => {
  simularCodex('echo hecho > "$(echo "$pedido" | head -1)"');
  const contratar = { decision: "novo_passo", agente: "codex", instruccion: "extra", paralelo: true };
  const id = await iniciar([editar, { ...editar, instruccion: "principal" }], [contratar, aceptar, concluir], { proyecto: "ninguno" });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  const ejecuciones = leerGuardado().ejecuciones.filter(e => e.ejecucion_flujo === id);
  const extra = ejecuciones.find(e => e.id === f.instancias[0].ejecucion_id);
  assert.notEqual(extra.worktree, f.worktree);
  assert.equal(extra.base_sha, execFileSync("git", ["rev-parse", "HEAD~2"], { cwd: f.ruta, encoding: "utf8" }).trim());
  for (const archivo of ["principal", "extra"]) assert.ok(fs.existsSync(path.join(f.ruta, archivo)));
});

test("conflicto de integración vuelve al jefe y se corrige en la rama contratada", async () => {
  simularCodex('case "$pedido" in crea*) echo base > comun;; extra*) echo extra > comun;; *) echo principal > comun;; esac');
  const contratar = { decision: "novo_passo", agente: "codex", instruccion: "extra", paralelo: true };
  const id = await iniciar([editar, { ...editar, instruccion: "principal" }],
    [contratar, aceptar, aceptar, corregir, concluir], { proyecto: "ninguno" });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  assert.equal(informes[3].verificacion.error, "conflito");
  const instancias = leerGuardado().ejecuciones.filter(e => e.ejecucion_flujo === id && e.paso === 2);
  assert.equal(instancias.length, 2);
  assert.equal(instancias[0].worktree, instancias[1].worktree);
  assert.equal(fs.readFileSync(path.join(f.ruta, "comun"), "utf8").trim(), "principal");
});

test("pruebas fallidas se comunican sin salida privada y se repiten al corregir", async () => {
  const repo = fs.mkdtempSync(path.join(casa, "repo-"));
  proyectos.pruebas = { ruta: repo };
  const git = (...args) => execFileSync("git", args, { cwd: repo });
  git("init", "-q", "-b", "main");
  fs.mkdirSync(path.join(repo, "test"));
  fs.writeFileSync(path.join(repo, "test", "dato.test.mjs"),
    'import fs from "node:fs"; if (!fs.existsSync("listo")) throw Error("detalle privado");');
  git("add", ".");
  git("-c", "user.name=Prueba", "-c", "user.email=prueba@example.invalid", "commit", "-qm", "Inicio");
  simularCodex('case "$pedido" in corrige*) touch listo;; *) touch falta;; esac');
  const id = await iniciar([editar], [corregir, concluir], { proyecto: "pruebas" });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  assert.deepEqual(informes.map(i => i.verificacion.pruebas), ["fallaron", "aprobadas"]);
  assert.ok(!JSON.stringify(informes).includes("detalle privado"));
});

// sin límite de agentes con jefe (pedido del Heverton, 23/12/2026): aun con max_agentes 1 no se para por agentes
test("reasignación conserva el worktree y no hay límite de agentes", async () => {
  const asignar = { decision: "reatribuir", agente: "codex", instruccion: "completa" };
  const sinLimite = await hasta(await iniciar([paso], [asignar], { presupuesto: { max_agentes: 1 } }));
  assert.notEqual(sinLimite.error, "presupuesto:agentes", JSON.stringify(sinLimite));
  simularCodex("touch final");
  fs.writeFileSync(path.join(casa, "gemini"), '#!/bin/sh\ncat >/dev/null\necho revisado\n', { mode: 0o755 });
  const id = await iniciar([{ agente: "gemini", instruccion: "revisa" }], [asignar, concluir], { proyecto: "ninguno" });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  const tareas = leerGuardado().ejecuciones.filter(e => e.ejecucion_flujo === id);
  assert.deepEqual(tareas.map(t => t.agente), ["gemini", "codex"]);
  assert.equal(tareas[0].worktree, tareas[1].worktree);
});

test("el piloto manual permite descartar y ajustar la siguiente instrucción", async () => {
  const id = await iniciar([paso], [aceptar, corregir, concluir], { piloto: false });
  const decidir = datos => ruta("chefe/decidir", { ejecucion_flujo: id, ...datos });
  assert.equal((await hasta(id, true)).chefe.pendiente.decision, "aceitar");
  const descartada = await decidir({ aplicar: false });
  assert.equal(descartada.chefe.pendiente, undefined);
  assert.equal(descartada.chefe.decisiones.length, 0);
  assert.equal((await hasta(id, true)).chefe.pendiente.decision, "corrigir");
  await decidir({ aplicar: true, instruccion: "Ajuste manual" });
  const proxima = await hasta(id, true);
  assert.equal(proxima.chefe.decisiones[0].instruccion, "Ajuste manual");
  assert.equal(informes.at(-1).plan[0].instruccion, "Ajuste manual");
  assert.equal((await decidir({ aplicar: true })).estado, "terminado");
});

test("ocho pasos iniciales pueden crecer hasta doce mediante decisiones", async () => {
  const agregar = { decision: "novo_passo", ...paso };
  const id = await iniciar(Array(8).fill(paso), [...Array(4).fill(agregar), ...Array(7).fill(aceptar), concluir],
    { presupuesto: { max_intentos: 12 } });
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  assert.equal(f.total_pasos, 12);
  assert.equal(f.pasos.length, 12);
  assert.equal(f.chefe.rodada, 12);
});

test("la decisión del Muse envuelta en ```json o con una frase alrededor se entiende igual", async () => {
  const informe = { estado: "terminado", paso: 1, plan: [{ agente: "codex", instruccion: "x", criterio: "y" }] };
  for (const texto of [
    '```json\n{"decision":"corrigir","motivo":"faltan pruebas","instruccion":"Añade las pruebas del formulario"}\n```',
    'Revisé la entrega. {"decision":"corrigir","motivo":"faltan pruebas","instruccion":"Añade las pruebas del formulario"} Listo.',
  ]) {
    for (let vez = 0; vez < 2; vez++) {
      const d = await decidirChefe(informe, { preguntarMuse: async () => texto, pedirGroq: async () => { throw new Error("no debería usarse"); } });
      assert.deepEqual([d.decision, d.instruccion, d.origen], ["corrigir", "Añade las pruebas del formulario", "muse"]);
    }
  }
});

test("lo que crea o cambia archivos pasa a codex; lo que es solo texto se queda en el agente gratuito", async () => {
  assert.equal(pideEdicionPaso({ instruccion: "Implementar el backend con Express" }), true);
  assert.equal(pideEdicionPaso({ instruccion: "Redactar los textos del portafolio" }), false);
  assert.equal(pideEdicionPaso({ trabajo: "texto", instruccion: "Implementar..." }), false);
  const plan = { resumen: "Sitio", pasos: [
    { agente: "groq", instruccion: "Redactar los textos de la página de inicio", trabajo: "texto", criterio: "Textos listos" },
    { agente: "groq", instruccion: "Implementar el backend con Express y la base de datos", criterio: "API funcionando", depende_de: [1] },
  ] };
  for (let vez = 0; vez < 2; vez++) {
    const r = await planearConChefe("Crear un sitio con textos y backend", {}, { preguntarMuse: async () => JSON.stringify(plan), pedirGroq: async () => { throw new Error("no"); } });
    assert.deepEqual(r.plan.pasos.map(p => p.agente), ["groq", "codex"]);
  }
});

test("un plan con más de 8 pasos vuelve una vez al jefe con el motivo", async () => {
  const mensajes = [];
  const largo = { resumen: "x", pasos: Array.from({ length: 12 }, (_, i) => ({ agente: "groq", instruccion: "Redactar parte " + (i + 1), trabajo: "texto", criterio: "ok" })) };
  const corto = { resumen: "x", pasos: largo.pasos.slice(0, 3) };
  const r = await planearConChefe("Pedido corto", {}, { preguntarMuse: async m => { mensajes.push(m); return JSON.stringify(mensajes.length === 1 ? largo : corto); }, pedirGroq: async () => { throw new Error("no"); } });
  assert.equal(r.plan.pasos.length, 3);
  assert.equal(mensajes.length, 2);
  assert.match(mensajes[1], /tenía 12 pasos: el máximo es 8/);
});

test("al descartar con un ajuste, la nota de la persona llega al jefe en la siguiente decisión y luego se borra", async () => {
  const id = await iniciar([paso], [aceptar, corregir, concluir], { piloto: false });
  const decidir = datos => ruta("chefe/decidir", { ejecucion_flujo: id, ...datos });
  assert.equal((await hasta(id, true)).chefe.pendiente.decision, "aceitar");
  await decidir({ aplicar: false, instruccion: "Faltan las pruebas del formulario de contacto" });
  assert.equal((await hasta(id, true)).chefe.pendiente.decision, "corrigir");
  assert.equal(informes.at(-1).nota_persona, "Faltan las pruebas del formulario de contacto");
  await decidir({ aplicar: true });
  await hasta(id, true);
  assert.equal(informes.at(-1).nota_persona, undefined);
  assert.equal((await decidir({ aplicar: true })).estado, "terminado");
});

test("lo aceptado entra en la carpeta del proyecto en seguida, sin esperar al final del flujo", async () => {
  simularCodex('echo hecho > "$(echo "$pedido" | head -1)"');
  const id = await iniciar([{ ...editar, instruccion: "primero" }, { ...editar, instruccion: "segundo" }],
    [aceptar, aceptar], { proyecto: "ninguno", piloto: false });
  const decidir = datos => ruta("chefe/decidir", { ejecucion_flujo: id, ...datos });
  const antes = await hasta(id, true);
  assert.equal(antes.chefe.pendiente.decision, "aceitar");
  assert.equal(fs.existsSync(path.join(antes.ruta, "primero")), false, "antes de aceptar todavía no está en la carpeta");
  await decidir({ aplicar: true });
  const durante = (await ruta("flujos/ejecuciones")).find(x => x.id === id);
  assert.equal(durante.estado, "ejecutando");
  assert.ok(fs.existsSync(path.join(durante.ruta, "primero")), "el paso aceptado ya está en la carpeta mientras sigue el flujo");
  assert.ok(leerGuardado().registro.some(r => r.texto === "Passo 1 já está na pasta do projeto"));
  await hasta(id, true);
  await decidir({ aplicar: true });   // aceptados todos los pasos, el flujo se cierra solo
  const f = await hasta(id);
  assert.equal(f.estado, "terminado", JSON.stringify(f));
  for (const archivo of ["primero", "segundo"]) assert.ok(fs.existsSync(path.join(f.ruta, archivo)));
});
