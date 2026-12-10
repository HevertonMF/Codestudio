#!/usr/bin/env python3
"""Pruebas de scripts/local.py (unittest, sin dependencias).

El script no tiene funciones: se ejecuta como subproceso contra un
servidor falso de Ollama en 127.0.0.1:11434 (hilo local, nunca red
externa) que captura el cuerpo del pedido y devuelve una respuesta
falsa. Si el puerto 11434 ya está ocupado (un Ollama real), las
pruebas se saltan.
"""
import http.server
import json
import pathlib
import socket
import subprocess
import sys
import threading
import unittest

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "local.py"
PUERTO = 11434


class OllamaFalso(http.server.BaseHTTPRequestHandler):
    """Guarda el último pedido y responde {"response": ...}."""

    ultimo = None

    def do_POST(self):
        largo = int(self.headers.get("Content-Length") or 0)
        cuerpo = self.rfile.read(largo)
        OllamaFalso.ultimo = {
            "ruta": self.path,
            "tipo": self.headers.get("Content-Type"),
            "cuerpo": json.loads(cuerpo.decode("utf-8")),
        }
        datos = json.dumps({"response": "Olá, mundo"}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def log_message(self, *args):
        pass


def correr(*args, entrada=None, timeout=30):
    """Corre local.py como subproceso y devuelve (código, stdout, stderr)."""
    r = subprocess.run([sys.executable, str(SCRIPT), *args], input=entrada,
                       capture_output=True, text=True, timeout=timeout)
    return r.returncode, r.stdout, r.stderr


class LocalTest(unittest.TestCase):
    def setUp(self):
        try:
            self.servidor = http.server.HTTPServer(("127.0.0.1", PUERTO), OllamaFalso)
        except OSError:
            self.skipTest("el puerto 11434 ya está ocupado (¿Ollama real?)")
        OllamaFalso.ultimo = None
        self.hilo = threading.Thread(target=self.servidor.serve_forever, daemon=True)
        self.hilo.start()
        self.addCleanup(self.servidor.shutdown)
        self.addCleanup(self.servidor.server_close)

    def test_pedido_por_defecto(self):
        codigo, salida, _ = correr("escribe un haiku")
        self.assertEqual(codigo, 0)
        self.assertEqual(salida.strip(), "Olá, mundo")
        pedido = OllamaFalso.ultimo
        self.assertEqual(pedido["ruta"], "/api/generate")
        self.assertEqual(pedido["tipo"], "application/json")
        cuerpo = pedido["cuerpo"]
        self.assertEqual(cuerpo["model"], "qwen2.5-coder:7b")
        self.assertEqual(cuerpo["prompt"], "escribe un haiku")
        self.assertIs(cuerpo["stream"], False)
        self.assertEqual(cuerpo["options"]["temperature"], 0.6)
        self.assertEqual(cuerpo["options"]["num_predict"], 1500)
        self.assertNotIn("format", cuerpo)

    def test_modelo_con_m(self):
        codigo, _, _ = correr("-m", "phi4-mini", "hola")
        self.assertEqual(codigo, 0)
        self.assertEqual(OllamaFalso.ultimo["cuerpo"]["model"], "phi4-mini")
        self.assertEqual(OllamaFalso.ultimo["cuerpo"]["prompt"], "hola")

    def test_json_anade_format(self):
        codigo, _, _ = correr("--json", "dame JSON")
        self.assertEqual(codigo, 0)
        cuerpo = OllamaFalso.ultimo["cuerpo"]
        self.assertEqual(cuerpo["format"], "json")
        self.assertEqual(cuerpo["model"], "qwen2.5-coder:7b")

    def test_m_y_json_juntos(self):
        codigo, _, _ = correr("-m", "phi4-mini", "--json", "dame JSON")
        self.assertEqual(codigo, 0)
        cuerpo = OllamaFalso.ultimo["cuerpo"]
        self.assertEqual(cuerpo["model"], "phi4-mini")
        self.assertEqual(cuerpo["format"], "json")

    def test_sin_argumentos_lee_stdin(self):
        codigo, salida, _ = correr(entrada="prompt por stdin\n")
        self.assertEqual(codigo, 0)
        self.assertEqual(salida.strip(), "Olá, mundo")
        self.assertEqual(OllamaFalso.ultimo["cuerpo"]["prompt"], "prompt por stdin\n")

    def test_varias_palabras_se_unen_con_espacios(self):
        codigo, _, _ = correr("una", "frase", "con", "palabras")
        self.assertEqual(codigo, 0)
        self.assertEqual(OllamaFalso.ultimo["cuerpo"]["prompt"], "una frase con palabras")

    def test_prompt_unicode(self):
        codigo, salida, _ = correr("¿cómo estás? ção")
        self.assertEqual(codigo, 0)
        self.assertEqual(OllamaFalso.ultimo["cuerpo"]["prompt"], "¿cómo estás? ção")
        self.assertEqual(salida.strip(), "Olá, mundo")

    def test_sin_ollama_falla_sin_colgarse(self):
        self.servidor.shutdown()
        self.servidor.server_close()
        codigo, _, error = correr("hola")
        self.assertNotEqual(codigo, 0)
        self.assertIn("URLError", error)


if __name__ == "__main__":
    unittest.main(verbosity=2)
