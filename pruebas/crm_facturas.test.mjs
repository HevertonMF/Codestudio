// Pruebas { todo: "bug: ..." } de la Revisión Muse 6 (CRM leva 2):
// cada test falla hoy y debe pasar cuando el bug se corrija.
// R6-1: anular una factura PAGADA deja el cobrado contado para siempre.
// R6-3: emitir y pagar una factura de total negativo.
// Base: scripts/crm_facturas.mjs + scripts/crm_informes.mjs, con el
// cofre del CRM en un HOME falso (ver ayuda_crm.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOY, prepararCrm, reiniciarCrm, nuevoCliente, nuevoProceso, nuevaFactura } from "./ayuda_crm.mjs";

const { pedir, ok, _pruebas } = await prepararCrm();

test("R6-1: anular una factura pagada deja el cobrado en 0", async () => {
  await reiniciarCrm(ok, _pruebas);
  const cli = await nuevoCliente(ok);
  const proc = await nuevoProceso(ok, cli.id);
  const f = await nuevaFactura(ok, cli.id, proc.id);
  await ok("facturas", { accion: "emitir", id: f.id });
  await ok("facturas", { accion: "pagar", id: f.id, fecha: HOY, metodo: "transferencia" });
  const antes = await ok("informes", { accion: "resumen", desde: "2026-01-01", hasta: "2026-12-31" });
  assert.equal(antes.cobrado, 12100);
  await ok("facturas", { accion: "anular", id: f.id, motivo: "Error en la factura", fecha: HOY, confirmado: true });
  const despues = await ok("informes", { accion: "resumen", desde: "2026-01-01", hasta: "2026-12-31" });
  assert.equal(despues.facturado.total, 0);
  assert.equal(despues.cobrado, 0, "la factura anulada ya no debe contar como cobrada (hoy: 12100)");
});

test("R6-3: emitir una factura de total negativo es rechazado", async () => {
  await reiniciarCrm(ok, _pruebas);
  const cli = await nuevoCliente(ok);
  const f = await nuevaFactura(ok, cli.id, null, [{ concepto: "Descuento", cantidad: 1, precio: -5000, ivaPct: 21, irpfPct: 0 }]);
  const em = await pedir("facturas", { accion: "emitir", id: f.id });
  assert.notEqual(em.s, 200, "emitir un total negativo debe fallar (hoy: 200, total -6050)");
});

test("R6-3: pagar una factura de total negativo es rechazado", async () => {
  await reiniciarCrm(ok, _pruebas);
  const cli = await nuevoCliente(ok);
  const f = await nuevaFactura(ok, cli.id, null, [{ concepto: "Descuento", cantidad: 1, precio: -5000, ivaPct: 21, irpfPct: 0 }]);
  const em = await pedir("facturas", { accion: "emitir", id: f.id });
  if (em.s !== 200) return; // emitir ya lo bloquea: el agujero se cierra por esa vía
  const pg = await pedir("facturas", { accion: "pagar", id: f.id, fecha: HOY, metodo: "transferencia" });
  assert.notEqual(pg.s, 200, "pagar un total negativo debe fallar (hoy: 200, estado pagada)");
});
