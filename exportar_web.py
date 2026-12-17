# Genera web/datos.js y web/interfaz_es.js a partir de los archivos de datos/.
# Ejecutar después de cambiar problemas, preguntas o traducciones.
import json, os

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

web = os.path.join(CARPETA, "web")
CABECERA = ("// Generado por exportar_web.py desde datos/: no editar a mano.\n"
            "// Para cambiarlo, edita datos/ y vuelve a correr: python3 exportar_web.py\n")
with open(os.path.join(web, "datos.js"), "w", encoding="utf-8") as f:
    f.write(CABECERA + "window.DATOS = " + json.dumps({"problemas": problemas, "preguntas": preguntas, "comportamentales": comportamentales, "nombres_antiguos": nombres_antiguos},
                                           ensure_ascii=False, indent=1) + ";\n")
with open(os.path.join(web, "interfaz_es.js"), "w", encoding="utf-8") as f:
    f.write(CABECERA + "window.INTERFAZ_ES = " + json.dumps(interfaz_es, ensure_ascii=False, indent=1) + ";\n")

ocultos = sum(len(p.get("ocultos", [])) for p in problemas)
con_es = sum("es" in x for x in problemas + preguntas + comportamentales)
print(f"{web}: {len(problemas)} problemas, {ocultos} pruebas ocultas, {len(preguntas)} preguntas, "
      f"{len(comportamentales)} comportamentales; {con_es} con español, {len(interfaz_es)} textos de interfaz en español")
