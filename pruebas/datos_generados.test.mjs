// Sincronía de los archivos generados: web/datos.js y web/interfaz_es.js
// salen de datos/ con exportar_web.py. La prueba copia el exportador y los
// datos a una carpeta temporal, lo corre allí y compara byte a byte con
// los generados del repositorio, sin tocar ningún archivo del producto.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CABECERA = "// Generado por exportar_web.py desde datos/: no editar a mano.\n";

test("web/datos.js y web/interfaz_es.js coinciden con exportar_web.py sobre datos/", () => {
  const temporal = fs.mkdtempSync(path.join(os.tmpdir(), "codestudio-generados-"));
  try {
    fs.cpSync(path.join(raiz, "datos"), path.join(temporal, "datos"), { recursive: true });
    fs.copyFileSync(path.join(raiz, "exportar_web.py"), path.join(temporal, "exportar_web.py"));
    fs.mkdirSync(path.join(temporal, "web"));
    fs.mkdirSync(path.join(temporal, "scripts"));
    execFileSync("python3", ["exportar_web.py"], { cwd: temporal, stdio: "pipe" });
    for (const [carpeta, nombre] of [["web", "datos.js"], ["web", "interfaz_es.js"], ["scripts", "soluciones.mjs"]]) {
      const generado = fs.readFileSync(path.join(temporal, carpeta, nombre));
      const enRepo = fs.readFileSync(path.join(raiz, carpeta, nombre));
      assert.ok(generado.toString("utf8").startsWith(CABECERA),
        `${nombre} generado sin la cabecera de «no editar a mano»`);
      // El repo usa CRLF (core.autocrlf) y el exportador escribe LF: el
      // contenido tiene que coincidir salvo el fin de línea.
      const sinCrlf = (b) => Buffer.from(b.toString("utf8").replace(/\r\n/g, "\n"));
      assert.ok(sinCrlf(generado).equals(sinCrlf(enRepo)),
        `${carpeta}/${nombre} no coincide con exportar_web.py: corre «python3 exportar_web.py» y revisa el diff`);
    }
  } finally {
    fs.rmSync(temporal, { recursive: true, force: true });
  }
});
