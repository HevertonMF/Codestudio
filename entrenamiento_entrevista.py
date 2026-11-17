# -*- coding: utf-8 -*-
"""
Entrenamiento para entrevistas de programación
App de terminal para practicar problemas clásicos de entrevista técnica,
hacer simulacros cronometrados y repasar teoría. Solo biblioteca estándar.
(La interfaz se muestra en portugués; el código está en español.)

Uso:  python entrenamiento_entrevista.py
"""
import json
import os
import random
import subprocess
import sys
import time

CARPETA = os.path.dirname(os.path.abspath(__file__))
CARPETA_SOLUCIONES = os.path.join(CARPETA, "soluciones")
ARCHIVO_PROGRESO = os.path.join(CARPETA, "progreso.json")
LIMITE_PRUEBA_SEG = 5          # tiempo máximo para ejecutar todas las pruebas (detecta bucle infinito)
DURACION_SIMULACRO_MIN = 45

# ---------------------------------------------------------------------------
# Datos (en datos/): problemas con sus pruebas, preguntas del quiz y nombres antiguos
# ---------------------------------------------------------------------------
CARPETA_DATOS = os.path.join(CARPETA, "datos")


def _leer_datos(nombre, por_defecto):
    ruta = os.path.join(CARPETA_DATOS, nombre)
    if not os.path.exists(ruta):
        return por_defecto
    with open(ruta, encoding="utf-8") as f:
        return json.load(f)


# pruebas = [ [argumentos...], esperado ]; ocultos = pruebas que solo muestran pasó/falló
PROBLEMAS = _leer_datos("problemas.json", [])
# respuesta = índice (0..3) de la opción correcta
PREGUNTAS = [(q["pregunta"], q["opciones"], q["respuesta"], q["explicacion"]) for q in _leer_datos("preguntas.json", [])]
# nombre_funcion antiguo (en portugués) -> nombre nuevo, para convertir progreso y soluciones guardados
NOMBRES_ANTIGUOS = _leer_datos("nombres_antiguos.json", {})

# Claves antiguas (en portugués) del progreso guardado -> claves nuevas
_CLAVES_ANTIGUAS = {"resolvido": "resuelto", "tentativas": "intentos", "dicas": "pistas", "desistiu": "rendido",
                    "melhor_tempo_seg": "mejor_tiempo_seg", "acertos": "aciertos", "simulados": "simulacros",
                    "resolvidos": "resueltos", "tempo_seg": "tiempo_seg", "detalhe": "detalle",
                    "status": "estado"}
_ESTADOS_ANTIGUOS = {"resolvido": "resuelto", "desistiu": "rendido", "voltou": "volvio", "tempo": "tiempo"}


def _convertir_progreso_antiguo(p):
    """Convierte el progreso guardado con las claves antiguas (portugués) al formato nuevo."""
    if isinstance(p, dict):
        nuevo = {}
        for k, v in p.items():
            k2 = _CLAVES_ANTIGUAS.get(k, k)
            if k == "problemas" and isinstance(v, dict):
                nuevo[k2] = {NOMBRES_ANTIGUOS.get(n, n): _convertir_progreso_antiguo(e) for n, e in v.items()}
            elif k2 == "estado" and v in _ESTADOS_ANTIGUOS:
                nuevo[k2] = _ESTADOS_ANTIGUOS[v]
            else:
                nuevo[k2] = _convertir_progreso_antiguo(v)
        return nuevo
    if isinstance(p, list):
        return [_convertir_progreso_antiguo(x) for x in p]
    return p


