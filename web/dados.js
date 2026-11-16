window.DADOS = {
 "problemas": [
  {
   "titulo": "FizzBuzz",
   "nivel": "fácil",
   "nome_funcao": "fizzbuzz",
   "assinatura": "def fizzbuzz(n):",
   "enunciado": "Retorne uma lista de strings de 1 até n. Múltiplos de 3 viram 'Fizz', de 5 viram 'Buzz', de ambos viram 'FizzBuzz'; os demais viram o próprio número em texto.",
   "testes": [
    [
     [
      1
     ],
     [
      "1"
     ]
    ],
    [
     [
      5
     ],
     [
      "1",
      "2",
      "Fizz",
      "4",
      "Buzz"
     ]
    ],
    [
     [
      15
     ],
     [
      "1",
      "2",
      "Fizz",
      "4",
      "Buzz",
      "Fizz",
      "7",
      "8",
      "Fizz",
      "Buzz",
      "11",
      "Fizz",
      "13",
      "14",
      "FizzBuzz"
     ]
    ]
   ],
   "dicas": [
    "Teste primeiro o caso 'divisível por 15', senão ele nunca é alcançado.",
    "Use o operador % (resto) e str(i) para os outros números."
   ],
   "solucao": "def fizzbuzz(n):\n    saida = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            saida.append(\"FizzBuzz\")\n        elif i % 3 == 0:\n            saida.append(\"Fizz\")\n        elif i % 5 == 0:\n            saida.append(\"Buzz\")\n        else:\n            saida.append(str(i))\n    return saida\n# Tempo O(n), espaço O(n) para a lista de saída.",
   "ocultos": [
    [
     [
      0
     ],
     []
    ],
    [
     [
      2
     ],
     [
      "1",
      "2"
     ]
    ],
    [
     [
      16
     ],
     [
      "1",
      "2",
      "Fizz",
      "4",
      "Buzz",
      "Fizz",
      "7",
      "8",
      "Fizz",
      "Buzz",
      "11",
      "Fizz",
      "13",
      "14",
      "FizzBuzz",
      "16"
     ]
    ],
    [
     [
      30
     ],
     [
      "1",
      "2",
      "Fizz",
      "4",
      "Buzz",
      "Fizz",
      "7",
      "8",
      "Fizz",
      "Buzz",
      "11",
      "Fizz",
      "13",
      "14",
      "FizzBuzz",
      "16",
      "17",
      "Fizz",
      "19",
      "Buzz",
      "Fizz",
      "22",
      "23",
      "Fizz",
      "Buzz",
      "26",
      "Fizz",
      "28",
      "29",
      "FizzBuzz"
     ]
    ]
   ],
   "es": {
    "titulo": "FizzBuzz",
    "enunciado": "Devuelve una lista de cadenas de 1 a n. Los múltiplos de 3 se convierten en 'Fizz', los de 5 en 'Buzz' y los de ambos en 'FizzBuzz'; los demás se convierten en el propio número como texto.",
    "dicas": [
     "Prueba primero el caso 'divisible por 15'; de lo contrario, nunca se alcanza.",
     "Usa el operador % (resto) y str(i) para los demás números."
    ],
    "solucao": "def fizzbuzz(n):\n    saida = []\n    for i in range(1, n + 1):\n        if i % 15 == 0:\n            saida.append(\"FizzBuzz\")\n        elif i % 3 == 0:\n            saida.append(\"Fizz\")\n        elif i % 5 == 0:\n            saida.append(\"Buzz\")\n        else:\n            saida.append(str(i))\n    return saida\n# Tiempo O(n), espacio O(n) para la lista de salida."
   }
  },
  {
   "titulo": "Inverter string",
   "nivel": "fácil",
   "nome_funcao": "inverter",
   "assinatura": "def inverter(s):",
   "enunciado": "Retorne a string s invertida, SEM usar s[::-1] nem reversed() (o entrevistador quer ver o algoritmo).",
   "testes": [
    [
     [
      "abc"
     ],
     "cba"
    ],
    [
     [
      ""
     ],
     ""
    ],
    [
     [
      "a"
     ],
     "a"
    ],
    [
     [
      "entrevista"
     ],
     "atsivertne"
    ]
   ],
   "dicas": [
    "Converta para lista e use dois ponteiros: um no começo e outro no fim.",
    "Troque os caracteres e aproxime os ponteiros até eles se cruzarem."
   ],
   "solucao": "def inverter(s):\n    chars = list(s)\n    i, j = 0, len(chars) - 1\n    while i < j:\n        chars[i], chars[j] = chars[j], chars[i]\n        i += 1\n        j -= 1\n    return \"\".join(chars)\n# Tempo O(n), espaço O(n) (strings em Python são imutáveis).",
   "ocultos": [
    [
     [
      "ab cd!"
     ],
     "!dc ba"
    ],
    [
     [
      "aaaa"
     ],
     "aaaa"
    ],
    [
     [
      "racecar"
     ],
     "racecar"
    ],
    [
     [
      "12345"
     ],
     "54321"
    ]
   ],
   "es": {
    "titulo": "Invertir cadena",
    "enunciado": "Devuelve la cadena s invertida, SIN usar s[::-1] ni reversed() (el entrevistador quiere ver el algoritmo).",
    "dicas": [
     "Convierte a lista y usa dos punteros: uno al inicio y otro al final.",
     "Intercambia los caracteres y acerca los punteros hasta que se crucen."
    ],
    "solucao": "def inverter(s):\n    chars = list(s)\n    i, j = 0, len(chars) - 1\n    while i < j:\n        chars[i], chars[j] = chars[j], chars[i]\n        i += 1\n        j -= 1\n    return \"\".join(chars)\n# Tiempo O(n), espacio O(n) (las cadenas en Python son inmutables)."
   }
  },
  {
   "titulo": "Palíndromo",
   "nivel": "fácil",
   "nome_funcao": "eh_palindromo",
   "assinatura": "def eh_palindromo(s):",
   "enunciado": "Retorne True se s for palíndromo considerando só letras e números e ignorando maiúsculas. Ex.: 'A man, a plan, a canal: Panama' -> True.",
   "testes": [
    [
     [
      "A man, a plan, a canal: Panama"
     ],
     true
    ],
    [
     [
      "race a car"
     ],
     false
    ],
    [
     [
      ""
     ],
     true
    ],
    [
     [
      "Socorram-me, subi no onibus em Marrocos"
     ],
     true
    ],
    [
     [
      "0P"
     ],
     false
    ]
   ],
   "dicas": [
    "Filtre com c.isalnum() e normalize com c.lower().",
    "Dois ponteiros evitam criar uma string nova (espaço O(1))."
   ],
   "solucao": "def eh_palindromo(s):\n    i, j = 0, len(s) - 1\n    while i < j:\n        if not s[i].isalnum():\n            i += 1\n        elif not s[j].isalnum():\n            j -= 1\n        elif s[i].lower() != s[j].lower():\n            return False\n        else:\n            i += 1\n            j -= 1\n    return True\n# Tempo O(n), espaço O(1).",
   "ocultos": [
    [
     [
      ".,."
     ],
     true
    ],
    [
     [
      "a"
     ],
     true
    ],
    [
     [
      "1, A--a, 1"
     ],
     true
    ],
    [
     [
      "ab!ca"
     ],
     false
    ]
   ],
   "es": {
    "titulo": "Palíndromo",
    "enunciado": "Retorna True si s es un palíndromo considerando solo letras y números e ignorando mayúsculas. Ej.: 'A man, a plan, a canal: Panama' -> True.",
    "dicas": [
     "Filtra con c.isalnum() y normaliza con c.lower().",
     "Dos punteros evitan crear una cadena nueva (espacio O(1))."
    ],
    "solucao": "def eh_palindromo(s):\n    i, j = 0, len(s) - 1\n    while i < j:\n        if not s[i].isalnum():\n            i += 1\n        elif not s[j].isalnum():\n            j -= 1\n        elif s[i].lower() != s[j].lower():\n            return False\n        else:\n            i += 1\n            j -= 1\n    return True\n# Tiempo O(n), espacio O(1)."
   }
  },
  {
   "titulo": "Two Sum",
   "nivel": "fácil",
   "nome_funcao": "two_sum",
   "assinatura": "def two_sum(nums, alvo):",
   "enunciado": "Dada a lista nums e um inteiro alvo, retorne os índices [i, j] (i < j) dos dois números que somam alvo. Sempre existe exatamente uma resposta.",
   "testes": [
    [
     [
      [
       2,
       7,
       11,
       15
      ],
      9
     ],
     [
      0,
      1
     ]
    ],
    [
     [
      [
       3,
       2,
       4
      ],
      6
     ],
     [
      1,
      2
     ]
    ],
    [
     [
      [
       3,
       3
      ],
      6
     ],
     [
      0,
      1
     ]
    ],
    [
     [
      [
       -1,
       -2,
       -3,
       -4,
       -5
      ],
      -8
     ],
     [
      2,
      4
     ]
    ]
   ],
   "dicas": [
    "A força bruta com dois laços é O(n²). Dá para fazer em uma passada.",
    "Guarde num dicionário {valor: índice} e procure alvo - num antes de inserir."
   ],
   "solucao": "def two_sum(nums, alvo):\n    vistos = {}\n    for i, num in enumerate(nums):\n        if alvo - num in vistos:\n            return [vistos[alvo - num], i]\n        vistos[num] = i\n    return []\n# Tempo O(n), espaço O(n).",
   "ocultos": [
    [
     [
      [
       -5,
       -7
      ],
      -12
     ],
     [
      0,
      1
     ]
    ],
    [
     [
      [
       0,
       4,
       3,
       0
      ],
      0
     ],
     [
      0,
      3
     ]
    ],
    [
     [
      [
       1,
       10,
       5,
       7
      ],
      17
     ],
     [
      1,
      3
     ]
    ],
    [
     [
      [
       -10,
       20,
       3,
       14
      ],
      4
     ],
     [
      0,
      3
     ]
    ]
   ],
   "es": {
    "titulo": "Two Sum",
    "enunciado": "Dada la lista nums y un entero objetivo, devuelve los índices [i, j] (i < j) de los dos números cuya suma es objetivo. Siempre existe exactamente una respuesta.",
    "dicas": [
     "La fuerza bruta con dos bucles es O(n²). Se puede hacer en una sola pasada.",
     "Guarda en un diccionario {valor: índice} y busca objetivo - num antes de insertarlo."
    ],
    "solucao": "def two_sum(nums, alvo):\n    vistos = {}\n    for i, num in enumerate(nums):\n        if alvo - num in vistos:\n            return [vistos[alvo - num], i]\n        vistos[num] = i\n    return []\n# Tiempo O(n), espacio O(n)."
   }
  },
  {
   "titulo": "Anagramas",
   "nivel": "fácil",
   "nome_funcao": "sao_anagramas",
   "assinatura": "def sao_anagramas(a, b):",
   "enunciado": "Retorne True se as strings a e b forem anagramas (mesmas letras, mesmas quantidades).",
   "testes": [
    [
     [
      "amor",
      "roma"
     ],
     true
    ],
    [
     [
      "rato",
      "rata"
     ],
     false
    ],
    [
     [
      "",
      ""
     ],
     true
    ],
    [
     [
      "aab",
      "abb"
     ],
     false
    ],
    [
     [
      "listen",
      "silent"
     ],
     true
    ]
   ],
   "dicas": [
    "Se os tamanhos forem diferentes, já é False.",
    "Conte as letras com um dicionário (ou collections.Counter) e compare."
   ],
   "solucao": "def sao_anagramas(a, b):\n    if len(a) != len(b):\n        return False\n    contagem = {}\n    for c in a:\n        contagem[c] = contagem.get(c, 0) + 1\n    for c in b:\n        if contagem.get(c, 0) == 0:\n            return False\n        contagem[c] -= 1\n    return True\n# Tempo O(n), espaço O(k) onde k = letras distintas. Ordenar seria O(n log n).",
   "ocultos": [
    [
     [
      "a",
      "aa"
     ],
     false
    ],
    [
     [
      "banana",
      "aaabnn"
     ],
     true
    ],
    [
     [
      "aabc",
      "abbc"
     ],
     false
    ],
    [
     [
      "Aa",
      "aA"
     ],
     true
    ]
   ],
   "es": {
    "titulo": "Anagramas",
    "enunciado": "Devuelve True si las cadenas a y b son anagramas (mismas letras, mismas cantidades).",
    "dicas": [
     "Si las longitudes son diferentes, ya es False.",
     "Cuenta las letras con un diccionario (o collections.Counter) y compara."
    ],
    "solucao": "def sao_anagramas(a, b):\n    if len(a) != len(b):\n        return False\n    contagem = {}\n    for c in a:\n        contagem[c] = contagem.get(c, 0) + 1\n    for c in b:\n        if contagem.get(c, 0) == 0:\n            return False\n        contagem[c] -= 1\n    return True\n# Tiempo O(n), espacio O(k), donde k = letras distintas. Ordenar sería O(n log n)."
   }
  },
  {
   "titulo": "Primeiro caractere não repetido",
   "nivel": "fácil",
   "nome_funcao": "primeiro_unico",
   "assinatura": "def primeiro_unico(s):",
   "enunciado": "Retorne o índice do primeiro caractere de s que aparece uma única vez, ou -1 se não existir.",
   "testes": [
    [
     [
      "leetcode"
     ],
     0
    ],
    [
     [
      "loveleetcode"
     ],
     2
    ],
    [
     [
      "aabb"
     ],
     -1
    ],
    [
     [
      ""
     ],
     -1
    ],
    [
     [
      "z"
     ],
     0
    ]
   ],
   "dicas": [
    "Faça duas passadas: uma para contar, outra para achar.",
    "Na segunda passada, retorne o primeiro índice cuja contagem é 1."
   ],
   "solucao": "def primeiro_unico(s):\n    contagem = {}\n    for c in s:\n        contagem[c] = contagem.get(c, 0) + 1\n    for i, c in enumerate(s):\n        if contagem[c] == 1:\n            return i\n    return -1\n# Tempo O(n), espaço O(k).",
   "ocultos": [
    [
     [
      "aa"
     ],
     -1
    ],
    [
     [
      "aabbccd"
     ],
     6
    ],
    [
     [
      "aA"
     ],
     0
    ],
    [
     [
      "swiss"
     ],
     1
    ]
   ],
   "es": {
    "titulo": "Primer carácter no repetido",
    "enunciado": "Devuelve el índice del primer carácter de s que aparece una única vez, o -1 si no existe.",
    "dicas": [
     "Haz dos recorridos: uno para contar y otro para encontrar.",
     "En el segundo recorrido, devuelve el primer índice cuya cantidad sea 1."
    ],
    "solucao": "def primeiro_unico(s):\n    contagem = {}\n    for c in s:\n        contagem[c] = contagem.get(c, 0) + 1\n    for i, c in enumerate(s):\n        if contagem[c] == 1:\n            return i\n    return -1\n# Tiempo O(n), espacio O(k)."
   }
  },
  {
   "titulo": "Busca binária",
   "nivel": "médio",
   "nome_funcao": "busca_binaria",
   "assinatura": "def busca_binaria(nums, alvo):",
   "enunciado": "nums está ordenada em ordem crescente e sem repetidos. Retorne o índice de alvo ou -1. Exigência: O(log n).",
   "testes": [
    [
     [
      [
       -1,
       0,
       3,
       5,
       9,
       12
      ],
      9
     ],
     4
    ],
    [
     [
      [
       -1,
       0,
       3,
       5,
       9,
       12
      ],
      2
     ],
     -1
    ],
    [
     [
      [],
      1
     ],
     -1
    ],
    [
     [
      [
       5
      ],
      5
     ],
     0
    ],
    [
     [
      [
       1,
       3,
       5,
       7,
       9,
       11,
       13
      ],
      1
     ],
     0
    ],
    [
     [
      [
       1,
       3,
       5,
       7,
       9,
       11,
       13
      ],
      13
     ],
     6
    ]
   ],
   "dicas": [
    "Mantenha esq e dir; o meio é (esq + dir) // 2.",
    "Use while esq <= dir e mova esq = meio + 1 ou dir = meio - 1."
   ],
   "solucao": "def busca_binaria(nums, alvo):\n    esq, dir = 0, len(nums) - 1\n    while esq <= dir:\n        meio = (esq + dir) // 2\n        if nums[meio] == alvo:\n            return meio\n        if nums[meio] < alvo:\n            esq = meio + 1\n        else:\n            dir = meio - 1\n    return -1\n# Tempo O(log n), espaço O(1).",
   "ocultos": [
    [
     [
      [
       0
      ],
      1
     ],
     -1
    ],
    [
     [
      [
       -10,
       -3,
       0,
       4,
       8
      ],
      -10
     ],
     0
    ],
    [
     [
      [
       -10,
       -3,
       0,
       4,
       8
      ],
      8
     ],
     4
    ],
    [
     [
      [
       -20,
       -10,
       -5,
       0,
       6,
       9,
       17,
       30
      ],
      8
     ],
     -1
    ]
   ],
   "es": {
    "titulo": "Búsqueda binaria",
    "enunciado": "nums está ordenada de forma ascendente y sin repetidos. Devuelve el índice de objetivo o -1. Requisito: O(log n).",
    "dicas": [
     "Mantén esq y dir; el medio es (esq + dir) // 2.",
     "Usa while esq <= dir y mueve esq = medio + 1 o dir = medio - 1."
    ],
    "solucao": "def busca_binaria(nums, alvo):\n    esq, dir = 0, len(nums) - 1\n    while esq <= dir:\n        meio = (esq + dir) // 2\n        if nums[meio] == alvo:\n            return meio\n        if nums[meio] < alvo:\n            esq = meio + 1\n        else:\n            dir = meio - 1\n    return -1\n# Tiempo O(log n), espacio O(1)."
   }
  },
  {
   "titulo": "Parênteses válidos",
   "nivel": "médio",
   "nome_funcao": "parenteses_validos",
   "assinatura": "def parenteses_validos(s):",
   "enunciado": "s contém só '()[]{}'. Retorne True se todo símbolo aberto é fechado pelo mesmo tipo e na ordem certa.",
   "testes": [
    [
     [
      "()"
     ],
     true
    ],
    [
     [
      "()[]{}"
     ],
     true
    ],
    [
     [
      "(]"
     ],
     false
    ],
    [
     [
      "([)]"
     ],
     false
    ],
    [
     [
      "{[]}"
     ],
     true
    ],
    [
     [
      "("
     ],
     false
    ],
    [
     [
      ")"
     ],
     false
    ],
    [
     [
      ""
     ],
     true
    ]
   ],
   "dicas": [
    "Pense numa pilha: o último aberto tem que ser o primeiro fechado.",
    "Use um dicionário {')': '(', ...}. No fim, a pilha precisa estar vazia."
   ],
   "solucao": "def parenteses_validos(s):\n    pares = {\")\": \"(\", \"]\": \"[\", \"}\": \"{\"}\n    pilha = []\n    for c in s:\n        if c in pares:\n            if not pilha or pilha.pop() != pares[c]:\n                return False\n        else:\n            pilha.append(c)\n    return not pilha\n# Tempo O(n), espaço O(n).",
   "ocultos": [
    [
     [
      "["
     ],
     false
    ],
    [
     [
      "((()))"
     ],
     true
    ],
    [
     [
      "([{}])"
     ],
     true
    ],
    [
     [
      "({[})]"
     ],
     false
    ]
   ],
   "es": {
    "titulo": "Paréntesis válidos",
    "enunciado": "s contiene solo '()[]{}'. Devuelve True si cada símbolo abierto se cierra con el mismo tipo y en el orden correcto.",
    "dicas": [
     "Piensa en una pila: el último abierto debe ser el primero en cerrarse.",
     "Usa un diccionario {')': '(', ...}. Al final, la pila debe estar vacía."
    ],
    "solucao": "def parenteses_validos(s):\n    pares = {\")\": \"(\", \"]\": \"[\", \"}\": \"{\"}\n    pilha = []\n    for c in s:\n        if c in pares:\n            if not pilha or pilha.pop() != pares[c]:\n                return False\n        else:\n            pilha.append(c)\n    return not pilha\n# Tiempo O(n), espacio O(n)."
   }
  },
  {
   "titulo": "Fibonacci",
   "nivel": "médio",
   "nome_funcao": "fibonacci",
   "assinatura": "def fibonacci(n):",
   "enunciado": "Retorne o n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Precisa funcionar rápido para n=70 (a recursão ingênua é lenta demais).",
   "testes": [
    [
     [
      0
     ],
     0
    ],
    [
     [
      1
     ],
     1
    ],
    [
     [
      2
     ],
     1
    ],
    [
     [
      10
     ],
     55
    ],
    [
     [
      30
     ],
     832040
    ],
    [
     [
      70
     ],
     190392490709135
    ]
   ],
   "dicas": [
    "A recursão simples recalcula tudo: O(2^n). Guarde resultados (memoização) ou itere.",
    "Basta guardar os dois últimos valores: a, b = b, a + b."
   ],
   "solucao": "def fibonacci(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n# Tempo O(n), espaço O(1). (Programação dinâmica \"de baixo para cima\".)",
   "ocultos": [
    [
     [
      3
     ],
     2
    ],
    [
     [
      4
     ],
     3
    ],
    [
     [
      50
     ],
     12586269025
    ],
    [
     [
      69
     ],
     117669030460994
    ]
   ],
   "es": {
    "titulo": "Fibonacci",
    "enunciado": "Retorna el n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Debe funcionar rápido para n=70 (la recursión ingenua es demasiado lenta).",
    "dicas": [
     "La recursión simple recalcula todo: O(2^n). Guarda resultados (memoización) o itera.",
     "Basta con guardar los dos últimos valores: a, b = b, a + b."
    ],
    "solucao": "def fibonacci(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a\n# Tiempo O(n), espacio O(1). (Programación dinámica \"de abajo hacia arriba\".)"
   }
  },
  {
   "titulo": "Mesclar listas ordenadas",
   "nivel": "médio",
   "nome_funcao": "mesclar",
   "assinatura": "def mesclar(a, b):",
   "enunciado": "a e b estão ordenadas. Retorne uma nova lista ordenada com todos os elementos, sem usar sort()/sorted() (é o passo do merge sort).",
   "testes": [
    [
     [
      [
       1,
       2,
       4
      ],
      [
       1,
       3,
       4
      ]
     ],
     [
      1,
      1,
      2,
      3,
      4,
      4
     ]
    ],
    [
     [
      [],
      []
     ],
     []
    ],
    [
     [
      [],
      [
       0
      ]
     ],
     [
      0
     ]
    ],
    [
     [
      [
       5,
       6,
       7
      ],
      [
       1,
       2
      ]
     ],
     [
      1,
      2,
      5,
      6,
      7
     ]
    ]
   ],
   "dicas": [
    "Use um índice para cada lista e vá pegando o menor dos dois.",
    "Quando uma acabar, acrescente o resto da outra de uma vez."
   ],
   "solucao": "def mesclar(a, b):\n    i = j = 0\n    saida = []\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            saida.append(a[i]); i += 1\n        else:\n            saida.append(b[j]); j += 1\n    saida.extend(a[i:])\n    saida.extend(b[j:])\n    return saida\n# Tempo O(n + m), espaço O(n + m).",
   "ocultos": [
    [
     [
      [],
      [
       -3,
       -2
      ]
     ],
     [
      -3,
      -2
     ]
    ],
    [
     [
      [
       1
      ],
      [
       1
      ]
     ],
     [
      1,
      1
     ]
    ],
    [
     [
      [
       -5,
       -2,
       -2,
       4
      ],
      [
       -6,
       -2,
       0,
       7
      ]
     ],
     [
      -6,
      -5,
      -2,
      -2,
      -2,
      0,
      4,
      7
     ]
    ],
    [
     [
      [
       1,
       3,
       5,
       7,
       9
      ],
      [
       2,
       4,
       6,
       8,
       10
      ]
     ],
     [
      1,
      2,
      3,
      4,
      5,
      6,
      7,
      8,
      9,
      10
     ]
    ]
   ],
   "es": {
    "titulo": "Combinar listas ordenadas",
    "enunciado": "a y b están ordenadas. Devuelve una nueva lista ordenada con todos los elementos, sin usar sort()/sorted() (es el paso de merge sort).",
    "dicas": [
     "Usa un índice para cada lista y ve tomando el menor de los dos.",
     "Cuando una termine, añade el resto de la otra de una vez."
    ],
    "solucao": "def mesclar(a, b):\n    i = j = 0\n    saida = []\n    while i < len(a) and j < len(b):\n        if a[i] <= b[j]:\n            saida.append(a[i]); i += 1\n        else:\n            saida.append(b[j]); j += 1\n    saida.extend(a[i:])\n    saida.extend(b[j:])\n    return saida\n# Tiempo O(n + m), espacio O(n + m)."
   }
  },
  {
   "titulo": "Maior soma de subarray (Kadane)",
   "nivel": "difícil",
   "nome_funcao": "maior_subarray",
   "assinatura": "def maior_subarray(nums):",
   "enunciado": "Retorne a maior soma possível de um subarray contínuo e não vazio de nums. Meta: O(n).",
   "testes": [
    [
     [
      [
       -2,
       1,
       -3,
       4,
       -1,
       2,
       1,
       -5,
       4
      ]
     ],
     6
    ],
    [
     [
      [
       1
      ]
     ],
     1
    ],
    [
     [
      [
       5,
       4,
       -1,
       7,
       8
      ]
     ],
     23
    ],
    [
     [
      [
       -3,
       -1,
       -2
      ]
     ],
     -1
    ]
   ],
   "dicas": [
    "Para cada posição: vale mais continuar o subarray anterior ou começar de novo aqui?",
    "atual = max(num, atual + num); melhor = max(melhor, atual). Cuidado com tudo negativo."
   ],
   "solucao": "def maior_subarray(nums):\n    atual = melhor = nums[0]\n    for num in nums[1:]:\n        atual = max(num, atual + num)\n        melhor = max(melhor, atual)\n    return melhor\n# Algoritmo de Kadane. Tempo O(n), espaço O(1).",
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     0
    ],
    [
     [
      [
       -2,
       0,
       -1
      ]
     ],
     0
    ],
    [
     [
      [
       8,
       -19,
       5,
       -4,
       20
      ]
     ],
     21
    ],
    [
     [
      [
       2,
       -1,
       2,
       3,
       -9,
       4
      ]
     ],
     6
    ]
   ],
   "es": {
    "titulo": "Máxima suma de subarray (Kadane)",
    "enunciado": "Devuelve la mayor suma posible de un subarray continuo y no vacío de nums. Objetivo: O(n).",
    "dicas": [
     "Para cada posición: ¿conviene más continuar el subarray anterior o comenzar de nuevo aquí?",
     "atual = max(num, atual + num); melhor = max(melhor, atual). Ten cuidado con todos los valores negativos."
    ],
    "solucao": "def maior_subarray(nums):\n    atual = melhor = nums[0]\n    for num in nums[1:]:\n        atual = max(num, atual + num)\n        melhor = max(melhor, atual)\n    return melhor\n# Algoritmo de Kadane. Tiempo O(n), espacio O(1)."
   }
  },
  {
   "titulo": "Rotacionar matriz",
   "nivel": "difícil",
   "nome_funcao": "rotacionar",
   "assinatura": "def rotacionar(matriz):",
   "enunciado": "Recebe uma matriz quadrada n x n (lista de listas) e retorna-a girada 90° no sentido horário.",
   "testes": [
    [
     [
      [
       [
        1,
        2
       ],
       [
        3,
        4
       ]
      ]
     ],
     [
      [
       3,
       1
      ],
      [
       4,
       2
      ]
     ]
    ],
    [
     [
      [
       [
        1,
        2,
        3
       ],
       [
        4,
        5,
        6
       ],
       [
        7,
        8,
        9
       ]
      ]
     ],
     [
      [
       7,
       4,
       1
      ],
      [
       8,
       5,
       2
      ],
      [
       9,
       6,
       3
      ]
     ]
    ],
    [
     [
      [
       [
        1
       ]
      ]
     ],
     [
      [
       1
      ]
     ]
    ]
   ],
   "dicas": [
    "Girar 90° horário = transpor (linha vira coluna) e depois inverter cada linha.",
    "Transpor: troque m[i][j] com m[j][i] só para j > i."
   ],
   "solucao": "def rotacionar(matriz):\n    n = len(matriz)\n    m = [linha[:] for linha in matriz]   # cópia, para não mexer na entrada\n    for i in range(n):\n        for j in range(i + 1, n):\n            m[i][j], m[j][i] = m[j][i], m[i][j]\n    for linha in m:\n        linha.reverse()\n    return m\n# Tempo O(n²), espaço O(1) extra se feito in-place (aqui O(n²) pela cópia).",
   "ocultos": [
    [
     [
      []
     ],
     []
    ],
    [
     [
      [
       [
        0,
        -1
       ],
       [
        -2,
        3
       ]
      ]
     ],
     [
      [
       -2,
       0
      ],
      [
       3,
       -1
      ]
     ]
    ],
    [
     [
      [
       [
        5,
        5
       ],
       [
        5,
        5
       ]
      ]
     ],
     [
      [
       5,
       5
      ],
      [
       5,
       5
      ]
     ]
    ],
    [
     [
      [
       [
        1,
        2,
        3,
        4
       ],
       [
        5,
        6,
        7,
        8
       ],
       [
        9,
        10,
        11,
        12
       ],
       [
        13,
        14,
        15,
        16
       ]
      ]
     ],
     [
      [
       13,
       9,
       5,
       1
      ],
      [
       14,
       10,
       6,
       2
      ],
      [
       15,
       11,
       7,
       3
      ],
      [
       16,
       12,
       8,
       4
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "Rotar matriz",
    "enunciado": "Recibe una matriz cuadrada n x n (lista de listas) y la devuelve rotada 90° en el sentido horario.",
    "dicas": [
     "Rotar 90° en sentido horario = transponer (fila pasa a ser columna) y luego invertir cada fila.",
     "Transponer: intercambia m[i][j] con m[j][i] solo para j > i."
    ],
    "solucao": "def rotacionar(matriz):\n    n = len(matriz)\n    m = [linha[:] for linha in matriz]   # copia, para no modificar la entrada\n    for i in range(n):\n        for j in range(i + 1, n):\n            m[i][j], m[j][i] = m[j][i], m[i][j]\n    for linha in m:\n        linha.reverse()\n    return m\n# Tiempo O(n²), espacio O(1) adicional si se hace in-place (aquí O(n²) por la copia)."
   }
  },
  {
   "titulo": "Maior substring sem repetição",
   "nivel": "difícil",
   "nome_funcao": "maior_sem_repeticao",
   "assinatura": "def maior_sem_repeticao(s):",
   "enunciado": "Retorne o tamanho da maior substring de s que não tem caracteres repetidos.",
   "testes": [
    [
     [
      "abcabcbb"
     ],
     3
    ],
    [
     [
      "bbbbb"
     ],
     1
    ],
    [
     [
      "pwwkew"
     ],
     3
    ],
    [
     [
      ""
     ],
     0
    ],
    [
     [
      "dvdf"
     ],
     3
    ],
    [
     [
      "abba"
     ],
     2
    ]
   ],
   "dicas": [
    "Técnica da janela deslizante: dois ponteiros marcando o começo e o fim da janela.",
    "Guarde a última posição de cada caractere; ao repetir, pule o início para depois dela."
   ],
   "solucao": "def maior_sem_repeticao(s):\n    ultima = {}\n    inicio = melhor = 0\n    for i, c in enumerate(s):\n        if c in ultima and ultima[c] >= inicio:\n            inicio = ultima[c] + 1\n        ultima[c] = i\n        melhor = max(melhor, i - inicio + 1)\n    return melhor\n# Janela deslizante. Tempo O(n), espaço O(k).",
   "ocultos": [
    [
     [
      "tmmzuxt"
     ],
     5
    ],
    [
     [
      "anviaj"
     ],
     5
    ],
    [
     [
      " "
     ],
     1
    ],
    [
     [
      "abcdeafghij"
     ],
     10
    ]
   ],
   "es": {
    "titulo": "Subcadena más larga sin repeticiones",
    "enunciado": "Devuelve la longitud de la subcadena más larga de s que no tiene caracteres repetidos.",
    "dicas": [
     "Técnica de ventana deslizante: dos punteros que marcan el inicio y el final de la ventana.",
     "Guarda la última posición de cada carácter; al repetirse, salta el inicio hasta después de ella."
    ],
    "solucao": "def maior_sem_repeticao(s):\n    ultima = {}\n    inicio = melhor = 0\n    for i, c in enumerate(s):\n        if c in ultima and ultima[c] >= inicio:\n            inicio = ultima[c] + 1\n        ultima[c] = i\n        melhor = max(melhor, i - inicio + 1)\n    return melhor\n# Ventana deslizante. Tiempo O(n), espacio O(k)."
   }
  },
  {
   "titulo": "Agrupar anagramas",
   "nivel": "médio",
   "nome_funcao": "agrupar_anagramas",
   "assinatura": "def agrupar_anagramas(palavras: list[str]) -> list[list[str]]:",
   "enunciado": "Dada uma lista de palavras, agrupe as palavras que são anagramas entre si. Retorne cada grupo ordenado alfabeticamente e a lista de grupos ordenada pelo primeiro elemento de cada grupo. Considere letras minúsculas.",
   "testes": [
    [
     [
      [
       "eat",
       "tea",
       "tan",
       "ate",
       "nat",
       "bat"
      ]
     ],
     [
      [
       "ate",
       "eat",
       "tea"
      ],
      [
       "bat"
      ],
      [
       "nat",
       "tan"
      ]
     ]
    ],
    [
     [
      [
       ""
      ]
     ],
     [
      [
       ""
      ]
     ]
    ],
    [
     [
      [
       "abc",
       "bca",
       "cab",
       "xyz"
      ]
     ],
     [
      [
       "abc",
       "bca",
       "cab"
      ],
      [
       "xyz"
      ]
     ]
    ],
    [
     [
      [
       "a",
       "a",
       "b"
      ]
     ],
     [
      [
       "a",
       "a"
      ],
      [
       "b"
      ]
     ]
    ],
    [
     [
      []
     ],
     []
    ]
   ],
   "dicas": [
    "Uma palavra e qualquer um de seus anagramas têm as mesmas letras após serem ordenadas.",
    "Use a representação ordenada das letras como chave de um dicionário e, ao final, ordene os grupos para garantir uma saída determinística."
   ],
   "solucao": "def agrupar_anagramas(palavras: list[str]) -> list[list[str]]:\n    grupos = {}\n\n    # A palavra ordenada identifica unicamente seu grupo de anagramas.\n    for palavra in palavras:\n        chave = ''.join(sorted(palavra))\n        grupos.setdefault(chave, []).append(palavra)\n\n    # Ordena as palavras de cada grupo e depois ordena os próprios grupos.\n    resultado = [sorted(grupo) for grupo in grupos.values()]\n    resultado.sort(key=lambda grupo: grupo[0])\n    return resultado\n\n# Complexidade: tempo O(n * m log m + n log n) e espaço O(n * m), onde m é o tamanho máximo de uma palavra.",
   "ocultos": [
    [
     [
      [
       "",
       "",
       "a",
       ""
      ]
     ],
     [
      [
       "",
       "",
       ""
      ],
      [
       "a"
      ]
     ]
    ],
    [
     [
      [
       "ab",
       "ba",
       "abc",
       "cba",
       "bca",
       "foo"
      ]
     ],
     [
      [
       "ab",
       "ba"
      ],
      [
       "abc",
       "bca",
       "cba"
      ],
      [
       "foo"
      ]
     ]
    ],
    [
     [
      [
       "z",
       "y",
       "x"
      ]
     ],
     [
      [
       "x"
      ],
      [
       "y"
      ],
      [
       "z"
      ]
     ]
    ],
    [
     [
      [
       "aab",
       "aba",
       "baa",
       "abb",
       "bab"
      ]
     ],
     [
      [
       "aab",
       "aba",
       "baa"
      ],
      [
       "abb",
       "bab"
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "Agrupar anagramas",
    "enunciado": "Dada una lista de palabras, agrupa las palabras que son anagramas entre sí. Devuelve cada grupo ordenado alfabéticamente y la lista de grupos ordenada por el primer elemento de cada grupo. Considera letras minúsculas.",
    "dicas": [
     "Una palabra y cualquiera de sus anagramas tienen las mismas letras después de ordenarlas.",
     "Usa la representación ordenada de las letras como clave de un diccionario y, al final, ordena los grupos para garantizar una salida determinista."
    ],
    "solucao": "def agrupar_anagramas(palavras: list[str]) -> list[list[str]]:\n    grupos = {}\n\n    # La palabra ordenada identifica de forma única su grupo de anagramas.\n    for palavra in palavras:\n        chave = ''.join(sorted(palavra))\n        grupos.setdefault(chave, []).append(palavra)\n\n    # Ordena las palabras de cada grupo y luego los propios grupos.\n    resultado = [sorted(grupo) for grupo in grupos.values()]\n    resultado.sort(key=lambda grupo: grupo[0])\n    return resultado\n\n# Complejidad: tiempo O(n * m log m + n log n) y espacio O(n * m), donde m es el tamaño máximo de una palabra."
   }
  },
  {
   "titulo": "Top k elementos mais frequentes",
   "nivel": "médio",
   "nome_funcao": "top_k_frequentes",
   "assinatura": "def top_k_frequentes(numeros: list[int], k: int) -> list[int]:",
   "enunciado": "Dada uma lista de inteiros e um inteiro k, retorne os k valores mais frequentes. A saída deve estar em ordem decrescente de frequência; em caso de empate, o menor valor deve vir primeiro. Considere que 1 <= k <= quantidade de valores distintos.",
   "testes": [
    [
     [
      [
       1,
       1,
       1,
       2,
       2,
       3
      ],
      2
     ],
     [
      1,
      2
     ]
    ],
    [
     [
      [
       4,
       4,
       1,
       1,
       2,
       2
      ],
      3
     ],
     [
      1,
      2,
      4
     ]
    ],
    [
     [
      [
       -1,
       -1,
       -2,
       -2,
       -2,
       0
      ],
      2
     ],
     [
      -2,
      -1
     ]
    ],
    [
     [
      [
       7
      ],
      1
     ],
     [
      7
     ]
    ],
    [
     [
      [
       5,
       5,
       4,
       4,
       3,
       3,
       2
      ],
      4
     ],
     [
      3,
      4,
      5,
      2
     ]
    ]
   ],
   "dicas": [
    "Primeiro, conte quantas vezes cada número aparece.",
    "Depois, ordene os pares usando frequência negativa e valor crescente como critério de desempate."
   ],
   "solucao": "def top_k_frequentes(numeros: list[int], k: int) -> list[int]:\n    frequencias = {}\n\n    # Conta as ocorrências de cada valor.\n    for numero in numeros:\n        frequencias[numero] = frequencias.get(numero, 0) + 1\n\n    # Frequência negativa produz ordem decrescente; valor resolve empates.\n    ordenados = sorted(frequencias.items(), key=lambda par: (-par[1], par[0]))\n    return [numero for numero, _ in ordenados[:k]]\n\n# Complexidade: tempo O(n + u log u) e espaço O(u), onde u é a quantidade de valores distintos.",
   "ocultos": [
    [
     [
      [
       -1,
       -1,
       -2,
       -2,
       0,
       0,
       3
      ],
      4
     ],
     [
      -2,
      -1,
      0,
      3
     ]
    ],
    [
     [
      [
       9,
       9,
       8,
       8,
       8,
       7,
       7,
       7,
       7
      ],
      2
     ],
     [
      7,
      8
     ]
    ],
    [
     [
      [
       5,
       -1,
       5,
       -1,
       0,
       0,
       0,
       2,
       2,
       2,
       2
      ],
      4
     ],
     [
      2,
      0,
      -1,
      5
     ]
    ],
    [
     [
      [
       100,
       100,
       100,
       -5,
       -5,
       7,
       7,
       7,
       7,
       0
      ],
      3
     ],
     [
      7,
      100,
      -5
     ]
    ]
   ],
   "es": {
    "titulo": "Top k elementos más frecuentes",
    "enunciado": "Dada una lista de enteros y un entero k, retorna los k valores más frecuentes. La salida debe estar en orden descendente de frecuencia; en caso de empate, el menor valor debe aparecer primero. Considera que 1 <= k <= cantidad de valores distintos.",
    "dicas": [
     "Primero, cuenta cuántas veces aparece cada número.",
     "Luego, ordena los pares usando frecuencia negativa y valor creciente como criterio de desempate."
    ],
    "solucao": "def top_k_frequentes(numeros: list[int], k: int) -> list[int]:\n    frequencias = {}\n\n    # Cuenta las apariciones de cada valor.\n    for numero in numeros:\n        frequencias[numero] = frequencias.get(numero, 0) + 1\n\n    # La frecuencia negativa produce orden descendente; el valor resuelve empates.\n    ordenados = sorted(frequencias.items(), key=lambda par: (-par[1], par[0]))\n    return [numero for numero, _ in ordenados[:k]]\n\n# Complejidad: tiempo O(n + u log u) y espacio O(u), donde u es la cantidad de valores distintos."
   }
  },
  {
   "titulo": "Mesclar intervalos sobrepostos",
   "nivel": "médio",
   "nome_funcao": "mesclar_intervalos",
   "assinatura": "def mesclar_intervalos(intervalos: list[list[int]]) -> list[list[int]]:",
   "enunciado": "Dada uma lista de intervalos fechados [inicio, fim], mescle todos os intervalos que se sobrepõem ou se tocam. Retorne os intervalos resultantes ordenados por início. Cada intervalo de entrada possui inicio <= fim.",
   "testes": [
    [
     [
      [
       [
        1,
        3
       ],
       [
        2,
        6
       ],
       [
        8,
        10
       ],
       [
        15,
        18
       ]
      ]
     ],
     [
      [
       1,
       6
      ],
      [
       8,
       10
      ],
      [
       15,
       18
      ]
     ]
    ],
    [
     [
      [
       [
        1,
        4
       ],
       [
        4,
        5
       ]
      ]
     ],
     [
      [
       1,
       5
      ]
     ]
    ],
    [
     [
      [
       [
        5,
        7
       ],
       [
        1,
        2
       ],
       [
        2,
        4
       ]
      ]
     ],
     [
      [
       1,
       4
      ],
      [
       5,
       7
      ]
     ]
    ],
    [
     [
      []
     ],
     []
    ],
    [
     [
      [
       [
        1,
        10
       ],
       [
        2,
        3
       ],
       [
        4,
        8
       ]
      ]
     ],
     [
      [
       1,
       10
      ]
     ]
    ]
   ],
   "dicas": [
    "Ordene os intervalos pelo valor inicial antes de percorrê-los.",
    "Compare o início do intervalo atual com o fim do último intervalo já mesclado para decidir se deve unir ou adicionar um novo intervalo."
   ],
   "solucao": "def mesclar_intervalos(intervalos: list[list[int]]) -> list[list[int]]:\n    if not intervalos:\n        return []\n\n    # Cria cópias ordenadas para não alterar a lista recebida.\n    ordenados = sorted((inicio, fim) for inicio, fim in intervalos)\n    resultado = [[ordenados[0][0], ordenados[0][1]]]\n\n    for inicio, fim in ordenados[1:]:\n        ultimo = resultado[-1]\n        # Intervalos fechados que se tocam também devem ser mesclados.\n        if inicio <= ultimo[1]:\n            ultimo[1] = max(ultimo[1], fim)\n        else:\n            resultado.append([inicio, fim])\n\n    return resultado\n\n# Complexidade: tempo O(n log n) e espaço O(n).",
   "ocultos": [
    [
     [
      [
       [
        -5,
        -1
       ]
      ]
     ],
     [
      [
       -5,
       -1
      ]
     ]
    ],
    [
     [
      [
       [
        -3,
        0
       ],
       [
        -1,
        2
       ],
       [
        2,
        2
       ]
      ]
     ],
     [
      [
       -3,
       2
      ]
     ]
    ],
    [
     [
      [
       [
        5,
        5
       ],
       [
        1,
        1
       ],
       [
        3,
        4
       ]
      ]
     ],
     [
      [
       1,
       1
      ],
      [
       3,
       4
      ],
      [
       5,
       5
      ]
     ]
    ],
    [
     [
      [
       [
        10,
        12
       ],
       [
        2,
        6
       ],
       [
        6,
        8
       ],
       [
        8,
        10
       ]
      ]
     ],
     [
      [
       2,
       12
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "Combinar intervalos superpuestos",
    "enunciado": "Dada una lista de intervalos cerrados [inicio, fin], combina todos los intervalos que se superponen o se tocan. Devuelve los intervalos resultantes ordenados por inicio. Cada intervalo de entrada tiene inicio <= fin.",
    "dicas": [
     "Ordena los intervalos por el valor inicial antes de recorrerlos.",
     "Compara el inicio del intervalo actual con el final del último intervalo ya combinado para decidir si debes unirlos o agregar un nuevo intervalo."
    ],
    "solucao": "def mesclar_intervalos(intervalos: list[list[int]]) -> list[list[int]]:\n    if not intervalos:\n        return []\n\n    # Crea copias ordenadas para no modificar la lista recibida.\n    ordenados = sorted((inicio, fim) for inicio, fim in intervalos)\n    resultado = [[ordenados[0][0], ordenados[0][1]]]\n\n    for inicio, fim in ordenados[1:]:\n        ultimo = resultado[-1]\n        # Los intervalos cerrados que se tocan también deben combinarse.\n        if inicio <= ultimo[1]:\n            ultimo[1] = max(ultimo[1], fim)\n        else:\n            resultado.append([inicio, fim])\n\n    return resultado\n\n# Complejidad: tiempo O(n log n) y espacio O(n)."
   }
  },
  {
   "titulo": "Número de ilhas",
   "nivel": "difícil",
   "nome_funcao": "contar_ilhas",
   "assinatura": "def contar_ilhas(grade: list[list[str]]) -> int:",
   "enunciado": "Dada uma grade formada pelos caracteres '1' (terra) e '0' (água), retorne a quantidade de ilhas. Uma ilha é um grupo de células de terra conectadas horizontalmente ou verticalmente. As bordas da grade são cercadas por água.",
   "testes": [
    [
     [
      [
       [
        "1",
        "1",
        "0",
        "0"
       ],
       [
        "1",
        "0",
        "0",
        "1"
       ],
       [
        "0",
        "0",
        "1",
        "1"
       ]
      ]
     ],
     2
    ],
    [
     [
      [
       [
        "1",
        "1",
        "1"
       ],
       [
        "0",
        "1",
        "0"
       ],
       [
        "1",
        "1",
        "1"
       ]
      ]
     ],
     1
    ],
    [
     [
      [
       [
        "0",
        "0"
       ],
       [
        "0",
        "0"
       ]
      ]
     ],
     0
    ],
    [
     [
      [
       [
        "1"
       ]
      ]
     ],
     1
    ],
    [
     [
      []
     ],
     0
    ],
    [
     [
      [
       [
        "1",
        "0",
        "1",
        "0",
        "1"
       ]
      ]
     ],
     3
    ]
   ],
   "dicas": [
    "Percorra todas as células da grade. Ao encontrar uma terra ainda não visitada, você encontrou uma nova ilha.",
    "Use busca em profundidade ou em largura para marcar todas as terras conectadas à célula atual como visitadas."
   ],
   "solucao": "def contar_ilhas(grade: list[list[str]]) -> int:\n    # Uma grade vazia não possui ilhas.\n    if not grade or not grade[0]:\n        return 0\n\n    linhas = len(grade)\n    colunas = len(grade[0])\n    visitadas = set()\n    ilhas = 0\n\n    for linha in range(linhas):\n        for coluna in range(colunas):\n            if grade[linha][coluna] != \"1\" or (linha, coluna) in visitadas:\n                continue\n\n            # Cada nova terra não visitada inicia uma ilha.\n            ilhas += 1\n            pilha = [(linha, coluna)]\n            visitadas.add((linha, coluna))\n\n            while pilha:\n                atual_linha, atual_coluna = pilha.pop()\n\n                for delta_linha, delta_coluna in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n                    proxima_linha = atual_linha + delta_linha\n                    proxima_coluna = atual_coluna + delta_coluna\n\n                    dentro_da_grade = (\n                        0 <= proxima_linha < linhas\n                        and 0 <= proxima_coluna < colunas\n                    )\n                    proxima_posicao = (proxima_linha, proxima_coluna)\n\n                    if (\n                        dentro_da_grade\n                        and grade[proxima_linha][proxima_coluna] == \"1\"\n                        and proxima_posicao not in visitadas\n                    ):\n                        visitadas.add(proxima_posicao)\n                        pilha.append(proxima_posicao)\n\n    return ilhas\n\n# Complexidade: tempo O(linhas * colunas) e espaço O(linhas * colunas).",
   "ocultos": [
    [
     [
      [
       "0"
      ]
     ],
     0
    ],
    [
     [
      [
       [
        "1",
        "0"
       ],
       [
        "0",
        "1"
       ]
      ]
     ],
     2
    ],
    [
     [
      [
       [
        "1",
        "1",
        "1",
        "1"
       ],
       [
        "1",
        "1",
        "1",
        "1"
       ],
       [
        "1",
        "1",
        "1",
        "1"
       ]
      ]
     ],
     1
    ],
    [
     [
      [
       [
        "1",
        "0",
        "1"
       ],
       [
        "0",
        "1",
        "0"
       ],
       [
        "1",
        "0",
        "1"
       ]
      ]
     ],
     5
    ]
   ],
   "es": {
    "titulo": "Número de islas",
    "enunciado": "Dada una cuadrícula formada por los caracteres '1' (tierra) y '0' (agua), devuelve la cantidad de islas. Una isla es un grupo de celdas de tierra conectadas horizontal o verticalmente. Los bordes de la cuadrícula están rodeados de agua.",
    "dicas": [
     "Recorre todas las celdas de la cuadrícula. Al encontrar una tierra aún no visitada, has encontrado una nueva isla.",
     "Usa búsqueda en profundidad o en anchura para marcar como visitadas todas las tierras conectadas a la celda actual."
    ],
    "solucao": "def contar_ilhas(grade: list[list[str]]) -> int:\n    # Una cuadrícula vacía no tiene islas.\n    if not grade or not grade[0]:\n        return 0\n\n    linhas = len(grade)\n    colunas = len(grade[0])\n    visitadas = set()\n    ilhas = 0\n\n    for linha in range(linhas):\n        for coluna in range(colunas):\n            if grade[linha][coluna] != \"1\" or (linha, coluna) in visitadas:\n                continue\n\n            # Cada nueva tierra no visitada inicia una isla.\n            ilhas += 1\n            pilha = [(linha, coluna)]\n            visitadas.add((linha, coluna))\n\n            while pilha:\n                atual_linha, atual_coluna = pilha.pop()\n\n                for delta_linha, delta_coluna in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n                    proxima_linha = atual_linha + delta_linha\n                    proxima_coluna = atual_coluna + delta_coluna\n\n                    dentro_da_grade = (\n                        0 <= proxima_linha < linhas\n                        and 0 <= proxima_coluna < colunas\n                    )\n                    proxima_posicao = (proxima_linha, proxima_coluna)\n\n                    if (\n                        dentro_da_grade\n                        and grade[proxima_linha][proxima_coluna] == \"1\"\n                        and proxima_posicao not in visitadas\n                    ):\n                        visitadas.add(proxima_posicao)\n                        pilha.append(proxima_posicao)\n\n    return ilhas\n\n# Complejidad: tiempo O(linhas * colunas) y espacio O(linhas * colunas)."
   }
  },
  {
   "titulo": "Troco com menor número de moedas",
   "nivel": "difícil",
   "nome_funcao": "menor_numero_moedas",
   "assinatura": "def menor_numero_moedas(moedas: list[int], valor: int) -> int:",
   "enunciado": "Receba uma lista de valores inteiros positivos de moedas e um valor inteiro não negativo. Retorne o menor número de moedas necessário para formar exatamente o valor informado. Retorne -1 se não for possível formar o valor. Cada tipo de moeda pode ser usado quantas vezes for necessário.",
   "testes": [
    [
     [
      [
       1,
       2,
       5
      ],
      11
     ],
     3
    ],
    [
     [
      [
       2
      ],
      3
     ],
     -1
    ],
    [
     [
      [
       1
      ],
      0
     ],
     0
    ],
    [
     [
      [
       2,
       5,
       10,
       1
      ],
      27
     ],
     4
    ],
    [
     [
      [
       4,
       6
      ],
      8
     ],
     2
    ],
    [
     [
      [
       7,
       10
      ],
      14
     ],
     2
    ]
   ],
   "dicas": [
    "Defina um subproblema: qual é a menor quantidade de moedas para formar cada valor entre 0 e o valor desejado?",
    "Use um vetor onde a posição v armazena o melhor resultado para v. Para cada moeda, tente construir v a partir de v - moeda."
   ],
   "solucao": "def menor_numero_moedas(moedas: list[int], valor: int) -> int:\n    # Zero pode ser formado sem usar moedas.\n    melhor = [float(\"inf\")] * (valor + 1)\n    melhor[0] = 0\n\n    for valor_atual in range(1, valor + 1):\n        for moeda in moedas:\n            if moeda <= valor_atual and melhor[valor_atual - moeda] != float(\"inf\"):\n                melhor[valor_atual] = min(\n                    melhor[valor_atual],\n                    melhor[valor_atual - moeda] + 1,\n                )\n\n    # Se o valor permaneceu infinito, nenhuma combinação o forma.\n    return -1 if melhor[valor] == float(\"inf\") else melhor[valor]\n\n# Complexidade: tempo O(valor * quantidade_de_moedas) e espaço O(valor).",
   "ocultos": [
    [
     [
      [],
      0
     ],
     0
    ],
    [
     [
      [
       5
      ],
      10
     ],
     2
    ],
    [
     [
      [
       1,
       3,
       4
      ],
      6
     ],
     2
    ],
    [
     [
      [
       1,
       5,
       6,
       8
      ],
      11
     ],
     2
    ]
   ],
   "es": {
    "titulo": "Cambio con el menor número de monedas",
    "enunciado": "Recibe una lista de valores enteros positivos de monedas y un valor entero no negativo. Devuelve el menor número de monedas necesario para formar exactamente el valor indicado. Devuelve -1 si no es posible formar el valor. Cada tipo de moneda puede usarse tantas veces como sea necesario.",
    "dicas": [
     "Define un subproblema: ¿cuál es la menor cantidad de monedas para formar cada valor entre 0 y el valor deseado?",
     "Usa un vector donde la posición v almacena el mejor resultado para v. Para cada moneda, intenta construir v a partir de v - moneda."
    ],
    "solucao": "def menor_numero_moedas(moedas: list[int], valor: int) -> int:\n    # Se puede formar cero sin usar monedas.\n    melhor = [float(\"inf\")] * (valor + 1)\n    melhor[0] = 0\n\n    for valor_atual in range(1, valor + 1):\n        for moeda in moedas:\n            if moeda <= valor_atual and melhor[valor_atual - moeda] != float(\"inf\"):\n                melhor[valor_atual] = min(\n                    melhor[valor_atual],\n                    melhor[valor_atual - moeda] + 1,\n                )\n\n    # Si el valor permanece infinito, ninguna combinación lo forma.\n    return -1 if melhor[valor] == float(\"inf\") else melhor[valor]\n\n# Complejidad: tiempo O(valor * cantidad_de_monedas) y espacio O(valor)."
   }
  },
  {
   "titulo": "Subir escadas",
   "nivel": "fácil",
   "nome_funcao": "quantidade_formas_escadas",
   "assinatura": "def quantidade_formas_escadas(n: int) -> int:",
   "enunciado": "Uma pessoa precisa subir uma escada com n degraus. Em cada movimento, ela pode subir exatamente 1 ou 2 degraus. Retorne quantas sequências diferentes de movimentos permitem chegar exatamente ao topo. Para n igual a 0, existe uma forma: não realizar nenhum movimento.",
   "testes": [
    [
     [
      0
     ],
     1
    ],
    [
     [
      1
     ],
     1
    ],
    [
     [
      2
     ],
     2
    ],
    [
     [
      5
     ],
     8
    ],
    [
     [
      10
     ],
     89
    ]
   ],
   "dicas": [
    "Para chegar ao degrau n, o último movimento veio do degrau n - 1 ou do degrau n - 2.",
    "Isso gera a mesma recorrência de Fibonacci. Você só precisa guardar os dois resultados anteriores."
   ],
   "solucao": "def quantidade_formas_escadas(n: int) -> int:\n    # Há uma forma de permanecer no degrau zero e uma de chegar ao primeiro.\n    anterior = 1\n    atual = 1\n\n    for _ in range(2, n + 1):\n        anterior, atual = atual, anterior + atual\n\n    return atual\n\n# Complexidade: tempo O(n) e espaço O(1).",
   "ocultos": [
    [
     [
      3
     ],
     3
    ],
    [
     [
      4
     ],
     5
    ],
    [
     [
      20
     ],
     10946
    ],
    [
     [
      50
     ],
     20365011074
    ]
   ],
   "es": {
    "titulo": "Subir escaleras",
    "enunciado": "Una persona necesita subir una escalera con n escalones. En cada movimiento, puede subir exactamente 1 o 2 escalones. Devuelve cuántas secuencias diferentes de movimientos permiten llegar exactamente a la cima. Para n igual a 0, existe una forma: no realizar ningún movimiento.",
    "dicas": [
     "Para llegar al escalón n, el último movimiento vino del escalón n - 1 o del escalón n - 2.",
     "Esto genera la misma recurrencia de Fibonacci. Solo necesitas guardar los dos resultados anteriores."
    ],
    "solucao": "def quantidade_formas_escadas(n: int) -> int:\n    # Hay una forma de permanecer en el escalón cero y una de llegar al primero.\n    anterior = 1\n    atual = 1\n\n    for _ in range(2, n + 1):\n        anterior, atual = atual, anterior + atual\n\n    return atual\n\n# Complejidad: tiempo O(n) y espacio O(1)."
   }
  },
  {
   "titulo": "Contar vogais e consoantes",
   "nivel": "fácil",
   "nome_funcao": "contar_vogais_consoantes",
   "assinatura": "def contar_vogais_consoantes(texto):",
   "enunciado": "Receba uma string e retorne uma lista no formato [vogais, consoantes]. Ignore espaços, números e pontuação. Considere vogais com ou sem acento.",
   "testes": [
    [
     [
      "Python"
     ],
     [
      1,
      5
     ]
    ],
    [
     [
      "Olá, Mundo!"
     ],
     [
      4,
      4
     ]
    ],
    [
     [
      "AEIOU xyz"
     ],
     [
      5,
      3
     ]
    ],
    [
     [
      "123!?"
     ],
     [
      0,
      0
     ]
    ],
    [
     [
      "Árvore"
     ],
     [
      3,
      3
     ]
    ],
    [
     [
      ""
     ],
     [
      0,
      0
     ]
    ]
   ],
   "dicas": [
    "Use isalpha() para ignorar caracteres que não são letras.",
    "Converta cada letra para minúscula e verifique se ela pertence ao conjunto de vogais."
   ],
   "solucao": "def contar_vogais_consoantes(texto):\n    vogais = \"aeiouáéíóúâêôãõàü\"\n    total_vogais = 0\n    total_consoantes = 0\n\n    for caractere in texto:\n        if caractere.isalpha():\n            if caractere.lower() in vogais:\n                total_vogais += 1\n            else:\n                total_consoantes += 1\n\n    return [total_vogais, total_consoantes]\n# Tempo O(n), espaço O(1).",
   "ocultos": [
    [
     [
      "bcdfg"
     ],
     [
      0,
      5
     ]
    ],
    [
     [
      "aeiouAEIOU"
     ],
     [
      10,
      0
     ]
    ],
    [
     [
      "a1b2C3!"
     ],
     [
      1,
      2
     ]
    ],
    [
     [
      "yY"
     ],
     [
      0,
      2
     ]
    ]
   ],
   "es": {
    "titulo": "Contar vocales y consonantes",
    "enunciado": "Recibe una cadena y devuelve una lista con el formato [vocales, consonantes]. Ignora espacios, números y puntuación. Considera vocales con o sin acento.",
    "dicas": [
     "Usa isalpha() para ignorar caracteres que no son letras.",
     "Convierte cada letra a minúscula y verifica si pertenece al conjunto de vocales."
    ],
    "solucao": "def contar_vogais_consoantes(texto):\n    vogais = \"aeiouáéíóúâêôãõàü\"\n    total_vogais = 0\n    total_consoantes = 0\n\n    for caractere in texto:\n        if caractere.isalpha():\n            if caractere.lower() in vogais:\n                total_vogais += 1\n            else:\n                total_consoantes += 1\n\n    return [total_vogais, total_consoantes]\n# Tiempo O(n), espacio O(1)."
   }
  },
  {
   "titulo": "Comprimir string",
   "nivel": "fácil",
   "nome_funcao": "comprimir_string",
   "assinatura": "def comprimir_string(texto):",
   "enunciado": "Comprima grupos consecutivos de caracteres, escrevendo cada caractere seguido de sua quantidade. Por exemplo, \"aaabcc\" vira \"a3b1c2\". Retorne a string original se a versão comprimida ficar maior (se ficar do mesmo tamanho, retorne a comprimida).",
   "testes": [
    [
     [
      "aaabcc"
     ],
     "a3b1c2"
    ],
    [
     [
      "a"
     ],
     "a"
    ],
    [
     [
      "aabcccccaaa"
     ],
     "a2b1c5a3"
    ],
    [
     [
      "abcd"
     ],
     "abcd"
    ],
    [
     [
      "zzzzzzzzzz"
     ],
     "z10"
    ],
    [
     [
      ""
     ],
     ""
    ]
   ],
   "dicas": [
    "Percorra a string mantendo o caractere atual e a quantidade de vezes que ele apareceu consecutivamente.",
    "Quando o caractere mudar, adicione o caractere anterior e sua contagem ao resultado."
   ],
   "solucao": "def comprimir_string(texto):\n    if not texto:\n        return texto\n\n    partes = []\n    atual = texto[0]\n    quantidade = 1\n\n    for caractere in texto[1:]:\n        if caractere == atual:\n            quantidade += 1\n        else:\n            partes.append(atual + str(quantidade))\n            atual = caractere\n            quantidade = 1\n\n    partes.append(atual + str(quantidade))\n    comprimida = \"\".join(partes)\n\n    return comprimida if len(comprimida) <= len(texto) else texto\n# Tempo O(n), espaço O(n).",
   "ocultos": [
    [
     [
      "aa"
     ],
     "a2"
    ],
    [
     [
      "aaaaaaaaaaa"
     ],
     "a11"
    ],
    [
     [
      "aabb"
     ],
     "a2b2"
    ],
    [
     [
      "aaAA"
     ],
     "a2A2"
    ]
   ],
   "es": {
    "titulo": "Comprimir cadena",
    "enunciado": "Comprime grupos consecutivos de caracteres, escribiendo cada carácter seguido de su cantidad. Por ejemplo, \"aaabcc\" se convierte en \"a3b1c2\". Retorna la cadena original si la versión comprimida queda más larga (si queda del mismo tamaño, retorna la comprimida).",
    "dicas": [
     "Recorre la cadena manteniendo el carácter actual y la cantidad de veces que apareció consecutivamente.",
     "Cuando cambie el carácter, agrega el carácter anterior y su conteo al resultado."
    ],
    "solucao": "def comprimir_string(texto):\n    if not texto:\n        return texto\n\n    partes = []\n    atual = texto[0]\n    quantidade = 1\n\n    for caractere in texto[1:]:\n        if caractere == atual:\n            quantidade += 1\n        else:\n            partes.append(atual + str(quantidade))\n            atual = caractere\n            quantidade = 1\n\n    partes.append(atual + str(quantidade))\n    comprimida = \"\".join(partes)\n\n    return comprimida if len(comprimida) <= len(texto) else texto\n# Tiempo O(n), espacio O(n)."
   }
  },
  {
   "titulo": "Verificar rotação de string",
   "nivel": "fácil",
   "nome_funcao": "sao_rotacoes",
   "assinatura": "def sao_rotacoes(original, candidata):",
   "enunciado": "Retorne True se candidata puder ser obtida ao mover zero ou mais caracteres do início de original para o fim. As duas strings precisam ter o mesmo tamanho.",
   "testes": [
    [
     [
      "abc",
      "cab"
     ],
     true
    ],
    [
     [
      "agua",
      "uaag"
     ],
     true
    ],
    [
     [
      "abc",
      "acb"
     ],
     false
    ],
    [
     [
      "abc",
      "ab"
     ],
     false
    ],
    [
     [
      "",
      ""
     ],
     true
    ],
    [
     [
      "aaaa",
      "aaaa"
     ],
     true
    ]
   ],
   "dicas": [
    "Uma rotação sempre preserva o tamanho da string.",
    "Se uma string é rotação da outra, ela aparece dentro da concatenação da original consigo mesma."
   ],
   "solucao": "def sao_rotacoes(original, candidata):\n    # Strings de tamanhos diferentes não podem ser rotações.\n    if len(original) != len(candidata):\n        return False\n\n    # Toda rotação de original aparece em original + original.\n    return candidata in (original + original)\n# Tempo O(n), espaço O(n).",
   "ocultos": [
    [
     [
      "a",
      "a"
     ],
     true
    ],
    [
     [
      "a",
      "b"
     ],
     false
    ],
    [
     [
      "waterbottle",
      "erbottlewat"
     ],
     true
    ],
    [
     [
      "abcde",
      "cdeab"
     ],
     true
    ]
   ],
   "es": {
    "titulo": "Verificar rotación de cadenas",
    "enunciado": "Devuelve True si candidata puede obtenerse al mover cero o más caracteres del inicio de original al final. Ambas cadenas deben tener el mismo tamaño.",
    "dicas": [
     "Una rotación siempre conserva el tamaño de la cadena.",
     "Si una cadena es una rotación de la otra, aparece dentro de la concatenación de original consigo misma."
    ],
    "solucao": "def sao_rotacoes(original, candidata):\n    # Las cadenas de distintos tamaños no pueden ser rotaciones.\n    if len(original) != len(candidata):\n        return False\n\n    # Toda rotación de original aparece en original + original.\n    return candidata in (original + original)\n# Tiempo O(n), espacio O(n)."
   }
  },
  {
   "titulo": "Produto do array exceto a própria posição",
   "nivel": "médio",
   "nome_funcao": "produto_exceto_posicao",
   "assinatura": "def produto_exceto_posicao(numeros: list[int]) -> list[int]:",
   "enunciado": "Dada uma lista de números inteiros, retorne uma nova lista em que cada posição contém o produto de todos os outros elementos, exceto o elemento da própria posição. Não use divisão.",
   "testes": [
    [
     [
      [
       1,
       2,
       3,
       4
      ]
     ],
     [
      24,
      12,
      8,
      6
     ]
    ],
    [
     [
      [
       -1,
       1,
       0,
       -3,
       3
      ]
     ],
     [
      0,
      0,
      9,
      0,
      0
     ]
    ],
    [
     [
      [
       5
      ]
     ],
     [
      1
     ]
    ],
    [
     [
      [
       0,
       4,
       0
      ]
     ],
     [
      0,
      0,
      0
     ]
    ],
    [
     [
      [
       2,
       3
      ]
     ],
     [
      3,
      2
     ]
    ],
    [
     [
      [
       -2,
       -3,
       4
      ]
     ],
     [
      -12,
      -8,
      6
     ]
    ]
   ],
   "dicas": [
    "Crie uma lista de resposta inicialmente preenchida com 1.",
    "Faça uma passagem acumulando produtos à esquerda e outra acumulando produtos à direita."
   ],
   "solucao": "def produto_exceto_posicao(numeros: list[int]) -> list[int]:\n    # Cada posição receberá o produto dos valores à esquerda e à direita.\n    resposta = [1] * len(numeros)\n\n    produto_esquerda = 1\n    for indice, numero in enumerate(numeros):\n        resposta[indice] = produto_esquerda\n        produto_esquerda *= numero\n\n    produto_direita = 1\n    for indice in range(len(numeros) - 1, -1, -1):\n        resposta[indice] *= produto_direita\n        produto_direita *= numeros[indice]\n\n    return resposta\n\n# Complexidade: tempo O(n) e espaço O(1), desconsiderando a lista de saída.",
   "ocultos": [
    [
     [
      []
     ],
     []
    ],
    [
     [
      [
       0
      ]
     ],
     [
      1
     ]
    ],
    [
     [
      [
       1,
       0,
       2,
       0,
       3
      ]
     ],
     [
      0,
      0,
      0,
      0,
      0
     ]
    ],
    [
     [
      [
       2,
       -1,
       4,
       -3
      ]
     ],
     [
      12,
      -24,
      6,
      -8
     ]
    ]
   ],
   "es": {
    "titulo": "Producto del arreglo excepto la propia posición",
    "enunciado": "Dada una lista de números enteros, devuelve una nueva lista en la que cada posición contiene el producto de todos los demás elementos, excepto el elemento de la propia posición. No uses división.",
    "dicas": [
     "Crea una lista de respuesta inicialmente llena de 1.",
     "Haz una pasada acumulando productos a la izquierda y otra acumulando productos a la derecha."
    ],
    "solucao": "def produto_exceto_posicao(numeros: list[int]) -> list[int]:\n    # Cada posición recibirá el producto de los valores a la izquierda y a la derecha.\n    resposta = [1] * len(numeros)\n\n    produto_esquerda = 1\n    for indice, numero in enumerate(numeros):\n        resposta[indice] = produto_esquerda\n        produto_esquerda *= numero\n\n    produto_direita = 1\n    for indice in range(len(numeros) - 1, -1, -1):\n        resposta[indice] *= produto_direita\n        produto_direita *= numeros[indice]\n\n    return resposta\n\n# Complejidad: tiempo O(n) y espacio O(1), sin contar la lista de salida."
   }
  },
  {
   "titulo": "Mover zeros para o final",
   "nivel": "fácil",
   "nome_funcao": "mover_zeros_para_final",
   "assinatura": "def mover_zeros_para_final(numeros: list[int]) -> list[int]:",
   "enunciado": "Dada uma lista de números, retorne uma nova lista com todos os zeros movidos para o final. A ordem relativa dos elementos diferentes de zero deve ser preservada.",
   "testes": [
    [
     [
      [
       0,
       1,
       0,
       3,
       12
      ]
     ],
     [
      1,
      3,
      12,
      0,
      0
     ]
    ],
    [
     [
      [
       0,
       0,
       0
      ]
     ],
     [
      0,
      0,
      0
     ]
    ],
    [
     [
      [
       1,
       2,
       3
      ]
     ],
     [
      1,
      2,
      3
     ]
    ],
    [
     [
      [
       4,
       0,
       -1,
       0,
       2
      ]
     ],
     [
      4,
      -1,
      2,
      0,
      0
     ]
    ],
    [
     [
      [
       0,
       7
      ]
     ],
     [
      7,
      0
     ]
    ],
    [
     [
      []
     ],
     []
    ]
   ],
   "dicas": [
    "Percorra a lista separando os valores diferentes de zero.",
    "Depois de adicionar os valores não nulos, complete o resultado com a quantidade necessária de zeros."
   ],
   "solucao": "def mover_zeros_para_final(numeros: list[int]) -> list[int]:\n    # Mantém a ordem dos elementos não nulos.\n    resultado = [numero for numero in numeros if numero != 0]\n\n    # Completa a lista com os zeros que foram removidos.\n    quantidade_zeros = len(numeros) - len(resultado)\n    resultado.extend([0] * quantidade_zeros)\n\n    return resultado\n\n# Complexidade: tempo O(n) e espaço O(n).",
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     [
      0
     ]
    ],
    [
     [
      [
       0,
       0,
       1,
       0
      ]
     ],
     [
      1,
      0,
      0,
      0
     ]
    ],
    [
     [
      [
       5,
       0,
       -3,
       0,
       5,
       -3
      ]
     ],
     [
      5,
      -3,
      5,
      -3,
      0,
      0
     ]
    ],
    [
     [
      [
       0,
       -1,
       0,
       2,
       0,
       -3,
       4,
       0
      ]
     ],
     [
      -1,
      2,
      -3,
      4,
      0,
      0,
      0,
      0
     ]
    ]
   ],
   "es": {
    "titulo": "Mover ceros al final",
    "enunciado": "Dada una lista de números, devuelve una nueva lista con todos los ceros movidos al final. Debe conservarse el orden relativo de los elementos distintos de cero.",
    "dicas": [
     "Recorre la lista separando los valores distintos de cero.",
     "Después de añadir los valores no nulos, completa el resultado con la cantidad necesaria de ceros."
    ],
    "solucao": "def mover_zeros_para_final(numeros: list[int]) -> list[int]:\n    # Mantiene el orden de los elementos no nulos.\n    resultado = [numero for numero in numeros if numero != 0]\n\n    # Completa la lista con los ceros que se eliminaron.\n    quantidade_zeros = len(numeros) - len(resultado)\n    resultado.extend([0] * quantidade_zeros)\n\n    return resultado\n\n# Complejidad: tiempo O(n) y espacio O(n)."
   }
  },
  {
   "titulo": "Encontrar o número que falta",
   "nivel": "fácil",
   "nome_funcao": "encontrar_numero_faltante",
   "assinatura": "def encontrar_numero_faltante(numeros: list[int]) -> int:",
   "enunciado": "Você recebe uma lista com n números distintos pertencentes ao intervalo de 0 até n. Exatamente um número desse intervalo está ausente. Retorne o número que falta.",
   "testes": [
    [
     [
      [
       3,
       0,
       1
      ]
     ],
     2
    ],
    [
     [
      [
       0,
       1
      ]
     ],
     2
    ],
    [
     [
      [
       9,
       6,
       4,
       2,
       3,
       5,
       7,
       0,
       1
      ]
     ],
     8
    ],
    [
     [
      [
       1
      ]
     ],
     0
    ],
    [
     [
      [
       0,
       2,
       3,
       4
      ]
     ],
     1
    ],
    [
     [
      []
     ],
     0
    ]
   ],
   "dicas": [
    "Se a lista possui n elementos, os valores possíveis vão de 0 até n.",
    "Compare a soma esperada de todos os valores do intervalo com a soma dos valores recebidos."
   ],
   "solucao": "def encontrar_numero_faltante(numeros: list[int]) -> int:\n    # Há len(numeros) + 1 valores possíveis: de 0 até len(numeros).\n    limite = len(numeros)\n    soma_esperada = limite * (limite + 1) // 2\n\n    # A diferença entre as somas é exatamente o número ausente.\n    return soma_esperada - sum(numeros)\n\n# Complexidade: tempo O(n) e espaço O(1).",
   "ocultos": [
    [
     [
      [
       2,
       1
      ]
     ],
     0
    ],
    [
     [
      [
       0,
       1,
       2,
       3
      ]
     ],
     4
    ],
    [
     [
      [
       3,
       2,
       1,
       0
      ]
     ],
     4
    ],
    [
     [
      [
       12,
       10,
       9,
       8,
       7,
       6,
       5,
       4,
       3,
       2,
       1,
       0
      ]
     ],
     11
    ]
   ],
   "es": {
    "titulo": "Encontrar el número faltante",
    "enunciado": "Recibes una lista con n números distintos pertenecientes al intervalo de 0 a n. Exactamente un número de ese intervalo está ausente. Devuelve el número faltante.",
    "dicas": [
     "Si la lista tiene n elementos, los valores posibles van de 0 a n.",
     "Compara la suma esperada de todos los valores del intervalo con la suma de los valores recibidos."
    ],
    "solucao": "def encontrar_numero_faltante(numeros: list[int]) -> int:\n    # Hay len(numeros) + 1 valores posibles: de 0 a len(numeros).\n    limite = len(numeros)\n    soma_esperada = limite * (limite + 1) // 2\n\n    # La diferencia entre las sumas es exactamente el número ausente.\n    return soma_esperada - sum(numeros)\n\n# Complejidad: tiempo O(n) y espacio O(1)."
   }
  },
  {
   "titulo": "Maior subsequência comum",
   "nivel": "difícil",
   "nome_funcao": "maior_subsequencia_comum",
   "assinatura": "def maior_subsequencia_comum(texto1, texto2):",
   "enunciado": "Dadas duas strings, retorne o tamanho da maior subsequência comum entre elas. Uma subsequência mantém a ordem dos caracteres, mas não precisa ser formada por caracteres consecutivos.",
   "testes": [
    [
     [
      "abcde",
      "ace"
     ],
     3
    ],
    [
     [
      "abc",
      "abc"
     ],
     3
    ],
    [
     [
      "abc",
      "def"
     ],
     0
    ],
    [
     [
      "aggtab",
      "gxtxayb"
     ],
     4
    ],
    [
     [
      "",
      "abc"
     ],
     0
    ],
    [
     [
      "abcdef",
      "fbdamn"
     ],
     2
    ]
   ],
   "dicas": [
    "Crie uma tabela em que cada posição representa a resposta para prefixos das duas strings.",
    "Se os caracteres atuais forem iguais, use o resultado dos prefixos anteriores mais um; caso contrário, escolha o maior resultado ao ignorar um caractere de uma das strings."
   ],
   "solucao": "def maior_subsequencia_comum(texto1, texto2):\n    # tabela[i][j] guarda a LCS entre texto1[:i] e texto2[:j]\n    tabela = [[0] * (len(texto2) + 1) for _ in range(len(texto1) + 1)]\n\n    for i in range(1, len(texto1) + 1):\n        for j in range(1, len(texto2) + 1):\n            if texto1[i - 1] == texto2[j - 1]:\n                tabela[i][j] = tabela[i - 1][j - 1] + 1\n            else:\n                tabela[i][j] = max(tabela[i - 1][j], tabela[i][j - 1])\n\n    return tabela[-1][-1]\n\n# Complexidade: tempo O(n * m) e espaço O(n * m).",
   "ocultos": [
    [
     [
      "",
      ""
     ],
     0
    ],
    [
     [
      "aaaa",
      "aa"
     ],
     2
    ],
    [
     [
      "abc",
      "cba"
     ],
     1
    ],
    [
     [
      "axbxcxd",
      "abcd"
     ],
     4
    ]
   ],
   "es": {
    "titulo": "Mayor subsecuencia común",
    "enunciado": "Dadas dos cadenas, devuelve el tamaño de la mayor subsecuencia común entre ellas. Una subsecuencia mantiene el orden de los caracteres, pero no necesita estar formada por caracteres consecutivos.",
    "dicas": [
     "Crea una tabla en la que cada posición represente la respuesta para prefijos de las dos cadenas.",
     "Si los caracteres actuales son iguales, usa el resultado de los prefijos anteriores más uno; de lo contrario, elige el mayor resultado al ignorar un carácter de una de las cadenas."
    ],
    "solucao": "def maior_subsequencia_comum(texto1, texto2):\n    # tabla[i][j] guarda la LCS entre texto1[:i] y texto2[:j]\n    tabela = [[0] * (len(texto2) + 1) for _ in range(len(texto1) + 1)]\n\n    for i in range(1, len(texto1) + 1):\n        for j in range(1, len(texto2) + 1):\n            if texto1[i - 1] == texto2[j - 1]:\n                tabela[i][j] = tabela[i - 1][j - 1] + 1\n            else:\n                tabela[i][j] = max(tabela[i - 1][j], tabela[i][j - 1])\n\n    return tabela[-1][-1]\n\n# Complejidad: tiempo O(n * m) y espacio O(n * m)."
   }
  },
  {
   "titulo": "Distância de edição",
   "nivel": "difícil",
   "nome_funcao": "distancia_edicao",
   "assinatura": "def distancia_edicao(texto1, texto2):",
   "enunciado": "Dadas duas strings, retorne o número mínimo de operações necessárias para transformar texto1 em texto2. As operações permitidas são inserir, remover ou substituir um caractere.",
   "testes": [
    [
     [
      "kitten",
      "sitting"
     ],
     3
    ],
    [
     [
      "",
      "abc"
     ],
     3
    ],
    [
     [
      "abc",
      ""
     ],
     3
    ],
    [
     [
      "flaw",
      "lawn"
     ],
     2
    ],
    [
     [
      "casa",
      "casa"
     ],
     0
    ],
    [
     [
      "intention",
      "execution"
     ],
     5
    ]
   ],
   "dicas": [
    "Pense em uma tabela onde cada célula representa a distância entre dois prefixos das strings.",
    "Quando os caracteres forem diferentes, escolha a menor entre inserir, remover ou substituir, somando uma operação."
   ],
   "solucao": "def distancia_edicao(texto1, texto2):\n    # tabela[i][j] é o custo para converter texto1[:i] em texto2[:j]\n    tabela = [[0] * (len(texto2) + 1) for _ in range(len(texto1) + 1)]\n\n    for i in range(len(texto1) + 1):\n        tabela[i][0] = i\n    for j in range(len(texto2) + 1):\n        tabela[0][j] = j\n\n    for i in range(1, len(texto1) + 1):\n        for j in range(1, len(texto2) + 1):\n            if texto1[i - 1] == texto2[j - 1]:\n                tabela[i][j] = tabela[i - 1][j - 1]\n            else:\n                inserir = tabela[i][j - 1]\n                remover = tabela[i - 1][j]\n                substituir = tabela[i - 1][j - 1]\n                tabela[i][j] = 1 + min(inserir, remover, substituir)\n\n    return tabela[-1][-1]\n\n# Complexidade: tempo O(n * m) e espaço O(n * m).",
   "ocultos": [
    [
     [
      "",
      ""
     ],
     0
    ],
    [
     [
      "a",
      "b"
     ],
     1
    ],
    [
     [
      "ab",
      "ba"
     ],
     2
    ],
    [
     [
      "banana",
      "bandana"
     ],
     1
    ]
   ],
   "es": {
    "titulo": "Distancia de edición",
    "enunciado": "Dadas dos cadenas, retorna el número mínimo de operaciones necesarias para transformar texto1 en texto2. Las operaciones permitidas son insertar, eliminar o sustituir un carácter.",
    "dicas": [
     "Piensa en una tabla donde cada celda representa la distancia entre dos prefijos de las cadenas.",
     "Cuando los caracteres sean distintos, elige la menor entre insertar, eliminar o sustituir, sumando una operación."
    ],
    "solucao": "def distancia_edicao(texto1, texto2):\n    # tabla[i][j] es el costo para convertir texto1[:i] en texto2[:j]\n    tabela = [[0] * (len(texto2) + 1) for _ in range(len(texto1) + 1)]\n\n    for i in range(len(texto1) + 1):\n        tabela[i][0] = i\n    for j in range(len(texto2) + 1):\n        tabela[0][j] = j\n\n    for i in range(1, len(texto1) + 1):\n        for j in range(1, len(texto2) + 1):\n            if texto1[i - 1] == texto2[j - 1]:\n                tabela[i][j] = tabela[i - 1][j - 1]\n            else:\n                inserir = tabela[i][j - 1]\n                remover = tabela[i - 1][j]\n                substituir = tabela[i - 1][j - 1]\n                tabela[i][j] = 1 + min(inserir, remover, substituir)\n\n    return tabela[-1][-1]\n\n# Complejidad: tiempo O(n * m) y espacio O(n * m)."
   }
  },
  {
   "titulo": "Ladrão de casas",
   "nivel": "médio",
   "nome_funcao": "maior_valor_roubado",
   "assinatura": "def maior_valor_roubado(casas):",
   "enunciado": "Você quer roubar casas alinhadas em uma rua. Cada número da lista representa o valor disponível em uma casa, mas não é permitido roubar duas casas vizinhas. Retorne o maior valor total que pode ser roubado.",
   "testes": [
    [
     [
      [
       1,
       2,
       3,
       1
      ]
     ],
     4
    ],
    [
     [
      [
       2,
       7,
       9,
       3,
       1
      ]
     ],
     12
    ],
    [
     [
      [
       5
      ]
     ],
     5
    ],
    [
     [
      [
       2,
       1,
       1,
       2
      ]
     ],
     4
    ],
    [
     [
      [
       10,
       1,
       1,
       10,
       1
      ]
     ],
     20
    ],
    [
     [
      []
     ],
     0
    ]
   ],
   "dicas": [
    "Para cada casa, decida entre roubá-la e pular a anterior, ou ignorá-la e manter o melhor resultado anterior.",
    "Você não precisa guardar todos os resultados: apenas os dois melhores valores mais recentes."
   ],
   "solucao": "def maior_valor_roubado(casas):\n    # anterior é o melhor valor até a casa anterior.\n    # antes_do_anterior é o melhor valor até duas casas antes.\n    anterior = 0\n    antes_do_anterior = 0\n\n    for valor in casas:\n        melhor_atual = max(anterior, antes_do_anterior + valor)\n        antes_do_anterior = anterior\n        anterior = melhor_atual\n\n    return anterior\n\n# Complexidade: tempo O(n) e espaço O(1).",
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     0
    ],
    [
     [
      [
       0,
       0,
       0
      ]
     ],
     0
    ],
    [
     [
      [
       4,
       1,
       2,
       7,
       5,
       3,
       1
      ]
     ],
     14
    ],
    [
     [
      [
       100,
       1,
       1,
       100
      ]
     ],
     200
    ]
   ],
   "es": {
    "titulo": "Ladrón de casas",
    "enunciado": "Quieres robar casas alineadas en una calle. Cada número de la lista representa el valor disponible en una casa, pero no está permitido robar dos casas vecinas. Devuelve el mayor valor total que se puede robar.",
    "dicas": [
     "Para cada casa, decide entre robarla y saltar la anterior, o ignorarla y mantener el mejor resultado anterior.",
     "No necesitas guardar todos los resultados: solo los dos mejores valores más recientes."
    ],
    "solucao": "def maior_valor_roubado(casas):\n    # anterior es el mejor valor hasta la casa anterior.\n    # antes_do_anterior es el mejor valor hasta dos casas antes.\n    anterior = 0\n    antes_do_anterior = 0\n\n    for valor in casas:\n        melhor_atual = max(anterior, antes_do_anterior + valor)\n        antes_do_anterior = anterior\n        anterior = melhor_atual\n\n    return anterior\n\n# Complejidad: tiempo O(n) y espacio O(1)."
   }
  },
  {
   "titulo": "Menor caminho no labirinto",
   "nivel": "difícil",
   "nome_funcao": "menor_caminho_labirinto",
   "assinatura": "def menor_caminho_labirinto(grade: list[list[int]]) -> int:",
   "enunciado": "Dada uma grade em que 0 representa uma célula livre e 1 representa uma parede, retorne o menor número de passos para sair do canto superior esquerdo e chegar ao canto inferior direito. É permitido mover apenas para cima, baixo, esquerda ou direita. Retorne -1 se não houver caminho ou se a grade estiver vazia.",
   "testes": [
    [
     [
      [
       [
        1
       ]
      ]
     ],
     -1
    ],
    [
     [
      [
       [
        0,
        0,
        1
       ],
       [
        1,
        0,
        1
       ],
       [
        1,
        0,
        0
       ]
      ]
     ],
     4
    ],
    [
     [
      [
       [
        0,
        1,
        0,
        0
       ],
       [
        0,
        1,
        0,
        1
       ],
       [
        0,
        0,
        0,
        0
       ]
      ]
     ],
     5
    ],
    [
     [
      [
       [
        0,
        1
       ],
       [
        1,
        0
       ]
      ]
     ],
     -1
    ],
    [
     [
      [
       [
        0,
        0,
        0
       ],
       [
        0,
        1,
        0
       ],
       [
        0,
        0,
        0
       ]
      ]
     ],
     4
    ],
    [
     [
      [
       [
        0
       ]
      ]
     ],
     0
    ]
   ],
   "dicas": [
    "Como todos os movimentos têm o mesmo custo, a busca em largura encontra o caminho mais curto.",
    "Coloque na fila a posição e a quantidade de passos até ela. Marque uma célula como visitada assim que ela entrar na fila."
   ],
   "solucao": "def menor_caminho_labirinto(grade: list[list[int]]) -> int:\n    from collections import deque\n\n    if not grade or not grade[0]:\n        return -1\n\n    linhas = len(grade)\n    colunas = len(grade[0])\n\n    # Não é possível começar ou terminar em uma parede.\n    if grade[0][0] == 1 or grade[linhas - 1][colunas - 1] == 1:\n        return -1\n\n    fila = deque([(0, 0, 0)])\n    visitadas = {(0, 0)}\n\n    while fila:\n        linha, coluna, passos = fila.popleft()\n\n        if linha == linhas - 1 and coluna == colunas - 1:\n            return passos\n\n        for delta_linha, delta_coluna in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            proxima_linha = linha + delta_linha\n            proxima_coluna = coluna + delta_coluna\n            posicao = (proxima_linha, proxima_coluna)\n\n            if (\n                0 <= proxima_linha < linhas\n                and 0 <= proxima_coluna < colunas\n                and grade[proxima_linha][proxima_coluna] == 0\n                and posicao not in visitadas\n            ):\n                visitadas.add(posicao)\n                fila.append((proxima_linha, proxima_coluna, passos + 1))\n\n    return -1\n\n# Complexidade: tempo O(linhas * colunas) e espaço O(linhas * colunas).",
   "ocultos": [
    [
     [
      [
       [
        0
       ],
       [
        0
       ],
       [
        0
       ]
      ]
     ],
     2
    ],
    [
     [
      [
       [
        0,
        0
       ],
       [
        0,
        1
       ]
      ]
     ],
     -1
    ],
    [
     [
      [
       [
        0,
        0,
        0
       ]
      ]
     ],
     2
    ],
    [
     [
      [
       [
        0,
        0,
        0,
        1
       ],
       [
        1,
        1,
        0,
        1
       ],
       [
        0,
        0,
        0,
        0
       ],
       [
        0,
        1,
        1,
        0
       ]
      ]
     ],
     6
    ]
   ],
   "es": {
    "titulo": "Camino más corto en el laberinto",
    "enunciado": "Dada una cuadrícula en la que 0 representa una celda libre y 1 representa una pared, devuelve el menor número de pasos para salir de la esquina superior izquierda y llegar a la esquina inferior derecha. Solo puedes moverte hacia arriba, abajo, izquierda o derecha. Devuelve -1 si no hay camino o si la cuadrícula está vacía.",
    "dicas": [
     "Como todos los movimientos tienen el mismo costo, la búsqueda en anchura encuentra el camino más corto.",
     "Pon en la cola la posición y la cantidad de pasos hasta ella. Marca una celda como visitada en cuanto entre en la cola."
    ],
    "solucao": "def menor_caminho_labirinto(grade: list[list[int]]) -> int:\n    from collections import deque\n\n    if not grade or not grade[0]:\n        return -1\n\n    linhas = len(grade)\n    colunas = len(grade[0])\n\n    # No es posible comenzar o terminar en una pared.\n    if grade[0][0] == 1 or grade[linhas - 1][colunas - 1] == 1:\n        return -1\n\n    fila = deque([(0, 0, 0)])\n    visitadas = {(0, 0)}\n\n    while fila:\n        linha, coluna, passos = fila.popleft()\n\n        if linha == linhas - 1 and coluna == colunas - 1:\n            return passos\n\n        for delta_linha, delta_coluna in ((1, 0), (-1, 0), (0, 1), (0, -1)):\n            proxima_linha = linha + delta_linha\n            proxima_coluna = coluna + delta_coluna\n            posicao = (proxima_linha, proxima_coluna)\n\n            if (\n                0 <= proxima_linha < linhas\n                and 0 <= proxima_coluna < colunas\n                and grade[proxima_linha][proxima_coluna] == 0\n                and posicao not in visitadas\n            ):\n                visitadas.add(posicao)\n                fila.append((proxima_linha, proxima_coluna, passos + 1))\n\n    return -1\n\n# Complejidad: tiempo O(linhas * colunas) y espacio O(linhas * colunas)."
   }
  },
  {
   "titulo": "Concluir cursos com pré-requisitos",
   "nivel": "difícil",
   "nome_funcao": "pode_concluir_cursos",
   "assinatura": "def pode_concluir_cursos(quantidade_cursos: int, pre_requisitos: list[list[int]]) -> bool:",
   "enunciado": "Dada a quantidade de cursos, numerados de 0 até quantidade_cursos - 1, e uma lista de pares [curso, pre_requisito], retorne True se for possível concluir todos os cursos. Um curso só pode ser concluído depois de seus pré-requisitos. Retorne False se houver uma dependência circular.",
   "testes": [
    [
     [
      2,
      [
       [
        1,
        0
       ]
      ]
     ],
     true
    ],
    [
     [
      2,
      [
       [
        1,
        0
       ],
       [
        0,
        1
       ]
      ]
     ],
     false
    ],
    [
     [
      4,
      [
       [
        1,
        0
       ],
       [
        2,
        1
       ],
       [
        3,
        2
       ]
      ]
     ],
     true
    ],
    [
     [
      3,
      []
     ],
     true
    ],
    [
     [
      1,
      [
       [
        0,
        0
       ]
      ]
     ],
     false
    ],
    [
     [
      5,
      [
       [
        1,
        0
       ],
       [
        2,
        0
       ],
       [
        3,
        1
       ],
       [
        3,
        2
       ],
       [
        4,
        3
       ]
      ]
     ],
     true
    ]
   ],
   "dicas": [
    "Modele cada pré-requisito como uma aresta: pre_requisito aponta para curso.",
    "Conte quantos pré-requisitos cada curso possui. Processe primeiro os cursos cuja contagem é zero; se todos forem processados, não há ciclo."
   ],
   "solucao": "def pode_concluir_cursos(quantidade_cursos: int, pre_requisitos: list[list[int]]) -> bool:\n    from collections import deque\n\n    proximos = [[] for _ in range(quantidade_cursos)]\n    graus_entrada = [0] * quantidade_cursos\n\n    # pre_requisito -> curso\n    for curso, pre_requisito in pre_requisitos:\n        proximos[pre_requisito].append(curso)\n        graus_entrada[curso] += 1\n\n    # Cursos sem pré-requisitos podem ser concluídos imediatamente.\n    fila = deque()\n    for curso in range(quantidade_cursos):\n        if graus_entrada[curso] == 0:\n            fila.append(curso)\n\n    concluidos = 0\n    while fila:\n        curso = fila.popleft()\n        concluidos += 1\n\n        for proximo_curso in proximos[curso]:\n            graus_entrada[proximo_curso] -= 1\n            if graus_entrada[proximo_curso] == 0:\n                fila.append(proximo_curso)\n\n    # Um ciclo impede que seus cursos cheguem a grau de entrada zero.\n    return concluidos == quantidade_cursos\n\n# Complexidade: tempo O(cursos + pré-requisitos) e espaço O(cursos + pré-requisitos).",
   "ocultos": [
    [
     [
      0,
      []
     ],
     true
    ],
    [
     [
      1,
      []
     ],
     true
    ],
    [
     [
      2,
      [
       [
        1,
        0
       ],
       [
        1,
        0
       ]
      ]
     ],
     true
    ],
    [
     [
      4,
      [
       [
        1,
        2
       ],
       [
        2,
        1
       ]
      ]
     ],
     false
    ]
   ],
   "es": {
    "titulo": "Completar cursos con prerrequisitos",
    "enunciado": "Dada la cantidad de cursos, numerados de 0 hasta quantidade_cursos - 1, y una lista de pares [curso, pre_requisito], devuelve True si es posible completar todos los cursos. Un curso solo puede completarse después de sus prerrequisitos. Devuelve False si hay una dependencia circular.",
    "dicas": [
     "Modela cada prerrequisito como una arista: pre_requisito apunta a curso.",
     "Cuenta cuántos prerrequisitos tiene cada curso. Procesa primero los cursos cuya cantidad es cero; si se procesan todos, no hay ciclo."
    ],
    "solucao": "def pode_concluir_cursos(quantidade_cursos: int, pre_requisitos: list[list[int]]) -> bool:\n    from collections import deque\n\n    proximos = [[] for _ in range(quantidade_cursos)]\n    graus_entrada = [0] * quantidade_cursos\n\n    # pre_requisito -> curso\n    for curso, pre_requisito in pre_requisitos:\n        proximos[pre_requisito].append(curso)\n        graus_entrada[curso] += 1\n\n    # Los cursos sin prerrequisitos pueden completarse inmediatamente.\n    fila = deque()\n    for curso in range(quantidade_cursos):\n        if graus_entrada[curso] == 0:\n            fila.append(curso)\n\n    concluidos = 0\n    while fila:\n        curso = fila.popleft()\n        concluidos += 1\n\n        for proximo_curso in proximos[curso]:\n            graus_entrada[proximo_curso] -= 1\n            if graus_entrada[proximo_curso] == 0:\n                fila.append(proximo_curso)\n\n    # Un ciclo impide que sus cursos alcancen grado de entrada cero.\n    return concluidos == quantidade_cursos\n\n# Complejidad: tiempo O(cursos + pre_requisitos) y espacio O(cursos + pre_requisitos)."
   }
  },
  {
   "titulo": "Sequência válida de operações de pilha",
   "nivel": "médio",
   "nome_funcao": "sequencia_pilha_valida",
   "assinatura": "def sequencia_pilha_valida(empilhados: list[int], desempilhados: list[int]) -> bool:",
   "enunciado": "Dadas as sequências empilhados e desempilhados, determine se desempilhados pode ser a sequência de remoções de uma pilha inicialmente vazia, após inserir os valores de empilhados na ordem dada. Cada valor de empilhados é inserido uma única vez e só é possível remover o elemento que está no topo da pilha.",
   "testes": [
    [
     [
      [
       1,
       2,
       3
      ],
      [
       1,
       3,
       2
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       3
      ],
      [
       3,
       1,
       2
      ]
     ],
     false
    ],
    [
     [
      [],
      []
     ],
     true
    ],
    [
     [
      [
       1
      ],
      [
       1
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       3,
       4,
       5
      ],
      [
       4,
       5,
       3,
       2,
       1
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       3
      ],
      [
       2,
       3,
       1
      ]
     ],
     true
    ]
   ],
   "dicas": [
    "Simule uma pilha comum: adicione cada valor de empilhados.",
    "Após cada inserção, enquanto o topo da pilha for igual ao próximo valor esperado em desempilhados, remova-o."
   ],
   "solucao": "def sequencia_pilha_valida(empilhados: list[int], desempilhados: list[int]) -> bool:\n    pilha = []\n    indice_pop = 0\n\n    for valor in empilhados:\n        pilha.append(valor)\n\n        # Remove tudo que já pode corresponder à sequência desejada.\n        while (\n            pilha\n            and indice_pop < len(desempilhados)\n            and pilha[-1] == desempilhados[indice_pop]\n        ):\n            pilha.pop()\n            indice_pop += 1\n\n    return indice_pop == len(desempilhados) and not pilha\n\n# Complexidade: tempo O(n) e espaço O(n).",
   "ocultos": [
    [
     [
      [
       1,
       2,
       3,
       4
      ],
      [
       2,
       1,
       4,
       3
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       3,
       4
      ],
      [
       3,
       4,
       1,
       2
      ]
     ],
     false
    ],
    [
     [
      [
       10,
       20
      ],
      [
       20,
       10
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       3,
       4,
       5,
       6
      ],
      [
       6,
       5,
       4,
       3,
       2,
       1
      ]
     ],
     true
    ]
   ],
   "es": {
    "titulo": "Secuencia válida de operaciones de pila",
    "enunciado": "Dadas las secuencias empilhados y desempilhados, determina si desempilhados puede ser la secuencia de extracciones de una pila inicialmente vacía, después de insertar los valores de empilhados en el orden dado. Cada valor de empilhados se inserta una única vez y solo es posible extraer el elemento que está en la cima de la pila.",
    "dicas": [
     "Simula una pila común: agrega cada valor de empilhados.",
     "Después de cada inserción, mientras la cima de la pila sea igual al siguiente valor esperado en desempilhados, extráelo."
    ],
    "solucao": "def sequencia_pilha_valida(empilhados: list[int], desempilhados: list[int]) -> bool:\n    pilha = []\n    indice_pop = 0\n\n    for valor in empilhados:\n        pilha.append(valor)\n\n        # Extrae todo lo que ya puede corresponder a la secuencia deseada.\n        while (\n            pilha\n            and indice_pop < len(desempilhados)\n            and pilha[-1] == desempilhados[indice_pop]\n        ):\n            pilha.pop()\n            indice_pop += 1\n\n    return indice_pop == len(desempilhados) and not pilha\n\n# Complejidad: tiempo O(n) y espacio O(n)."
   }
  },
  {
   "titulo": "Altura máxima da árvore binária",
   "nivel": "fácil",
   "nome_funcao": "altura_maxima",
   "assinatura": "def altura_maxima(valores: list) -> int:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [3,9,20,null,null,15,7] representa uma raiz 3, com filhos 9 e 20; o nó 20 possui filhos 15 e 7. Retorne a altura máxima da árvore, isto é, a quantidade de nós no caminho mais longo entre a raiz e uma folha. Uma árvore vazia tem altura 0.",
   "testes": [
    [
     [
      []
     ],
     0
    ],
    [
     [
      [
       1
      ]
     ],
     1
    ],
    [
     [
      [
       1,
       2,
       3
      ]
     ],
     2
    ],
    [
     [
      [
       3,
       9,
       20,
       null,
       null,
       15,
       7
      ]
     ],
     3
    ]
   ],
   "dicas": [
    "Pense no que acontece com a altura quando você conhece as alturas dos dois filhos.",
    "Monte a árvore usando uma fila e calcule a altura recursivamente como 1 mais o maior valor entre os filhos."
   ],
   "solucao": "def altura_maxima(valores: list) -> int:\n    # Converte a lista em árvore usando uma fila.\n    if not valores or valores[0] is None:\n        return 0\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def altura(no):\n        if no is None:\n            return 0\n        return 1 + max(altura(no[\"esq\"]), altura(no[\"dir\"]))\n\n    return altura(raiz)",
   "ocultos": [
    [
     [
      [
       1,
       2,
       null,
       3,
       null,
       4
      ]
     ],
     4
    ],
    [
     [
      [
       1,
       2,
       2,
       3,
       3,
       null,
       null,
       4,
       4
      ]
     ],
     4
    ]
   ],
   "es": {
    "titulo": "Altura máxima del árbol binario",
    "enunciado": "Recibe un árbol binario como una lista en orden por niveles, con el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [3,9,20,null,null,15,7] representa una raíz 3, con hijos 9 y 20; el nodo 20 tiene hijos 15 y 7. Devuelve la altura máxima del árbol, es decir, la cantidad de nodos en el camino más largo entre la raíz y una hoja. Un árbol vacío tiene altura 0.",
    "dicas": [
     "Piensa en qué sucede con la altura cuando conoces las alturas de los dos hijos.",
     "Construye el árbol usando una cola y calcula la altura recursivamente como 1 más el mayor valor entre los hijos."
    ],
    "solucao": "def altura_maxima(valores: list) -> int:\n    # Convierte la lista en un árbol usando una cola.\n    if not valores or valores[0] is None:\n        return 0\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def altura(no):\n        if no is None:\n            return 0\n        return 1 + max(altura(no[\"esq\"]), altura(no[\"dir\"]))\n\n    return altura(raiz)"
   }
  },
  {
   "titulo": "Árvore binária simétrica",
   "nivel": "médio",
   "nome_funcao": "eh_simetrica",
   "assinatura": "def eh_simetrica(valores: list) -> bool:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [1,2,2,3,4,4,3] representa uma árvore cuja metade esquerda espelha exatamente a metade direita. Retorne true se a árvore for simétrica em relação ao centro da raiz; caso contrário, retorne false. Uma árvore vazia é considerada simétrica.",
   "testes": [
    [
     [
      []
     ],
     true
    ],
    [
     [
      [
       1
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       2,
       3,
       4,
       4,
       3
      ]
     ],
     true
    ],
    [
     [
      [
       1,
       2,
       2,
       null,
       3,
       null,
       3
      ]
     ],
     false
    ],
    [
     [
      [
       1,
       2,
       2,
       3,
       null,
       null,
       3
      ]
     ],
     true
    ]
   ],
   "dicas": [
    "Compare nós que ocupam posições espelhadas, e não apenas nós do mesmo nível.",
    "Dois nós são espelhados quando seus valores são iguais e o filho esquerdo de um corresponde ao filho direito do outro."
   ],
   "solucao": "def eh_simetrica(valores: list) -> bool:\n    # Converte a representação em ordem de nível para uma árvore.\n    if not valores or valores[0] is None:\n        return True\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def espelhados(esquerdo, direito):\n        if esquerdo is None and direito is None:\n            return True\n        if esquerdo is None or direito is None:\n            return False\n        return (esquerdo[\"valor\"] == direito[\"valor\"] and\n                espelhados(esquerdo[\"esq\"], direito[\"dir\"]) and\n                espelhados(esquerdo[\"dir\"], direito[\"esq\"]))\n\n    return espelhados(raiz[\"esq\"], raiz[\"dir\"])",
   "ocultos": [
    [
     [
      [
       1,
       2,
       2,
       3,
       4,
       4,
       5
      ]
     ],
     false
    ],
    [
     [
      [
       1,
       2,
       2,
       2,
       null,
       2
      ]
     ],
     false
    ]
   ],
   "es": {
    "titulo": "Árbol binario simétrico",
    "enunciado": "Recibe un árbol binario como una lista en orden de nivel, en el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [1,2,2,3,4,4,3] representa un árbol cuya mitad izquierda refleja exactamente la mitad derecha. Retorna true si el árbol es simétrico con respecto al centro de la raíz; de lo contrario, retorna false. Un árbol vacío se considera simétrico.",
    "dicas": [
     "Compara nodos que ocupan posiciones reflejadas, y no solo nodos del mismo nivel.",
     "Dos nodos están reflejados cuando sus valores son iguales y el hijo izquierdo de uno corresponde al hijo derecho del otro."
    ],
    "solucao": "def eh_simetrica(valores: list) -> bool:\n    # Convierte la representación en orden de nivel en un árbol.\n    if not valores or valores[0] is None:\n        return True\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def espelhados(esquerdo, direito):\n        if esquerdo is None and direito is None:\n            return True\n        if esquerdo is None or direito is None:\n            return False\n        return (esquerdo[\"valor\"] == direito[\"valor\"] and\n                espelhados(esquerdo[\"esq\"], direito[\"dir\"]) and\n                espelhados(esquerdo[\"dir\"], direito[\"esq\"]))\n\n    return espelhados(raiz[\"esq\"], raiz[\"dir\"])"
   }
  },
  {
   "titulo": "Validar árvore de busca binária",
   "nivel": "difícil",
   "nome_funcao": "eh_bst_valida",
   "assinatura": "def eh_bst_valida(valores: list) -> bool:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [5,1,7,null,null,6,8] representa uma raiz 5, com 1 à esquerda e 7 à direita; o nó 7 possui filhos 6 e 8. Retorne true somente se a árvore for uma árvore de busca binária válida: todo valor da subárvore esquerda deve ser estritamente menor que o nó, e todo valor da subárvore direita deve ser estritamente maior. Valores repetidos tornam a árvore inválida. Uma árvore vazia é válida.",
   "testes": [
    [
     [
      []
     ],
     true
    ],
    [
     [
      [
       2,
       1,
       3
      ]
     ],
     true
    ],
    [
     [
      [
       5,
       1,
       4,
       null,
       null,
       3,
       6
      ]
     ],
     false
    ],
    [
     [
      [
       5,
       4,
       6,
       null,
       null,
       3,
       7
      ]
     ],
     false
    ],
    [
     [
      [
       1,
       1
      ]
     ],
     false
    ]
   ],
   "dicas": [
    "A comparação com o pai imediato não é suficiente para validar todos os descendentes.",
    "Ao descer pela árvore, mantenha os limites mínimo e máximo que cada nó pode assumir."
   ],
   "solucao": "def eh_bst_valida(valores: list) -> bool:\n    # Converte a lista em uma árvore binária.\n    if not valores or valores[0] is None:\n        return True\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def validar(no, minimo, maximo):\n        if no is None:\n            return True\n\n        valor = no[\"valor\"]\n        # Os limites são exclusivos para impedir valores repetidos.\n        if (minimo is not None and valor <= minimo) or (maximo is not None and valor >= maximo):\n            return False\n\n        return (validar(no[\"esq\"], minimo, valor) and\n                validar(no[\"dir\"], valor, maximo))\n\n    return validar(raiz, None, None)",
   "ocultos": [
    [
     [
      [
       0,
       -1,
       1
      ]
     ],
     true
    ],
    [
     [
      [
       10,
       5,
       15,
       null,
       null,
       6,
       20
      ]
     ],
     false
    ]
   ],
   "es": {
    "titulo": "Validar árbol binario de búsqueda",
    "enunciado": "Recibe un árbol binario como una lista en orden por niveles, en el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [5,1,7,null,null,6,8] representa una raíz 5, con 1 a la izquierda y 7 a la derecha; el nodo 7 tiene hijos 6 y 8. Devuelve true solo si el árbol es un árbol binario de búsqueda válido: todo valor del subárbol izquierdo debe ser estrictamente menor que el nodo, y todo valor del subárbol derecho debe ser estrictamente mayor. Los valores repetidos hacen que el árbol sea inválido. Un árbol vacío es válido.",
    "dicas": [
     "La comparación con el padre inmediato no es suficiente para validar todos los descendientes.",
     "Al descender por el árbol, mantén los límites mínimo y máximo que puede asumir cada nodo."
    ],
    "solucao": "def eh_bst_valida(valores: list) -> bool:\n    # Convierte la lista en un árbol binario.\n    if not valores or valores[0] is None:\n        return True\n\n    raiz = {\"valor\": valores[0], \"esq\": None, \"dir\": None}\n    fila = [raiz]\n    indice = 1\n\n    while fila and indice < len(valores):\n        no = fila.pop(0)\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"esq\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"esq\"])\n        indice += 1\n\n        if indice < len(valores) and valores[indice] is not None:\n            no[\"dir\"] = {\"valor\": valores[indice], \"esq\": None, \"dir\": None}\n            fila.append(no[\"dir\"])\n        indice += 1\n\n    def validar(no, minimo, maximo):\n        if no is None:\n            return True\n\n        valor = no[\"valor\"]\n        # Los límites son exclusivos para impedir valores repetidos.\n        if (minimo is not None and valor <= minimo) or (maximo is not None and valor >= maximo):\n            return False\n\n        return (validar(no[\"esq\"], minimo, valor) and\n                validar(no[\"dir\"], valor, maximo))\n\n    return validar(raiz, None, None)"
   }
  },
  {
   "titulo": "Subconjuntos únicos ordenados",
   "nivel": "fácil",
   "nome_funcao": "gerar_subconjuntos",
   "assinatura": "def gerar_subconjuntos(nums: list[int]) -> list[list[int]]:",
   "enunciado": "Receba uma lista de inteiros e retorne todos os seus subconjuntos únicos. Cada subconjunto deve estar em ordem crescente. A lista final deve estar em ordem lexicográfica, com a lista vazia primeiro. Valores repetidos na entrada não devem gerar subconjuntos repetidos.",
   "testes": [
    [
     [
      []
     ],
     [
      []
     ]
    ],
    [
     [
      [
       1
      ]
     ],
     [
      [],
      [
       1
      ]
     ]
    ],
    [
     [
      [
       1,
       2
      ]
     ],
     [
      [],
      [
       1
      ],
      [
       1,
       2
      ],
      [
       2
      ]
     ]
    ],
    [
     [
      [
       2,
       1
      ]
     ],
     [
      [],
      [
       1
      ],
      [
       1,
       2
      ],
      [
       2
      ]
     ]
    ],
    [
     [
      [
       1,
       1
      ]
     ],
     [
      [],
      [
       1
      ],
      [
       1,
       1
      ]
     ]
    ]
   ],
   "dicas": [
    "Ordene os números antes de explorar as escolhas.",
    "Use recursão e pule valores iguais no mesmo nível da busca."
   ],
   "solucao": "def gerar_subconjuntos(nums: list[int]) -> list[list[int]]:\n    # Ordenar deixa cada subconjunto crescente e facilita evitar duplicatas.\n    nums = sorted(nums)\n    resultado = []\n\n    def buscar(inicio: int, atual: list[int]) -> None:\n        # Toda escolha parcial já é um subconjunto válido.\n        resultado.append(atual[:])\n\n        for i in range(inicio, len(nums)):\n            # No mesmo nível, valores iguais produziriam o mesmo subconjunto.\n            if i > inicio and nums[i] == nums[i - 1]:\n                continue\n\n            atual.append(nums[i])\n            buscar(i + 1, atual)\n            atual.pop()\n\n    buscar(0, [])\n    return resultado",
   "ocultos": [
    [
     [
      [
       -1,
       0,
       1
      ]
     ],
     [
      [],
      [
       -1
      ],
      [
       -1,
       0
      ],
      [
       -1,
       0,
       1
      ],
      [
       -1,
       1
      ],
      [
       0
      ],
      [
       0,
       1
      ],
      [
       1
      ]
     ]
    ],
    [
     [
      [
       0,
       0,
       0
      ]
     ],
     [
      [],
      [
       0
      ],
      [
       0,
       0
      ],
      [
       0,
       0,
       0
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "Subconjuntos únicos ordenados",
    "enunciado": "Recibe una lista de enteros y devuelve todos sus subconjuntos únicos. Cada subconjunto debe estar en orden creciente. La lista final debe estar en orden lexicográfico, con la lista vacía primero. Los valores repetidos en la entrada no deben generar subconjuntos repetidos.",
    "dicas": [
     "Ordena los números antes de explorar las elecciones.",
     "Usa recursión y omite valores iguales en el mismo nivel de la búsqueda."
    ],
    "solucao": "def gerar_subconjuntos(nums: list[int]) -> list[list[int]]:\n    # Ordenar hace que cada subconjunto sea creciente y facilita evitar duplicados.\n    nums = sorted(nums)\n    resultado = []\n\n    def buscar(inicio: int, atual: list[int]) -> None:\n        # Toda elección parcial ya es un subconjunto válido.\n        resultado.append(atual[:])\n\n        for i in range(inicio, len(nums)):\n            # En el mismo nivel, valores iguales producirían el mismo subconjunto.\n            if i > inicio and nums[i] == nums[i - 1]:\n                continue\n\n            atual.append(nums[i])\n            buscar(i + 1, atual)\n            atual.pop()\n\n    buscar(0, [])\n    return resultado"
   }
  },
  {
   "titulo": "Permutações únicas de caracteres",
   "nivel": "médio",
   "nome_funcao": "permutacoes_unicas",
   "assinatura": "def permutacoes_unicas(texto: str) -> list[str]:",
   "enunciado": "Receba uma string e retorne todas as suas permutações únicas. A lista final deve estar em ordem lexicográfica crescente. Se a string for vazia, retorne uma lista contendo apenas a string vazia.",
   "testes": [
    [
     [
      ""
     ],
     [
      ""
     ]
    ],
    [
     [
      "a"
     ],
     [
      "a"
     ]
    ],
    [
     [
      "ab"
     ],
     [
      "ab",
      "ba"
     ]
    ],
    [
     [
      "aba"
     ],
     [
      "aab",
      "aba",
      "baa"
     ]
    ],
    [
     [
      "bca"
     ],
     [
      "abc",
      "acb",
      "bac",
      "bca",
      "cab",
      "cba"
     ]
    ]
   ],
   "dicas": [
    "Monte a resposta escolhendo um caractere ainda não utilizado a cada passo.",
    "Após ordenar os caracteres, ignore uma repetição se a ocorrência anterior igual ainda não foi usada."
   ],
   "solucao": "def permutacoes_unicas(texto: str) -> list[str]:\n    # A ordenação garante que a exploração resulte em ordem lexicográfica.\n    caracteres = sorted(texto)\n    usados = [False] * len(caracteres)\n    resultado = []\n\n    def buscar(atual: list[str]) -> None:\n        if len(atual) == len(caracteres):\n            resultado.append(\"\".join(atual))\n            return\n\n        for i in range(len(caracteres)):\n            if usados[i]:\n                continue\n\n            # Evita gerar a mesma permutação com caracteres repetidos.\n            if i > 0 and caracteres[i] == caracteres[i - 1] and not usados[i - 1]:\n                continue\n\n            usados[i] = True\n            atual.append(caracteres[i])\n            buscar(atual)\n            atual.pop()\n            usados[i] = False\n\n    buscar([])\n    return resultado",
   "ocultos": [
    [
     [
      "112"
     ],
     [
      "112",
      "121",
      "211"
     ]
    ],
    [
     [
      "!!a"
     ],
     [
      "!!a",
      "!a!",
      "a!!"
     ]
    ]
   ],
   "es": {
    "titulo": "Permutaciones únicas de caracteres",
    "enunciado": "Recibe una cadena y devuelve todas sus permutaciones únicas. La lista final debe estar en orden lexicográfico ascendente. Si la cadena está vacía, devuelve una lista que contiene solo la cadena vacía.",
    "dicas": [
     "Construye la respuesta eligiendo un carácter que aún no se haya usado en cada paso.",
     "Después de ordenar los caracteres, ignora una repetición si la ocurrencia igual anterior todavía no se ha usado."
    ],
    "solucao": "def permutacoes_unicas(texto: str) -> list[str]:\n    # La ordenación garantiza que la exploración resulte en orden lexicográfico.\n    caracteres = sorted(texto)\n    usados = [False] * len(caracteres)\n    resultado = []\n\n    def buscar(atual: list[str]) -> None:\n        if len(atual) == len(caracteres):\n            resultado.append(\"\".join(atual))\n            return\n\n        for i in range(len(caracteres)):\n            if usados[i]:\n                continue\n\n            # Evita generar la misma permutación con caracteres repetidos.\n            if i > 0 and caracteres[i] == caracteres[i - 1] and not usados[i - 1]:\n                continue\n\n            usados[i] = True\n            atual.append(caracteres[i])\n            buscar(atual)\n            atual.pop()\n            usados[i] = False\n\n    buscar([])\n    return resultado"
   }
  },
  {
   "titulo": "Combinações que atingem o alvo",
   "nivel": "difícil",
   "nome_funcao": "combinacoes_alvo",
   "assinatura": "def combinacoes_alvo(candidatos: list[int], alvo: int) -> list[list[int]]:",
   "enunciado": "Receba uma lista de inteiros positivos e um alvo não negativo. Retorne todas as combinações únicas cuja soma seja exatamente o alvo. Cada candidato pode ser usado quantas vezes forem necessárias. Cada combinação deve estar em ordem crescente, e a lista final deve estar em ordem lexicográfica crescente. Para alvo igual a zero, a única combinação é a lista vazia.",
   "testes": [
    [
     [
      [],
      0
     ],
     [
      []
     ]
    ],
    [
     [
      [],
      7
     ],
     []
    ],
    [
     [
      [
       2
      ],
      4
     ],
     [
      [
       2,
       2
      ]
     ]
    ],
    [
     [
      [
       2,
       3,
       6,
       7
      ],
      7
     ],
     [
      [
       2,
       2,
       3
      ],
      [
       7
      ]
     ]
    ],
    [
     [
      [
       2,
       3,
       5
      ],
      8
     ],
     [
      [
       2,
       2,
       2,
       2
      ],
      [
       2,
       3,
       3
      ],
      [
       3,
       5
      ]
     ]
    ],
    [
     [
      [
       2,
       2,
       3
      ],
      7
     ],
     [
      [
       2,
       2,
       3
      ]
     ]
    ]
   ],
   "dicas": [
    "Ao escolher um candidato, permita escolhê-lo novamente na próxima chamada recursiva.",
    "Ordene e remova candidatos repetidos; interrompa um caminho quando o próximo valor ultrapassar o restante."
   ],
   "solucao": "def combinacoes_alvo(candidatos: list[int], alvo: int) -> list[list[int]]:\n    # Ordena e remove valores repetidos sem alterar a ordem crescente.\n    ordenados = sorted(candidatos)\n    nums = []\n    for valor in ordenados:\n        if not nums or nums[-1] != valor:\n            nums.append(valor)\n\n    resultado = []\n\n    def buscar(inicio: int, restante: int, atual: list[int]) -> None:\n        if restante == 0:\n            resultado.append(atual[:])\n            return\n\n        for i in range(inicio, len(nums)):\n            valor = nums[i]\n            if valor > restante:\n                break\n\n            atual.append(valor)\n            # Mantém i para permitir reutilizar o mesmo candidato.\n            buscar(i, restante - valor, atual)\n            atual.pop()\n\n    buscar(0, alvo, [])\n    return resultado",
   "ocultos": [
    [
     [
      [
       4,
       5
      ],
      3
     ],
     []
    ],
    [
     [
      [
       1,
       2
      ],
      0
     ],
     [
      []
     ]
    ]
   ],
   "es": {
    "titulo": "Combinaciones que alcanzan el objetivo",
    "enunciado": "Recibe una lista de enteros positivos y un objetivo no negativo. Devuelve todas las combinaciones únicas cuya suma sea exactamente el objetivo. Cada candidato puede usarse tantas veces como sea necesario. Cada combinación debe estar en orden ascendente y la lista final debe estar en orden lexicográfico ascendente. Para un objetivo igual a cero, la única combinación es la lista vacía.",
    "dicas": [
     "Al elegir un candidato, permite elegirlo nuevamente en la siguiente llamada recursiva.",
     "Ordena y elimina candidatos repetidos; detén un camino cuando el siguiente valor supere el restante."
    ],
    "solucao": "def combinacoes_alvo(candidatos: list[int], alvo: int) -> list[list[int]]:\n    # Ordena y elimina valores repetidos sin alterar el orden ascendente.\n    ordenados = sorted(candidatos)\n    nums = []\n    for valor in ordenados:\n        if not nums or nums[-1] != valor:\n            nums.append(valor)\n\n    resultado = []\n\n    def buscar(inicio: int, restante: int, atual: list[int]) -> None:\n        if restante == 0:\n            resultado.append(atual[:])\n            return\n\n        for i in range(inicio, len(nums)):\n            valor = nums[i]\n            if valor > restante:\n                break\n\n            atual.append(valor)\n            # Mantiene i para permitir reutilizar el mismo candidato.\n            buscar(i, restante - valor, atual)\n            atual.pop()\n\n    buscar(0, alvo, [])\n    return resultado"
   }
  },
  {
   "titulo": "Raiz quadrada inteira",
   "nivel": "fácil",
   "nome_funcao": "raiz_quadrada_inteira",
   "assinatura": "def raiz_quadrada_inteira(n: int) -> int:",
   "enunciado": "Dado um inteiro não negativo n, retorne a maior raiz quadrada inteira cujo quadrado seja menor ou igual a n. Não use math.sqrt. Por exemplo, para n = 8, retorne 2, pois 2² = 4 e 3² = 9 é maior que 8.",
   "testes": [
    [
     [
      0
     ],
     0
    ],
    [
     [
      1
     ],
     1
    ],
    [
     [
      2
     ],
     1
    ],
    [
     [
      4
     ],
     2
    ],
    [
     [
      8
     ],
     2
    ]
   ],
   "dicas": [
    "A resposta está entre 0 e n; evite testar todos os valores.",
    "Use busca binária e compare o quadrado do valor central com n."
   ],
   "solucao": "def raiz_quadrada_inteira(n: int) -> int:\n    # Mantém a melhor raiz inteira encontrada até o momento.\n    esquerda = 0\n    direita = n\n    resposta = 0\n\n    while esquerda <= direita:\n        meio = (esquerda + direita) // 2\n        quadrado = meio * meio\n\n        if quadrado <= n:\n            resposta = meio\n            esquerda = meio + 1\n        else:\n            direita = meio - 1\n\n    return resposta",
   "ocultos": [
    [
     [
      16
     ],
     4
    ],
    [
     [
      2147395599
     ],
     46339
    ]
   ],
   "es": {
    "titulo": "Raíz cuadrada entera",
    "enunciado": "Dado un entero no negativo n, devuelve la mayor raíz cuadrada entera cuyo cuadrado sea menor o igual que n. No uses math.sqrt. Por ejemplo, para n = 8, devuelve 2, pues 2² = 4 y 3² = 9 es mayor que 8.",
    "dicas": [
     "La respuesta está entre 0 y n; evita probar todos los valores.",
     "Usa búsqueda binaria y compara el cuadrado del valor central con n."
    ],
    "solucao": "def raiz_quadrada_inteira(n: int) -> int:\n    # Mantiene la mejor raíz entera encontrada hasta el momento.\n    esquerda = 0\n    direita = n\n    resposta = 0\n\n    while esquerda <= direita:\n        meio = (esquerda + direita) // 2\n        quadrado = meio * meio\n\n        if quadrado <= n:\n            resposta = meio\n            esquerda = meio + 1\n        else:\n            direita = meio - 1\n\n    return resposta"
   }
  },
  {
   "titulo": "Primeira e última posição",
   "nivel": "médio",
   "nome_funcao": "primeira_ultima_posicao",
   "assinatura": "def primeira_ultima_posicao(numeros: list, alvo: int) -> list:",
   "enunciado": "Receba uma lista de inteiros ordenada em ordem crescente e um valor alvo. Retorne uma lista com os índices da primeira e da última ocorrência do alvo. Caso o alvo não exista, retorne [-1, -1]. A solução deve usar busca binária.",
   "testes": [
    [
     [
      [],
      1
     ],
     [
      -1,
      -1
     ]
    ],
    [
     [
      [
       5
      ],
      5
     ],
     [
      0,
      0
     ]
    ],
    [
     [
      [
       5
      ],
      3
     ],
     [
      -1,
      -1
     ]
    ],
    [
     [
      [
       1,
       2,
       2,
       2,
       3
      ],
      2
     ],
     [
      1,
      3
     ]
    ],
    [
     [
      [
       -3,
       -3,
       -1,
       0,
       0,
       0,
       4
      ],
      0
     ],
     [
      3,
      5
     ]
    ]
   ],
   "dicas": [
    "Encontrar uma ocorrência não garante que ela seja a primeira ou a última.",
    "Faça duas buscas binárias: uma que continue à esquerda após encontrar o alvo e outra que continue à direita."
   ],
   "solucao": "def primeira_ultima_posicao(numeros: list, alvo: int) -> list:\n    def buscar_primeira() -> int:\n        esquerda = 0\n        direita = len(numeros) - 1\n        resposta = -1\n\n        while esquerda <= direita:\n            meio = (esquerda + direita) // 2\n            if numeros[meio] >= alvo:\n                if numeros[meio] == alvo:\n                    resposta = meio\n                direita = meio - 1\n            else:\n                esquerda = meio + 1\n\n        return resposta\n\n    def buscar_ultima() -> int:\n        esquerda = 0\n        direita = len(numeros) - 1\n        resposta = -1\n\n        while esquerda <= direita:\n            meio = (esquerda + direita) // 2\n            if numeros[meio] <= alvo:\n                if numeros[meio] == alvo:\n                    resposta = meio\n                esquerda = meio + 1\n            else:\n                direita = meio - 1\n\n        return resposta\n\n    return [buscar_primeira(), buscar_ultima()]",
   "ocultos": [
    [
     [
      [
       1,
       1,
       1,
       1
      ],
      1
     ],
     [
      0,
      3
     ]
    ],
    [
     [
      [
       1,
       2,
       3,
       4,
       5
      ],
      4
     ],
     [
      3,
      3
     ]
    ]
   ],
   "es": {
    "titulo": "Primera y última posición",
    "enunciado": "Recibe una lista de enteros ordenada en orden ascendente y un valor objetivo. Retorna una lista con los índices de la primera y la última aparición del objetivo. Si el objetivo no existe, retorna [-1, -1]. La solución debe usar búsqueda binaria.",
    "dicas": [
     "Encontrar una aparición no garantiza que sea la primera o la última.",
     "Haz dos búsquedas binarias: una que continúe hacia la izquierda después de encontrar el objetivo y otra que continúe hacia la derecha."
    ],
    "solucao": "def primeira_ultima_posicao(numeros: list, alvo: int) -> list:\n    def buscar_primeira() -> int:\n        esquerda = 0\n        direita = len(numeros) - 1\n        resposta = -1\n\n        while esquerda <= direita:\n            meio = (esquerda + direita) // 2\n            if numeros[meio] >= alvo:\n                if numeros[meio] == alvo:\n                    resposta = meio\n                direita = meio - 1\n            else:\n                esquerda = meio + 1\n\n        return resposta\n\n    def buscar_ultima() -> int:\n        esquerda = 0\n        direita = len(numeros) - 1\n        resposta = -1\n\n        while esquerda <= direita:\n            meio = (esquerda + direita) // 2\n            if numeros[meio] <= alvo:\n                if numeros[meio] == alvo:\n                    resposta = meio\n                esquerda = meio + 1\n            else:\n                direita = meio - 1\n\n        return resposta\n\n    return [buscar_primeira(), buscar_ultima()]"
   }
  },
  {
   "titulo": "Menor capacidade de entrega",
   "nivel": "difícil",
   "nome_funcao": "menor_capacidade_entrega",
   "assinatura": "def menor_capacidade_entrega(pesos: list, dias: int) -> int:",
   "enunciado": "Uma transportadora precisa enviar pacotes na ordem dada em pesos. Em cada dia, ela pode enviar uma sequência contínua de pacotes, sem ultrapassar a capacidade diária do navio. Retorne a menor capacidade inteira necessária para entregar todos os pacotes em no máximo dias dias. Se pesos estiver vazia, retorne 0.",
   "testes": [
    [
     [
      [
       1,
       2,
       3,
       4,
       5
      ],
      2
     ],
     9
    ],
    [
     [
      [
       3,
       2,
       2,
       4,
       1,
       4
      ],
      3
     ],
     6
    ],
    [
     [
      [
       1,
       2,
       3,
       1,
       1
      ],
      4
     ],
     3
    ],
    [
     [
      [
       10
      ],
      1
     ],
     10
    ],
    [
     [
      [
       5,
       5,
       5
      ],
      3
     ],
     5
    ]
   ],
   "dicas": [
    "A capacidade mínima possível é o maior peso, e a máxima é a soma de todos os pesos.",
    "Para uma capacidade candidata, simule quantos dias são necessários; então aplique busca binária sobre a capacidade."
   ],
   "solucao": "def menor_capacidade_entrega(pesos: list, dias: int) -> int:\n    if not pesos:\n        return 0\n\n    # A capacidade não pode ser menor que o pacote mais pesado.\n    esquerda = max(pesos)\n    direita = sum(pesos)\n\n    while esquerda < direita:\n        capacidade = (esquerda + direita) // 2\n        dias_necessarios = 1\n        carga_atual = 0\n\n        # Calcula quantos dias seriam necessários com esta capacidade.\n        for peso in pesos:\n            if carga_atual + peso > capacidade:\n                dias_necessarios += 1\n                carga_atual = 0\n            carga_atual += peso\n\n        if dias_necessarios <= dias:\n            direita = capacidade\n        else:\n            esquerda = capacidade + 1\n\n    return esquerda",
   "ocultos": [
    [
     [
      [
       7,
       2,
       5,
       10,
       8
      ],
      2
     ],
     18
    ],
    [
     [
      [],
      3
     ],
     0
    ]
   ],
   "es": {
    "titulo": "Menor capacidad de entrega",
    "enunciado": "Una empresa de transporte necesita enviar paquetes en el orden dado en pesos. Cada día, puede enviar una secuencia continua de paquetes, sin superar la capacidad diaria del barco. Devuelve la menor capacidad entera necesaria para entregar todos los paquetes en como máximo dias días. Si pesos está vacía, devuelve 0.",
    "dicas": [
     "La capacidad mínima posible es el mayor peso y la máxima es la suma de todos los pesos.",
     "Para una capacidad candidata, simula cuántos días son necesarios; luego aplica búsqueda binaria sobre la capacidad."
    ],
    "solucao": "def menor_capacidade_entrega(pesos: list, dias: int) -> int:\n    if not pesos:\n        return 0\n\n    # La capacidad no puede ser menor que el paquete más pesado.\n    esquerda = max(pesos)\n    direita = sum(pesos)\n\n    while esquerda < direita:\n        capacidade = (esquerda + direita) // 2\n        dias_necessarios = 1\n        carga_atual = 0\n\n        # Calcula cuántos días serían necesarios con esta capacidad.\n        for peso in pesos:\n            if carga_atual + peso > capacidade:\n                dias_necessarios += 1\n                carga_atual = 0\n            carga_atual += peso\n\n        if dias_necessarios <= dias:\n            direita = capacidade\n        else:\n            esquerda = capacidade + 1\n\n    return esquerda"
   }
  },
  {
   "titulo": "Par com soma alvo em lista ordenada",
   "nivel": "fácil",
   "nome_funcao": "indices_soma_alvo",
   "assinatura": "def indices_soma_alvo(numeros: list, alvo: int) -> list:",
   "enunciado": "Receba uma lista de inteiros ordenada em ordem não decrescente e um valor alvo. Retorne uma lista com os dois índices distintos cujos valores somam alvo. Se existir mais de um par possível, retorne o que tem o menor primeiro índice. Retorne [] se não houver par.",
   "testes": [
    [
     [
      [
       1,
       3,
       5,
       7,
       9
      ],
      10
     ],
     [
      0,
      4
     ]
    ],
    [
     [
      [
       2,
       4,
       6,
       8
      ],
      14
     ],
     [
      2,
      3
     ]
    ],
    [
     [
      [
       1,
       1,
       2,
       3,
       4
      ],
      2
     ],
     [
      0,
      1
     ]
    ],
    [
     [
      [
       -5,
       -2,
       0,
       3,
       8
      ],
      1
     ],
     [
      1,
      3
     ]
    ]
   ],
   "dicas": [
    "Compare os extremos da lista e observe como a soma muda ao mover cada ponta.",
    "Use dois ponteiros, um no início e outro no fim. Se a soma for menor que o alvo, avance o ponteiro esquerdo; se for maior, recue o direito."
   ],
   "solucao": "def indices_soma_alvo(numeros: list, alvo: int) -> list:\n    # Os ponteiros percorrem a lista ordenada a partir dos extremos.\n    esquerda = 0\n    direita = len(numeros) - 1\n\n    while esquerda < direita:\n        soma = numeros[esquerda] + numeros[direita]\n\n        if soma == alvo:\n            return [esquerda, direita]\n        if soma < alvo:\n            esquerda += 1\n        else:\n            direita -= 1\n\n    return []",
   "ocultos": [
    [
     [
      [],
      5
     ],
     []
    ],
    [
     [
      [
       4
      ],
      8
     ],
     []
    ]
   ],
   "es": {
    "titulo": "Par con suma objetivo en lista ordenada",
    "enunciado": "Recibe una lista de enteros ordenada en orden no decreciente y un valor objetivo. Devuelve una lista con los dos índices distintos cuyos valores suman el objetivo. Si existe más de un par posible, devuelve el que tiene el menor primer índice. Devuelve [] si no hay par.",
    "dicas": [
     "Compara los extremos de la lista y observa cómo cambia la suma al mover cada extremo.",
     "Usa dos punteros, uno al inicio y otro al final. Si la suma es menor que el objetivo, avanza el puntero izquierdo; si es mayor, retrocede el derecho."
    ],
    "solucao": "def indices_soma_alvo(numeros: list, alvo: int) -> list:\n    # Los punteros recorren la lista ordenada desde los extremos.\n    esquerda = 0\n    direita = len(numeros) - 1\n\n    while esquerda < direita:\n        soma = numeros[esquerda] + numeros[direita]\n\n        if soma == alvo:\n            return [esquerda, direita]\n        if soma < alvo:\n            esquerda += 1\n        else:\n            direita -= 1\n\n    return []"
   }
  },
  {
   "titulo": "Recipiente com mais água",
   "nivel": "médio",
   "nome_funcao": "maior_area",
   "assinatura": "def maior_area(alturas: list) -> int:",
   "enunciado": "Receba uma lista de inteiros não negativos, em que cada valor representa a altura de uma linha vertical em uma posição. Escolha duas linhas que, junto ao eixo horizontal, formem um recipiente. Retorne a maior quantidade inteira de água que pode ser armazenada. A área é a menor das duas alturas multiplicada pela distância entre seus índices. Retorne 0 se não houver pelo menos duas linhas.",
   "testes": [
    [
     [
      [
       1,
       8,
       6,
       2,
       5,
       4,
       8,
       3,
       7
      ]
     ],
     49
    ],
    [
     [
      [
       1,
       1
      ]
     ],
     1
    ],
    [
     [
      [
       4
      ]
     ],
     0
    ],
    [
     [
      []
     ],
     0
    ],
    [
     [
      [
       4,
       3,
       2,
       1,
       4
      ]
     ],
     16
    ],
    [
     [
      [
       1,
       2,
       1
      ]
     ],
     2
    ]
   ],
   "dicas": [
    "A área depende tanto da menor altura quanto da distância entre as linhas escolhidas.",
    "Comece pelas extremidades. Após calcular a área, mova apenas o ponteiro que aponta para a menor altura."
   ],
   "solucao": "def maior_area(alturas: list) -> int:\n    # Sem duas linhas, não é possível formar um recipiente.\n    esquerda = 0\n    direita = len(alturas) - 1\n    melhor = 0\n\n    while esquerda < direita:\n        altura = min(alturas[esquerda], alturas[direita])\n        area = altura * (direita - esquerda)\n        melhor = max(melhor, area)\n\n        # Mover a linha maior não pode aumentar a altura limitante.\n        if alturas[esquerda] <= alturas[direita]:\n            esquerda += 1\n        else:\n            direita -= 1\n\n    return melhor",
   "ocultos": [
    [
     [
      [
       0,
       5,
       0,
       5,
       0
      ]
     ],
     10
    ],
    [
     [
      [
       2,
       2,
       2,
       2
      ]
     ],
     6
    ]
   ],
   "es": {
    "titulo": "Recipiente con más agua",
    "enunciado": "Recibe una lista de enteros no negativos, donde cada valor representa la altura de una línea vertical en una posición. Elige dos líneas que, junto con el eje horizontal, formen un recipiente. Devuelve la mayor cantidad entera de agua que puede almacenarse. El área es la menor de las dos alturas multiplicada por la distancia entre sus índices. Devuelve 0 si no hay al menos dos líneas.",
    "dicas": [
     "El área depende tanto de la menor altura como de la distancia entre las líneas elegidas.",
     "Empieza por los extremos. Después de calcular el área, mueve solo el puntero que apunta a la menor altura."
    ],
    "solucao": "def maior_area(alturas: list) -> int:\n    # Sin dos líneas, no es posible formar un recipiente.\n    esquerda = 0\n    direita = len(alturas) - 1\n    melhor = 0\n\n    while esquerda < direita:\n        altura = min(alturas[esquerda], alturas[direita])\n        area = altura * (direita - esquerda)\n        melhor = max(melhor, area)\n\n        # Mover la línea mayor no puede aumentar la altura limitante.\n        if alturas[esquerda] <= alturas[direita]:\n            esquerda += 1\n        else:\n            direita -= 1\n\n    return melhor"
   }
  },
  {
   "titulo": "Três números com soma zero",
   "nivel": "difícil",
   "nome_funcao": "tres_soma_zero",
   "assinatura": "def tres_soma_zero(numeros: list) -> list:",
   "enunciado": "Receba uma lista de inteiros e retorne todas as triplas distintas [a, b, c] cuja soma seja 0. Cada tripla deve estar em ordem não decrescente. A lista final deve estar em ordem lexicográfica crescente, e triplas repetidas devem aparecer apenas uma vez. Retorne [] se não existir nenhuma tripla.",
   "testes": [
    [
     [
      [
       -1,
       0,
       1,
       2,
       -1,
       -4
      ]
     ],
     [
      [
       -1,
       -1,
       2
      ],
      [
       -1,
       0,
       1
      ]
     ]
    ],
    [
     [
      [
       0,
       1,
       1
      ]
     ],
     []
    ],
    [
     [
      [
       0,
       0,
       0,
       0
      ]
     ],
     [
      [
       0,
       0,
       0
      ]
     ]
    ],
    [
     [
      [
       -2,
       0,
       1,
       1,
       2
      ]
     ],
     [
      [
       -2,
       0,
       2
      ],
      [
       -2,
       1,
       1
      ]
     ]
    ],
    [
     [
      []
     ],
     []
    ],
    [
     [
      [
       1,
       -1
      ]
     ],
     []
    ]
   ],
   "dicas": [
    "Ordenar os números permite fixar um valor e procurar os outros dois de maneira eficiente.",
    "Para cada posição, use dois ponteiros à direita dela. Ignore valores iguais ao avançar ou recuar os ponteiros para evitar triplas repetidas."
   ],
   "solucao": "def tres_soma_zero(numeros: list) -> list:\n    # A ordenação facilita o uso de dois ponteiros e garante a ordem das triplas.\n    valores = sorted(numeros)\n    resultado = []\n\n    for indice in range(len(valores) - 2):\n        # Não repete a mesma primeira posição de uma tripla.\n        if indice > 0 and valores[indice] == valores[indice - 1]:\n            continue\n\n        esquerda = indice + 1\n        direita = len(valores) - 1\n\n        while esquerda < direita:\n            soma = valores[indice] + valores[esquerda] + valores[direita]\n\n            if soma < 0:\n                esquerda += 1\n            elif soma > 0:\n                direita -= 1\n            else:\n                resultado.append([valores[indice], valores[esquerda], valores[direita]])\n                esquerda += 1\n                direita -= 1\n\n                # Ignora duplicatas dos dois valores móveis.\n                while esquerda < direita and valores[esquerda] == valores[esquerda - 1]:\n                    esquerda += 1\n                while esquerda < direita and valores[direita] == valores[direita + 1]:\n                    direita -= 1\n\n    return resultado",
   "ocultos": [
    [
     [
      [
       -3,
       -2,
       -1,
       0,
       1,
       2,
       3
      ]
     ],
     [
      [
       -3,
       0,
       3
      ],
      [
       -3,
       1,
       2
      ],
      [
       -2,
       -1,
       3
      ],
      [
       -2,
       0,
       2
      ],
      [
       -1,
       0,
       1
      ]
     ]
    ],
    [
     [
      [
       -1,
       -1,
       -1,
       2,
       2,
       2
      ]
     ],
     [
      [
       -1,
       -1,
       2
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "Tres números con suma cero",
    "enunciado": "Recibe una lista de enteros y devuelve todas las ternas distintas [a, b, c] cuya suma sea 0. Cada terna debe estar en orden no decreciente. La lista final debe estar en orden lexicográfico ascendente, y las ternas repetidas deben aparecer solo una vez. Devuelve [] si no existe ninguna terna.",
    "dicas": [
     "Ordenar los números permite fijar un valor y buscar los otros dos de manera eficiente.",
     "Para cada posición, usa dos punteros a su derecha. Ignora valores iguales al avanzar o retroceder los punteros para evitar ternas repetidas."
    ],
    "solucao": "def tres_soma_zero(numeros: list) -> list:\n    # La ordenación facilita el uso de dos punteros y garantiza el orden de las ternas.\n    valores = sorted(numeros)\n    resultado = []\n\n    for indice in range(len(valores) - 2):\n        # No repite la misma primera posición de una terna.\n        if indice > 0 and valores[indice] == valores[indice - 1]:\n            continue\n\n        esquerda = indice + 1\n        direita = len(valores) - 1\n\n        while esquerda < direita:\n            soma = valores[indice] + valores[esquerda] + valores[direita]\n\n            if soma < 0:\n                esquerda += 1\n            elif soma > 0:\n                direita -= 1\n            else:\n                resultado.append([valores[indice], valores[esquerda], valores[direita]])\n                esquerda += 1\n                direita -= 1\n\n                # Ignora duplicados de los dos valores móviles.\n                while esquerda < direita and valores[esquerda] == valores[esquerda - 1]:\n                    esquerda += 1\n                while esquerda < direita and valores[direita] == valores[direita + 1]:\n                    direita -= 1\n\n    return resultado"
   }
  },
  {
   "titulo": "K-ésimo maior elemento",
   "nivel": "fácil",
   "nome_funcao": "k_esimo_maior",
   "assinatura": "def k_esimo_maior(numeros: list[int], k: int) -> int:",
   "enunciado": "Dada uma lista não vazia de inteiros e um inteiro k válido, retorne o k-ésimo maior elemento. Elementos repetidos contam separadamente: em [5, 5, 3], o segundo maior elemento é 5.",
   "testes": [
    [
     [
      [
       3,
       2,
       1,
       5,
       6,
       4
      ],
      2
     ],
     5
    ],
    [
     [
      [
       3,
       2,
       3,
       1,
       2,
       4,
       5,
       5,
       6
      ],
      4
     ],
     4
    ],
    [
     [
      [
       10
      ],
      1
     ],
     10
    ],
    [
     [
      [
       -1,
       -5,
       -3
      ],
      2
     ],
     -3
    ],
    [
     [
      [
       7,
       7,
       7
      ],
      3
     ],
     7
    ]
   ],
   "dicas": [
    "Mantenha apenas os k maiores valores vistos até agora.",
    "Uma min-heap de tamanho k deixa o menor entre os candidatos sempre no topo."
   ],
   "solucao": "def k_esimo_maior(numeros: list[int], k: int) -> int:\n    import heapq\n\n    # A heap guarda somente os k maiores elementos encontrados.\n    heap = []\n    for numero in numeros:\n        heapq.heappush(heap, numero)\n        if len(heap) > k:\n            heapq.heappop(heap)\n\n    # O menor dos k maiores é exatamente o k-ésimo maior.\n    return heap[0]",
   "ocultos": [
    [
     [
      [
       0,
       -1,
       2,
       -4,
       3
      ],
      5
     ],
     -4
    ],
    [
     [
      [
       9,
       1,
       8,
       2,
       7
      ],
      1
     ],
     9
    ]
   ],
   "es": {
    "titulo": "K-ésimo elemento mayor",
    "enunciado": "Dada una lista no vacía de enteros y un entero k válido, devuelve el k-ésimo elemento mayor. Los elementos repetidos cuentan por separado: en [5, 5, 3], el segundo elemento mayor es 5.",
    "dicas": [
     "Mantén solo los k valores mayores vistos hasta ahora.",
     "Un montículo mínimo (min-heap) de tamaño k deja siempre arriba el menor entre los candidatos."
    ],
    "solucao": "def k_esimo_maior(numeros: list[int], k: int) -> int:\n    import heapq\n\n    # El heap guarda solamente los k elementos mayores encontrados.\n    heap = []\n    for numero in numeros:\n        heapq.heappush(heap, numero)\n        if len(heap) > k:\n            heapq.heappop(heap)\n\n    # El menor de los k mayores es exactamente el k-ésimo mayor.\n    return heap[0]"
   }
  },
  {
   "titulo": "K pontos mais próximos da origem",
   "nivel": "médio",
   "nome_funcao": "pontos_mais_proximos",
   "assinatura": "def pontos_mais_proximos(pontos: list[list[int]], k: int) -> list[list[int]]:",
   "enunciado": "Receba uma lista não vazia de pontos [x, y] e um inteiro k válido. Retorne os k pontos mais próximos da origem [0, 0], ordenados pela distância ao quadrado crescente. Em caso de empate de distância, ordene primeiro por x crescente e depois por y crescente. A distância ao quadrado de [x, y] é x*x + y*y.",
   "testes": [
    [
     [
      [
       [
        1,
        3
       ],
       [
        -2,
        2
       ],
       [
        2,
        -2
       ]
      ],
      2
     ],
     [
      [
       -2,
       2
      ],
      [
       2,
       -2
      ]
     ]
    ],
    [
     [
      [
       [
        3,
        3
       ],
       [
        5,
        -1
       ],
       [
        -2,
        4
       ]
      ],
      2
     ],
     [
      [
       3,
       3
      ],
      [
       -2,
       4
      ]
     ]
    ],
    [
     [
      [
       [
        0,
        0
       ]
      ],
      1
     ],
     [
      [
       0,
       0
      ]
     ]
    ],
    [
     [
      [
       [
        1,
        1
       ],
       [
        -1,
        -1
       ],
       [
        1,
        -1
       ],
       [
        -1,
        1
       ]
      ],
      3
     ],
     [
      [
       -1,
       -1
      ],
      [
       -1,
       1
      ],
      [
       1,
       -1
      ]
     ]
    ],
    [
     [
      [
       [
        -5,
        0
       ],
       [
        0,
        -2
       ],
       [
        2,
        0
       ],
       [
        1,
        1
       ]
      ],
      2
     ],
     [
      [
       1,
       1
      ],
      [
       0,
       -2
      ]
     ]
    ]
   ],
   "dicas": [
    "Compare pontos usando a distância ao quadrado para evitar calcular raízes.",
    "Use uma heap para descartar o pior ponto entre os k candidatos mantidos."
   ],
   "solucao": "def pontos_mais_proximos(pontos: list[list[int]], k: int) -> list[list[int]]:\n    import heapq\n\n    # A heap simula uma max-heap usando valores negativos.\n    # Assim, a raiz representa o pior ponto atualmente escolhido.\n    heap = []\n    for x, y in pontos:\n        distancia = x * x + y * y\n        entrada = (-distancia, -x, -y, x, y)\n\n        if len(heap) < k:\n            heapq.heappush(heap, entrada)\n        elif entrada > heap[0]:\n            heapq.heapreplace(heap, entrada)\n\n    # Ordena a resposta conforme a regra exigida no enunciado.\n    resultado = [[x, y] for _, _, _, x, y in heap]\n    resultado.sort(key=lambda ponto: (ponto[0] * ponto[0] + ponto[1] * ponto[1], ponto[0], ponto[1]))\n    return resultado",
   "ocultos": [
    [
     [
      [
       [
        2,
        2
       ],
       [
        2,
        2
       ],
       [
        0,
        3
       ]
      ],
      3
     ],
     [
      [
       2,
       2
      ],
      [
       2,
       2
      ],
      [
       0,
       3
      ]
     ]
    ],
    [
     [
      [
       [
        -3,
        -4
       ],
       [
        3,
        4
       ],
       [
        0,
        -5
       ],
       [
        4,
        0
       ]
      ],
      1
     ],
     [
      [
       4,
       0
      ]
     ]
    ]
   ],
   "es": {
    "titulo": "K puntos más cercanos al origen",
    "enunciado": "Recibe una lista no vacía de puntos [x, y] y un entero k válido. Retorna los k puntos más cercanos al origen [0, 0], ordenados por distancia al cuadrado ascendente. En caso de empate de distancia, ordena primero por x ascendente y luego por y ascendente. La distancia al cuadrado de [x, y] es x*x + y*y.",
    "dicas": [
     "Compara puntos usando la distancia al cuadrado para evitar calcular raíces.",
     "Usa un montículo (heap) para descartar el peor punto entre los k candidatos mantenidos."
    ],
    "solucao": "def pontos_mais_proximos(pontos: list[list[int]], k: int) -> list[list[int]]:\n    import heapq\n\n    # El heap simula un max-heap usando valores negativos.\n    # Así, la raíz representa el peor punto seleccionado actualmente.\n    heap = []\n    for x, y in pontos:\n        distancia = x * x + y * y\n        entrada = (-distancia, -x, -y, x, y)\n\n        if len(heap) < k:\n            heapq.heappush(heap, entrada)\n        elif entrada > heap[0]:\n            heapq.heapreplace(heap, entrada)\n\n    # Ordena la respuesta según la regla exigida en el enunciado.\n    resultado = [[x, y] for _, _, _, x, y in heap]\n    resultado.sort(key=lambda ponto: (ponto[0] * ponto[0] + ponto[1] * ponto[1], ponto[0], ponto[1]))\n    return resultado"
   }
  },
  {
   "titulo": "Mesclar k listas ordenadas",
   "nivel": "difícil",
   "nome_funcao": "mesclar_k_listas",
   "assinatura": "def mesclar_k_listas(listas: list[list[int]]) -> list[int]:",
   "enunciado": "Receba uma lista de listas de inteiros, em que cada lista interna já está ordenada em ordem não decrescente. Mescle todas elas em uma única lista também ordenada em ordem não decrescente. Listas internas vazias são permitidas.",
   "testes": [
    [
     [
      [
       [
        1,
        4,
        5
       ],
       [
        1,
        3,
        4
       ],
       [
        2,
        6
       ]
      ]
     ],
     [
      1,
      1,
      2,
      3,
      4,
      4,
      5,
      6
     ]
    ],
    [
     [
      [
       [],
       [
        1
       ],
       []
      ]
     ],
     [
      1
     ]
    ],
    [
     [
      [
       [],
       []
      ]
     ],
     []
    ],
    [
     [
      [
       [
        -5,
        -2,
        0
       ],
       [
        -4,
        -1
       ],
       [
        3
       ]
      ]
     ],
     [
      -5,
      -4,
      -2,
      -1,
      0,
      3
     ]
    ],
    [
     [
      [
       [
        1,
        1,
        1
       ],
       [
        1,
        1
       ],
       [
        1
       ]
      ]
     ],
     [
      1,
      1,
      1,
      1,
      1,
      1
     ]
    ]
   ],
   "dicas": [
    "Em vez de juntar tudo e ordenar no fim, observe que cada lista já está ordenada.",
    "Coloque o primeiro elemento de cada lista em uma heap e insira o próximo elemento da mesma lista após removê-lo."
   ],
   "solucao": "def mesclar_k_listas(listas: list[list[int]]) -> list[int]:\n    import heapq\n\n    heap = []\n    resultado = []\n\n    # Adiciona o primeiro valor de cada lista não vazia.\n    for indice_lista, lista in enumerate(listas):\n        if lista:\n            heapq.heappush(heap, (lista[0], indice_lista, 0))\n\n    # Remove sempre o menor valor disponível e avança naquela lista.\n    while heap:\n        valor, indice_lista, indice_elemento = heapq.heappop(heap)\n        resultado.append(valor)\n\n        proximo_indice = indice_elemento + 1\n        if proximo_indice < len(listas[indice_lista]):\n            proximo_valor = listas[indice_lista][proximo_indice]\n            heapq.heappush(heap, (proximo_valor, indice_lista, proximo_indice))\n\n    return resultado",
   "ocultos": [
    [
     [
      [
       [
        2,
        8
       ],
       [
        3,
        7
       ],
       [
        4,
        5,
        6
       ]
      ]
     ],
     [
      2,
      3,
      4,
      5,
      6,
      7,
      8
     ]
    ],
    [
     [
      [
       [
        0
       ],
       [
        0,
        0
       ],
       [
        -1,
        2
       ]
      ]
     ],
     [
      -1,
      0,
      0,
      0,
      2
     ]
    ]
   ],
   "es": {
    "titulo": "Combinar k listas ordenadas",
    "enunciado": "Recibe una lista de listas de enteros, donde cada lista interna ya está ordenada en orden no decreciente. Combínalas todas en una única lista también ordenada en orden no decreciente. Se permiten listas internas vacías.",
    "dicas": [
     "En lugar de juntar todo y ordenar al final, observa que cada lista ya está ordenada.",
     "Coloca el primer elemento de cada lista en un montículo (heap) e inserta el siguiente elemento de la misma lista después de extraerlo."
    ],
    "solucao": "def mesclar_k_listas(listas: list[list[int]]) -> list[int]:\n    import heapq\n\n    heap = []\n    resultado = []\n\n    # Agrega el primer valor de cada lista no vacía.\n    for indice_lista, lista in enumerate(listas):\n        if lista:\n            heapq.heappush(heap, (lista[0], indice_lista, 0))\n\n    # Extrae siempre el menor valor disponible y avanza en esa lista.\n    while heap:\n        valor, indice_lista, indice_elemento = heapq.heappop(heap)\n        resultado.append(valor)\n\n        proximo_indice = indice_elemento + 1\n        if proximo_indice < len(listas[indice_lista]):\n            proximo_valor = listas[indice_lista][proximo_indice]\n            heapq.heappush(heap, (proximo_valor, indice_lista, proximo_indice))\n\n    return resultado"
   }
  },
  {
   "titulo": "Próximo maior elemento à direita",
   "nivel": "fácil",
   "nome_funcao": "proximo_maior_direita",
   "assinatura": "def proximo_maior_direita(numeros: list[int]) -> list[int]:",
   "enunciado": "Receba uma lista de números inteiros e retorne uma nova lista em que cada posição contém o primeiro número maior que aparece à direita do elemento correspondente. Se não existir um número maior à direita, use -1. A solução deve percorrer a lista em tempo O(n).",
   "testes": [
    [
     [
      [
       2,
       1,
       2,
       4,
       3
      ]
     ],
     [
      4,
      2,
      4,
      -1,
      -1
     ]
    ],
    [
     [
      [
       1,
       2,
       3,
       4
      ]
     ],
     [
      2,
      3,
      4,
      -1
     ]
    ],
    [
     [
      [
       4,
       3,
       2,
       1
      ]
     ],
     [
      -1,
      -1,
      -1,
      -1
     ]
    ],
    [
     [
      [
       7
      ]
     ],
     [
      -1
     ]
    ],
    [
     [
      []
     ],
     []
    ]
   ],
   "dicas": [
    "Pense em quais elementos ainda não encontraram uma resposta enquanto você percorre a lista.",
    "Use uma pilha de índices. Quando encontrar um valor maior, resolva os índices no topo da pilha enquanto isso for possível."
   ],
   "solucao": "def proximo_maior_direita(numeros: list[int]) -> list[int]:\n    # Inicialmente, nenhum elemento possui resposta.\n    resposta = [-1] * len(numeros)\n    pilha = []  # Guarda índices com próximo maior ainda desconhecido.\n\n    for indice, valor in enumerate(numeros):\n        # O valor atual é o próximo maior para elementos menores no topo.\n        while pilha and numeros[pilha[-1]] < valor:\n            indice_anterior = pilha.pop()\n            resposta[indice_anterior] = valor\n\n        pilha.append(indice)\n\n    return resposta",
   "ocultos": [
    [
     [
      [
       2,
       2,
       2
      ]
     ],
     [
      -1,
      -1,
      -1
     ]
    ],
    [
     [
      [
       -3,
       -1,
       -2,
       0
      ]
     ],
     [
      -1,
      0,
      0,
      -1
     ]
    ]
   ],
   "es": {
    "titulo": "Siguiente elemento mayor a la derecha",
    "enunciado": "Recibe una lista de números enteros y devuelve una nueva lista en la que cada posición contiene el primer número mayor que aparece a la derecha del elemento correspondiente. Si no existe un número mayor a la derecha, usa -1. La solución debe recorrer la lista en tiempo O(n).",
    "dicas": [
     "Piensa en qué elementos aún no han encontrado una respuesta mientras recorres la lista.",
     "Usa una pila de índices. Al encontrar un valor mayor, resuelve los índices en la cima de la pila mientras sea posible."
    ],
    "solucao": "def proximo_maior_direita(numeros: list[int]) -> list[int]:\n    # Inicialmente, ningún elemento tiene respuesta.\n    resposta = [-1] * len(numeros)\n    pilha = []  # Guarda índices cuyo siguiente mayor aún se desconoce.\n\n    for indice, valor in enumerate(numeros):\n        # El valor actual es el siguiente mayor para los elementos menores en la cima.\n        while pilha and numeros[pilha[-1]] < valor:\n            indice_anterior = pilha.pop()\n            resposta[indice_anterior] = valor\n\n        pilha.append(indice)\n\n    return resposta"
   }
  },
  {
   "titulo": "Quantidade de subarrays com soma igual a k",
   "nivel": "médio",
   "nome_funcao": "contar_subarrays_soma_k",
   "assinatura": "def contar_subarrays_soma_k(numeros: list[int], k: int) -> int:",
   "enunciado": "Receba uma lista de inteiros e um inteiro k. Retorne quantos subarrays contíguos possuem soma exatamente igual a k. Um subarray pode ter um ou mais elementos. A solução deve ter complexidade O(n).",
   "testes": [
    [
     [
      [
       1,
       1,
       1
      ],
      2
     ],
     2
    ],
    [
     [
      [
       1,
       2,
       3
      ],
      3
     ],
     2
    ],
    [
     [
      [
       1,
       -1,
       0
      ],
      0
     ],
     3
    ],
    [
     [
      [],
      0
     ],
     0
    ],
    [
     [
      [
       0,
       0,
       0
      ],
      0
     ],
     6
    ]
   ],
   "dicas": [
    "Considere a soma acumulada até cada posição.",
    "Se a soma atual é S, procure quantas vezes a soma S - k já apareceu antes."
   ],
   "solucao": "def contar_subarrays_soma_k(numeros: list[int], k: int) -> int:\n    # frequencias guarda quantas vezes cada soma de prefixo apareceu.\n    frequencias = {0: 1}\n    soma_atual = 0\n    quantidade = 0\n\n    for numero in numeros:\n        soma_atual += numero\n\n        # Um prefixo com soma soma_atual - k delimita um subarray de soma k.\n        quantidade += frequencias.get(soma_atual - k, 0)\n\n        frequencias[soma_atual] = frequencias.get(soma_atual, 0) + 1\n\n    return quantidade",
   "ocultos": [
    [
     [
      [
       3,
       4,
       7,
       2,
       -3,
       1,
       4,
       2
      ],
      7
     ],
     4
    ],
    [
     [
      [
       -1,
       -1,
       1
      ],
      0
     ],
     1
    ]
   ],
   "es": {
    "titulo": "Cantidad de subarreglos con suma igual a k",
    "enunciado": "Recibe una lista de enteros y un entero k. Devuelve cuántos subarreglos contiguos tienen una suma exactamente igual a k. Un subarreglo puede tener uno o más elementos. La solución debe tener complejidad O(n).",
    "dicas": [
     "Considera la suma acumulada hasta cada posición.",
     "Si la suma actual es S, busca cuántas veces apareció antes la suma S - k."
    ],
    "solucao": "def contar_subarrays_soma_k(numeros: list[int], k: int) -> int:\n    # frequencias guarda cuántas veces apareció cada suma de prefijo.\n    frequencias = {0: 1}\n    soma_atual = 0\n    quantidade = 0\n\n    for numero in numeros:\n        soma_atual += numero\n\n        # Un prefijo con suma soma_atual - k delimita un subarreglo de suma k.\n        quantidade += frequencias.get(soma_atual - k, 0)\n\n        frequencias[soma_atual] = frequencias.get(soma_atual, 0) + 1\n\n    return quantidade"
   }
  },
  {
   "titulo": "Maior sequência consecutiva",
   "nivel": "difícil",
   "nome_funcao": "maior_sequencia_consecutiva",
   "assinatura": "def maior_sequencia_consecutiva(numeros: list[int]) -> int:",
   "enunciado": "Receba uma lista não ordenada de números inteiros e retorne o tamanho da maior sequência de valores consecutivos distintos. Os valores da sequência não precisam estar em posições adjacentes na lista. Por exemplo, [100,4,200,1,3,2] possui a sequência ordenada [1,2,3,4], de tamanho 4. A solução deve ter complexidade média O(n).",
   "testes": [
    [
     [
      [
       100,
       4,
       200,
       1,
       3,
       2
      ]
     ],
     4
    ],
    [
     [
      [
       0,
       3,
       7,
       2,
       5,
       8,
       4,
       6,
       0,
       1
      ]
     ],
     9
    ],
    [
     [
      []
     ],
     0
    ],
    [
     [
      [
       5
      ]
     ],
     1
    ],
    [
     [
      [
       1,
       2,
       2,
       3
      ]
     ],
     3
    ]
   ],
   "dicas": [
    "Evite ordenar a lista, pois isso aumentaria a complexidade para O(n log n).",
    "Use um conjunto e inicie uma contagem apenas quando o número anterior da possível sequência não estiver presente."
   ],
   "solucao": "def maior_sequencia_consecutiva(numeros: list[int]) -> int:\n    # O conjunto permite verificar a existência de vizinhos em tempo médio O(1).\n    valores = set(numeros)\n    maior = 0\n\n    for valor in valores:\n        # Apenas o primeiro elemento de uma sequência deve iniciá-la.\n        if valor - 1 not in valores:\n            tamanho = 1\n            atual = valor\n\n            while atual + 1 in valores:\n                atual += 1\n                tamanho += 1\n\n            maior = max(maior, tamanho)\n\n    return maior",
   "ocultos": [
    [
     [
      [
       -2,
       -1,
       0,
       1,
       5
      ]
     ],
     4
    ],
    [
     [
      [
       10,
       30,
       20,
       40
      ]
     ],
     1
    ]
   ],
   "es": {
    "titulo": "Mayor secuencia consecutiva",
    "enunciado": "Recibe una lista no ordenada de números enteros y devuelve la longitud de la mayor secuencia de valores consecutivos distintos. Los valores de la secuencia no necesitan estar en posiciones adyacentes de la lista. Por ejemplo, [100,4,200,1,3,2] tiene la secuencia ordenada [1,2,3,4], de longitud 4. La solución debe tener complejidad promedio O(n).",
    "dicas": [
     "Evita ordenar la lista, ya que eso aumentaría la complejidad a O(n log n).",
     "Usa un conjunto e inicia un conteo solo cuando el número anterior de la posible secuencia no esté presente."
    ],
    "solucao": "def maior_sequencia_consecutiva(numeros: list[int]) -> int:\n    # El conjunto permite verificar la existencia de vecinos en tiempo promedio O(1).\n    valores = set(numeros)\n    maior = 0\n\n    for valor in valores:\n        # Solo el primer elemento de una secuencia debe iniciarla.\n        if valor - 1 not in valores:\n            tamanho = 1\n            atual = valor\n\n            while atual + 1 in valores:\n                atual += 1\n                tamanho += 1\n\n            maior = max(maior, tamanho)\n\n    return maior"
   }
  },
  {
   "titulo": "Maior soma de k elementos consecutivos",
   "nivel": "fácil",
   "nome_funcao": "maior_soma_janela",
   "assinatura": "def maior_soma_janela(numeros: list, k: int) -> int:",
   "enunciado": "Dada uma lista não vazia de inteiros e um inteiro k válido, retorne a maior soma possível de k elementos consecutivos. Considere que 1 <= k <= tamanho da lista.",
   "testes": [
    [
     [
      [
       1,
       2,
       3,
       4,
       5
      ],
      2
     ],
     9
    ],
    [
     [
      [
       5
      ],
      1
     ],
     5
    ],
    [
     [
      [
       -4,
       -2,
       -7,
       -1
      ],
      2
     ],
     -6
    ],
    [
     [
      [
       1,
       1,
       1,
       1
      ],
      3
     ],
     3
    ]
   ],
   "dicas": [
    "Calcule a soma da primeira janela antes de percorrer o restante da lista.",
    "Ao avançar a janela, subtraia o elemento que saiu e some o elemento que entrou."
   ],
   "solucao": "def maior_soma_janela(numeros: list, k: int) -> int:\n    # Soma a primeira janela de tamanho k.\n    soma_atual = sum(numeros[:k])\n    maior_soma = soma_atual\n\n    # Desliza a janela uma posição por vez.\n    for indice in range(k, len(numeros)):\n        soma_atual += numeros[indice]\n        soma_atual -= numeros[indice - k]\n        maior_soma = max(maior_soma, soma_atual)\n\n    return maior_soma",
   "ocultos": [
    [
     [
      [
       3,
       -1,
       4,
       -2,
       5
      ],
      3
     ],
     7
    ],
    [
     [
      [
       10,
       2,
       3
      ],
      3
     ],
     15
    ]
   ],
   "es": {
    "titulo": "Mayor suma de k elementos consecutivos",
    "enunciado": "Dada una lista no vacía de enteros y un entero k válido, devuelve la mayor suma posible de k elementos consecutivos. Considera que 1 <= k <= tamaño de la lista.",
    "dicas": [
     "Calcula la suma de la primera ventana antes de recorrer el resto de la lista.",
     "Al desplazar la ventana, resta el elemento que salió y suma el elemento que entró."
    ],
    "solucao": "def maior_soma_janela(numeros: list, k: int) -> int:\n    # Suma la primera ventana de tamaño k.\n    soma_atual = sum(numeros[:k])\n    maior_soma = soma_atual\n\n    # Desliza la ventana una posición a la vez.\n    for indice in range(k, len(numeros)):\n        soma_atual += numeros[indice]\n        soma_atual -= numeros[indice - k]\n        maior_soma = max(maior_soma, soma_atual)\n\n    return maior_soma"
   }
  },
  {
   "titulo": "Menor sublista com soma mínima",
   "nivel": "médio",
   "nome_funcao": "menor_sublista_soma",
   "assinatura": "def menor_sublista_soma(alvo: int, numeros: list) -> int:",
   "enunciado": "Dado um inteiro alvo positivo e uma lista de inteiros positivos, retorne o tamanho da menor sublista contínua cuja soma seja maior ou igual ao alvo. Retorne 0 se nenhuma sublista atingir o alvo.",
   "testes": [
    [
     [
      7,
      [
       2,
       3,
       1,
       2,
       4,
       3
      ]
     ],
     2
    ],
    [
     [
      4,
      [
       1,
       4,
       4
      ]
     ],
     1
    ],
    [
     [
      11,
      [
       1,
       1,
       1,
       1,
       1,
       1,
       1,
       1
      ]
     ],
     0
    ],
    [
     [
      15,
      [
       5,
       1,
       3,
       5,
       10,
       7,
       4,
       9,
       2,
       8
      ]
     ],
     2
    ],
    [
     [
      1,
      [
       1
      ]
     ],
     1
    ]
   ],
   "dicas": [
    "Mantenha uma janela contínua e acompanhe sua soma.",
    "Quando a soma alcançar o alvo, tente remover elementos pela esquerda enquanto a condição continuar sendo satisfeita."
   ],
   "solucao": "def menor_sublista_soma(alvo: int, numeros: list) -> int:\n    esquerda = 0\n    soma_atual = 0\n    menor_tamanho = len(numeros) + 1\n\n    for direita, numero in enumerate(numeros):\n        soma_atual += numero\n\n        # Encolhe a janela para encontrar a menor válida.\n        while soma_atual >= alvo:\n            menor_tamanho = min(menor_tamanho, direita - esquerda + 1)\n            soma_atual -= numeros[esquerda]\n            esquerda += 1\n\n    if menor_tamanho == len(numeros) + 1:\n        return 0\n    return menor_tamanho",
   "ocultos": [
    [
     [
      100,
      []
     ],
     0
    ],
    [
     [
      8,
      [
       2,
       2,
       2,
       2
      ]
     ],
     4
    ]
   ],
   "es": {
    "titulo": "Sublista más pequeña con suma mínima",
    "enunciado": "Dado un entero objetivo positivo y una lista de enteros positivos, retorna el tamaño de la sublista continua más pequeña cuya suma sea mayor o igual al objetivo. Retorna 0 si ninguna sublista alcanza el objetivo.",
    "dicas": [
     "Mantén una ventana continua y sigue su suma.",
     "Cuando la suma alcance el objetivo, intenta eliminar elementos por la izquierda mientras se siga cumpliendo la condición."
    ],
    "solucao": "def menor_sublista_soma(alvo: int, numeros: list) -> int:\n    esquerda = 0\n    soma_atual = 0\n    menor_tamanho = len(numeros) + 1\n\n    for direita, numero in enumerate(numeros):\n        soma_atual += numero\n\n        # Reduce la ventana para encontrar la más pequeña válida.\n        while soma_atual >= alvo:\n            menor_tamanho = min(menor_tamanho, direita - esquerda + 1)\n            soma_atual -= numeros[esquerda]\n            esquerda += 1\n\n    if menor_tamanho == len(numeros) + 1:\n        return 0\n    return menor_tamanho"
   }
  },
  {
   "titulo": "Menor janela que contém todos os caracteres",
   "nivel": "difícil",
   "nome_funcao": "menor_janela",
   "assinatura": "def menor_janela(texto: str, padrao: str) -> str:",
   "enunciado": "Dadas as strings texto e padrao, retorne a menor substring contínua de texto que contenha todos os caracteres de padrao, respeitando suas quantidades. Se houver mais de uma menor substring com o mesmo tamanho, retorne a que aparece primeiro em texto. Retorne uma string vazia se não existir janela válida ou se padrao for vazio.",
   "testes": [
    [
     [
      "ADOBECODEBANC",
      "ABC"
     ],
     "BANC"
    ],
    [
     [
      "a",
      "a"
     ],
     "a"
    ],
    [
     [
      "a",
      "aa"
     ],
     ""
    ],
    [
     [
      "AAABBC",
      "AABC"
     ],
     "AABBC"
    ],
    [
     [
      "abdabca",
      "abc"
     ],
     "abc"
    ]
   ],
   "dicas": [
    "Conte quantas vezes cada caractere do padrão precisa aparecer.",
    "Expanda a janela até ela ser válida e, então, mova a esquerda para tentar reduzi-la sem perder caracteres necessários."
   ],
   "solucao": "def menor_janela(texto: str, padrao: str) -> str:\n    if not padrao or not texto:\n        return \"\"\n\n    necessario = {}\n    for caractere in padrao:\n        necessario[caractere] = necessario.get(caractere, 0) + 1\n\n    janela = {}\n    tipos_necessarios = len(necessario)\n    tipos_completos = 0\n    esquerda = 0\n    inicio_melhor = 0\n    tamanho_melhor = len(texto) + 1\n\n    for direita, caractere in enumerate(texto):\n        janela[caractere] = janela.get(caractere, 0) + 1\n\n        if caractere in necessario and janela[caractere] == necessario[caractere]:\n            tipos_completos += 1\n\n        while tipos_completos == tipos_necessarios:\n            tamanho_atual = direita - esquerda + 1\n            if tamanho_atual < tamanho_melhor:\n                inicio_melhor = esquerda\n                tamanho_melhor = tamanho_atual\n\n            caractere_esquerda = texto[esquerda]\n            janela[caractere_esquerda] -= 1\n            if caractere_esquerda in necessario and janela[caractere_esquerda] < necessario[caractere_esquerda]:\n                tipos_completos -= 1\n            esquerda += 1\n\n    if tamanho_melhor == len(texto) + 1:\n        return \"\"\n    return texto[inicio_melhor:inicio_melhor + tamanho_melhor]",
   "ocultos": [
    [
     [
      "abc",
      ""
     ],
     ""
    ],
    [
     [
      "cabwefgewcwaefgcf",
      "cae"
     ],
     "cwae"
    ]
   ],
   "es": {
    "titulo": "Ventana mínima que contiene todos los caracteres",
    "enunciado": "Dadas las cadenas texto y padrao, devuelve la subcadena continua más corta de texto que contenga todos los caracteres de padrao, respetando sus cantidades. Si hay más de una subcadena mínima del mismo tamaño, devuelve la que aparece primero en texto. Devuelve una cadena vacía si no existe una ventana válida o si padrao está vacío.",
    "dicas": [
     "Cuenta cuántas veces debe aparecer cada carácter del patrón.",
     "Expande la ventana hasta que sea válida y, luego, mueve la izquierda para intentar reducirla sin perder los caracteres necesarios."
    ],
    "solucao": "def menor_janela(texto: str, padrao: str) -> str:\n    if not padrao or not texto:\n        return \"\"\n\n    necessario = {}\n    for caractere in padrao:\n        necessario[caractere] = necessario.get(caractere, 0) + 1\n\n    janela = {}\n    tipos_necessarios = len(necessario)\n    tipos_completos = 0\n    esquerda = 0\n    inicio_melhor = 0\n    tamanho_melhor = len(texto) + 1\n\n    for direita, caractere in enumerate(texto):\n        janela[caractere] = janela.get(caractere, 0) + 1\n\n        if caractere in necessario and janela[caractere] == necessario[caractere]:\n            tipos_completos += 1\n\n        while tipos_completos == tipos_necessarios:\n            tamanho_atual = direita - esquerda + 1\n            if tamanho_atual < tamanho_melhor:\n                inicio_melhor = esquerda\n                tamanho_melhor = tamanho_atual\n\n            caractere_esquerda = texto[esquerda]\n            janela[caractere_esquerda] -= 1\n            if caractere_esquerda in necessario and janela[caractere_esquerda] < necessario[caractere_esquerda]:\n                tipos_completos -= 1\n            esquerda += 1\n\n    if tamanho_melhor == len(texto) + 1:\n        return \"\"\n    return texto[inicio_melhor:inicio_melhor + tamanho_melhor]"
   }
  }
 ],
 "perguntas": [
  {
   "pergunta": "Qual a complexidade de buscar um item numa lista NÃO ordenada?",
   "opcoes": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n²)"
   ],
   "resposta": 2,
   "explicacao": "No pior caso é preciso olhar todos os elementos: O(n).",
   "es": {
    "pergunta": "¿Cuál es la complejidad de buscar un elemento en una lista NO ordenada?",
    "opcoes": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n²)"
    ],
    "explicacao": "En el peor caso es necesario revisar todos los elementos: O(n)."
   }
  },
  {
   "pergunta": "Qual a complexidade média de buscar uma chave num dict do Python?",
   "opcoes": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n log n)"
   ],
   "resposta": 0,
   "explicacao": "dict é uma tabela hash: acesso médio O(1) (pior caso O(n) com muitas colisões).",
   "es": {
    "pergunta": "¿Cuál es la complejidad promedio de buscar una clave en un dict de Python?",
    "opcoes": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n log n)"
    ],
    "explicacao": "dict es una tabla hash: acceso promedio O(1) (peor caso O(n) con muchas colisiones)."
   }
  },
  {
   "pergunta": "Qual a complexidade do merge sort?",
   "opcoes": [
    "O(n)",
    "O(n log n)",
    "O(n²)",
    "O(2^n)"
   ],
   "resposta": 1,
   "explicacao": "Divide em log n níveis e cada nível faz O(n) de trabalho: O(n log n) sempre.",
   "es": {
    "pergunta": "¿Cuál es la complejidad de merge sort?",
    "opcoes": [
     "O(n)",
     "O(n log n)",
     "O(n²)",
     "O(2^n)"
    ],
    "explicacao": "Divide en log n niveles y cada nivel realiza O(n) de trabajo: siempre O(n log n)."
   }
  },
  {
   "pergunta": "Qual estrutura segue a regra LIFO (último a entrar, primeiro a sair)?",
   "opcoes": [
    "Fila",
    "Pilha",
    "Heap",
    "Árvore"
   ],
   "resposta": 1,
   "explicacao": "Pilha (stack). Fila (queue) é FIFO.",
   "es": {
    "pergunta": "¿Qué estructura sigue la regla LIFO (último en entrar, primero en salir)?",
    "opcoes": [
     "Cola",
     "Pila",
     "Heap",
     "Árbol"
    ],
    "explicacao": "Pila (stack). Cola (queue) es FIFO."
   }
  },
  {
   "pergunta": "Para fazer uma busca em largura (BFS) num grafo, a estrutura usada é:",
   "opcoes": [
    "Pilha",
    "Fila",
    "Dicionário ordenado",
    "Heap máximo"
   ],
   "resposta": 1,
   "explicacao": "BFS usa fila; DFS usa pilha (ou recursão).",
   "es": {
    "pergunta": "Para realizar una búsqueda en anchura (BFS) en un grafo, la estructura utilizada es:",
    "opcoes": [
     "Pila",
     "Cola",
     "Diccionario ordenado",
     "Montículo máximo"
    ],
    "explicacao": "BFS usa una cola; DFS usa una pila (o recursión)."
   }
  },
  {
   "pergunta": "Em Python, qual destes tipos é imutável?",
   "opcoes": [
    "list",
    "dict",
    "set",
    "tuple"
   ],
   "resposta": 3,
   "explicacao": "tuple é imutável (por isso pode ser chave de dict). list, dict e set são mutáveis.",
   "es": {
    "pergunta": "En Python, ¿cuál de estos tipos es inmutable?",
    "opcoes": [
     "list",
     "dict",
     "set",
     "tuple"
    ],
    "explicacao": "tuple es inmutable (por eso puede ser clave de dict). list, dict y set son mutables."
   }
  },
  {
   "pergunta": "O que acontece em: def f(x, lista=[]): lista.append(x); return lista — chamando f(1) e depois f(2)?",
   "opcoes": [
    "[1] e [2]",
    "[1] e [1, 2]",
    "Erro",
    "[2] e [2]"
   ],
   "resposta": 1,
   "explicacao": "O valor padrão é criado UMA vez. Use lista=None e crie a lista dentro da função.",
   "es": {
    "pergunta": "¿Qué sucede en: def f(x, lista=[]): lista.append(x); return lista - al llamar a f(1) y luego a f(2)?",
    "opcoes": [
     "[1] e [2]",
     "[1] e [1, 2]",
     "Error",
     "[2] e [2]"
    ],
    "explicacao": "El valor predeterminado se crea UNA sola vez. Usa lista=None y crea la lista dentro de la función."
   }
  },
  {
   "pergunta": "Qual a diferença entre '==' e 'is' em Python?",
   "opcoes": [
    "Nenhuma",
    "'is' compara identidade (mesmo objeto); '==' compara valor",
    "'==' compara identidade; 'is' compara valor",
    "'is' só funciona com números"
   ],
   "resposta": 1,
   "explicacao": "Use 'is' para None (x is None) e '==' para comparar valores.",
   "es": {
    "pergunta": "¿Cuál es la diferencia entre '==' e 'is' en Python?",
    "opcoes": [
     "Ninguna",
     "'is' compara identidad (el mismo objeto); '==' compara valor",
     "'==' compara identidad; 'is' compara valor",
     "'is' solo funciona con números"
    ],
    "explicacao": "Usa 'is' para None (x is None) y '==' para comparar valores."
   }
  },
  {
   "pergunta": "Em SQL, qual cláusula filtra resultados DEPOIS de um GROUP BY?",
   "opcoes": [
    "WHERE",
    "HAVING",
    "ORDER BY",
    "LIMIT"
   ],
   "resposta": 1,
   "explicacao": "WHERE filtra linhas antes de agrupar; HAVING filtra os grupos.",
   "es": {
    "pergunta": "En SQL, ¿qué cláusula filtra resultados DESPUÉS de un GROUP BY?",
    "opcoes": [
     "WHERE",
     "HAVING",
     "ORDER BY",
     "LIMIT"
    ],
    "explicacao": "WHERE filtra filas antes de agrupar; HAVING filtra los grupos."
   }
  },
  {
   "pergunta": "Um LEFT JOIN entre A e B retorna:",
   "opcoes": [
    "Só linhas com par nas duas tabelas",
    "Todas as linhas de A, com B quando houver par",
    "Todas as linhas de B",
    "O produto cartesiano"
   ],
   "resposta": 1,
   "explicacao": "Linhas de A sem par em B aparecem com NULL nas colunas de B.",
   "es": {
    "pergunta": "Un LEFT JOIN entre A y B devuelve:",
    "opcoes": [
     "Solo filas con coincidencia en ambas tablas",
     "Todas las filas de A, con B cuando haya coincidencia",
     "Todas las filas de B",
     "El producto cartesiano"
    ],
    "explicacao": "Las filas de A sin coincidencia en B aparecen con NULL en las columnas de B."
   }
  },
  {
   "pergunta": "Qual comando do Git cria um novo commit que desfaz um commit anterior, sem reescrever o histórico?",
   "opcoes": [
    "git reset --hard",
    "git revert",
    "git checkout",
    "git stash"
   ],
   "resposta": 1,
   "explicacao": "git revert é seguro em branches compartilhadas; reset reescreve o histórico.",
   "es": {
    "pergunta": "¿Qué comando de Git crea un nuevo commit que deshace un commit anterior, sin reescribir el historial?",
    "opcoes": [
     "git reset --hard",
     "git revert",
     "git checkout",
     "git stash"
    ],
    "explicacao": "git revert es seguro en ramas compartidas; reset reescribe el historial."
   }
  },
  {
   "pergunta": "O que faz 'git rebase'?",
   "opcoes": [
    "Apaga a branch",
    "Reaplica seus commits em cima de outra base",
    "Envia commits ao servidor",
    "Junta dois repositórios"
   ],
   "resposta": 1,
   "explicacao": "Deixa o histórico linear. Nunca faça rebase de commits que outras pessoas já baixaram.",
   "es": {
    "pergunta": "¿Qué hace 'git rebase'?",
    "opcoes": [
     "Elimina la branch",
     "Reaplica tus commits sobre otra base",
     "Envía commits al servidor",
     "Une dos repositorios"
    ],
    "explicacao": "Deja el historial lineal. Nunca hagas rebase de commits que otras personas ya descargaron."
   }
  },
  {
   "pergunta": "Em POO, 'polimorfismo' significa:",
   "opcoes": [
    "Esconder atributos",
    "Objetos de classes diferentes responderem à mesma interface/método",
    "Uma classe herdar de várias",
    "Criar objetos sem classe"
   ],
   "resposta": 1,
   "explicacao": "Ex.: forma.area() funciona para Circulo e Quadrado, cada um com sua implementação.",
   "es": {
    "pergunta": "En POO, «polimorfismo» significa:",
    "opcoes": [
     "Ocultar atributos",
     "Objetos de clases diferentes que responden a la misma interfaz/método",
     "Una clase hereda de varias",
     "Crear objetos sin clase"
    ],
    "explicacao": "Ej.: forma.area() funciona para Circulo y Quadrado, cada uno con su propia implementación."
   }
  },
  {
   "pergunta": "O 'S' de SOLID significa:",
   "opcoes": [
    "Single Responsibility (responsabilidade única)",
    "Static typing",
    "Separation of data",
    "Simple design"
   ],
   "resposta": 0,
   "explicacao": "Cada classe deve ter um único motivo para mudar.",
   "es": {
    "pergunta": "La 'S' de SOLID significa:",
    "opcoes": [
     "Single Responsibility (responsabilidad única)",
     "Static typing",
     "Separation of data",
     "Simple design"
    ],
    "explicacao": "Cada clase debe tener un único motivo para cambiar."
   }
  },
  {
   "pergunta": "Qual a complexidade de inserir no INÍCIO de uma list do Python (list.insert(0, x))?",
   "opcoes": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n²)"
   ],
   "resposta": 2,
   "explicacao": "Todos os elementos andam uma posição. Para isso use collections.deque (appendleft é O(1)).",
   "es": {
    "pergunta": "¿Cuál es la complejidad de insertar al INICIO de una list de Python (list.insert(0, x))?",
    "opcoes": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n²)"
    ],
    "explicacao": "Todos los elementos se desplazan una posición. Para ello usa collections.deque (appendleft es O(1))."
   }
  },
  {
   "pergunta": "Uma função recursiva sem caso base vai:",
   "opcoes": [
    "Retornar None",
    "Rodar até estourar o limite de recursão (RecursionError)",
    "Ser otimizada pelo Python",
    "Retornar 0"
   ],
   "resposta": 1,
   "explicacao": "Python não otimiza recursão de cauda; o limite padrão é ~1000 chamadas.",
   "es": {
    "pergunta": "Una función recursiva sin caso base va a:",
    "opcoes": [
     "Devolver None",
     "Ejecutarse hasta superar el límite de recursión (RecursionError)",
     "Ser optimizada por Python",
     "Devolver 0"
    ],
    "explicacao": "Python no optimiza la recursión de cola; el límite predeterminado es de ~1000 llamadas."
   }
  },
  {
   "pergunta": "Qual a altura de uma árvore binária de busca BALANCEADA com n nós?",
   "opcoes": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n log n)"
   ],
   "resposta": 1,
   "explicacao": "Por isso busca/inserção nela custam O(log n). Desbalanceada pode virar O(n).",
   "es": {
    "pergunta": "¿Cuál es la altura de un árbol binario de búsqueda BALANCEADO con n nodos?",
    "opcoes": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n log n)"
    ],
    "explicacao": "Por eso buscar/insertar en él cuesta O(log n). Si está desbalanceado puede convertirse en O(n)."
   }
  },
  {
   "pergunta": "Qual a complexidade de inserir um elemento no INÍCIO de uma lista encadeada?",
   "opcoes": [
    "O(n log n)",
    "O(n)",
    "O(1)",
    "O(log n)"
   ],
   "resposta": 2,
   "explicacao": "Basta criar o nó e apontá-lo para a antiga cabeça: O(1). Inserir no meio exige percorrer até a posição: O(n).",
   "es": {
    "pergunta": "¿Cuál es la complejidad de insertar un elemento al INICIO de una lista enlazada?",
    "opcoes": [
     "O(n log n)",
     "O(n)",
     "O(1)",
     "O(log n)"
    ],
    "explicacao": "Solo hay que crear el nodo y apuntarlo a la antigua cabeza: O(1). Insertar en medio requiere recorrer hasta la posición: O(n)."
   }
  },
  {
   "pergunta": "Qual estrutura é a mais eficiente para buscar um valor a partir de uma chave?",
   "opcoes": [
    "Grafo",
    "Tabela hash (dict)",
    "Lista ordenada",
    "Heap"
   ],
   "resposta": 1,
   "explicacao": "A tabela hash (dict em Python) faz busca por chave em O(1) em média.",
   "es": {
    "pergunta": "¿Qué estructura es la más eficiente para buscar un valor a partir de una clave?",
    "opcoes": [
     "Grafo",
     "Tabla hash (dict)",
     "Lista ordenada",
     "Heap"
    ],
    "explicacao": "La tabla hash (dict en Python) realiza búsquedas por clave en O(1) en promedio."
   }
  },
  {
   "pergunta": "O que o GIL (Global Interpreter Lock) faz no CPython?",
   "opcoes": [
    "Permite que threads rodem em vários núcleos ao mesmo tempo",
    "Garante que só uma thread execute bytecode Python por vez",
    "Criptografa o código",
    "Acelera operações de I/O"
   ],
   "resposta": 1,
   "explicacao": "Por causa do GIL, threads não aceleram código que só usa CPU; para isso use multiprocessing. Para I/O, threads ainda ajudam.",
   "es": {
    "pergunta": "¿Qué hace el GIL (Global Interpreter Lock) en CPython?",
    "opcoes": [
     "Permite que los threads se ejecuten en varios núcleos al mismo tiempo",
     "Garantiza que solo un thread ejecute bytecode de Python a la vez",
     "Cifra el código",
     "Acelera operaciones de I/O"
    ],
    "explicacao": "Debido al GIL, los threads no aceleran código que solo usa CPU; para eso usa multiprocessing. Para I/O, los threads siguen ayudando."
   }
  },
  {
   "pergunta": "Qual a principal vantagem de um gerador (x for x in dados) sobre uma list comprehension [x for x in dados]?",
   "opcoes": [
    "Permite acessar por índice",
    "Pode ser percorrido várias vezes",
    "É sempre mais rápido",
    "Produz os valores sob demanda, usando pouca memória"
   ],
   "resposta": 3,
   "explicacao": "O gerador não monta a lista inteira na memória; em compensação só pode ser percorrido uma vez.",
   "es": {
    "pergunta": "¿Cuál es la principal ventaja de un generador (x for x in dados) sobre una list comprehension [x for x in dados]?",
    "opcoes": [
     "Permite acceder por índice",
     "Puede recorrerse varias veces",
     "Es siempre más rápido",
     "Produce los valores bajo demanda, usando poca memoria"
    ],
    "explicacao": "El generador no construye la lista completa en memoria; a cambio, solo puede recorrerse una vez."
   }
  },
  {
   "pergunta": "Qual comando SQL é usado para criar índices em uma tabela?",
   "opcoes": [
    "INSERT INTO",
    "CREATE INDEX",
    "ALTER TABLE",
    "UPDATE"
   ],
   "resposta": 1,
   "explicacao": "O comando CREATE INDEX é usado para adicionar índices a uma tabela para melhorar a eficiência de consultas.",
   "es": {
    "pergunta": "¿Qué comando SQL se usa para crear índices en una tabla?",
    "opcoes": [
     "INSERT INTO",
     "CREATE INDEX",
     "ALTER TABLE",
     "UPDATE"
    ],
    "explicacao": "El comando CREATE INDEX se usa para añadir índices a una tabla y mejorar la eficiencia de las consultas."
   }
  },
  {
   "pergunta": "Qual método HTTP é usado para recuperar dados de um servidor?",
   "opcoes": [
    "PUT",
    "DELETE",
    "GET",
    "POST"
   ],
   "resposta": 2,
   "explicacao": "O método GET é usado para solicitar dados de um servidor.",
   "es": {
    "pergunta": "¿Qué método HTTP se utiliza para recuperar datos de un servidor?",
    "opcoes": [
     "PUT",
     "DELETE",
     "GET",
     "POST"
    ],
    "explicacao": "El método GET se utiliza para solicitar datos de un servidor."
   }
  },
  {
   "pergunta": "Qual é a vantagem de usar decorators em Python?",
   "opcoes": [
    "Aumentar a segurança do código",
    "Facilitar a manutenção do código",
    "Adicionar funcionalidades a funções ou métodos",
    "Aumentar a velocidade de execução"
   ],
   "resposta": 2,
   "explicacao": "Decorators permitem adicionar funcionalidades adicionais a funções ou métodos de forma concisa e modular.",
   "es": {
    "pergunta": "¿Cuál es la ventaja de usar decorators en Python?",
    "opcoes": [
     "Aumentar la seguridad del código",
     "Facilitar el mantenimiento del código",
     "Añadir funcionalidades a funciones o métodos",
     "Aumentar la velocidad de ejecución"
    ],
    "explicacao": "Los decorators permiten añadir funcionalidades adicionales a funciones o métodos de forma concisa y modular."
   }
  },
  {
   "pergunta": "Qual é a diferença entre *args e **kwargs em Python?",
   "opcoes": [
    "Ambos são usados para passar argumentos",
    "*args é usado para passar argumentos nomeados, **kwargs para argumentos posicionais",
    "Não há diferença",
    "*args é usado para passar argumentos posicionais, **kwargs para argumentos nomeados"
   ],
   "resposta": 3,
   "explicacao": "*args é usado para passar argumentos posicionais, enquanto **kwargs é usado para passar argumentos nomeados.",
   "es": {
    "pergunta": "¿Cuál es la diferencia entre *args y **kwargs en Python?",
    "opcoes": [
     "Ambos se utilizan para pasar argumentos",
     "*args se utiliza para pasar argumentos con nombre, **kwargs para argumentos posicionales",
     "No hay diferencia",
     "*args se utiliza para pasar argumentos posicionales, **kwargs para argumentos con nombre"
    ],
    "explicacao": "*args se utiliza para pasar argumentos posicionales, mientras que **kwargs se utiliza para pasar argumentos con nombre."
   }
  },
  {
   "pergunta": "Qual é o propósito do JOIN em SQL?",
   "opcoes": [
    "Filtrar linhas com base em uma condição",
    "Ordenar os resultados de uma consulta",
    "Combinar linhas de várias tabelas",
    "Limitar o número de resultados"
   ],
   "resposta": 2,
   "explicacao": "O JOIN é usado para combinar linhas de várias tabelas com base em uma condição de relacionamento.",
   "es": {
    "pergunta": "¿Cuál es el propósito de JOIN en SQL?",
    "opcoes": [
     "Filtrar filas según una condición",
     "Ordenar los resultados de una consulta",
     "Combinar filas de varias tablas",
     "Limitar el número de resultados"
    ],
    "explicacao": "JOIN se usa para combinar filas de varias tablas según una condición de relación."
   }
  },
  {
   "pergunta": "Qual é a diferença entre testes unitários e testes de integração?",
   "opcoes": [
    "Testes unitários testam a interação entre componentes, testes de integração testam unidades de código",
    "Ambos são usados para testar a mesma coisa",
    "Não há diferença",
    "Testes unitários testam unidades de código, testes de integração testam a interação entre componentes"
   ],
   "resposta": 3,
   "explicacao": "Testes unitários se concentram em unidades de código individuais, enquanto testes de integração avaliam a interação entre diferentes partes do sistema.",
   "es": {
    "pergunta": "¿Cuál es la diferencia entre pruebas unitarias y pruebas de integración?",
    "opcoes": [
     "Las pruebas unitarias prueban la interacción entre componentes, las pruebas de integración prueban unidades de código",
     "Ambas se utilizan para probar lo mismo",
     "No hay diferencia",
     "Las pruebas unitarias prueban unidades de código, las pruebas de integración prueban la interacción entre componentes"
    ],
    "explicacao": "Las pruebas unitarias se centran en unidades de código individuales, mientras que las pruebas de integración evalúan la interacción entre diferentes partes del sistema."
   }
  },
  {
   "pergunta": "Qual é o conceito de POO (Programação Orientada a Objetos)?",
   "opcoes": [
    "Programação baseada em eventos",
    "Programação baseada em funções",
    "Programação baseada em classes e objetos",
    "Programação baseada em procedimentos"
   ],
   "resposta": 2,
   "explicacao": "POO é uma abordagem de programação que usa classes e objetos para organizar e estruturar o código.",
   "es": {
    "pergunta": "¿Cuál es el concepto de POO (Programación Orientada a Objetos)?",
    "opcoes": [
     "Programación basada en eventos",
     "Programación basada en funciones",
     "Programación basada en clases y objetos",
     "Programación basada en procedimientos"
    ],
    "explicacao": "La POO es un enfoque de programación que usa clases y objetos para organizar y estructurar el código."
   }
  },
  {
   "pergunta": "Qual é a função do método __init__ em uma classe Python?",
   "opcoes": [
    "Gerenciar exceções",
    "Definir métodos da classe",
    "Exibir mensagens",
    "Inicializar os atributos do objeto (instância)"
   ],
   "resposta": 3,
   "explicacao": "O método __init__ é chamado automaticamente quando uma instância de uma classe é criada, usada para inicializar os atributos.",
   "es": {
    "pergunta": "¿Cuál es la función del método __init__ en una clase de Python?",
    "opcoes": [
     "Gestionar excepciones",
     "Definir métodos de la clase",
     "Mostrar mensajes",
     "Inicializar los atributos del objeto (instancia)"
    ],
    "explicacao": "El método __init__ se llama automáticamente cuando se crea una instancia de una clase y se utiliza para inicializar los atributos."
   }
  },
  {
   "pergunta": "Para que serve a cláusula GROUP BY em SQL?",
   "opcoes": [
    "Limitar o número de resultados",
    "Agrupar linhas com base em uma ou mais colunas",
    "Ordenar os resultados de uma consulta",
    "Filtrar linhas com base em uma condição"
   ],
   "resposta": 1,
   "explicacao": "O GROUP BY é usado para agrupar linhas com base em uma ou mais colunas, permitindo a aplicação de funções agregadas como SUM ou AVG.",
   "es": {
    "pergunta": "¿Para qué sirve la cláusula GROUP BY en SQL?",
    "opcoes": [
     "Limitar el número de resultados",
     "Agrupar filas según una o más columnas",
     "Ordenar los resultados de una consulta",
     "Filtrar filas según una condición"
    ],
    "explicacao": "GROUP BY se usa para agrupar filas según una o más columnas, permitiendo aplicar funciones agregadas como SUM o AVG."
   }
  }
 ],
 "comportamentais": [
  {
   "pergunta": "Conte uma vez em que você teve um conflito com um colega de trabalho.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Como você lida com conflitos sem prejudicar a colaboração e a entrega.",
   "dicas": [
    "Explique o fato sem atacar a pessoa",
    "Mostre como ouviu o outro lado",
    "Feche com um resultado prático"
   ],
   "star": {
    "situacao": "Durante uma entrega de integração, eu e outro desenvolvedor discordávamos sobre quem deveria corrigir falhas na API.",
    "tarefa": "Precisávamos resolver os erros sem atrasar o deploy previsto para a semana.",
    "acao": "Marquei uma conversa curta, levantamos os logs e dividimos as responsabilidades com base na origem de cada problema.",
    "resultado": "Corrigimos 12 falhas antes do deploy e mantivemos uma relação de trabalho mais clara."
   },
   "resposta_modelo": "Em uma entrega de integração, um colega e eu começamos a discordar sobre a origem de erros que apareciam no ambiente de homologação. A conversa estava ficando improdutiva porque cada um acreditava que o problema vinha do código do outro. Em vez de continuar discutindo no chat, sugeri uma chamada de 20 minutos. Levamos logs, exemplos de requisição e o histórico de mudanças. Descobrimos que havia uma validação incompleta no meu serviço e uma inconsistência no contrato da API dele. Dividimos as correções e combinamos testes conjuntos. Em dois dias, corrigimos 12 erros e o deploy ocorreu no prazo. Depois disso, criamos uma checklist de integração para evitar o mesmo tipo de atrito.",
   "evite": [
    "Culpar o colega durante toda a resposta",
    "Dizer que nunca teve conflitos"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que tuviste un conflicto con un compañero de trabajo.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Cómo manejas los conflictos sin perjudicar la colaboración ni la entrega.",
    "dicas": [
     "Explica el hecho sin atacar a la persona",
     "Muestra cómo escuchaste la otra perspectiva",
     "Termina con un resultado práctico"
    ],
    "star": {
     "situacao": "Durante una entrega de integración, otro desarrollador y yo no estábamos de acuerdo sobre quién debía corregir fallos en la API.",
     "tarefa": "Necesitábamos resolver los errores sin retrasar el despliegue previsto para la semana.",
     "acao": "Programé una conversación breve, revisamos los logs y dividimos las responsabilidades según el origen de cada problema.",
     "resultado": "Corregimos 12 fallos antes del despliegue y mantuvimos una relación de trabajo más clara."
    },
    "resposta_modelo": "En una entrega de integración, un compañero y yo empezamos a discrepar sobre el origen de los errores que aparecían en el entorno de pruebas. La conversación se estaba volviendo improductiva porque cada uno creía que el problema provenía del código del otro. En lugar de seguir discutiendo en el chat, sugerí una llamada de 20 minutos. Llevamos logs, ejemplos de solicitudes y el historial de cambios. Descubrimos que había una validación incompleta en mi servicio y una inconsistencia en el contrato de su API. Dividimos las correcciones y acordamos pruebas conjuntas. En dos días, corregimos 12 errores y el despliegue se realizó a tiempo. Después de eso, creamos una lista de verificación de integración para evitar el mismo tipo de fricción.",
    "evite": [
     "Culpar al compañero durante toda la respuesta",
     "Decir que nunca has tenido conflictos"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você cometeu um erro em um projeto.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Se você assume responsabilidade, corrige impactos e aprende com falhas.",
   "dicas": [
    "Assuma sua parte claramente",
    "Mostre a correção imediata",
    "Explique o aprendizado aplicado"
   ],
   "star": {
    "situacao": "Eu publiquei uma alteração de banco sem considerar um relatório que ainda dependia de uma coluna antiga.",
    "tarefa": "Restaurar o funcionamento do relatório e reduzir o impacto para os usuários.",
    "acao": "Acionei o time, reverti a migração, corrigi o código e adicionei validações ao processo de deploy.",
    "resultado": "O serviço foi normalizado em 35 minutos e a falha não voltou a ocorrer."
   },
   "resposta_modelo": "Em um projeto interno, eu removi uma coluna do banco depois de atualizar a aplicação principal, mas deixei passar um relatório agendado que ainda consultava essa coluna. Na manhã seguinte, o relatório falhou e cerca de 18 pessoas ficaram sem acesso aos dados atualizados. Assim que identifiquei o problema, avisei o time e assumi a responsabilidade. Reverti a migração, corrigi a consulta do relatório e validei o fluxo em homologação antes de publicar novamente. O serviço voltou ao normal em aproximadamente 35 minutos. Depois disso, propus uma checklist para mudanças de schema, incluindo jobs, relatórios e integrações. Ela passou a ser usada nos deploys e evitou recorrências semelhantes.",
   "evite": [
    "Tentar transformar o erro em culpa de outra pessoa",
    "Escolher um erro sem impacto nem aprendizado"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que cometiste un error en un proyecto.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Si asumes la responsabilidad, corriges los impactos y aprendes de los errores.",
    "dicas": [
     "Asume claramente tu parte",
     "Muestra la corrección inmediata",
     "Explica el aprendizaje aplicado"
    ],
    "star": {
     "situacao": "Publiqué un cambio en la base de datos sin considerar un informe que aún dependía de una columna antigua.",
     "tarefa": "Restaurar el funcionamiento del informe y reducir el impacto para los usuarios.",
     "acao": "Contacté al equipo, revertí la migración, corregí el código y añadí validaciones al proceso de despliegue.",
     "resultado": "El servicio se normalizó en 35 minutos y el error no volvió a ocurrir."
    },
    "resposta_modelo": "En un proyecto interno, eliminé una columna de la base de datos después de actualizar la aplicación principal, pero pasé por alto un informe programado que aún consultaba esa columna. A la mañana siguiente, el informe falló y unas 18 personas se quedaron sin acceso a los datos actualizados. En cuanto identifiqué el problema, avisé al equipo y asumí la responsabilidad. Revertí la migración, corregí la consulta del informe y validé el flujo en el entorno de pruebas antes de publicar de nuevo. El servicio volvió a la normalidad en aproximadamente 35 minutos. Después de eso, propuse una lista de verificación para los cambios de esquema, incluidos jobs, informes e integraciones. Empezó a utilizarse en los despliegues y evitó incidencias similares.",
    "evite": [
     "Intentar convertir el error en culpa de otra persona",
     "Elegir un error sin impacto ni aprendizaje"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você trabalhou com um prazo apertado.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Como você prioriza, comunica riscos e entrega valor sob pressão.",
   "dicas": [
    "Explique como definiu o essencial",
    "Comunique riscos e trade-offs",
    "Mostre o que foi entregue"
   ],
   "star": {
    "situacao": "Uma regra fiscal mudou e precisava estar no sistema em quatro dias úteis.",
    "tarefa": "Entregar a funcionalidade com segurança antes do fechamento mensal.",
    "acao": "Quebrei o escopo em partes, alinhei um MVP com produto e implementei testes para os casos críticos.",
    "resultado": "A regra entrou em produção um dia antes do prazo, sem incidentes nos primeiros 30 dias."
   },
   "resposta_modelo": "Em um produto de gestão, recebemos uma mudança de regra fiscal que precisava ser entregue em quatro dias úteis, antes do fechamento mensal de clientes. Eu analisei o impacto com uma pessoa de produto e percebemos que havia funcionalidades secundárias que poderiam ficar para uma segunda etapa. Organizei o trabalho em três blocos: cálculo da regra, validação dos dados e tela de acompanhamento. Avisei diariamente o time sobre riscos e progresso. Também priorizei testes automatizados para 15 cenários críticos, incluindo casos de borda. Conseguimos publicar a funcionalidade um dia antes do prazo. Nos 30 dias seguintes, processamos mais de 8 mil registros sem incidentes relacionados à mudança. A melhoria visual planejada foi entregue na sprint seguinte.",
   "evite": [
    "Dizer que apenas trabalhou mais horas",
    "Ignorar riscos, testes ou comunicação"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que trabajaste con un plazo ajustado.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Cómo priorizas, comunicas riesgos y entregas valor bajo presión.",
    "dicas": [
     "Explica cómo definiste lo esencial",
     "Comunica riesgos y compensaciones",
     "Muestra lo que se entregó"
    ],
    "star": {
     "situacao": "Una regla fiscal cambió y debía estar en el sistema en cuatro días hábiles.",
     "tarefa": "Entregar la funcionalidad de forma segura antes del cierre mensual.",
     "acao": "Dividí el alcance en partes, alineé un MVP con producto e implementé pruebas para los casos críticos.",
     "resultado": "La regla llegó a producción un día antes del plazo, sin incidentes durante los primeros 30 días."
    },
    "resposta_modelo": "En un producto de gestión, recibimos un cambio en una regla fiscal que debía entregarse en cuatro días hábiles, antes del cierre mensual de los clientes. Analicé el impacto con una persona de producto y vimos que había funcionalidades secundarias que podían dejarse para una segunda etapa. Organicé el trabajo en tres bloques: cálculo de la regla, validación de datos y pantalla de seguimiento. Informé diariamente al equipo sobre los riesgos y el progreso. También prioricé pruebas automatizadas para 15 escenarios críticos, incluidos casos límite. Conseguimos publicar la funcionalidad un día antes del plazo. Durante los 30 días siguientes, procesamos más de 8 mil registros sin incidentes relacionados con el cambio. La mejora visual prevista se entregó en el siguiente sprint.",
    "evite": [
     "Decir que solo trabajaste más horas",
     "Ignorar riesgos, pruebas o comunicación"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você discordou de uma decisão técnica.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Sua capacidade de defender ideias com dados e aceitar decisões do time.",
   "dicas": [
    "Baseie a discordância em evidências",
    "Proponha uma alternativa viável",
    "Mostre respeito pela decisão final"
   ],
   "star": {
    "situacao": "O time queria reescrever um módulo legado inteiro para resolver problemas de performance.",
    "tarefa": "Avaliar se a reescrita era necessária dentro do prazo disponível.",
    "acao": "Medi gargalos, apresentei uma prova de conceito e comparei custo, risco e ganho esperado.",
    "resultado": "Otimizamos consultas e cache, reduzindo o tempo médio de resposta de 2,8 para 0,7 segundo."
   },
   "resposta_modelo": "Em um sistema legado, parte do time sugeriu reescrever um módulo inteiro porque algumas telas estavam lentas. Eu concordava que havia um problema, mas achei arriscado fazer uma reescrita perto de uma campanha importante. Em vez de apenas discordar, medi as principais rotas e identifiquei que 80% da lentidão vinha de duas consultas sem índice e de chamadas repetidas ao mesmo serviço. Preparei uma prova de conceito com índices, paginação e cache de cinco minutos. Apresentei os resultados e os riscos da reescrita. O time decidiu seguir a otimização primeiro e manter a reescrita como melhoria futura. O tempo médio de resposta caiu de 2,8 para 0,7 segundo, sem alterar o comportamento da funcionalidade.",
   "evite": [
    "Tratar a ideia do time como ruim sem dados",
    "Insistir na própria solução após uma decisão coletiva"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que no estuviste de acuerdo con una decisión técnica.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Tu capacidad para defender ideas con datos y aceptar las decisiones del equipo.",
    "dicas": [
     "Basa el desacuerdo en evidencias",
     "Propón una alternativa viable",
     "Muestra respeto por la decisión final"
    ],
    "star": {
     "situacao": "El equipo quería reescribir por completo un módulo heredado para resolver problemas de rendimiento.",
     "tarefa": "Evaluar si la reescritura era necesaria dentro del plazo disponible.",
     "acao": "Medí los cuellos de botella, presenté una prueba de concepto y comparé costo, riesgo y beneficio esperado.",
     "resultado": "Optimizamos consultas y caché, reduciendo el tiempo medio de respuesta de 2,8 a 0,7 segundos."
    },
    "resposta_modelo": "En un sistema heredado, parte del equipo sugirió reescribir un módulo completo porque algunas pantallas eran lentas. Estaba de acuerdo en que había un problema, pero me pareció arriesgado hacer una reescritura cerca de una campaña importante. En lugar de limitarme a discrepar, medí las rutas principales e identifiqué que el 80% de la lentitud provenía de dos consultas sin índice y de llamadas repetidas al mismo servicio. Preparé una prueba de concepto con índices, paginación y caché de cinco minutos. Presenté los resultados y los riesgos de la reescritura. El equipo decidió seguir primero con la optimización y mantener la reescritura como una mejora futura. El tiempo medio de respuesta bajó de 2,8 a 0,7 segundos, sin alterar el comportamiento de la funcionalidad.",
    "evite": [
     "Tratar la idea del equipo como mala sin datos",
     "Insistir en tu propia solución después de una decisión colectiva"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você recebeu um feedback difícil.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Se você recebe feedback com maturidade e transforma isso em melhoria concreta.",
   "dicas": [
    "Não tente se justificar demais",
    "Mostre a mudança de comportamento",
    "Traga evidência de evolução"
   ],
   "star": {
    "situacao": "Recebi feedback de que minhas explicações em code reviews eram muito curtas e pouco didáticas.",
    "tarefa": "Tornar minhas revisões mais úteis sem travar o fluxo do time.",
    "acao": "Passei a separar bloqueios de sugestões e a explicar o impacto técnico de cada comentário.",
    "resultado": "O tempo médio para aprovação caiu e os colegas passaram a pedir minhas revisões em mudanças mais sensíveis."
   },
   "resposta_modelo": "Em uma conversa de acompanhamento, minha liderança comentou que meus code reviews eram tecnicamente corretos, mas pareciam secos e pouco claros para pessoas menos experientes. No início, fiquei desconfortável porque eu achava que estava sendo objetivo. Depois, pedi exemplos concretos e percebi que eu apontava o problema sem explicar o impacto ou sugerir um caminho. Passei a classificar comentários como bloqueio, sugestão ou dúvida, sempre explicando o motivo. Também comecei a reconhecer pontos positivos quando fazia sentido. Em cerca de dois meses, o tempo médio de ajustes por pull request caiu de três para duas rodadas. Um colega júnior comentou que os reviews passaram a ajudá-lo a entender melhor as decisões do projeto.",
   "evite": [
    "Responder que feedback difícil nunca aconteceu",
    "Dizer que mudou sem explicar como"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que recibiste comentarios difíciles.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Si recibes comentarios con madurez y los transformas en una mejora concreta.",
    "dicas": [
     "No intentes justificarte demasiado",
     "Muestra el cambio de comportamiento",
     "Aporta evidencia de evolución"
    ],
    "star": {
     "situacao": "Recibí comentarios de que mis explicaciones en las revisiones de código eran muy breves y poco didácticas.",
     "tarefa": "Hacer mis revisiones más útiles sin bloquear el flujo del equipo.",
     "acao": "Empecé a separar los bloqueos de las sugerencias y a explicar el impacto técnico de cada comentario.",
     "resultado": "El tiempo promedio de aprobación disminuyó y los compañeros empezaron a pedir mis revisiones en cambios más delicados."
    },
    "resposta_modelo": "En una conversación de seguimiento, mi responsable comentó que mis revisiones de código eran técnicamente correctas, pero parecían secas y poco claras para personas menos experimentadas. Al principio me sentí incómodo porque creía que estaba siendo objetivo. Después, pedí ejemplos concretos y entendí que señalaba el problema sin explicar el impacto ni sugerir un camino. Empecé a clasificar los comentarios como bloqueo, sugerencia o duda, explicando siempre el motivo. También comencé a reconocer los puntos positivos cuando tenía sentido. En unos dos meses, el tiempo promedio de ajustes por pull request bajó de tres a dos rondas. Un compañero junior comentó que las revisiones empezaron a ayudarle a comprender mejor las decisiones del proyecto.",
    "evite": [
     "Responder que los comentarios difíciles nunca ocurrieron",
     "Decir que cambiaste sin explicar cómo"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você precisou aprender algo rapidamente.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Sua autonomia para aprender e aplicar uma tecnologia em um contexto real.",
   "dicas": [
    "Diga por que precisou aprender",
    "Explique sua estratégia prática",
    "Mostre aplicação e resultado"
   ],
   "star": {
    "situacao": "O projeto precisava integrar uma fila de mensagens que eu ainda não conhecia.",
    "tarefa": "Implementar o processamento assíncrono de notificações em uma semana.",
    "acao": "Estudei a documentação, montei um protótipo local e validei o fluxo com testes de falha e reprocessamento.",
    "resultado": "A integração processou 25 mil eventos no primeiro mês com menos de 0,2% de falhas."
   },
   "resposta_modelo": "Em um projeto, precisávamos tirar o envio de notificações do fluxo síncrono porque ele aumentava o tempo de resposta da aplicação. Eu ainda não tinha trabalhado diretamente com fila de mensagens. Tive uma semana para implementar a primeira versão. Comecei pela documentação oficial e por um curso curto focado nos conceitos necessários. Em seguida, criei um protótipo local com produtor, consumidor e fila de erro. Antes de integrar ao sistema, testei mensagens duplicadas, indisponibilidade do consumidor e reprocessamento. A solução entrou em produção e reduziu o tempo da operação principal de 1,9 segundo para 600 milissegundos. No primeiro mês, processamos cerca de 25 mil eventos com menos de 0,2% de falhas, todas recuperadas automaticamente.",
   "evite": [
    "Falar só que assistiu aulas",
    "Escolher algo aprendido sem aplicação prática"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que necesitaste aprender algo rápidamente.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Tu autonomía para aprender y aplicar una tecnología en un contexto real.",
    "dicas": [
     "Di por qué necesitaste aprenderlo",
     "Explica tu estrategia práctica",
     "Muestra la aplicación y el resultado"
    ],
    "star": {
     "situacao": "El proyecto necesitaba integrar una cola de mensajes que todavía no conocía.",
     "tarefa": "Implementar el procesamiento asíncrono de notificaciones en una semana.",
     "acao": "Estudié la documentación, monté un prototipo local y validé el flujo con pruebas de fallo y reprocesamiento.",
     "resultado": "La integración procesó 25 mil eventos en el primer mes con menos del 0,2% de fallos."
    },
    "resposta_modelo": "En un proyecto, necesitábamos sacar el envío de notificaciones del flujo síncrono porque aumentaba el tiempo de respuesta de la aplicación. Aún no había trabajado directamente con una cola de mensajes. Tuve una semana para implementar la primera versión. Empecé por la documentación oficial y un curso corto centrado en los conceptos necesarios. Después, creé un prototipo local con productor, consumidor y cola de errores. Antes de integrarlo al sistema, probé mensajes duplicados, indisponibilidad del consumidor y reprocesamiento. La solución entró en producción y redujo el tiempo de la operación principal de 1,9 segundos a 600 milisegundos. En el primer mes, procesamos unos 25 mil eventos con menos del 0,2% de fallos, todos recuperados automáticamente.",
    "evite": [
     "Decir solo que viste clases",
     "Elegir algo aprendido sin aplicación práctica"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você assumiu liderança ou tomou uma iniciativa.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Se você identifica problemas e mobiliza pessoas para melhorar o trabalho.",
   "dicas": [
    "Mostre o problema observado",
    "Explique a iniciativa sem exagerar autoridade",
    "Quantifique o impacto quando possível"
   ],
   "star": {
    "situacao": "Os deploys causavam retrabalho frequente porque o time não tinha um processo padrão de validação.",
    "tarefa": "Reduzir falhas sem depender de uma mudança grande de infraestrutura.",
    "acao": "Mapeei as etapas, criei uma checklist e conduzi uma sessão curta para alinhar o time.",
    "resultado": "Os rollbacks mensais caíram de quatro para um em três meses."
   },
   "resposta_modelo": "Percebi que o time tinha vários problemas pequenos após deploys: configuração esquecida, variável de ambiente ausente e testes manuais feitos de forma diferente por cada pessoa. Não era uma demanda formal minha, mas propus mapear o processo. Conversei com desenvolvimento, QA e uma pessoa de infraestrutura para entender os pontos de falha. Com isso, criei uma checklist simples de pré-deploy e pós-deploy, incluindo validação de migrations, feature flags e métricas básicas. Também organizei uma sessão de 30 minutos para apresentar o fluxo e ouvir ajustes. Nos três meses seguintes, os rollbacks mensais caíram de quatro para um. A iniciativa não resolveu tudo, mas criou uma base comum e facilitou depois a automação de parte dessas verificações.",
   "evite": [
    "Confundir liderança com mandar nos outros",
    "Atribuir todo o resultado apenas a si"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que asumiste liderazgo o tomaste una iniciativa.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Si identificas problemas y movilizas a las personas para mejorar el trabajo.",
    "dicas": [
     "Muestra el problema observado",
     "Explica la iniciativa sin exagerar tu autoridad",
     "Cuantifica el impacto cuando sea posible"
    ],
    "star": {
     "situacao": "Los despliegues causaban retrabajo frecuente porque el equipo no tenía un proceso estándar de validación.",
     "tarefa": "Reducir fallos sin depender de un gran cambio de infraestructura.",
     "acao": "Mapeé las etapas, creé una lista de verificación y dirigí una sesión breve para alinear al equipo.",
     "resultado": "Los rollbacks mensuales bajaron de cuatro a uno en tres meses."
    },
    "resposta_modelo": "Noté que el equipo tenía varios problemas pequeños después de los despliegues: configuraciones olvidadas, variables de entorno ausentes y pruebas manuales realizadas de forma distinta por cada persona. No era una responsabilidad formal mía, pero propuse mapear el proceso. Hablé con desarrollo, QA y una persona de infraestructura para entender los puntos de fallo. Con ello, creé una lista de verificación sencilla de predespliegue y posdespliegue, que incluía la validación de migrations, feature flags y métricas básicas. También organicé una sesión de 30 minutos para presentar el flujo y escuchar ajustes. Durante los tres meses siguientes, los rollbacks mensuales bajaron de cuatro a uno. La iniciativa no resolvió todo, pero creó una base común y facilitó después la automatización de parte de estas verificaciones.",
    "evite": [
     "Confundir liderazgo con dar órdenes a los demás",
     "Atribuirte todo el resultado solo a ti"
    ]
   }
  },
  {
   "pergunta": "Conte uma vez em que você resolveu um problema técnico difícil.",
   "categoria": "história (STAR)",
   "o_que_avaliam": "Como você investiga problemas complexos, testa hipóteses e chega a uma solução confiável.",
   "dicas": [
    "Descreva o impacto do problema",
    "Mostre seu raciocínio investigativo",
    "Explique como preveniu recorrência"
   ],
   "star": {
    "situacao": "Uma aplicação apresentava erros intermitentes apenas em horários de pico.",
    "tarefa": "Encontrar a causa sem interromper o serviço para todos os usuários.",
    "acao": "Correlacionei logs, métricas e traces, reproduzi a carga e identifiquei esgotamento de conexões no banco.",
    "resultado": "A taxa de erro caiu de 3,5% para menos de 0,1% após ajustes e monitoramento."
   },
   "resposta_modelo": "Em uma aplicação de pedidos, começamos a receber erros intermitentes nos horários de pico, mas não conseguíamos reproduzir o problema em desenvolvimento. A taxa de erro chegava a 3,5% entre 12h e 14h, afetando principalmente a confirmação de pedidos. Eu reuni logs, métricas de banco e traces das requisições. Percebi que as falhas coincidiam com o limite de conexões do banco sendo atingido. Montei um teste de carga parecido com o tráfego real e confirmei a hipótese. Ajustamos o pool de conexões, corrigimos uma consulta que demorava demais e adicionamos alertas antes do limite ser alcançado. Após a publicação, a taxa de erro ficou abaixo de 0,1% e não tivemos novos picos durante o mês seguinte.",
   "evite": [
    "Pular direto para a solução sem investigação",
    "Focar só na tecnologia e esquecer o impacto"
   ],
   "es": {
    "pergunta": "Cuéntame una ocasión en la que resolviste un problema técnico difícil.",
    "categoria": "historia (STAR)",
    "o_que_avaliam": "Cómo investigas problemas complejos, pruebas hipótesis y llegas a una solución confiable.",
    "dicas": [
     "Describe el impacto del problema",
     "Muestra tu razonamiento de investigación",
     "Explica cómo evitaste que se repitiera"
    ],
    "star": {
     "situacao": "Una aplicación presentaba errores intermitentes solo en horas pico.",
     "tarefa": "Encontrar la causa sin interrumpir el servicio para todos los usuarios.",
     "acao": "Correlacioné logs, métricas y traces, reproduje la carga e identifiqué agotamiento de conexiones en la base de datos.",
     "resultado": "La tasa de errores bajó del 3,5% a menos del 0,1% tras los ajustes y la monitorización."
    },
    "resposta_modelo": "En una aplicación de pedidos, empezamos a recibir errores intermitentes en las horas pico, pero no conseguíamos reproducir el problema en desarrollo. La tasa de errores llegaba al 3,5% entre las 12 h y las 14 h, afectando principalmente la confirmación de pedidos. Reuní logs, métricas de base de datos y traces de las solicitudes. Noté que los fallos coincidían con que se alcanzaba el límite de conexiones de la base de datos. Monté una prueba de carga parecida al tráfico real y confirmé la hipótesis. Ajustamos el pool de conexiones, corregimos una consulta que tardaba demasiado y añadimos alertas antes de alcanzar el límite. Tras la publicación, la tasa de errores quedó por debajo del 0,1% y no tuvimos nuevos picos durante el mes siguiente.",
    "evite": [
     "Ir directamente a la solución sin investigar",
     "Centrarte solo en la tecnología y olvidar el impacto"
    ]
   }
  },
  {
   "pergunta": "Fale sobre você.",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer entender sua trajetória, foco técnico e aderência à vaga.",
   "dicas": [
    "Comece pelo momento profissional atual",
    "Cite tecnologias e entregas relevantes",
    "Conecte sua experiência à vaga"
   ],
   "star": null,
   "resposta_modelo": "Sou desenvolvedor full stack com cerca de três anos de experiência, atuando principalmente com JavaScript, TypeScript, React e Node.js. No meu trabalho atual, participo de um produto SaaS usado por aproximadamente 4 mil clientes, com foco em novas funcionalidades, correções em produção e melhoria da estabilidade. Recentemente, liderei a revisão de um fluxo de cadastro que reduziu erros de preenchimento em 28% e diminuiu em 20% os chamados relacionados a esse processo. Gosto de trabalhar próximo de produto e QA, porque isso evita desenvolver algo tecnicamente correto, mas pouco útil para quem usa. Estou buscando uma vaga em que eu possa aprofundar minha atuação em arquitetura e entregar funcionalidades com impacto mensurável.",
   "evite": [
    "Contar toda a vida pessoal",
    "Recitar o currículo sem relação com a vaga"
   ],
   "es": {
    "pergunta": "Háblame de ti.",
    "categoria": "clásica",
    "o_que_avaliam": "El entrevistador quiere entender tu trayectoria, enfoque técnico y adecuación al puesto.",
    "dicas": [
     "Empieza por tu momento profesional actual",
     "Menciona tecnologías y entregas relevantes",
     "Conecta tu experiencia con el puesto"
    ],
    "star": null,
    "resposta_modelo": "Soy desarrollador full stack con cerca de tres años de experiencia, trabajando principalmente con JavaScript, TypeScript, React y Node.js. En mi trabajo actual, participo en un producto SaaS utilizado por aproximadamente 4 mil clientes, con enfoque en nuevas funcionalidades, correcciones en producción y mejora de la estabilidad. Recientemente, lideré la revisión de un flujo de registro que redujo los errores de cumplimentación en un 28% y disminuyó en un 20% los tickets relacionados con ese proceso. Me gusta trabajar cerca de producto y QA, porque eso evita desarrollar algo técnicamente correcto, pero poco útil para quien lo usa. Busco un puesto en el que pueda profundizar mi trabajo en arquitectura y entregar funcionalidades con impacto medible.",
    "evite": [
     "Contar toda tu vida personal",
     "Recitar el currículum sin relación con el puesto"
    ]
   }
  },
  {
   "pergunta": "Por que quer trabalhar aqui?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer descobrir se você pesquisou a empresa e tem uma motivação alinhada ao contexto da vaga.",
   "dicas": [
    "Pesquise produto e desafios da empresa",
    "Relacione a vaga à sua experiência",
    "Seja específico sem elogios vazios"
   ],
   "star": null,
   "resposta_modelo": "Quero trabalhar aqui porque vejo uma combinação interessante entre o desafio técnico da vaga e o impacto do produto. Pelo que pesquisei, a empresa está em uma fase de crescimento e precisa manter velocidade de entrega sem perder qualidade, que é um tipo de cenário em que já atuei. No meu trabalho atual, ajudamos a reduzir o tempo médio de deploy de duas horas para cerca de 35 minutos, automatizando validações e melhorando a comunicação entre desenvolvimento e QA. Também me chamou atenção o foco da vaga em colaboração entre times e evolução contínua do produto. Eu busco um ambiente em que possa contribuir com experiência prática em desenvolvimento web, aprender com pessoas mais experientes e acompanhar de perto o resultado das entregas para os usuários.",
   "evite": [
    "Dizer apenas que a empresa é famosa",
    "Usar uma resposta genérica para qualquer empresa"
   ],
   "es": {
    "pergunta": "¿Por qué quieres trabajar aquí?",
    "categoria": "clásica",
    "o_que_avaliam": "La persona entrevistadora quiere descubrir si investigaste la empresa y tienes una motivación alineada con el contexto de la vacante.",
    "dicas": [
     "Investiga el producto y los desafíos de la empresa",
     "Relaciona la vacante con tu experiencia",
     "Sé específico sin elogios vacíos"
    ],
    "star": null,
    "resposta_modelo": "Quiero trabajar aquí porque veo una combinación interesante entre el desafío técnico de la vacante y el impacto del producto. Por lo que investigué, la empresa está en una fase de crecimiento y necesita mantener la velocidad de entrega sin perder calidad, que es un tipo de escenario en el que ya he trabajado. En mi trabajo actual, ayudamos a reducir el tiempo medio de despliegue de dos horas a unos 35 minutos, automatizando validaciones y mejorando la comunicación entre desarrollo y QA. También me llamó la atención el enfoque de la vacante en la colaboración entre equipos y la evolución continua del producto. Busco un entorno en el que pueda contribuir con experiencia práctica en desarrollo web, aprender de personas más experimentadas y seguir de cerca el resultado de las entregas para los usuarios.",
    "evite": [
     "Decir solo que la empresa es famosa",
     "Usar una respuesta genérica para cualquier empresa"
    ]
   }
  },
  {
   "pergunta": "Qual é seu ponto fraco?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer avaliar autoconhecimento, maturidade e sua capacidade de melhorar comportamentos.",
   "dicas": [
    "Escolha um ponto real e gerenciável",
    "Mostre ações concretas de melhoria",
    "Não transforme qualidade em falso defeito"
   ],
   "star": null,
   "resposta_modelo": "Um ponto que venho trabalhando é a tendência de tentar resolver sozinho um problema por tempo demais antes de pedir ajuda. No início da minha carreira, eu associava pedir apoio a não dominar o assunto, então às vezes gastava horas investigando algo que outra pessoa poderia contextualizar em poucos minutos. Hoje eu estabeleço um limite: se, após cerca de 40 minutos de investigação estruturada, eu não avanço, organizo o que já testei e peço ajuda com uma pergunta objetiva. Isso melhorou bastante minha produtividade e também a comunicação com o time. Em um incidente recente, essa prática ajudou a identificar uma configuração incorreta em menos de uma hora, evitando que o problema se prolongasse durante o horário de maior uso.",
   "evite": [
    "Responder que não tem defeitos",
    "Citar algo grave sem mostrar evolução"
   ],
   "es": {
    "pergunta": "¿Cuál es tu punto débil?",
    "categoria": "clásica",
    "o_que_avaliam": "El entrevistador quiere evaluar tu autoconocimiento, madurez y capacidad para mejorar comportamientos.",
    "dicas": [
     "Elige un punto real y manejable",
     "Muestra acciones concretas de mejora",
     "No conviertas una cualidad en un defecto falso"
    ],
    "star": null,
    "resposta_modelo": "Un punto en el que he estado trabajando es la tendencia a intentar resolver un problema solo durante demasiado tiempo antes de pedir ayuda. Al inicio de mi carrera, asociaba pedir apoyo con no dominar el tema, así que a veces dedicaba horas a investigar algo que otra persona podía contextualizar en pocos minutos. Hoy establezco un límite: si, después de unos 40 minutos de investigación estructurada, no avanzo, organizo lo que ya probé y pido ayuda con una pregunta concreta. Esto mejoró mucho mi productividad y también la comunicación con el equipo. En un incidente reciente, esta práctica ayudó a identificar una configuración incorrecta en menos de una hora, evitando que el problema se prolongara durante el horario de mayor uso.",
    "evite": [
     "Responder que no tienes defectos",
     "Mencionar algo grave sin mostrar evolución"
    ]
   }
  },
  {
   "pergunta": "Onde se vê em 5 anos?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer entender suas ambições e se elas são compatíveis com as possibilidades da empresa.",
   "dicas": [
    "Mostre direção, não um cargo inflexível",
    "Inclua evolução técnica e colaboração",
    "Conecte seu plano ao impacto no produto"
   ],
   "star": null,
   "resposta_modelo": "Em cinco anos, quero ser uma pessoa de referência técnica em um time de produto, capaz de transformar problemas de negócio em soluções simples, confiáveis e bem mantidas. Tenho interesse em evoluir para um nível sênior, principalmente fortalecendo conhecimentos em arquitetura, observabilidade, segurança e decisões de escalabilidade. Também quero desenvolver a parte de colaboração: fazer boas revisões de código, apoiar pessoas mais novas e ajudar o time a entregar com previsibilidade. Não vejo esse objetivo apenas como uma mudança de título. Para mim, significa assumir problemas mais amplos e gerar impacto mensurável, como reduzir incidentes, melhorar desempenho e encurtar o ciclo entre uma necessidade do usuário e uma funcionalidade em produção. Quero construir esse caminho contribuindo de forma consistente no dia a dia.",
   "evite": [
    "Exigir promoção em prazo fixo",
    "Dar uma resposta sem objetivo profissional"
   ],
   "es": {
    "pergunta": "¿Dónde te ves en 5 años?",
    "categoria": "clásica",
    "o_que_avaliam": "La persona entrevistadora quiere entender tus ambiciones y si son compatibles con las posibilidades de la empresa.",
    "dicas": [
     "Muestra dirección, no un cargo inflexible",
     "Incluye evolución técnica y colaboración",
     "Conecta tu plan con el impacto en el producto"
    ],
    "star": null,
    "resposta_modelo": "En cinco años, quiero ser una persona de referencia técnica en un equipo de producto, capaz de transformar problemas de negocio en soluciones simples, confiables y bien mantenidas. Me interesa evolucionar hacia un nivel sénior, sobre todo reforzando conocimientos en arquitectura, observabilidad, seguridad y decisiones de escalabilidad. También quiero desarrollar la parte de colaboración: hacer buenas revisiones de código, apoyar a personas más nuevas y ayudar al equipo a entregar con previsibilidad. No veo este objetivo solo como un cambio de título. Para mí, significa asumir problemas más amplios y generar un impacto medible, como reducir incidentes, mejorar el rendimiento y acortar el ciclo entre una necesidad del usuario y una funcionalidad en producción. Quiero construir este camino contribuyendo de forma constante en el día a día.",
    "evite": [
     "Exigir un ascenso en un plazo fijo",
     "Dar una respuesta sin objetivo profesional"
    ]
   }
  },
  {
   "pergunta": "Por que quer sair do emprego atual ou mudar de área?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer entender sua motivação, postura profissional e se a mudança é consciente.",
   "dicas": [
    "Fale do que busca, não do que odeia",
    "Mantenha respeito pela empresa atual",
    "Relacione a mudança ao próximo desafio"
   ],
   "star": null,
   "resposta_modelo": "Aprendi bastante no meu emprego atual, especialmente sobre manutenção de sistemas em produção, comunicação com suporte e entregas em ciclos curtos. Neste momento, porém, sinto que o produto e a estrutura do time oferecem menos espaço para os desafios que quero desenvolver, como participar mais de decisões de arquitetura e trabalhar com uma base técnica mais ampla. Não é uma saída motivada por conflito; tenho uma boa relação com o time e quero fazer uma transição responsável, documentando o que estiver sob minha responsabilidade. Estou buscando uma oportunidade em que eu possa continuar entregando com autonomia, mas também aprender em um ambiente com desafios diferentes. A vaga parece alinhada porque envolve produto em evolução, colaboração entre áreas e uma stack próxima da que venho usando.",
   "evite": [
    "Falar mal de gestores ou colegas",
    "Focar somente em salário ou benefícios"
   ],
   "es": {
    "pergunta": "¿Por qué quieres salir de tu empleo actual o cambiar de área?",
    "categoria": "clásica",
    "o_que_avaliam": "El entrevistador quiere entender tu motivación, actitud profesional y si el cambio es consciente.",
    "dicas": [
     "Habla de lo que buscas, no de lo que odias",
     "Mantén el respeto por la empresa actual",
     "Relaciona el cambio con el siguiente desafío"
    ],
    "star": null,
    "resposta_modelo": "He aprendido mucho en mi empleo actual, especialmente sobre mantenimiento de sistemas en producción, comunicación con soporte y entregas en ciclos cortos. Sin embargo, en este momento siento que el producto y la estructura del equipo ofrecen menos espacio para los desafíos que quiero desarrollar, como participar más en decisiones de arquitectura y trabajar con una base técnica más amplia. No es una salida motivada por un conflicto; tengo una buena relación con el equipo y quiero hacer una transición responsable, documentando lo que esté bajo mi responsabilidad. Busco una oportunidad en la que pueda seguir entregando con autonomía, pero también aprender en un entorno con desafíos diferentes. El puesto parece alineado porque implica un producto en evolución, colaboración entre áreas y una stack similar a la que he estado utilizando.",
    "evite": [
     "Hablar mal de responsables o compañeros",
     "Centrarte solo en el salario o los beneficios"
    ]
   }
  },
  {
   "pergunta": "Qual é sua pretensão salarial?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer verificar se suas expectativas estão dentro da faixa e se você negocia com clareza.",
   "dicas": [
    "Pesquise a faixa do mercado",
    "Informe um intervalo realista",
    "Considere remuneração total e escopo"
   ],
   "star": null,
   "resposta_modelo": "Considerando minha experiência com desenvolvimento full stack, o escopo da vaga e as faixas que pesquisei para posições semelhantes, busco uma remuneração entre R$ X e R$ Y mensais (troque pela faixa que você pesquisou) no regime CLT. Estou aberto a conversar, porque também considero fatores como desafios técnicos, plano de desenvolvimento, benefícios e modelo de trabalho. Meu principal critério é que exista compatibilidade entre a responsabilidade esperada, o nível da posição e a remuneração total. Caso a empresa já tenha uma faixa definida para a vaga, fico à vontade para entender melhor e avaliar se estamos próximos. Tenho interesse real na oportunidade, então prefiro conduzir essa conversa de forma transparente e baseada no escopo que discutimos.",
   "evite": [
    "Responder sem pesquisar uma faixa",
    "Dar um número inflexível sem contexto"
   ],
   "es": {
    "pergunta": "¿Cuál es tu expectativa salarial?",
    "categoria": "clásica",
    "o_que_avaliam": "La persona entrevistadora quiere verificar si tus expectativas están dentro del rango y si negocias con claridad.",
    "dicas": [
     "Investiga el rango de mercado",
     "Indica un intervalo realista",
     "Considera la remuneración total y el alcance"
    ],
    "star": null,
    "resposta_modelo": "Considerando mi experiencia en desarrollo full stack, el alcance de la vacante y los rangos que investigué para puestos similares, busco una remuneración de entre R$ X y R$ Y mensuales (sustituye por el rango que investigaste) bajo contrato CLT. Estoy abierto a conversarlo, porque también considero factores como los desafíos técnicos, el plan de desarrollo, los beneficios y el modelo de trabajo. Mi criterio principal es que exista compatibilidad entre la responsabilidad esperada, el nivel del puesto y la remuneración total. Si la empresa ya tiene un rango definido para la vacante, estaré encantado de entenderlo mejor y evaluar si estamos cerca. Tengo un interés real en la oportunidad, así que prefiero llevar esta conversación de forma transparente y basándome en el alcance que hablamos.",
    "evite": [
     "Responder sin investigar un rango",
     "Dar una cifra inflexible sin contexto"
    ]
   }
  },
  {
   "pergunta": "De qual projeto você mais se orgulha?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer avaliar impacto, profundidade técnica, colaboração e senso de responsabilidade.",
   "dicas": [
    "Escolha um projeto com problema claro",
    "Explique sua contribuição específica",
    "Quantifique o resultado alcançado"
   ],
   "star": {
    "situacao": "O checkout de um produto SaaS apresentava falhas intermitentes e gerava muitos chamados ao suporte.",
    "tarefa": "Investigar a causa, reduzir os erros e liberar uma solução sem interromper vendas.",
    "acao": "Analisei logs, reproduzi o problema, ajustei integrações assíncronas, incluí monitoramento e trabalhei com QA e produto na validação.",
    "resultado": "A taxa de falhas caiu de 3,8% para 0,7% e os chamados sobre pagamento reduziram 42% em dois meses."
   },
   "resposta_modelo": "O projeto de que mais me orgulho foi a estabilização do checkout de uma plataforma SaaS. Tínhamos uma taxa de falha de 3,8% nas tentativas de pagamento e o suporte recebia muitos chamados, principalmente em horários de pico. Minha responsabilidade foi investigar o problema e coordenar a correção com outro desenvolvedor, QA e produto. Analisei logs e métricas, reproduzi cenários de timeout e identificamos que a integração assíncrona com o provedor não tratava bem respostas duplicadas. Implementamos idempotência, novas tentativas controladas e alertas para erros críticos. Também criamos testes de integração para os fluxos principais. Depois da entrega, a taxa de falha caiu para 0,7% e os chamados relacionados a pagamento reduziram 42% em dois meses. Foi importante porque combinou investigação técnica, impacto direto no negócio e trabalho em equipe.",
   "evite": [
    "Atribuir todo o mérito só a si",
    "Explicar tecnologia sem mostrar impacto"
   ],
   "es": {
    "pergunta": "¿De qué proyecto te sientes más orgulloso?",
    "categoria": "clásica",
    "o_que_avaliam": "El entrevistador quiere evaluar impacto, profundidad técnica, colaboración y sentido de responsabilidad.",
    "dicas": [
     "Elige un proyecto con un problema claro",
     "Explica tu contribución específica",
     "Cuantifica el resultado alcanzado"
    ],
    "star": {
     "situacao": "El checkout de un producto SaaS presentaba fallos intermitentes y generaba muchos tickets al soporte.",
     "tarefa": "Investigar la causa, reducir los errores y lanzar una solución sin interrumpir las ventas.",
     "acao": "Analicé logs, reproduje el problema, ajusté integraciones asíncronas, añadí monitorización y trabajé con QA y producto en la validación.",
     "resultado": "La tasa de fallos bajó del 3,8% al 0,7% y los tickets sobre pagos se redujeron un 42% en dos meses."
    },
    "resposta_modelo": "El proyecto del que más me enorgullezco fue la estabilización del checkout de una plataforma SaaS. Teníamos una tasa de fallo del 3,8% en los intentos de pago y soporte recibía muchos tickets, principalmente en horarios pico. Mi responsabilidad fue investigar el problema y coordinar la corrección con otro desarrollador, QA y producto. Analicé logs y métricas, reproduje escenarios de timeout e identificamos que la integración asíncrona con el proveedor no gestionaba bien las respuestas duplicadas. Implementamos idempotencia, reintentos controlados y alertas para errores críticos. También creamos pruebas de integración para los flujos principales. Después de la entrega, la tasa de fallo bajó al 0,7% y los tickets relacionados con pagos se redujeron un 42% en dos meses. Fue importante porque combinó investigación técnica, impacto directo en el negocio y trabajo en equipo.",
    "evite": [
     "Atribuirte todo el mérito solo a ti",
     "Explicar tecnología sin mostrar impacto"
    ]
   }
  },
  {
   "pergunta": "Que perguntas você tem para nós?",
   "categoria": "clássica",
   "o_que_avaliam": "O entrevistador quer descobrir seu interesse pela oportunidade e sua capacidade de avaliar o ambiente de trabalho.",
   "dicas": [
    "Pergunte sobre desafios reais da vaga",
    "Explore expectativas dos primeiros meses",
    "Busque entender time e processo técnico"
   ],
   "star": null,
   "resposta_modelo": "Tenho algumas perguntas para entender melhor como eu poderia contribuir. Quais são os principais problemas técnicos ou de produto que essa pessoa deverá enfrentar nos primeiros 90 dias? Como o time define prioridades e equilibra entrega de funcionalidades, correção de bugs e redução de dívida técnica? Também gostaria de saber como funciona o processo de code review e quais práticas usam para garantir qualidade antes de uma mudança chegar à produção. Por fim, como vocês avaliam que uma pessoa está indo bem nessa posição depois dos primeiros seis meses? Essas respostas me ajudam a entender as expectativas reais da vaga, a dinâmica de colaboração e onde minha experiência com manutenção de sistemas, testes e entregas iterativas pode gerar mais valor desde o início.",
   "evite": [
    "Dizer que não tem perguntas",
    "Perguntar apenas sobre férias e benefícios logo no início"
   ],
   "es": {
    "pergunta": "¿Qué preguntas tienes para nosotros?",
    "categoria": "clásica",
    "o_que_avaliam": "La persona entrevistadora quiere descubrir tu interés por la oportunidad y tu capacidad para evaluar el entorno de trabajo.",
    "dicas": [
     "Pregunta sobre los desafíos reales de la vacante",
     "Explora las expectativas de los primeros meses",
     "Busca entender el equipo y el proceso técnico"
    ],
    "star": null,
    "resposta_modelo": "Tengo algunas preguntas para entender mejor cómo podría contribuir. ¿Cuáles son los principales problemas técnicos o de producto que esta persona deberá afrontar en los primeros 90 días? ¿Cómo define el equipo las prioridades y equilibra la entrega de funcionalidades, la corrección de bugs y la reducción de deuda técnica? También me gustaría saber cómo funciona el proceso de code review y qué prácticas utilizan para garantizar la calidad antes de que un cambio llegue a producción. Por último, ¿cómo evalúan que una persona está teniendo un buen desempeño en este puesto después de los primeros seis meses? Estas respuestas me ayudan a entender las expectativas reales de la vacante, la dinámica de colaboración y dónde mi experiencia con mantenimiento de sistemas, pruebas y entregas iterativas puede generar más valor desde el inicio.",
    "evite": [
     "Decir que no tienes preguntas",
     "Preguntar solo por vacaciones y beneficios desde el principio"
    ]
   }
  }
 ]
};
