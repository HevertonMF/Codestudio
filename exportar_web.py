# Genera web/datos.js y web/interfaz_es.js a partir de los archivos de datos/,
# y scripts/soluciones.mjs (solo servidor: nunca va en la parte pública).
# Ejecutar después de cambiar problemas, preguntas o traducciones.
import copy, hashlib, json, os

CARPETA = os.path.dirname(os.path.abspath(__file__))
DATOS = os.path.join(CARPETA, "datos")


def leer(nombre, por_defecto):
    ruta = os.path.join(DATOS, nombre)
    return json.load(open(ruta, encoding="utf-8")) if os.path.exists(ruta) else por_defecto


problemas = leer("problemas.json", [])
preguntas = leer("preguntas.json", [])
comportamentales = leer("comportamentales.json", [])
traducciones = leer("traducciones_es.json", {"problemas": {}, "preguntas": {}, "comportamentales": {}})
interfaz_es = leer("interfaz_es.json", {})
nombres_antiguos = leer("nombres_antiguos.json", {})   # para convertir el progreso guardado antes del cambio de nombres

# Cada elemento recibe su versión en español en el campo "es"
for p in problemas:
    if p["nombre_funcion"] in traducciones["problemas"]:
        p["es"] = traducciones["problemas"][p["nombre_funcion"]]
for i, q in enumerate(preguntas):
    if str(i) in traducciones["preguntas"]:
        q["es"] = traducciones["preguntas"][str(i)]
for i, q in enumerate(comportamentales):
    if str(i) in traducciones["comportamentales"]:
        q["es"] = traducciones["comportamentales"][str(i)]

def huella(valor):
    # Huella del resultado esperado de una prueba oculta: el navegador corre la
    # función del alumno y compara huellas, sin que la respuesta viaje en claro.
    canonico = json.dumps(valor, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    return "sha256:" + hashlib.sha256(canonico.encode("utf-8")).hexdigest()


# Parte pública: sin la solución comentada y con el esperado de cada prueba
# oculta sustituido por su huella. Las soluciones (pt/es) quedan solo en el
# módulo del servidor, que las sirve de una en una por /api/solucion.
soluciones = {}
publicos = copy.deepcopy(problemas)
for p in publicos:
    soluciones[p["nombre_funcion"]] = {"pt": p.pop("solucion", ""),
                                        "es": (p.get("es") or {}).pop("solucion", "")}
    p["ocultos"] = [[args, huella(esperado)] for args, esperado in p.get("ocultos", [])]

web = os.path.join(CARPETA, "web")
CABECERA = ("// Generado por exportar_web.py desde datos/: no editar a mano.\n"
            "// Para cambiarlo, edita datos/ y vuelve a correr: python3 exportar_web.py\n")
with open(os.path.join(web, "datos.js"), "w", encoding="utf-8") as f:
    f.write(CABECERA + "window.DATOS = " + json.dumps({"problemas": publicos, "preguntas": preguntas, "comportamentales": comportamentales, "nombres_antiguos": nombres_antiguos},
                                           ensure_ascii=False, indent=1) + ";\n")
with open(os.path.join(web, "interfaz_es.js"), "w", encoding="utf-8") as f:
    f.write(CABECERA + "window.INTERFAZ_ES = " + json.dumps(interfaz_es, ensure_ascii=False, indent=1) + ";\n")

os.makedirs(os.path.join(CARPETA, "scripts"), exist_ok=True)
with open(os.path.join(CARPETA, "scripts", "soluciones.mjs"), "w", encoding="utf-8") as f:
    f.write(CABECERA + "export const SOLUCIONES = " + json.dumps(soluciones, ensure_ascii=False, indent=1) + ";\n")

ocultos = sum(len(p.get("ocultos", [])) for p in problemas)
con_es = sum("es" in x for x in problemas + preguntas + comportamentales)
print(f"{web}: {len(problemas)} problemas, {ocultos} pruebas ocultas, {len(preguntas)} preguntas, "
      f"{len(comportamentales)} comportamentales; {con_es} con español, {len(interfaz_es)} textos de interfaz en español")
