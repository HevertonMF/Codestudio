import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { setTimeout as dormir } from "node:timers/promises";
import { cuotaUsadaEntre, cuotasAgentes, registrarCuotaClaude, restanteMinimo, ventanasCodex } from "../scripts/orquestracion_cuotas.mjs";

test("la cuota expresa porcentaje restante y la fecha de renovación", () => {
  const resetsAt = Math.floor(Date.now() / 1000) + 3600;
  assert.deepEqual(ventanasCodex({ rateLimits: { primary: { usedPercent: 26, windowDurationMins: 300, resetsAt } } }),
    [{ restante: 74, minutos: 300, renueva: resetsAt * 1000 }]);
  assert.deepEqual(ventanasCodex({ rateLimits: { primary: { usedPercent: null } } }), []);

  registrarCuotaClaude({ type: "rate_limit_event", rate_limit_info: {
    rateLimitType: "five_hour", utilization: 0.26, resetsAt,
  } });
  registrarCuotaClaude({ type: "rate_limit_event", rate_limit_info: {
    rateLimitType: "seven_day", utilization: 0.99, resetsAt: 1,
  } });
  assert.deepEqual(cuotasAgentes().claude, [{ restante: 74, minutos: 300, renueva: resetsAt * 1000, modelo: null }]);
});

test("el panel lee las ventanas del App Server sin abrir una conversación", async () => {
  const carpeta = await fs.mkdtemp(path.join(os.tmpdir(), "codestudio-cuotas-"));
  try {
    const cli = path.join(carpeta, "codex");
    await fs.writeFile(cli, `#!${process.execPath}
const readline = require("node:readline");
let iniciado = false;
readline.createInterface({ input: process.stdin }).on("line", linea => {
  const dato = JSON.parse(linea);
  if (dato.method === "initialize") console.log(JSON.stringify({ id: dato.id, result: {} }));
  else if (dato.method === "initialized") iniciado = true;
  else if (iniciado && dato.method === "account/rateLimits/read") {
    console.log(JSON.stringify({ id: dato.id, result: { rateLimits: { secondary: { usedPercent: 100, windowDurationMins: 10080 } } } }));
  } else process.exit(1);
});
`, { mode: 0o700 });
    assert.deepEqual(cuotasAgentes(cli).codex, []);
    const limite = Date.now() + 4000;
    while (!cuotasAgentes(cli).codex.length && Date.now() < limite) await dormir(20);
    assert.deepEqual(cuotasAgentes(cli).codex, [{ restante: 0, minutos: 10080, renueva: null }]);
  } finally {
    await fs.rm(carpeta, { recursive: true, force: true });
  }
});

test("cuota usada por tarea: caída del restante, sin inventar sin fuente", () => {
  assert.equal(restanteMinimo([{ restante: 80 }, { restante: 42 }]), 42);
  assert.equal(restanteMinimo([]), null);
  assert.equal(cuotaUsadaEntre(74, 70.5), 3.5);
  assert.equal(cuotaUsadaEntre(74, 80), 0, "renovación de ventana no da negativo");
  assert.equal(cuotaUsadaEntre(null, 70), null);
  assert.equal(cuotaUsadaEntre(74, null), null);
});