def _migrar_archivos_antiguos():
    """Una sola vez: progresso.json -> progreso.json y solucoes/ -> soluciones/ (con los nombres nuevos de las funciones)."""
    antiguo = os.path.join(CARPETA, "progresso.json")
    if os.path.exists(antiguo) and not os.path.exists(ARCHIVO_PROGRESO):
        try:
            with open(antiguo, encoding="utf-8") as f:
                datos = _convertir_progreso_antiguo(json.load(f))
            with open(ARCHIVO_PROGRESO, "w", encoding="utf-8") as f:
                json.dump(datos, f, indent=2, ensure_ascii=False)
            os.replace(antiguo, antiguo + ".antiguo")
        except (OSError, ValueError):
            pass
    carpeta_antigua = os.path.join(CARPETA, "solucoes")
    if os.path.isdir(carpeta_antigua):
        os.makedirs(CARPETA_SOLUCIONES, exist_ok=True)
        for nombre in os.listdir(carpeta_antigua):
            base, ext = os.path.splitext(nombre)
            nuevo = NOMBRES_ANTIGUOS.get(base, base)
            destino = os.path.join(CARPETA_SOLUCIONES, nuevo + ext)
            origen = os.path.join(carpeta_antigua, nombre)
            if os.path.exists(destino) or not os.path.isfile(origen):
                continue
            with open(origen, encoding="utf-8") as f:
                codigo = f.read()
            if nuevo != base:
                codigo = codigo.replace(f"def {base}(", f"def {nuevo}(")
            with open(destino, "w", encoding="utf-8") as f:
                f.write(codigo)
        try:
            os.replace(carpeta_antigua, carpeta_antigua + "_antiguo")
        except OSError:
            pass


# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------
def limpiar_pantalla():
    os.system("cls" if os.name == "nt" else "clear")


def pausar():
    input("\n(Enter para continuar) ")


def cargar_progreso():
    base = {"problemas": {}, "quiz": {"respondidas": 0, "aciertos": 0}, "simulacros": []}
    if os.path.exists(ARCHIVO_PROGRESO):
        try:
            with open(ARCHIVO_PROGRESO, encoding="utf-8") as f:
                datos = json.load(f)
            base.update(datos)
        except (OSError, ValueError):
            print("Aviso: progreso.json estava corrompido; começando do zero.")
    return base


def guardar_progreso(prog):
    with open(ARCHIVO_PROGRESO, "w", encoding="utf-8") as f:
        json.dump(prog, f, indent=2, ensure_ascii=False)


def estadisticas_problema(prog, problema):
    return prog["problemas"].setdefault(problema["nombre_funcion"], {
        "resuelto": False, "intentos": 0, "pistas": 0, "rendido": False, "mejor_tiempo_seg": None})


def ruta_solucion(problema):
    return os.path.join(CARPETA_SOLUCIONES, problema["nombre_funcion"] + ".py")


def preparar_archivo(problema):
    """Crea soluciones/<funcion>.py con la firma, sin borrar lo que ya escribiste."""
    os.makedirs(CARPETA_SOLUCIONES, exist_ok=True)
    ruta = ruta_solucion(problema)
    if not os.path.exists(ruta):
        enunciado = "\n".join("# " + l for l in dividir_lineas(problema["enunciado"], 76))
        with open(ruta, "w", encoding="utf-8") as f:
            f.write(f"# {problema['titulo']} ({problema['nivel']})\n{enunciado}\n\n"
                    f"{problema['firma']}\n    # escreva sua solução aqui\n    pass\n")
    return ruta


def dividir_lineas(texto, ancho):
    lineas, actual = [], ""
    for palabra in texto.split():
        if len(actual) + len(palabra) + 1 > ancho:
            lineas.append(actual)
            actual = palabra
        else:
            actual = (actual + " " + palabra).strip()
    if actual:
        lineas.append(actual)
    return lineas


def abrir_en_editor(ruta):
    try:
        if os.name == "nt":
            os.startfile(ruta)  # abre en el editor asociado a .py
        else:
            subprocess.Popen(["xdg-open" if sys.platform != "darwin" else "open", ruta])
    except OSError:
        print("Não consegui abrir o editor; abra o arquivo manualmente.")


# ---------------------------------------------------------------------------
# Ejecutar pruebas en un proceso separado (protege contra bucle infinito y bloqueos)
# ---------------------------------------------------------------------------
def _ejecutor_de_pruebas(ruta, nombre_funcion, pruebas_json):
    """Se ejecuta dentro del subproceso: carga el archivo del usuario e imprime JSON con los resultados."""
    import importlib.util
    resultados = []
    try:
        especificacion = importlib.util.spec_from_file_location("solucion_usuario", ruta)
        modulo = importlib.util.module_from_spec(especificacion)
        especificacion.loader.exec_module(modulo)
        funcion = getattr(modulo, nombre_funcion)
    except Exception as e:  # error de sintaxis, función faltante, etc.
        print(json.dumps({"error_cargar": f"{type(e).__name__}: {e}"}))
        return
    for args, esperado in json.loads(pruebas_json):
        inicio = time.perf_counter()
        try:
            obtenido = funcion(*json.loads(json.dumps(args)))  # copia: la función no estropea el caso
            if isinstance(obtenido, tuple):
                obtenido = list(obtenido)
            resultados.append({"ok": obtenido == esperado, "obtenido": repr(obtenido),
                               "ms": (time.perf_counter() - inicio) * 1000})
        except Exception as e:
            resultados.append({"ok": False, "obtenido": f"EXCEÇÃO {type(e).__name__}: {e}",
                               "ms": (time.perf_counter() - inicio) * 1000})
    print(json.dumps({"resultados": resultados}))


