#!/usr/bin/env python3
"""Pruebas de scripts/clave_admin.py (unittest, sin dependencias).

Se importa el módulo (tiene guarda __main__) y se prueban cifrar()
y pedir_contrasena() con getpass simulado, más el camino --mostrar
de main() y el error cuando no hay wrangler. Nunca se escribe ningún
secreto en un archivo real: el valor cifrado solo va a stdout
capturada y el HOME de los tests es temporal.
"""
import base64
import contextlib
import hashlib
import importlib.util
import io
import os
import pathlib
import re
import sys
import tempfile
import unittest
from unittest import mock

# No escribir __pycache__ junto al producto al importar el módulo.
sys.dont_write_bytecode = True

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "clave_admin.py"


def cargar_modulo():
    spec = importlib.util.spec_from_file_location("clave_admin", SCRIPT)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


FORMATO = re.compile(r"^pbkdf2\$100000\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$")


def verificar(modulo, contrasena, valor):
    """Recomprueba un valor cifrado con PBKDF2-SHA256."""
    _, iteraciones, sal_b64, hash_b64 = valor.split("$")
    sal = base64.b64decode(sal_b64)
    esperado = hashlib.pbkdf2_hmac("sha256", contrasena.encode("utf-8"),
                                   sal, int(iteraciones))
    return base64.b64encode(esperado).decode() == hash_b64


class CifrarTest(unittest.TestCase):
    def setUp(self):
        self.m = cargar_modulo()

    def test_formato_y_tamanos(self):
        valor = self.m.cifrar("senha-forte-123")
        self.assertRegex(valor, FORMATO)
        _, _, sal_b64, hash_b64 = valor.split("$")
        self.assertEqual(len(base64.b64decode(sal_b64)), 16)
        self.assertEqual(len(base64.b64decode(hash_b64)), 32)

    def test_se_verifica_con_pbkdf2(self):
        contrasena = "senha-forte-123"
        self.assertTrue(verificar(self.m, contrasena, self.m.cifrar(contrasena)))

    def test_dos_cifrados_difieren_pero_los_dos_valen(self):
        contrasena = "senha-forte-123"
        a, b = self.m.cifrar(contrasena), self.m.cifrar(contrasena)
        self.assertNotEqual(a, b, "la sal aleatoria debe cambiar el valor")
        self.assertTrue(verificar(self.m, contrasena, a))
        self.assertTrue(verificar(self.m, contrasena, b))

    def test_contrasena_unicode(self):
        contrasena = "señá-üñïçödé-123"
        self.assertTrue(verificar(self.m, contrasena, self.m.cifrar(contrasena)))

    def test_contrasena_erronea_no_verifica(self):
        valor = self.m.cifrar("senha-forte-123")
        self.assertFalse(verificar(self.m, "otra-senha-456", valor))

    def test_iteraciones_son_100000(self):
        self.assertEqual(self.m.ITERACIONES, 100_000)
        self.assertIn("$100000$", self.m.cifrar("senha-forte-123"))


class PedirContrasenaTest(unittest.TestCase):
    def setUp(self):
        self.m = cargar_modulo()

    def test_coinciden_devuelve_la_contrasena(self):
        with mock.patch("getpass.getpass", side_effect=["senha-forte-123"] * 2):
            self.assertEqual(self.m.pedir_contrasena(), "senha-forte-123")

    def test_corta_rechaza_sin_pedir_la_segunda(self):
        with mock.patch("getpass.getpass", side_effect=["curta"]) as falso:
            with self.assertRaises(SystemExit) as ctx:
                self.m.pedir_contrasena()
            self.assertIn("10 caracteres", str(ctx.exception.code))
            self.assertEqual(falso.call_count, 1)

    def test_nueve_caracteres_rechaza_diez_acepta(self):
        with mock.patch("getpass.getpass", side_effect=["123456789"]):
            with self.assertRaises(SystemExit):
                self.m.pedir_contrasena()
        with mock.patch("getpass.getpass", side_effect=["1234567890"] * 2):
            self.assertEqual(self.m.pedir_contrasena(), "1234567890")

    def test_no_coinciden_rechaza(self):
        with mock.patch("getpass.getpass",
                        side_effect=["senha-forte-123", "outra-senha-456"]):
            with self.assertRaises(SystemExit) as ctx:
                self.m.pedir_contrasena()
            self.assertIn("no coinciden", str(ctx.exception.code))


class MainTest(unittest.TestCase):
    def setUp(self):
        self.m = cargar_modulo()
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_mostrar_imprime_el_valor_cifrado(self):
        argv = ["clave_admin.py", "--mostrar"]
        with mock.patch.object(sys, "argv", argv), \
                mock.patch("getpass.getpass", side_effect=["senha-forte-123"] * 2):
            salida = io.StringIO()
            with contextlib.redirect_stdout(salida):
                self.m.main()
        valor = salida.getvalue().strip()
        self.assertRegex(valor, FORMATO)
        self.assertTrue(verificar(self.m, "senha-forte-123", valor))

    def test_sin_wrangler_avisa_y_no_envia_nada(self):
        argv = ["clave_admin.py"]
        entorno = dict(os.environ, HOME=self.tmp.name)
        with mock.patch.object(sys, "argv", argv), \
                mock.patch.dict(os.environ, entorno, clear=True), \
                mock.patch("getpass.getpass", side_effect=["senha-forte-123"] * 2), \
                mock.patch("shutil.which", return_value=None):
            with self.assertRaises(SystemExit) as ctx:
                self.m.main()
            self.assertIn("wrangler", str(ctx.exception.code))


if __name__ == "__main__":
    unittest.main(verbosity=2)
