import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

// Executar en un .php del PC: el servidor del propio proyecto (php -S) en un puerto libre y el sitio en el Navegador
// del editor; en Projetos (copia del programa) solo un aviso.
const html = readFileSync(new URL("../web/index.html", import.meta.url), "utf8").replaceAll("\r", "");
const fuente = nombre => html.match(new RegExp("      function " + nombre + "\\([^]*?\\n      }"))[0];
const citarBashIde = texto => "'" + texto.replaceAll("'", "'\\''") + "'";

function contexto(extra = {}) {
  const c = { citarBashIde, ...extra };
  runInNewContext(fuente("servidorPhpIde") + fuente("comandoServidorPhpIde") + fuente("detectarPhpTerminalIde"), c);
  return c;
}

test("la raíz del sitio, el router y la página que se abre", () => {
  const c = contexto();
  const samara = ["app/admin.php", "public/index.php", "public/router.php", "public/site.css", "bin/create-admin.php"];
  assert.deepEqual({ ...c.servidorPhpIde(samara, "app/admin.php") }, { raiz: "public", router: "public/router.php", camino: "/" });
  assert.deepEqual({ ...c.servidorPhpIde(["index.php", "a.php"], "index.php") }, { raiz: ".", router: "", camino: "/" });
  assert.deepEqual({ ...c.servidorPhpIde(["index.php", "a.php"], "a.php") }, { raiz: ".", router: "", camino: "/a.php" });
  assert.deepEqual({ ...c.servidorPhpIde(["sub/x.php", "sub/index.php"], "sub/x.php") }, { raiz: "sub", router: "", camino: "/x.php" });
  assert.deepEqual({ ...c.servidorPhpIde(["sub/index.php"], "sub/index.php") }, { raiz: "sub", router: "", camino: "/" });
});

test("el comando elige el puerto con PHP, avisa la dirección y sirve solo en 127.0.0.1", () => {
  const c = contexto();
  const comando = c.comandoServidorPhpIde({ raiz: "public", router: "public/router.php", camino: "/" });
  assert.match(comando, /^p=\$\(php -r '\$s=stream_socket_server\("tcp:\/\/127\.0\.0\.1:0"\);/);
  assert.match(comando, /&& echo "Codestudio: servidor PHP em http:\/\/127\.0\.0\.1:\$p"'\/' && exec php -d display_errors=1 -S "127\.0\.0\.1:\$p" -t 'public' 'public\/router\.php'$/);
  // rutas con comillas quedan citadas para bash
  assert.match(c.comandoServidorPhpIde({ raiz: "it's", router: "", camino: "/a b.php" }), /'\/a b\.php' && exec php .* -t 'it'\\''s'$/);
});

test("solo la línea del propio Executar abre el Navegador, una vez, aunque llegue partida", async () => {
  const abiertas = [], autorizadas = [];
  const est = { phpPendiente: true };
  const sesion = {};
  est.procesoSalidaPc = sesion;
  const c = contexto({ ide: est, abrirNavegadorIde: url => abiertas.push(url),
    apiNavweb: () => ({ direccion: async url => { autorizadas.push(url); return url; } }) });
  for (let vez = 0; vez < 2; vez++) {
    c.detectarPhpTerminalIde(est, sesion, "[Tue] PHP 8.5 Development Server (http://127.0.0.1:9999) started\n");
    assert.equal(est.phpPendiente, true, "la línea de PHP sola no cuenta");
  }
  c.detectarPhpTerminalIde(est, sesion, "Codestudio: servidor PHP em http://127.0.0.1:3");
  c.detectarPhpTerminalIde(est, sesion, "4641/\n");
  await new Promise(r => setImmediate(r));
  assert.equal(est.phpPendiente, false);
  assert.deepEqual(autorizadas, ["http://127.0.0.1:34641/"]);
  assert.deepEqual(abiertas, ["http://127.0.0.1:34641/"]);
});

test("Executar manda el .php del PC al servidor y en Projetos avisa", () => {
  const ejecutar = html.match(/      async function ejecutarIde\([^]*?\n      }/)[0];
  assert.match(ejecutar, /if \(window\.codestudioNativo && !comprobar && !depuracion && ext\(rutaEjecutar\) === "php"\) \{\n\s*if \(est\.pc\) return ejecutarArchivoPcIde\(rutaEjecutar\);\n\s*estadoIde\(t\("PHP roda no PC: abra a pasta do projeto no Editor \(Abrir pasta do PC…\) e clique em Executar\."\)\);/);
  assert.match(html, /else if \(extension === "php" && window\.codestudioNativo && est\.pc\) \{\n\s*const servidor = servidorPhpIde\(est\.archivos\.map\(x => x\.ruta\), ruta\);\n\s*comando = comandoServidorPhpIde\(servidor\);\n\s*est\.phpPendiente = true;/);
  assert.match(html, /detectarFlaskTerminalIde\(est, proceso, evento\.d\);\n\s*if \(!grabacion && !proceso\.detener && est\.phpPendiente\) detectarPhpTerminalIde\(est, proceso, evento\.d\);/);
});