def probar(problema):
    """Devuelve True si pasó todas las pruebas."""
    ruta = ruta_solucion(problema)
    pruebas = list(problema["pruebas"]) + list(problema.get("ocultos", []))
    n_visibles = len(problema["pruebas"])
    try:
        proceso = subprocess.run(
            [sys.executable, os.path.abspath(__file__), "--ejecutar-pruebas",
             ruta, problema["nombre_funcion"], json.dumps(pruebas)],
            capture_output=True, text=True, encoding="utf-8", timeout=LIMITE_PRUEBA_SEG)
    except subprocess.TimeoutExpired:
        print(f"\n⏱  Passou de {LIMITE_PRUEBA_SEG}s: provável laço infinito ou solução lenta demais.")
        return False

    salida_usuario = proceso.stdout.strip().splitlines()
    if proceso.returncode != 0 or not salida_usuario:
        print("\nErro ao rodar:\n" + (proceso.stderr.strip() or "(sem saída)"))
        return False
    impresiones = salida_usuario[:-1]
    if impresiones:
        print("\n--- seus print() ---\n" + "\n".join(impresiones[:20]) + "\n--------------------")
    datos = json.loads(salida_usuario[-1])
    if "error_cargar" in datos:
        print("\nNão consegui carregar sua solução: " + datos["error_cargar"])
        return False

    aprobado = 0
    print()
    for i, ((args, esperado), r) in enumerate(zip(pruebas, datos["resultados"]), 1):
        entrada = ", ".join(repr(a) for a in args)
        etiqueta = f"Teste {i}" if i <= n_visibles else f"Teste oculto {i - n_visibles}"
        if r["ok"]:
            aprobado += 1
            print(f"  ✔ {etiqueta}: passou  ({r['ms']:.2f} ms)")
        elif i > n_visibles:
            print(f"  ✘ {etiqueta}: FALHOU (entrada escondida; pense em casos de borda: vazio, um elemento, repetidos, negativos)")
        else:
            print(f"  ✘ Teste {i}: FALHOU\n      entrada : {problema['nombre_funcion']}({entrada})"
                  f"\n      esperado: {esperado!r}\n      obtido  : {r['obtenido']}")
    print(f"\n  Resultado: {aprobado}/{len(pruebas)} testes ({n_visibles} visíveis + {len(pruebas) - n_visibles} ocultos).")
    return aprobado == len(pruebas)


# ---------------------------------------------------------------------------
# Pantallas
# ---------------------------------------------------------------------------
def mostrar_enunciado(problema, encabezado=""):
    limpiar_pantalla()
    if encabezado:
        print(encabezado)
    print(f"=== {problema['titulo']}  [{problema['nivel']}] ===\n")
    print("\n".join(dividir_lineas(problema["enunciado"], 78)))
    print(f"\nAssinatura: {problema['firma']}")
    print(f"Exemplo: {problema['nombre_funcion']}({', '.join(repr(a) for a in problema['pruebas'][0][0])})"
          f" -> {problema['pruebas'][0][1]!r}")


