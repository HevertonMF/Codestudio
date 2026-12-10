// Prueba { todo: "bug: ..." } de la Revisión Muse 6 (CRM leva 2).
// R6-8: la exportación RGPD del cliente no incluye el contenido de
//   los documentos (solo metadatos), aunque el comentario de
//   exportarCliente promete «todo lo del cliente en un JSON legible»
//   y la persona debe poder llevarse sus datos sin descargar cada
//   archivo a mano. Base: scripts/crm_local.mjs (exportarCliente,
//   filaADocumento) con el cofre en un HOME falso (ayuda_crm.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { prepararCrm, reiniciarCrm, nuevoCliente, nuevoProceso } from "./ayuda_crm.mjs";

const { ok, _pruebas } = await prepararCrm();

test("R6-8: exportarCliente incluye el contenido de los documentos", { todo: "bug: exportarCliente (crm_local.mjs:502) usa filaADocumento (crm_local.mjs:668), que solo devuelve id/procesoId/nombre/tipo/tamano/creado; el contenido cifrado nunca sale en la exportación" }, async () => {
  await reiniciarCrm(ok, _pruebas);
  const cli = await nuevoCliente(ok);
  const proc = await nuevoProceso(ok, cli.id);
  const b64 = Buffer.from("conteúdo secreto do documento").toString("base64");
  await ok("documentos", { accion: "subir", procesoId: proc.id, nombre: "contrato.pdf", tipo: "application/pdf", b64 });
  const exp = await ok("clientes", { accion: "exportarCliente", id: cli.id });
  assert.equal(exp.documentos.length, 1);
  const doc = exp.documentos[0];
  assert.ok(doc.contenido || doc.b64, "la exportación debe llevar el contenido del documento (hoy: solo metadatos)");
  if (doc.b64) assert.equal(Buffer.from(doc.b64, "base64").toString("utf8"), "conteúdo secreto do documento");
});
