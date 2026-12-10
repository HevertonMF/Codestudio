// Pruebas { todo: "bug: ..." } de la Revisión Muse 6 (CRM leva 2):
// cada test falla hoy y debe pasar cuando el bug se corrija.
// R6-2: la fecha de nacimiento se fuga al modelo local cuando está
//   en las notas del proceso (contexto la incluye entera y
//   crearSeudonimos no tiene regla para ella).
// R6-4: una palabra de 2 letras del nombre se fuga cuando está sola
//   (la regla de palabras solo cubre longitud >= 3).
// Base: scripts/crm_ia.mjs, con un Ollama falso en 127.0.0.1
// (ver ayuda_crm.mjs para el cofre en HOME falso).
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { crearSeudonimos, _puertoIa } from "../scripts/crm_ia.mjs";
import { prepararCrm, reiniciarCrm, nuevoCliente, nuevoProceso } from "./ayuda_crm.mjs";

const { ok, _pruebas } = await prepararCrm();

// Ollama falso: /api/tags y /api/show dicen que hay un modelo local,
// /api/generate guarda el prompt que se le enviaría al modelo real.
function ollamaFalso() {
  let visto = null;
  const server = http.createServer((req, res) => {
    let b = "";
    req.on("data", (c) => { b += c; });
    req.on("end", () => {
      if (req.url === "/api/tags") { res.end(JSON.stringify({ models: [{ name: "qwen2.5:7b", model: "qwen2.5:7b" }] })); return; }
      if (req.url === "/api/show") { res.end(JSON.stringify({ details: { family: "qwen2" } })); return; }
      if (req.url === "/api/generate") { visto = JSON.parse(b); res.end(JSON.stringify({ response: "ok [CLIENTE]", done: true })); return; }
      res.writeHead(404); res.end();
    });
  });
  return { server, prompt: () => visto?.prompt ?? "" };
}

test("R6-2: el prompt enviado a la IA no contiene la fecha de nacimiento del cliente", { todo: "bug: crearSeudonimos (crm_ia.mjs:84) no tiene regla para cliente.nacimiento y contexto (crm_ia.mjs:147) incluye proceso.notas entero; con nacimiento 1985-03-15 en las notas, el prompt lo lleva en claro" }, async () => {
  await reiniciarCrm(ok, _pruebas);
  const cli = await nuevoCliente(ok, { nacimiento: "1985-03-15", consentimientoIa: true });
  const proc = await nuevoProceso(ok, cli.id, { notas: "Ana nasceu em 1985-03-15. Contactar Li em ana.li@example.com." });
  const falso = ollamaFalso();
  await new Promise((r) => falso.server.listen(0, "127.0.0.1", r));
  const puerto = falso.server.address().port;
  _puertoIa(puerto);
  try {
    const r = await ok("ia", { accion: "pedir", clienteId: cli.id, procesoId: proc.id, tarea: "resumen", idioma: "pt" });
    assert.equal(r.texto, "ok Ana Li Bo");
    assert.ok(!falso.prompt().includes("1985-03-15"), "el prompt no debe llevar la fecha de nacimiento (hoy: la lleva en claro en Notas)");
  } finally {
    _puertoIa(11434);
    await new Promise((r) => falso.server.close(r));
  }
});

test("R6-4: una palabra de 2 letras del nombre también se seudonimiza sola", { todo: "bug: crearSeudonimos (crm_ia.mjs:94) solo agrega palabras de longitud >= 3; con apellidos 'Li Bo', 'Li' queda en claro en el prompt cuando aparece solo" }, () => {
  const { ocultar } = crearSeudonimos({ nombre: "Ana", apellidos: "Li Bo" }, null);
  assert.equal(ocultar("Ana Li Bo"), "[CLIENTE]");
  assert.ok(!ocultar("Contactar Li em Madrid").includes("Li"), "la palabra 'Li' sola no debe quedar en claro (hoy: queda)");
});