def sesion_problema(problema, prog, plazo=None, encabezado=""):
    """Bucle T/D/S/E/V. Devuelve 'resuelto', 'rendido', 'volvio' o 'tiempo'."""
    est = estadisticas_problema(prog, problema)
    ruta = preparar_archivo(problema)
    inicio = time.time()
    pistas_vistas = 0
    mostrar_enunciado(problema, encabezado)
    print(f"\nSeu arquivo: {ruta}")
    print("Edite no seu editor, salve e volte aqui para testar.")
    while True:
        if plazo:
            resta = plazo - time.time()
            if resta <= 0:
                print("\n⏰ O tempo do simulado acabou!")
                return "tiempo"
            print(f"\n[Tempo restante: {int(resta // 60):02d}:{int(resta % 60):02d}]")
        opcion = input("\n[T] testar  [E] abrir no editor  [D] dica  [S] solução  [R] reler enunciado  [V] voltar: ").strip().upper()
        if opcion == "T":
            est["intentos"] += 1
            if probar(problema):
                gastado = time.time() - inicio
                print(f"\n🎉 Resolvido em {int(gastado // 60)} min {int(gastado % 60)} s!")
                if not est["rendido"]:
                    est["resuelto"] = True
                    if est["mejor_tiempo_seg"] is None or gastado < est["mejor_tiempo_seg"]:
                        est["mejor_tiempo_seg"] = round(gastado)
                guardar_progreso(prog)
                print("Dica de entrevista: explique em voz alta a complexidade de tempo e espaço da sua solução.")
                pausar()
                return "resuelto"
            guardar_progreso(prog)
        elif opcion == "E":
            abrir_en_editor(ruta)
        elif opcion == "D":
            if pistas_vistas < len(problema["pistas"]):
                print(f"\n💡 Dica {pistas_vistas + 1}: {problema['pistas'][pistas_vistas]}")
                pistas_vistas += 1
                est["pistas"] += 1
                guardar_progreso(prog)
            else:
                print("\nAcabaram as dicas. Tente, ou veja a solução.")
        elif opcion == "S":
            if input("Ver a solução conta como desistência. Confirmar? (s/n): ").strip().lower() == "s":
                est["rendido"] = True
                guardar_progreso(prog)
                print("\n" + problema["solucion"])
                pausar()
                return "rendido"
        elif opcion == "R":
            mostrar_enunciado(problema, encabezado)
        elif opcion == "V":
            return "volvio"


def elegir_nivel():
    print("\nNível:  1) fácil   2) médio   3) difícil   4) qualquer")
    return {"1": "fácil", "2": "médio", "3": "difícil", "4": None}.get(input("> ").strip(), "x")


def menu_resolver(prog):
    nivel = elegir_nivel()
    if nivel == "x":
        return
    lista = [p for p in PROBLEMAS if nivel is None or p["nivel"] == nivel]
    limpiar_pantalla()
    print("=== Problemas ===\n")
    for i, p in enumerate(lista, 1):
        est = prog["problemas"].get(p["nombre_funcion"], {})
        marca = "✔" if est.get("resuelto") else ("✘" if est.get("rendido") else " ")
        print(f"  {i:2d}) [{marca}] {p['titulo']}  ({p['nivel']})")
    print("\n   A) aleatório entre os que você ainda não resolveu")
    opcion = input("\nEscolha: ").strip().upper()
    if opcion == "A":
        pendientes = [p for p in lista if not prog["problemas"].get(p["nombre_funcion"], {}).get("resuelto")]
        if not pendientes:
            print("Você já resolveu todos deste nível! 👏")
            pausar()
            return
        sesion_problema(random.choice(pendientes), prog)
    elif opcion.isdigit() and 1 <= int(opcion) <= len(lista):
        sesion_problema(lista[int(opcion) - 1], prog)


def simulacro(prog):
    limpiar_pantalla()
    print(f"=== Simulado de entrevista ===\n\n3 problemas (fácil, médio, difícil), {DURACION_SIMULACRO_MIN} minutos no total.")
    print("Como numa entrevista real: leia, pense em voz alta, faça a força bruta e depois otimize.")
    if input("\nComeçar? (s/n): ").strip().lower() != "s":
        return
    elegidos = [random.choice([p for p in PROBLEMAS if p["nivel"] == n]) for n in ("fácil", "médio", "difícil")]
    # En el simulacro comenzamos con un archivo limpio, para que el desafío sea válido
    for p in elegidos:
        c = ruta_solucion(p)
        if os.path.exists(c):
            os.replace(c, c + ".anterior")
    inicio = time.time()
    plazo = inicio + DURACION_SIMULACRO_MIN * 60
    resultado = []
    for i, p in enumerate(elegidos, 1):
        estado = sesion_problema(p, prog, plazo, f"[Simulado — problema {i}/3]\n")
        resultado.append({"problema": p["titulo"], "estado": estado})
        if estado == "tiempo":
            break
    gastado = round(time.time() - inicio)
    resueltos = sum(r["estado"] == "resuelto" for r in resultado)
    prog["simulacros"].append({"data": time.strftime("%Y-%m-%d %H:%M"), "resueltos": resueltos,
                              "tiempo_seg": gastado, "detalle": resultado})
    guardar_progreso(prog)
    limpiar_pantalla()
    print(f"=== Fim do simulado ===\n\nResolvidos: {resueltos}/3   Tempo: {gastado // 60} min {gastado % 60} s\n")
    for r in resultado:
        print(f"  - {r['problema']}: {r['estado']}")
    evaluacion = {3: "Excelente — nível de aprovação.", 2: "Bom! Revise o que faltou.",
                 1: "Continue praticando os de nível médio.", 0: "Comece pelos fáceis no modo treino."}
    print("\n" + evaluacion[resueltos])
    pausar()


