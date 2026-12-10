#!/usr/bin/env python3
"""Pruebas de scripts/narrar_voz.py (unittest, sin dependencias).

El módulo no tiene funciones puras: todo vive en main() y el modelo
(Chatterbox) es pesado, así que se prueba de dos formas, sin modelo
real y sin red:
  1. Como subproceso sin argumentos: sale con "Falta --texto o --guion"
     antes de importar torch.
  2. Como subproceso con módulos falsos de torch, torchaudio y
     chatterbox (en un directorio temporal, por PYTHONPATH): el TTS
     falso devuelve un tensor de longitud proporcional al texto y
     registra cada llamada, así se prueban el partido en frases, la
     ordenación de escenas, las pausas y la muestra de voz.
El HOME de los tests es temporal; nunca se toca el HOME real.
"""
import importlib.util
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import unittest

# No escribir __pycache__ junto al producto al importar el módulo.
sys.dont_write_bytecode = True

RAIZ = pathlib.Path(__file__).resolve().parent.parent
SCRIPT = RAIZ / "scripts" / "narrar_voz.py"
SR = 24000          # el sample rate del TTS falso
POR_CARACTER = 100  # muestras que devuelve el TTS falso por carácter


def correr_script(*args, cwd=None, entorno=None, timeout=60):
    env = dict(os.environ)
    if entorno:
        env.update(entorno)
    return subprocess.run([sys.executable, str(SCRIPT), *args], cwd=cwd,
                          env=env, capture_output=True, text=True, timeout=timeout)


class SinModeloTest(unittest.TestCase):
    def test_sin_texto_ni_guion_avisa_y_sale(self):
        r = correr_script()
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Falta --texto o --guion", r.stderr)

    def test_sin_torch_no_descarga_nada(self):
        if importlib.util.find_spec("torch") is not None:
            self.skipTest("torch instalado: no se prueba el camino sin modelo")
        r = correr_script("--texto", "hola")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("torch", r.stderr)

    def test_muestra_por_defecto_cuelga_del_home(self):
        with tempfile.TemporaryDirectory() as casa:
            viejo = os.environ.get("HOME")
            os.environ["HOME"] = casa
            try:
                spec = importlib.util.spec_from_file_location("narrar_voz_tmp", SCRIPT)
                modulo = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(modulo)
            finally:
                if viejo is None:
                    del os.environ["HOME"]
                else:
                    os.environ["HOME"] = viejo
            esperado = pathlib.Path(casa) / ".local/share/codestudio-voz/mi-voz.wav"
            self.assertEqual(modulo.MUESTRA, esperado)


# Módulos falsos: un TTS que devuelve audio de longitud proporcional
# al texto y registra cada llamada en FAKE_TTS_LOG.
TORCH_FALSO = '''
class Tensor:
    def __init__(self, forma):
        self.shape = tuple(forma)

def zeros(*forma):
    return Tensor(forma)

def cat(trozos, dim=-1):
    if not trozos:
        raise RuntimeError("torch.cat(): Expected a non-empty list of Tensors")
    return Tensor((trozos[0].shape[0], sum(t.shape[-1] for t in trozos)))

def set_num_threads(n):
    pass
'''

TORCHAUDIO_FALSO = '''
import json

def save(ruta, tensor, sr):
    with open(ruta, "w", encoding="utf-8") as f:
        json.dump({"muestras": tensor.shape[-1], "sr": sr}, f)
'''

CHATTERBOX_FALSO = '''
import json, os
import torch

class ChatterboxMultilingualTTS:
    def __init__(self):
        self.sr = 24000

    @classmethod
    def from_pretrained(cls, device="cpu"):
        return cls()

    def generate(self, texto, language_id="es", **kwargs):
        registro = os.environ.get("FAKE_TTS_LOG")
        if registro:
            with open(registro, "a", encoding="utf-8") as f:
                f.write(json.dumps({"texto": texto, "language_id": language_id,
                                    "audio_prompt_path": kwargs.get("audio_prompt_path")}) + "\\n")
        return torch.zeros(1, len(texto) * 100)
'''


class ConTtsFalsoTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = pathlib.Path(self.tmp.name)
        self.casa = base / "casa"
        self.trabajo = base / "trabajo"
        self.falsos = base / "falsos"
        for d in (self.casa, self.trabajo, self.falsos):
            d.mkdir(parents=True)
        (self.falsos / "torch.py").write_text(TORCH_FALSO, encoding="utf-8")
        (self.falsos / "torchaudio.py").write_text(TORCHAUDIO_FALSO, encoding="utf-8")
        paquete = self.falsos / "chatterbox"
        paquete.mkdir()
        (paquete / "__init__.py").write_text("", encoding="utf-8")
        (paquete / "mtl_tts.py").write_text(CHATTERBOX_FALSO, encoding="utf-8")
        self.log = base / "llamadas.jsonl"
        self.entorno = {
            "PYTHONPATH": str(self.falsos),
            "HOME": str(self.casa),
            "FAKE_TTS_LOG": str(self.log),
        }

    def correr(self, *args):
        return correr_script(*args, cwd=str(self.trabajo),
                             entorno=self.entorno, timeout=60)

    def llamadas(self):
        if not self.log.exists():
            return []
        return [json.loads(l) for l in self.log.read_text(encoding="utf-8").splitlines()]

    def salida(self, nombre="out.wav"):
        return json.loads((self.trabajo / nombre).read_text(encoding="utf-8"))

    def test_texto_suelto_una_frase_sin_pausa_final(self):
        r = self.correr("--texto", "Hola mundo", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.salida(), {"muestras": 10 * POR_CARACTER, "sr": SR})
        self.assertEqual(self.llamadas(), [
            {"texto": "Hola mundo", "language_id": "es", "audio_prompt_path": None}])
        self.assertIn("sin muestra de voz", r.stderr)
        self.assertIn("out.wav:", r.stdout)
        self.assertIn("s de voz", r.stdout)

    def test_guion_txt_una_frase_por_linea_y_salta_vacias(self):
        (self.trabajo / "guion.txt").write_text(
            "Primera frase\n\n  Segunda frase  \n", encoding="utf-8")
        r = self.correr("--guion", "guion.txt", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        textos = [c["texto"] for c in self.llamadas()]
        self.assertEqual(textos, ["Primera frase", "Segunda frase"])
        # frase + silencio de 0,4 s + frase (sin silencio final)
        esperado = 13 * POR_CARACTER + int(0.4 * SR) + 13 * POR_CARACTER
        self.assertEqual(self.salida()["muestras"], esperado)

    def test_guion_json_ordena_por_tiempo_e_inserta_silencio(self):
        escenas = [{"t": 5.0, "texto": "tarde"}, {"t": 1.0, "texto": "pronto"}]
        (self.trabajo / "escenas.json").write_text(
            json.dumps(escenas), encoding="utf-8")
        r = self.correr("--guion", "escenas.json", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        textos = [c["texto"] for c in self.llamadas()]
        self.assertEqual(textos, ["pronto", "tarde"])
        # 1,0 s de silencio + "pronto" + silencio hasta 5,0 s + "tarde"
        esperado = SR + 6 * POR_CARACTER + (5 * SR - (SR + 6 * POR_CARACTER)) + 5 * POR_CARACTER
        self.assertEqual(self.salida()["muestras"], esperado)

    def test_guion_json_espera_a_que_termine_la_frase_anterior(self):
        escenas = [{"t": 0.5, "texto": "primera frase larga"},
                   {"t": 0.6, "texto": "segunda"}]
        (self.trabajo / "escenas.json").write_text(
            json.dumps(escenas), encoding="utf-8")
        r = self.correr("--guion", "escenas.json", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        # 0,5 s + 19 caracteres, y la segunda empieza cuando termina
        # la primera (0,6 s < 0,5 s + 1900 muestras), no en su segundo
        esperado = int(0.5 * SR) + 19 * POR_CARACTER + 500 + 7 * POR_CARACTER
        self.assertEqual(self.salida()["muestras"], esperado)

    def test_idioma_pt_llega_al_modelo(self):
        r = self.correr("--texto", "Olá", "--idioma", "pt", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.llamadas()[0]["language_id"], "pt")

    def test_pausa_personalizada(self):
        (self.trabajo / "guion.txt").write_text("una\ndos\n", encoding="utf-8")
        r = self.correr("--guion", "guion.txt", "--pausa", "1.0", "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        esperado = 3 * POR_CARACTER + SR + 3 * POR_CARACTER
        self.assertEqual(self.salida()["muestras"], esperado)

    def test_muestra_existente_se_pasa_al_modelo(self):
        (self.trabajo / "mi-voz.wav").write_bytes(b"falso")
        r = self.correr("--texto", "hola", "--muestra", "mi-voz.wav",
                        "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.llamadas()[0]["audio_prompt_path"], "mi-voz.wav")
        self.assertNotIn("sin muestra de voz", r.stderr)

    def test_muestra_inexistente_usa_la_voz_por_defecto(self):
        r = self.correr("--texto", "hola", "--muestra", "no-existe.wav",
                        "--salida", "out.wav")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIsNone(self.llamadas()[0]["audio_prompt_path"])
        self.assertIn("sin muestra de voz", r.stderr)


if __name__ == "__main__":
    unittest.main(verbosity=2)
