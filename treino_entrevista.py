# -*- coding: utf-8 -*-
"""
Treino para Entrevista de Programação
App de terminal para praticar problemas clássicos de entrevista técnica,
fazer simulados cronometrados e revisar teoria. Só biblioteca padrão.

Uso:  python treino_entrevista.py
"""
import json
import os
import random
import subprocess
import sys
import time

PASTA = os.path.dirname(os.path.abspath(__file__))
PASTA_SOLUCOES = os.path.join(PASTA, "solucoes")
ARQ_PROGRESSO = os.path.join(PASTA, "progresso.json")
LIMITE_TESTE_SEG = 5          # tempo máximo para rodar todos os testes (pega laço infinito)
DURACAO_SIMULADO_MIN = 45

# ---------------------------------------------------------------------------
# Banco de problemas.  testes = [ ([argumentos...], esperado), ... ]
# ---------------------------------------------------------------------------
PROBLEMAS = [
    {
        "titulo": "FizzBuzz", "nivel": "fácil", "nome_funcao": "fizzbuzz",
        "assinatura": "def fizzbuzz(n):",
        "enunciado": "Retorne uma lista de strings de 1 até n. Múltiplos de 3 viram 'Fizz', "
                     "de 5 viram 'Buzz', de ambos viram 'FizzBuzz'; os demais viram o próprio número em texto.",
        "testes": [([1], ["1"]), ([5], ["1", "2", "Fizz", "4", "Buzz"]),
                   ([15], ["1", "2", "Fizz", "4", "Buzz", "Fizz", "7", "8", "Fizz", "Buzz", "11", "Fizz", "13", "14", "FizzBuzz"])],
        "dicas": ["Teste primeiro o caso 'divisível por 15', senão ele nunca é alcançado.",
                  "Use o operador % (resto) e str(i) para os outros números."],
        "solucao": '''def fizzbuzz(n):
    saida = []
    for i in range(1, n + 1):
        if i % 15 == 0:
            saida.append("FizzBuzz")
        elif i % 3 == 0:
            saida.append("Fizz")
        elif i % 5 == 0:
            saida.append("Buzz")
        else:
            saida.append(str(i))
    return saida
# Tempo O(n), espaço O(n) para a lista de saída.''',
    },
    {
        "titulo": "Inverter string", "nivel": "fácil", "nome_funcao": "inverter",
        "assinatura": "def inverter(s):",
        "enunciado": "Retorne a string s invertida, SEM usar s[::-1] nem reversed() (o entrevistador quer ver o algoritmo).",
        "testes": [(["abc"], "cba"), ([""], ""), (["a"], "a"), (["entrevista"], "atsivertne")],
        "dicas": ["Converta para lista e use dois ponteiros: um no começo e outro no fim.",
                  "Troque os caracteres e aproxime os ponteiros até eles se cruzarem."],
        "solucao": '''def inverter(s):
    chars = list(s)
    i, j = 0, len(chars) - 1
    while i < j:
        chars[i], chars[j] = chars[j], chars[i]
        i += 1
        j -= 1
    return "".join(chars)
# Tempo O(n), espaço O(n) (strings em Python são imutáveis).''',
    },
    {
        "titulo": "Palíndromo", "nivel": "fácil", "nome_funcao": "eh_palindromo",
        "assinatura": "def eh_palindromo(s):",
        "enunciado": "Retorne True se s for palíndromo considerando só letras e números e ignorando maiúsculas. "
                     "Ex.: 'A man, a plan, a canal: Panama' -> True.",
        "testes": [(["A man, a plan, a canal: Panama"], True), (["race a car"], False), ([""], True),
                   (["Socorram-me, subi no onibus em Marrocos"], True), (["0P"], False)],
        "dicas": ["Filtre com c.isalnum() e normalize com c.lower().",
                  "Dois ponteiros evitam criar uma string nova (espaço O(1))."],
        "solucao": '''def eh_palindromo(s):
    i, j = 0, len(s) - 1
    while i < j:
        if not s[i].isalnum():
            i += 1
        elif not s[j].isalnum():
            j -= 1
        elif s[i].lower() != s[j].lower():
            return False
        else:
            i += 1
            j -= 1
    return True
# Tempo O(n), espaço O(1).''',
    },
    {
        "titulo": "Two Sum", "nivel": "fácil", "nome_funcao": "two_sum",
        "assinatura": "def two_sum(nums, alvo):",
        "enunciado": "Dada a lista nums e um inteiro alvo, retorne os índices [i, j] (i < j) dos dois números "
                     "que somam alvo. Sempre existe exatamente uma resposta.",
        "testes": [([[2, 7, 11, 15], 9], [0, 1]), ([[3, 2, 4], 6], [1, 2]), ([[3, 3], 6], [0, 1]),
                   ([[-1, -2, -3, -4, -5], -8], [2, 4])],
        "dicas": ["A força bruta com dois laços é O(n²). Dá para fazer em uma passada.",
                  "Guarde num dicionário {valor: índice} e procure alvo - num antes de inserir."],
        "solucao": '''def two_sum(nums, alvo):
    vistos = {}
    for i, num in enumerate(nums):
        if alvo - num in vistos:
            return [vistos[alvo - num], i]
        vistos[num] = i
    return []
# Tempo O(n), espaço O(n).''',
    },
    {
        "titulo": "Anagramas", "nivel": "fácil", "nome_funcao": "sao_anagramas",
        "assinatura": "def sao_anagramas(a, b):",
        "enunciado": "Retorne True se as strings a e b forem anagramas (mesmas letras, mesmas quantidades).",
        "testes": [(["amor", "roma"], True), (["rato", "rata"], False), (["", ""], True),
                   (["aab", "abb"], False), (["listen", "silent"], True)],
        "dicas": ["Se os tamanhos forem diferentes, já é False.",
                  "Conte as letras com um dicionário (ou collections.Counter) e compare."],
        "solucao": '''def sao_anagramas(a, b):
    if len(a) != len(b):
        return False
    contagem = {}
    for c in a:
        contagem[c] = contagem.get(c, 0) + 1
    for c in b:
        if contagem.get(c, 0) == 0:
            return False
        contagem[c] -= 1
    return True
# Tempo O(n), espaço O(k) onde k = letras distintas. Ordenar seria O(n log n).''',
    },
    {
        "titulo": "Primeiro caractere não repetido", "nivel": "fácil", "nome_funcao": "primeiro_unico",
        "assinatura": "def primeiro_unico(s):",
        "enunciado": "Retorne o índice do primeiro caractere de s que aparece uma única vez, ou -1 se não existir.",
        "testes": [(["leetcode"], 0), (["loveleetcode"], 2), (["aabb"], -1), ([""], -1), (["z"], 0)],
        "dicas": ["Faça duas passadas: uma para contar, outra para achar.",
                  "Na segunda passada, retorne o primeiro índice cuja contagem é 1."],
        "solucao": '''def primeiro_unico(s):
    contagem = {}
    for c in s:
        contagem[c] = contagem.get(c, 0) + 1
    for i, c in enumerate(s):
        if contagem[c] == 1:
            return i
    return -1
# Tempo O(n), espaço O(k).''',
    },
    {
        "titulo": "Busca binária", "nivel": "médio", "nome_funcao": "busca_binaria",
        "assinatura": "def busca_binaria(nums, alvo):",
        "enunciado": "nums está ordenada em ordem crescente e sem repetidos. Retorne o índice de alvo ou -1. "
                     "Exigência: O(log n).",
        "testes": [([[-1, 0, 3, 5, 9, 12], 9], 4), ([[-1, 0, 3, 5, 9, 12], 2], -1), ([[], 1], -1),
                   ([[5], 5], 0), ([[1, 3, 5, 7, 9, 11, 13], 1], 0), ([[1, 3, 5, 7, 9, 11, 13], 13], 6)],
        "dicas": ["Mantenha esq e dir; o meio é (esq + dir) // 2.",
                  "Use while esq <= dir e mova esq = meio + 1 ou dir = meio - 1."],
        "solucao": '''def busca_binaria(nums, alvo):
    esq, dir = 0, len(nums) - 1
    while esq <= dir:
        meio = (esq + dir) // 2
        if nums[meio] == alvo:
            return meio
        if nums[meio] < alvo:
            esq = meio + 1
        else:
            dir = meio - 1
    return -1
# Tempo O(log n), espaço O(1).''',
    },
    {
        "titulo": "Parênteses válidos", "nivel": "médio", "nome_funcao": "parenteses_validos",
        "assinatura": "def parenteses_validos(s):",
        "enunciado": "s contém só '()[]{}'. Retorne True se todo símbolo aberto é fechado pelo mesmo tipo e na ordem certa.",
        "testes": [(["()"], True), (["()[]{}"], True), (["(]"], False), (["([)]"], False),
                   (["{[]}"], True), (["("], False), ([")"], False), ([""], True)],
        "dicas": ["Pense numa pilha: o último aberto tem que ser o primeiro fechado.",
                  "Use um dicionário {')': '(', ...}. No fim, a pilha precisa estar vazia."],
        "solucao": '''def parenteses_validos(s):
    pares = {")": "(", "]": "[", "}": "{"}
    pilha = []
    for c in s:
        if c in pares:
            if not pilha or pilha.pop() != pares[c]:
                return False
        else:
            pilha.append(c)
    return not pilha
# Tempo O(n), espaço O(n).''',
    },
    {
        "titulo": "Fibonacci", "nivel": "médio", "nome_funcao": "fibonacci",
        "assinatura": "def fibonacci(n):",
        "enunciado": "Retorne o n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Precisa funcionar rápido para n=70 "
                     "(a recursão ingênua é lenta demais).",
        "testes": [([0], 0), ([1], 1), ([2], 1), ([10], 55), ([30], 832040), ([70], 190392490709135)],
        "dicas": ["A recursão simples recalcula tudo: O(2^n). Guarde resultados (memoização) ou itere.",
                  "Basta guardar os dois últimos valores: a, b = b, a + b."],
        "solucao": '''def fibonacci(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a
# Tempo O(n), espaço O(1). (Programação dinâmica "de baixo para cima".)''',
    },
    {
        "titulo": "Mesclar listas ordenadas", "nivel": "médio", "nome_funcao": "mesclar",
        "assinatura": "def mesclar(a, b):",
        "enunciado": "a e b estão ordenadas. Retorne uma nova lista ordenada com todos os elementos, "
                     "sem usar sort()/sorted() (é o passo do merge sort).",
        "testes": [([[1, 2, 4], [1, 3, 4]], [1, 1, 2, 3, 4, 4]), ([[], []], []), ([[], [0]], [0]),
                   ([[5, 6, 7], [1, 2]], [1, 2, 5, 6, 7])],
        "dicas": ["Use um índice para cada lista e vá pegando o menor dos dois.",
                  "Quando uma acabar, acrescente o resto da outra de uma vez."],
        "solucao": '''def mesclar(a, b):
    i = j = 0
    saida = []
    while i < len(a) and j < len(b):
        if a[i] <= b[j]:
            saida.append(a[i]); i += 1
        else:
            saida.append(b[j]); j += 1
    saida.extend(a[i:])
    saida.extend(b[j:])
    return saida
# Tempo O(n + m), espaço O(n + m).''',
    },
    {
        "titulo": "Maior soma de subarray (Kadane)", "nivel": "difícil", "nome_funcao": "maior_subarray",
        "assinatura": "def maior_subarray(nums):",
        "enunciado": "Retorne a maior soma possível de um subarray contínuo e não vazio de nums. Meta: O(n).",
        "testes": [([[-2, 1, -3, 4, -1, 2, 1, -5, 4]], 6), ([[1]], 1), ([[5, 4, -1, 7, 8]], 23),
                   ([[-3, -1, -2]], -1)],
        "dicas": ["Para cada posição: vale mais continuar o subarray anterior ou começar de novo aqui?",
                  "atual = max(num, atual + num); melhor = max(melhor, atual). Cuidado com tudo negativo."],
        "solucao": '''def maior_subarray(nums):
    atual = melhor = nums[0]
    for num in nums[1:]:
        atual = max(num, atual + num)
        melhor = max(melhor, atual)
    return melhor
# Algoritmo de Kadane. Tempo O(n), espaço O(1).''',
    },
    {
        "titulo": "Rotacionar matriz", "nivel": "difícil", "nome_funcao": "rotacionar",
        "assinatura": "def rotacionar(matriz):",
        "enunciado": "Recebe uma matriz quadrada n x n (lista de listas) e retorna-a girada 90° no sentido horário.",
        "testes": [([[[1, 2], [3, 4]]], [[3, 1], [4, 2]]),
                   ([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [[7, 4, 1], [8, 5, 2], [9, 6, 3]]),
                   ([[[1]]], [[1]])],
        "dicas": ["Girar 90° horário = transpor (linha vira coluna) e depois inverter cada linha.",
                  "Transpor: troque m[i][j] com m[j][i] só para j > i."],
        "solucao": '''def rotacionar(matriz):
    n = len(matriz)
    m = [linha[:] for linha in matriz]   # cópia, para não mexer na entrada
    for i in range(n):
        for j in range(i + 1, n):
            m[i][j], m[j][i] = m[j][i], m[i][j]
    for linha in m:
        linha.reverse()
    return m
# Tempo O(n²), espaço O(1) extra se feito in-place (aqui O(n²) pela cópia).''',
    },
    {
        "titulo": "Maior substring sem repetição", "nivel": "difícil", "nome_funcao": "maior_sem_repeticao",
        "assinatura": "def maior_sem_repeticao(s):",
        "enunciado": "Retorne o tamanho da maior substring de s que não tem caracteres repetidos.",
        "testes": [(["abcabcbb"], 3), (["bbbbb"], 1), (["pwwkew"], 3), ([""], 0), (["dvdf"], 3), (["abba"], 2)],
        "dicas": ["Técnica da janela deslizante: dois ponteiros marcando o começo e o fim da janela.",
                  "Guarde a última posição de cada caractere; ao repetir, pule o início para depois dela."],
        "solucao": '''def maior_sem_repeticao(s):
    ultima = {}
    inicio = melhor = 0
    for i, c in enumerate(s):
        if c in ultima and ultima[c] >= inicio:
            inicio = ultima[c] + 1
        ultima[c] = i
        melhor = max(melhor, i - inicio + 1)
    return melhor
# Janela deslizante. Tempo O(n), espaço O(k).''',
    },
]

# ---------------------------------------------------------------------------
# Quiz teórico.  resposta = índice (0..3) da opção certa
# ---------------------------------------------------------------------------
PERGUNTAS = [
    ("Qual a complexidade de buscar um item numa lista NÃO ordenada?",
     ["O(1)", "O(log n)", "O(n)", "O(n²)"], 2,
     "No pior caso é preciso olhar todos os elementos: O(n)."),
    ("Qual a complexidade média de buscar uma chave num dict do Python?",
     ["O(1)", "O(log n)", "O(n)", "O(n log n)"], 0,
     "dict é uma tabela hash: acesso médio O(1) (pior caso O(n) com muitas colisões)."),
    ("Qual a complexidade do merge sort?",
     ["O(n)", "O(n log n)", "O(n²)", "O(2^n)"], 1,
     "Divide em log n níveis e cada nível faz O(n) de trabalho: O(n log n) sempre."),
    ("Qual estrutura segue a regra LIFO (último a entrar, primeiro a sair)?",
     ["Fila", "Pilha", "Heap", "Árvore"], 1,
     "Pilha (stack). Fila (queue) é FIFO."),
    ("Para fazer uma busca em largura (BFS) num grafo, a estrutura usada é:",
     ["Pilha", "Fila", "Dicionário ordenado", "Heap máximo"], 1,
     "BFS usa fila; DFS usa pilha (ou recursão)."),
    ("Em Python, qual destes tipos é imutável?",
     ["list", "dict", "set", "tuple"], 3,
     "tuple é imutável (por isso pode ser chave de dict). list, dict e set são mutáveis."),
    ("O que acontece em: def f(x, lista=[]): lista.append(x); return lista — chamando f(1) e depois f(2)?",
     ["[1] e [2]", "[1] e [1, 2]", "Erro", "[2] e [2]"], 1,
     "O valor padrão é criado UMA vez. Use lista=None e crie a lista dentro da função."),
    ("Qual a diferença entre '==' e 'is' em Python?",
     ["Nenhuma", "'is' compara identidade (mesmo objeto); '==' compara valor",
      "'==' compara identidade; 'is' compara valor", "'is' só funciona com números"], 1,
     "Use 'is' para None (x is None) e '==' para comparar valores."),
    ("Em SQL, qual cláusula filtra resultados DEPOIS de um GROUP BY?",
     ["WHERE", "HAVING", "ORDER BY", "LIMIT"], 1,
     "WHERE filtra linhas antes de agrupar; HAVING filtra os grupos."),
    ("Um LEFT JOIN entre A e B retorna:",
     ["Só linhas com par nas duas tabelas", "Todas as linhas de A, com B quando houver par",
      "Todas as linhas de B", "O produto cartesiano"], 1,
     "Linhas de A sem par em B aparecem com NULL nas colunas de B."),
    ("Qual comando do Git cria um novo commit que desfaz um commit anterior, sem reescrever o histórico?",
     ["git reset --hard", "git revert", "git checkout", "git stash"], 1,
     "git revert é seguro em branches compartilhadas; reset reescreve o histórico."),
    ("O que faz 'git rebase'?",
     ["Apaga a branch", "Reaplica seus commits em cima de outra base",
      "Envia commits ao servidor", "Junta dois repositórios"], 1,
     "Deixa o histórico linear. Nunca faça rebase de commits que outras pessoas já baixaram."),
    ("Em POO, 'polimorfismo' significa:",
     ["Esconder atributos", "Objetos de classes diferentes responderem à mesma interface/método",
      "Uma classe herdar de várias", "Criar objetos sem classe"], 1,
     "Ex.: forma.area() funciona para Circulo e Quadrado, cada um com sua implementação."),
    ("O 'S' de SOLID significa:",
     ["Single Responsibility (responsabilidade única)", "Static typing", "Separation of data", "Simple design"], 0,
     "Cada classe deve ter um único motivo para mudar."),
    ("Qual a complexidade de inserir no INÍCIO de uma list do Python (list.insert(0, x))?",
     ["O(1)", "O(log n)", "O(n)", "O(n²)"], 2,
     "Todos os elementos andam uma posição. Para isso use collections.deque (appendleft é O(1))."),
    ("Uma função recursiva sem caso base vai:",
     ["Retornar None", "Rodar até estourar o limite de recursão (RecursionError)",
      "Ser otimizada pelo Python", "Retornar 0"], 1,
     "Python não otimiza recursão de cauda; o limite padrão é ~1000 chamadas."),
    ("Qual a altura de uma árvore binária de busca BALANCEADA com n nós?",
     ["O(1)", "O(log n)", "O(n)", "O(n log n)"], 1,
     "Por isso busca/inserção nela custam O(log n). Desbalanceada pode virar O(n)."),
]

# Banco extra (problemas e perguntas gerados pelas IAs e conferidos): banco_extra.json
_ARQ_EXTRA = os.path.join(PASTA, "banco_extra.json")
if os.path.exists(_ARQ_EXTRA):
    with open(_ARQ_EXTRA, encoding="utf-8") as _f:
        _extra = json.load(_f)
    PROBLEMAS += _extra.get("problemas", [])
    PERGUNTAS += [(q["pergunta"], q["opcoes"], q["resposta"], q["explicacao"]) for q in _extra.get("perguntas", [])]

# Testes ocultos (casos de borda que só mostram passou/falhou): nome_funcao -> [[args, esperado], ...]
_ARQ_OCULTOS = os.path.join(PASTA, "ocultos.json")
if os.path.exists(_ARQ_OCULTOS):
    with open(_ARQ_OCULTOS, encoding="utf-8") as _f:
        _ocultos = json.load(_f)
    for _p in PROBLEMAS:
        if _p["nome_funcao"] in _ocultos:
            _p["ocultos"] = _ocultos[_p["nome_funcao"]]

# ---------------------------------------------------------------------------
# Utilidades
# ---------------------------------------------------------------------------
def limpar_tela():
    os.system("cls" if os.name == "nt" else "clear")


def pausar():
    input("\n(Enter para continuar) ")


def carregar_progresso():
    base = {"problemas": {}, "quiz": {"respondidas": 0, "acertos": 0}, "simulados": []}
    if os.path.exists(ARQ_PROGRESSO):
        try:
            with open(ARQ_PROGRESSO, encoding="utf-8") as f:
                dados = json.load(f)
            base.update(dados)
        except (OSError, ValueError):
            print("Aviso: progresso.json estava corrompido; começando do zero.")
    return base


def salvar_progresso(prog):
    with open(ARQ_PROGRESSO, "w", encoding="utf-8") as f:
        json.dump(prog, f, indent=2, ensure_ascii=False)


def stats_problema(prog, problema):
    return prog["problemas"].setdefault(problema["nome_funcao"], {
        "resolvido": False, "tentativas": 0, "dicas": 0, "desistiu": False, "melhor_tempo_seg": None})


def caminho_solucao(problema):
    return os.path.join(PASTA_SOLUCOES, problema["nome_funcao"] + ".py")


def preparar_arquivo(problema):
    """Cria solucoes/<funcao>.py com a assinatura, sem apagar o que você já escreveu."""
    os.makedirs(PASTA_SOLUCOES, exist_ok=True)
    caminho = caminho_solucao(problema)
    if not os.path.exists(caminho):
        enunciado = "\n".join("# " + l for l in quebrar(problema["enunciado"], 76))
        with open(caminho, "w", encoding="utf-8") as f:
            f.write(f"# {problema['titulo']} ({problema['nivel']})\n{enunciado}\n\n"
                    f"{problema['assinatura']}\n    # escreva sua solução aqui\n    pass\n")
    return caminho


def quebrar(texto, largura):
    linhas, atual = [], ""
    for palavra in texto.split():
        if len(atual) + len(palavra) + 1 > largura:
            linhas.append(atual)
            atual = palavra
        else:
            atual = (atual + " " + palavra).strip()
    if atual:
        linhas.append(atual)
    return linhas


def abrir_no_editor(caminho):
    try:
        if os.name == "nt":
            os.startfile(caminho)  # abre no editor associado a .py
        else:
            subprocess.Popen(["xdg-open" if sys.platform != "darwin" else "open", caminho])
    except OSError:
        print("Não consegui abrir o editor; abra o arquivo manualmente.")


# ---------------------------------------------------------------------------
# Rodar testes num processo separado (protege contra laço infinito e travamentos)
# ---------------------------------------------------------------------------
def _executor_de_testes(caminho, nome_funcao, testes_json):
    """Roda dentro do subprocesso: carrega o arquivo do usuário e imprime JSON com os resultados."""
    import importlib.util
    resultados = []
    try:
        spec = importlib.util.spec_from_file_location("solucao_usuario", caminho)
        modulo = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(modulo)
        funcao = getattr(modulo, nome_funcao)
    except Exception as e:  # erro de sintaxe, função faltando etc.
        print(json.dumps({"erro_carregar": f"{type(e).__name__}: {e}"}))
        return
    for args, esperado in json.loads(testes_json):
        inicio = time.perf_counter()
        try:
            obtido = funcao(*json.loads(json.dumps(args)))  # cópia: a função não estraga o caso
            if isinstance(obtido, tuple):
                obtido = list(obtido)
            resultados.append({"ok": obtido == esperado, "obtido": repr(obtido),
                               "ms": (time.perf_counter() - inicio) * 1000})
        except Exception as e:
            resultados.append({"ok": False, "obtido": f"EXCEÇÃO {type(e).__name__}: {e}",
                               "ms": (time.perf_counter() - inicio) * 1000})
    print(json.dumps({"resultados": resultados}))


def testar(problema):
    """Retorna True se passou em todos os testes."""
    caminho = caminho_solucao(problema)
    testes = list(problema["testes"]) + list(problema.get("ocultos", []))
    n_vis = len(problema["testes"])
    try:
        proc = subprocess.run(
            [sys.executable, os.path.abspath(__file__), "--executar-testes",
             caminho, problema["nome_funcao"], json.dumps(testes)],
            capture_output=True, text=True, encoding="utf-8", timeout=LIMITE_TESTE_SEG)
    except subprocess.TimeoutExpired:
        print(f"\n⏱  Passou de {LIMITE_TESTE_SEG}s: provável laço infinito ou solução lenta demais.")
        return False

    saida_usuario = proc.stdout.strip().splitlines()
    if proc.returncode != 0 or not saida_usuario:
        print("\nErro ao rodar:\n" + (proc.stderr.strip() or "(sem saída)"))
        return False
    prints = saida_usuario[:-1]
    if prints:
        print("\n--- seus print() ---\n" + "\n".join(prints[:20]) + "\n--------------------")
    dados = json.loads(saida_usuario[-1])
    if "erro_carregar" in dados:
        print("\nNão consegui carregar sua solução: " + dados["erro_carregar"])
        return False

    passou = 0
    print()
    for i, ((args, esperado), r) in enumerate(zip(testes, dados["resultados"]), 1):
        entrada = ", ".join(repr(a) for a in args)
        rotulo = f"Teste {i}" if i <= n_vis else f"Teste oculto {i - n_vis}"
        if r["ok"]:
            passou += 1
            print(f"  ✔ {rotulo}: passou  ({r['ms']:.2f} ms)")
        elif i > n_vis:
            print(f"  ✘ {rotulo}: FALHOU (entrada escondida; pense em casos de borda: vazio, um elemento, repetidos, negativos)")
        else:
            print(f"  ✘ Teste {i}: FALHOU\n      entrada : {problema['nome_funcao']}({entrada})"
                  f"\n      esperado: {esperado!r}\n      obtido  : {r['obtido']}")
    print(f"\n  Resultado: {passou}/{len(testes)} testes ({n_vis} visíveis + {len(testes) - n_vis} ocultos).")
    return passou == len(testes)


# ---------------------------------------------------------------------------
# Telas
# ---------------------------------------------------------------------------
def mostrar_enunciado(problema, cabecalho=""):
    limpar_tela()
    if cabecalho:
        print(cabecalho)
    print(f"=== {problema['titulo']}  [{problema['nivel']}] ===\n")
    print("\n".join(quebrar(problema["enunciado"], 78)))
    print(f"\nAssinatura: {problema['assinatura']}")
    print(f"Exemplo: {problema['nome_funcao']}({', '.join(repr(a) for a in problema['testes'][0][0])})"
          f" -> {problema['testes'][0][1]!r}")


def sessao_problema(problema, prog, prazo=None, cabecalho=""):
    """Laço T/D/S/E/V. Retorna 'resolvido', 'desistiu', 'voltou' ou 'tempo'."""
    st = stats_problema(prog, problema)
    caminho = preparar_arquivo(problema)
    inicio = time.time()
    dicas_vistas = 0
    mostrar_enunciado(problema, cabecalho)
    print(f"\nSeu arquivo: {caminho}")
    print("Edite no seu editor, salve e volte aqui para testar.")
    while True:
        if prazo:
            resta = prazo - time.time()
            if resta <= 0:
                print("\n⏰ O tempo do simulado acabou!")
                return "tempo"
            print(f"\n[Tempo restante: {int(resta // 60):02d}:{int(resta % 60):02d}]")
        op = input("\n[T] testar  [E] abrir no editor  [D] dica  [S] solução  [R] reler enunciado  [V] voltar: ").strip().upper()
        if op == "T":
            st["tentativas"] += 1
            if testar(problema):
                gasto = time.time() - inicio
                print(f"\n🎉 Resolvido em {int(gasto // 60)} min {int(gasto % 60)} s!")
                if not st["desistiu"]:
                    st["resolvido"] = True
                    if st["melhor_tempo_seg"] is None or gasto < st["melhor_tempo_seg"]:
                        st["melhor_tempo_seg"] = round(gasto)
                salvar_progresso(prog)
                print("Dica de entrevista: explique em voz alta a complexidade de tempo e espaço da sua solução.")
                pausar()
                return "resolvido"
            salvar_progresso(prog)
        elif op == "E":
            abrir_no_editor(caminho)
        elif op == "D":
            if dicas_vistas < len(problema["dicas"]):
                print(f"\n💡 Dica {dicas_vistas + 1}: {problema['dicas'][dicas_vistas]}")
                dicas_vistas += 1
                st["dicas"] += 1
                salvar_progresso(prog)
            else:
                print("\nAcabaram as dicas. Tente, ou veja a solução.")
        elif op == "S":
            if input("Ver a solução conta como desistência. Confirmar? (s/n): ").strip().lower() == "s":
                st["desistiu"] = True
                salvar_progresso(prog)
                print("\n" + problema["solucao"])
                pausar()
                return "desistiu"
        elif op == "R":
            mostrar_enunciado(problema, cabecalho)
        elif op == "V":
            return "voltou"


def escolher_nivel():
    print("\nNível:  1) fácil   2) médio   3) difícil   4) qualquer")
    return {"1": "fácil", "2": "médio", "3": "difícil", "4": None}.get(input("> ").strip(), "x")


def menu_resolver(prog):
    nivel = escolher_nivel()
    if nivel == "x":
        return
    lista = [p for p in PROBLEMAS if nivel is None or p["nivel"] == nivel]
    limpar_tela()
    print("=== Problemas ===\n")
    for i, p in enumerate(lista, 1):
        st = prog["problemas"].get(p["nome_funcao"], {})
        marca = "✔" if st.get("resolvido") else ("✘" if st.get("desistiu") else " ")
        print(f"  {i:2d}) [{marca}] {p['titulo']}  ({p['nivel']})")
    print("\n   A) aleatório entre os que você ainda não resolveu")
    op = input("\nEscolha: ").strip().upper()
    if op == "A":
        pendentes = [p for p in lista if not prog["problemas"].get(p["nome_funcao"], {}).get("resolvido")]
        if not pendentes:
            print("Você já resolveu todos deste nível! 👏")
            pausar()
            return
        sessao_problema(random.choice(pendentes), prog)
    elif op.isdigit() and 1 <= int(op) <= len(lista):
        sessao_problema(lista[int(op) - 1], prog)


def simulado(prog):
    limpar_tela()
    print(f"=== Simulado de entrevista ===\n\n3 problemas (fácil, médio, difícil), {DURACAO_SIMULADO_MIN} minutos no total.")
    print("Como numa entrevista real: leia, pense em voz alta, faça a força bruta e depois otimize.")
    if input("\nComeçar? (s/n): ").strip().lower() != "s":
        return
    escolhidos = [random.choice([p for p in PROBLEMAS if p["nivel"] == n]) for n in ("fácil", "médio", "difícil")]
    # No simulado começamos de um arquivo limpo, para valer o desafio
    for p in escolhidos:
        c = caminho_solucao(p)
        if os.path.exists(c):
            os.replace(c, c + ".anterior")
    inicio = time.time()
    prazo = inicio + DURACAO_SIMULADO_MIN * 60
    resultado = []
    for i, p in enumerate(escolhidos, 1):
        status = sessao_problema(p, prog, prazo, f"[Simulado — problema {i}/3]\n")
        resultado.append({"problema": p["titulo"], "status": status})
        if status == "tempo":
            break
    gasto = round(time.time() - inicio)
    resolvidos = sum(r["status"] == "resolvido" for r in resultado)
    prog["simulados"].append({"data": time.strftime("%Y-%m-%d %H:%M"), "resolvidos": resolvidos,
                              "tempo_seg": gasto, "detalhe": resultado})
    salvar_progresso(prog)
    limpar_tela()
    print(f"=== Fim do simulado ===\n\nResolvidos: {resolvidos}/3   Tempo: {gasto // 60} min {gasto % 60} s\n")
    for r in resultado:
        print(f"  - {r['problema']}: {r['status']}")
    avaliacao = {3: "Excelente — nível de aprovação.", 2: "Bom! Revise o que faltou.",
                 1: "Continue praticando os de nível médio.", 0: "Comece pelos fáceis no modo treino."}
    print("\n" + avaliacao[resolvidos])
    pausar()


def quiz(prog):
    perguntas = random.sample(PERGUNTAS, 5)
    acertos = 0
    for i, (texto, opcoes, certa, explicacao) in enumerate(perguntas, 1):
        limpar_tela()
        print(f"=== Quiz teórico — pergunta {i}/5 ===\n\n{texto}\n")
        for j, o in enumerate(opcoes, 1):
            print(f"  {j}) {o}")
        resp = ""
        while resp not in ("1", "2", "3", "4"):
            resp = input("\nSua resposta (1-4): ").strip()
        if int(resp) - 1 == certa:
            acertos += 1
            print("\n✔ Correto!")
        else:
            print(f"\n✘ Errado. A certa é: {certa + 1}) {opcoes[certa]}")
        print("   " + explicacao)
        pausar()
    prog["quiz"]["respondidas"] += 5
    prog["quiz"]["acertos"] += acertos
    salvar_progresso(prog)
    limpar_tela()
    print(f"Você acertou {acertos} de 5.")
    pausar()


def mostrar_progresso(prog):
    limpar_tela()
    print("=== Meu progresso ===\n")
    for nivel in ("fácil", "médio", "difícil"):
        do_nivel = [p for p in PROBLEMAS if p["nivel"] == nivel]
        feitos = sum(prog["problemas"].get(p["nome_funcao"], {}).get("resolvido", False) for p in do_nivel)
        barra = "█" * feitos + "░" * (len(do_nivel) - feitos)
        print(f"  {nivel:8s} {barra}  {feitos}/{len(do_nivel)}")
    tent = sum(s["tentativas"] for s in prog["problemas"].values())
    dicas = sum(s["dicas"] for s in prog["problemas"].values())
    print(f"\n  Tentativas de teste: {tent}   Dicas usadas: {dicas}")
    q = prog["quiz"]
    if q["respondidas"]:
        print(f"  Quiz: {q['acertos']}/{q['respondidas']} ({100 * q['acertos'] // q['respondidas']}%)")
    if prog["simulados"]:
        print("\n  Últimos simulados:")
        for s in prog["simulados"][-5:]:
            print(f"    {s['data']}  {s['resolvidos']}/3 resolvidos em {s['tempo_seg'] // 60} min")
    pausar()


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    prog = carregar_progresso()
    while True:
        limpar_tela()
        print("╔════════════════════════════════════════╗")
        print("║  TREINO PARA ENTREVISTA DE PROGRAMAÇÃO ║")
        print("╚════════════════════════════════════════╝")
        print("\n  1) Resolver problema")
        print(f"  2) Simulado de entrevista ({DURACAO_SIMULADO_MIN} min)")
        print("  3) Perguntas teóricas")
        print("  4) Meu progresso")
        print("  0) Sair")
        op = input("\nEscolha: ").strip()
        try:
            if op == "1":
                menu_resolver(prog)
            elif op == "2":
                simulado(prog)
            elif op == "3":
                quiz(prog)
            elif op == "4":
                mostrar_progresso(prog)
            elif op == "0":
                salvar_progresso(prog)
                print("Bons estudos! 👋")
                break
        except KeyboardInterrupt:
            print("\n(voltando ao menu)")


if __name__ == "__main__":
    if len(sys.argv) == 5 and sys.argv[1] == "--executar-testes":
        _executor_de_testes(sys.argv[2], sys.argv[3], sys.argv[4])
    else:
        main()