def quiz(prog):
    preguntas = random.sample(PREGUNTAS, 5)
    aciertos = 0
    for i, (texto, opciones, correcta, explicacion) in enumerate(preguntas, 1):
        limpiar_pantalla()
        print(f"=== Quiz teórico — pergunta {i}/5 ===\n\n{texto}\n")
        for j, o in enumerate(opciones, 1):
            print(f"  {j}) {o}")
        resp = ""
        while resp not in ("1", "2", "3", "4"):
            resp = input("\nSua resposta (1-4): ").strip()
        if int(resp) - 1 == correcta:
            aciertos += 1
            print("\n✔ Correto!")
        else:
            print(f"\n✘ Errado. A certa é: {correcta + 1}) {opciones[correcta]}")
        print("   " + explicacion)
        pausar()
    prog["quiz"]["respondidas"] += 5
    prog["quiz"]["aciertos"] += aciertos
    guardar_progreso(prog)
    limpiar_pantalla()
    print(f"Você acertou {aciertos} de 5.")
    pausar()


def mostrar_progreso(prog):
    limpiar_pantalla()
    print("=== Meu progresso ===\n")
    for nivel in ("fácil", "médio", "difícil"):
        del_nivel = [p for p in PROBLEMAS if p["nivel"] == nivel]
        hechos = sum(prog["problemas"].get(p["nombre_funcion"], {}).get("resuelto", False) for p in del_nivel)
        barra = "█" * hechos + "░" * (len(del_nivel) - hechos)
        print(f"  {nivel:8s} {barra}  {hechos}/{len(del_nivel)}")
    intentos_n = sum(s["intentos"] for s in prog["problemas"].values())
    pistas = sum(s["pistas"] for s in prog["problemas"].values())
    print(f"\n  Tentativas de teste: {intentos_n}   Dicas usadas: {pistas}")
    q = prog["quiz"]
    if q["respondidas"]:
        print(f"  Quiz: {q['aciertos']}/{q['respondidas']} ({100 * q['aciertos'] // q['respondidas']}%)")
    if prog["simulacros"]:
        print("\n  Últimos simulados:")
        for s in prog["simulacros"][-5:]:
            print(f"    {s['data']}  {s['resueltos']}/3 resolvidos em {s['tiempo_seg'] // 60} min")
    pausar()


def principal():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    _migrar_archivos_antiguos()
    prog = cargar_progreso()
    while True:
        limpiar_pantalla()
        print("╔════════════════════════════════════════╗")
        print("║  TREINO PARA ENTREVISTA DE PROGRAMAÇÃO ║")
        print("╚════════════════════════════════════════╝")
        print("\n  1) Resolver problema")
        print(f"  2) Simulado de entrevista ({DURACION_SIMULACRO_MIN} min)")
        print("  3) Perguntas teóricas")
        print("  4) Meu progresso")
        print("  0) Sair")
        opcion = input("\nEscolha: ").strip()
        try:
            if opcion == "1":
                menu_resolver(prog)
            elif opcion == "2":
                simulacro(prog)
            elif opcion == "3":
                quiz(prog)
            elif opcion == "4":
                mostrar_progreso(prog)
            elif opcion == "0":
                guardar_progreso(prog)
                print("Bons estudos! 👋")
                break
        except KeyboardInterrupt:
            print("\n(voltando ao menu)")


if __name__ == "__main__":
    if len(sys.argv) == 5 and sys.argv[1] == "--ejecutar-pruebas":
        _ejecutor_de_pruebas(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        principal()
