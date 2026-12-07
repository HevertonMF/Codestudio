#!/usr/bin/env python3
# Narración con la voz del usuario, gratis y local (Chatterbox Multilingual en CPU). Nada sale del ordenador.
#
#   narrar.py --texto "Hola, esto es mi proyecto" --idioma es --salida narracion.wav
#   narrar.py --guion guion.txt --idioma pt --salida narracion.wav      (una frase por línea, con una pausa entre ellas)
#   narrar.py --guion escenas.json --salida narracion.wav               ([{"t": 3.5, "texto": "..."}]: cada frase en su segundo, para un vídeo)
#
# La muestra de la voz es ~/.local/share/codestudio-voz/mi-voz.wav (se graba con grabar_muestra.sh). Sin muestra usa la voz por defecto.
import argparse, json, os, sys, time
from pathlib import Path

MUESTRA = Path.home() / ".local/share/codestudio-voz/mi-voz.wav"

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--texto"); p.add_argument("--guion"); p.add_argument("--idioma", default="es")
    p.add_argument("--salida", default="narracion.wav"); p.add_argument("--muestra", default=str(MUESTRA))
    p.add_argument("--pausa", type=float, default=0.4, help="segundos de silencio entre frases")
    a = p.parse_args()
    if not a.texto and not a.guion: sys.exit("Falta --texto o --guion")

    import torch, torchaudio
    from chatterbox.mtl_tts import ChatterboxMultilingualTTS
    torch.set_num_threads(max(1, (os.cpu_count() or 4) // 2))
    inicio = time.time()
    modelo = ChatterboxMultilingualTTS.from_pretrained(device="cpu")
    muestra = a.muestra if a.muestra and Path(a.muestra).exists() else None
    if not muestra: print("Aviso: sin muestra de voz, se usa la voz por defecto", file=sys.stderr)
    hablar = lambda t: modelo.generate(t, language_id=a.idioma, **({"audio_prompt_path": muestra} if muestra else {}))
    sr = modelo.sr

    # frases: texto suelto, una por línea, o escenas con su segundo
    escenas = None
    if a.guion:
        contenido = Path(a.guion).read_text(encoding="utf-8")
        if a.guion.endswith(".json"): escenas = json.loads(contenido)
        else: frases = [l.strip() for l in contenido.splitlines() if l.strip()]
    else: frases = [a.texto]

    if escenas:   # cada frase empieza en su segundo; si la anterior aún habla, espera a que termine
        trozos, cursor = [], 0
        for e in sorted(escenas, key=lambda e: e["t"]):
            audio = hablar(e["texto"])
            desde = max(int(e["t"] * sr), cursor)
            if desde > cursor: trozos.append(torch.zeros(1, desde - cursor))
            trozos.append(audio); cursor = desde + audio.shape[-1]
        total = torch.cat(trozos, dim=-1)
    else:
        silencio = torch.zeros(1, int(a.pausa * sr)); trozos = []
        for f in frases: trozos += [hablar(f), silencio]
        total = torch.cat(trozos[:-1], dim=-1)

    torchaudio.save(a.salida, total, sr)
    print(f"{a.salida}: {total.shape[-1] / sr:.1f} s de voz en {time.time() - inicio:.0f} s")

if __name__ == "__main__":
    main()
