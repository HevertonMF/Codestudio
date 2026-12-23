import { readFileSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
import { test } from "node:test";
import { relatorioParaChefe } from "../scripts/orquestracion_chefe.mjs";
import { worktreeEnCurso } from "../scripts/orquestracion.mjs";
import { descargarProyectoZip } from "../scripts/proyectos_local.mjs";

const ejecutar = readFileSync(new URL("../scripts/orquestracion_ejecutar.mjs", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("en un flujo con jefe, quien solo responde texto entrega el contenido, no un resumen de lo que hizo", () => {
  assert.match(ejecutar, /fe\.chefe && !usaRama\(paso\.agente\)\n\s+\? "\\n\\nResponda com o CONTEÚDO completo da entrega/);
  assert.match(ejecutar, /: "\\n\\nPasse o trabalho adiante: diga o que entregou/);   // quien edita archivos sigue igual
});

test("el jefe ve el comienzo de una entrega larga y su tamaño, sin pedir resumen al Groq", async () => {
  const documento = "# Documento\n" + "Sección con contenido real. ".repeat(400);
  for (let vez = 0; vez < 2; vez++) {
    const r = await relatorioParaChefe({ pedido: "Sitio", plan: [{ agente: "groq", instruccion: "x", criterio: "y" }], paso: 1,
      estado: "terminado", entrega: documento, stat: "", verificacion: {} }, { pedirGroq: async () => { throw new Error("no debería resumir"); } });
    assert.ok(r.entrega.startsWith("# Documento\nSección con contenido real."));
    assert.match(r.entrega, new RegExp(`la entrega completa tiene ${documento.trim().length} caracteres`));
    assert.ok(r.entrega.length <= 1500);
  }
  const corta = await relatorioParaChefe({ pedido: "x", plan: [], paso: 1, estado: "terminado", entrega: "breve", stat: "", verificacion: {} });
  assert.equal(corta.entrega, "breve");
});

test("Baixar projeto baja la versión en andamento mientras el flujo más reciente no se integró", async () => {
  const raiz = mkdtempSync(path.join(os.tmpdir(), "entrega-"));
  const proyecto = path.join(raiz, "proyecto"), base = path.join(raiz, "worktrees"), wt = path.join(base, "proyecto-orq-abc123");
  mkdirSync(proyecto, { recursive: true }); mkdirSync(wt, { recursive: true });
  writeFileSync(path.join(proyecto, "README.md"), "# Pedido\n");
  writeFileSync(path.join(wt, "README.md"), "# Pedido\n"); writeFileSync(path.join(wt, "index.php"), "<?php echo 'ok';\n");
  const flujos = estado => [{ ruta: proyecto, inicio: 1, worktree: wt, ...estado }];
  for (let vez = 0; vez < 2; vez++) {
    assert.equal(worktreeEnCurso(proyecto, flujos({ estado: "ejecutando" }), [base]), wt);
    assert.equal(worktreeEnCurso(proyecto, flujos({ estado: "terminado", integracion: "integrada" }), [base]), null);
    assert.equal(worktreeEnCurso(proyecto, flujos({ estado: "error" }), [path.join(raiz, "otra")]), null);   // fuera de las carpetas del orquestador
  }
  const vinculados = { p1: { ruta: proyecto, nombre: "proyecto" } };
  const enCurso = await descargarProyectoZip({ proyecto: "p1" }, vinculados, r => worktreeEnCurso(r, flujos({ estado: "ejecutando" }), [base]));
  assert.equal(enCurso.en_curso, true);
  assert.match(enCurso.nombre, /em-andamento\.zip$/);
  assert.equal(enCurso.archivos, 2);
  const normal = await descargarProyectoZip({ proyecto: "p1" }, vinculados, () => null);
  assert.equal(normal.en_curso, undefined);
  assert.equal(normal.archivos, 1);
});

test("una línea con algo parecido a una contraseña sale del informe, pero el resto de la entrega llega al jefe", async () => {
  const documento = ["# Especificación", "## Panel de administración", 'Ejemplo de configuración: password: "segredo123"', "## Blog", "Entradas con título y fecha."].join("\n");
  for (let vez = 0; vez < 2; vez++) {
    const r = await relatorioParaChefe({ pedido: "Sitio", plan: [], paso: 1, estado: "terminado", entrega: documento, stat: "", verificacion: {} });
    assert.match(r.entrega, /^# Especificación\n## Panel de administración\n\[linha omitida: possível chave ou senha\]\n## Blog/);
    assert.doesNotMatch(r.entrega, /segredo123/);
  }
});

test("el jefe no reasigna ni repite con un agente no disponible (Claude sin sesión)", async () => {
  const { decidirChefe } = await import("../scripts/orquestracion_chefe.mjs");
  const informe = { estado: "error", paso: 2, no_disponibles: ["claude"],
    plan: [{ agente: "groq", instruccion: "x" }, { agente: "claude", instruccion: "y" }] };
  const respuestas = [
    '{"decision":"reatribuir","agente":"claude","instruccion":"Crea la estructura","motivo":"probar con Claude"}',
    '{"decision":"reatribuir","agente":"codex","instruccion":"Crea la estructura","motivo":"Claude no está disponible"}',
  ];
  let n = 0;
  const d = await decidirChefe(informe, { preguntarMuse: async () => respuestas[n++] });
  assert.deepEqual([d.decision, d.agente, n], ["reatribuir", "codex", 2]);
  n = 0;
  const repetir = ['{"decision":"corrigir","instruccion":"Intenta de nuevo","motivo":"error"}', respuestas[1]];
  const d2 = await decidirChefe(informe, { preguntarMuse: async () => repetir[n++] });
  assert.deepEqual([d2.decision, d2.agente], ["reatribuir", "codex"]);
});

test("sesión del Claude: un «loggedIn: false» claro lo bloquea; respuesta rara no bloquea", async () => {
  const { claudeConSesion } = await import("../scripts/claude_local.mjs");
  const sinSesion = await claudeConSesion({ ahora: 1, ejecutar: async () => '{"loggedIn": false, "authMethod": "none"}' });
  const rara = await claudeConSesion({ ahora: 1 + 6 * 60_000, ejecutar: async () => "algo inesperado" });
  const conSesion = await claudeConSesion({ ahora: 1 + 12 * 60_000, ejecutar: async () => '{"loggedIn": true}' });
  assert.deepEqual([sinSesion, rara, conSesion], [false, true, true]);
});

test("Abrir pasta: con un proyecto abre SU carpeta; si el trabajo aún está solo en la rama del flujo, abre esa copia", async () => {
  const { abrirProyectosLocales } = await import("../scripts/proyectos_local.mjs");
  const { execFileSync } = await import("node:child_process");
  const raiz = mkdtempSync(path.join(os.tmpdir(), "abrir-"));
  const proyecto = path.join(raiz, "proyecto"), wt = path.join(raiz, "wt");
  const git = (dir, ...args) => execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
  mkdirSync(proyecto);
  git(proyecto, "init", "-q", "-b", "main");
  writeFileSync(path.join(proyecto, "README.md"), "# Pedido\n");
  git(proyecto, "add", "."); git(proyecto, "-c", "user.name=P", "-c", "user.email=p@example.invalid", "commit", "-qm", "Inicio");
  git(proyecto, "worktree", "add", "-q", "-b", "orq-abc123", wt);
  const vinculados = { p1: { ruta: proyecto, nombre: "proyecto" } };
  const abiertas = [];
  const abrir = async ruta => { abiertas.push(ruta); };
  for (let vez = 0; vez < 2; vez++) {
    // la rama todavía no tiene nada nuevo: se abre la carpeta del proyecto
    const igual = await abrirProyectosLocales(abrir, { proyecto: "p1" }, vinculados, () => wt);
    assert.deepEqual([igual.ruta, igual.en_curso], [proyecto, undefined]);
  }
  writeFileSync(path.join(wt, "index.php"), "<?php echo 'ok';\n");
  git(wt, "add", "."); git(wt, "-c", "user.name=P", "-c", "user.email=p@example.invalid", "commit", "-qm", "Sitio");
  const distinto = await abrirProyectosLocales(abrir, { proyecto: "p1" }, vinculados, () => wt);
  assert.deepEqual([distinto.ruta, distinto.en_curso], [wt, true]);
  const sinFlujo = await abrirProyectosLocales(abrir, { proyecto: "p1" }, vinculados, () => null);
  assert.equal(sinFlujo.ruta, proyecto);
  assert.deepEqual(abiertas, [proyecto, proyecto, wt, proyecto]);
});

test("la decisión del jefe se entiende en español, con frases y llaves alrededor", async () => {
  const { decidirChefe, objetosJson } = await import("../scripts/orquestracion_chefe.mjs");
  const informe = { estado: "terminado", paso: 1, plan: [{ agente: "codex", instruccion: "x" }] };
  const casos = [
    ['{"decision":"aceptar","razón":"cumple el criterio"}', "aceitar"],
    ['Reviso {el informe}. ```json\n{"decision":"corregir","motivo":"faltan pruebas","instrucción":"Añade pruebas"}\n``` Gracias.', "corrigir"],
    ['Mi análisis: {"nota": 1} y luego {"decision":"concluir","reason":"todo listo","resumen":"Sitio completo"}', "concluir"],
  ];
  for (const [texto, esperado] of casos) {
    for (let vez = 0; vez < 2; vez++) {
      const d = await decidirChefe(informe, { preguntarMuse: async () => texto });
      assert.equal(d.decision, esperado, texto);
      assert.equal(d.trecho, undefined);
    }
  }
  assert.equal(objetosJson('a {"x": "}"} b').length, 1);   // llave dentro de una cadena
  const raro = await decidirChefe(informe, { preguntarMuse: async () => "No sé qué decidir, lo siento." });
  assert.equal(raro.decision, "aceitar");
  assert.match(raro.trecho, /No sé qué decidir/);   // queda un trozo para diagnosticar
});

test("el jefe rellena campos que no aplican (agente vacío, paralelo en texto, concluir sin resumen) y aun así vale", async () => {
  const { decidirChefe } = await import("../scripts/orquestracion_chefe.mjs");
  const informe = { estado: "terminado", paso: 1, plan: [{ agente: "groq", instruccion: "x" }] };
  const casos = [
    ['{"decision":"aceitar","motivo":"cumple el criterio","agente":"","instruccion":"","paralelo":false,"resumen":""}', "aceitar"],
    ['{"decision":"aceitar","motivo":"cumple","agente":null,"paralelo":"false"}', "aceitar"],
    ['{"decision":"concluir","motivo":"existen los siete archivos y node --test pasa","agente":"","resumen":""}', "concluir"],
  ];
  for (const [texto, esperado] of casos) {
    for (let vez = 0; vez < 2; vez++) {
      const d = await decidirChefe(informe, { preguntarMuse: async () => texto });
      assert.deepEqual([d.decision, d.trecho], [esperado, undefined], texto);
    }
  }
  const fin = await decidirChefe(informe, { preguntarMuse: async () => casos[2][0] });
  assert.equal(fin.resumen, "existen los siete archivos y node --test pasa");
});
