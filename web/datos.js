// Generado por exportar_web.py desde datos/: no editar a mano.
// Para cambiarlo, edita datos/ y vuelve a correr: python3 exportar_web.py
window.DATOS = {
 "problemas": [
  {
   "titulo": "FizzBuzz",
   "nivel": "fácil",
   "nombre_funcion": "fizzbuzz",
   "firma": "def fizzbuzz(n):",
   "enunciado": "Retorne uma lista de strings de 1 até n. Múltiplos de 3 viram 'Fizz', de 5 viram 'Buzz', de ambos viram 'FizzBuzz'; os demais viram o próprio número em texto.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      0
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
    ],
    [
     [
      2
     ],
     "sha256:cc3f2a1ffd63c4db19e0114b93a94b774e4a2d07a2a5ec5b193303ac1387d633"
    ],
    [
     [
      16
     ],
     "sha256:3a24bf6871f16a05b3cfe5d9930723cf4ff05b880066ae7eaa31da587d4162b5"
    ],
    [
     [
      30
     ],
     "sha256:ed6fc1ae79fdb6f2551124b70db00e12f51b28e51b936f9251b6421ef6aa576e"
    ]
   ],
   "pistas": [
    "Teste primeiro o caso 'divisível por 15', senão ele nunca é alcançado.",
    "Use o operador % (resto) e str(i) para os outros números."
   ],
   "es": {
    "titulo": "FizzBuzz",
    "enunciado": "Devuelve una lista de cadenas de 1 a n. Los múltiplos de 3 se convierten en 'Fizz', los de 5 en 'Buzz' y los de ambos en 'FizzBuzz'; los demás se convierten en el propio número como texto.",
    "pistas": [
     "Prueba primero el caso 'divisible por 15'; de lo contrario, nunca se alcanza.",
     "Usa el operador % (resto) y str(i) para los demás números."
    ]
   }
  },
  {
   "titulo": "Inverter string",
   "nivel": "fácil",
   "nombre_funcion": "invertir",
   "firma": "def invertir(s):",
   "enunciado": "Retorne a string s invertida, SEM usar s[::-1] nem reversed() (o entrevistador quer ver o algoritmo).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "ab cd!"
     ],
     "sha256:c4bccb79cb285805f1ea5ea34330c3d75f2bd016c18cf93923074e6341365d29"
    ],
    [
     [
      "aaaa"
     ],
     "sha256:a9b2a5f5288586200b638cdc78ad3d031463b8ed535a19c879208f20087f259e"
    ],
    [
     [
      "racecar"
     ],
     "sha256:04d3824f447c2858487a7ae12892a216576cc6ddaeb0379864318ba8a9df9db0"
    ],
    [
     [
      "12345"
     ],
     "sha256:64c705d7bf7296a5addefa82eae26f686ea203176a0a6fd839e5cd56703b6b5e"
    ]
   ],
   "pistas": [
    "Converta para lista e use dois ponteiros: um no começo e outro no fim.",
    "Troque os caracteres e aproxime os ponteiros até eles se cruzarem."
   ],
   "es": {
    "titulo": "Invertir cadena",
    "enunciado": "Devuelve la cadena s invertida, SIN usar s[::-1] ni reversed() (el entrevistador quiere ver el algoritmo).",
    "pistas": [
     "Convierte a lista y usa dos punteros: uno al inicio y otro al final.",
     "Intercambia los caracteres y acerca los punteros hasta que se crucen."
    ]
   }
  },
  {
   "titulo": "Palíndromo",
   "nivel": "fácil",
   "nombre_funcion": "es_palindromo",
   "firma": "def es_palindromo(s):",
   "enunciado": "Retorne True se s for palíndromo considerando só letras e números e ignorando maiúsculas. Ex.: 'A man, a plan, a canal: Panama' -> True.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      ".,."
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "a"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "1, A--a, 1"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "ab!ca"
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ]
   ],
   "pistas": [
    "Filtre com c.isalnum() e normalize com c.lower().",
    "Dois ponteiros evitam criar uma string nova (espaço O(1))."
   ],
   "es": {
    "titulo": "Palíndromo",
    "enunciado": "Retorna True si s es un palíndromo considerando solo letras y números e ignorando mayúsculas. Ej.: 'A man, a plan, a canal: Panama' -> True.",
    "pistas": [
     "Filtra con c.isalnum() y normaliza con c.lower().",
     "Dos punteros evitan crear una cadena nueva (espacio O(1))."
    ]
   }
  },
  {
   "titulo": "Two Sum",
   "nivel": "fácil",
   "nombre_funcion": "two_sum",
   "firma": "def two_sum(numeros, objetivo):",
   "enunciado": "Dada a lista numeros e um inteiro objetivo, retorne os índices [i, j] (i < j) dos dois números que somam objetivo. Sempre existe exatamente uma resposta.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       -5,
       -7
      ],
      -12
     ],
     "sha256:463f2998327eb3a694145e6014444480b2235be84aa6cfd57871cc64f1cd816c"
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
     "sha256:a6e8b1626f61876aee3c4e3bbb807e3163cc8e8f13c04eb40c91609404579cb6"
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
     "sha256:2335c54ffe3749ceafac20eea51040b4fa52beab7682f26d5d1bb75d1878478b"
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
     "sha256:a6e8b1626f61876aee3c4e3bbb807e3163cc8e8f13c04eb40c91609404579cb6"
    ]
   ],
   "pistas": [
    "A força bruta com dois laços é O(n²). Dá para fazer em uma passada.",
    "Guarde num dicionário {valor: índice} e procure objetivo - num antes de inserir."
   ],
   "es": {
    "titulo": "Two Sum",
    "enunciado": "Dada la lista numeros y un entero objetivo, devuelve los índices [i, j] (i < j) de los dos números cuya suma es objetivo. Siempre existe exactamente una respuesta.",
    "pistas": [
     "La fuerza bruta con dos bucles es O(n²). Se puede hacer en una sola pasada.",
     "Guarda en un diccionario {valor: índice} y busca objetivo - num antes de insertarlo."
    ]
   }
  },
  {
   "titulo": "Anagramas",
   "nivel": "fácil",
   "nombre_funcion": "son_anagramas",
   "firma": "def son_anagramas(a, b):",
   "enunciado": "Retorne True se as strings a e b forem anagramas (mesmas letras, mesmas quantidades).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "a",
      "aa"
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ],
    [
     [
      "banana",
      "aaabnn"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "aabc",
      "abbc"
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ],
    [
     [
      "Aa",
      "aA"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ]
   ],
   "pistas": [
    "Se os tamanhos forem diferentes, já é False.",
    "Conte as letras com um dicionário (ou collections.Counter) e compare."
   ],
   "es": {
    "titulo": "Anagramas",
    "enunciado": "Devuelve True si las cadenas a y b son anagramas (mismas letras, mismas cantidades).",
    "pistas": [
     "Si las longitudes son diferentes, ya es False.",
     "Cuenta las letras con un diccionario (o collections.Counter) y compara."
    ]
   }
  },
  {
   "titulo": "Primeiro caractere não repetido",
   "nivel": "fácil",
   "nombre_funcion": "primero_unico",
   "firma": "def primero_unico(s):",
   "enunciado": "Retorne o índice do primeiro caractere de s que aparece uma única vez, ou -1 se não existir.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "aa"
     ],
     "sha256:1bad6b8cf97131fceab8543e81f7757195fbb1d36b376ee994ad1cf17699c464"
    ],
    [
     [
      "aabbccd"
     ],
     "sha256:e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683"
    ],
    [
     [
      "aA"
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      "swiss"
     ],
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ]
   ],
   "pistas": [
    "Faça duas passadas: uma para contar, outra para achar.",
    "Na segunda passada, retorne o primeiro índice cuja contagem é 1."
   ],
   "es": {
    "titulo": "Primer carácter no repetido",
    "enunciado": "Devuelve el índice del primer carácter de s que aparece una única vez, o -1 si no existe.",
    "pistas": [
     "Haz dos recorridos: uno para contar y otro para encontrar.",
     "En el segundo recorrido, devuelve el primer índice cuya cantidad sea 1."
    ]
   }
  },
  {
   "titulo": "Busca binária",
   "nivel": "médio",
   "nombre_funcion": "busqueda_binaria",
   "firma": "def busqueda_binaria(numeros, objetivo):",
   "enunciado": "numeros está ordenada em ordem crescente e sem repetidos. Retorne o índice de objetivo ou -1. Exigência: O(log n).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       0
      ],
      1
     ],
     "sha256:1bad6b8cf97131fceab8543e81f7757195fbb1d36b376ee994ad1cf17699c464"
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
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:1bad6b8cf97131fceab8543e81f7757195fbb1d36b376ee994ad1cf17699c464"
    ]
   ],
   "pistas": [
    "Mantenha esq e dir; o meio é (esq + dir) // 2.",
    "Use while esq <= dir e mova esq = meio + 1 ou dir = meio - 1."
   ],
   "es": {
    "titulo": "Búsqueda binaria",
    "enunciado": "numeros está ordenada de forma ascendente y sin repetidos. Devuelve el índice de objetivo o -1. Requisito: O(log n).",
    "pistas": [
     "Mantén esq y dir; el medio es (esq + dir) // 2.",
     "Usa while esq <= dir y mueve esq = medio + 1 o dir = medio - 1."
    ]
   }
  },
  {
   "titulo": "Parênteses válidos",
   "nivel": "médio",
   "nombre_funcion": "parentesis_validos",
   "firma": "def parentesis_validos(s):",
   "enunciado": "s contém só '()[]{}'. Retorne True se todo símbolo aberto é fechado pelo mesmo tipo e na ordem certa.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "["
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ],
    [
     [
      "((()))"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "([{}])"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "({[})]"
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ]
   ],
   "pistas": [
    "Pense numa pilha: o último aberto tem que ser o primeiro fechado.",
    "Use um dicionário {')': '(', ...}. No fim, a pilha precisa estar vazia."
   ],
   "es": {
    "titulo": "Paréntesis válidos",
    "enunciado": "s contiene solo '()[]{}'. Devuelve True si cada símbolo abierto se cierra con el mismo tipo y en el orden correcto.",
    "pistas": [
     "Piensa en una pila: el último abierto debe ser el primero en cerrarse.",
     "Usa un diccionario {')': '(', ...}. Al final, la pila debe estar vacía."
    ]
   }
  },
  {
   "titulo": "Fibonacci",
   "nivel": "médio",
   "nombre_funcion": "fibonacci",
   "firma": "def fibonacci(n):",
   "enunciado": "Retorne o n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Precisa funcionar rápido para n=70 (a recursão ingênua é lenta demais).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      3
     ],
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
    ],
    [
     [
      4
     ],
     "sha256:4e07408562bedb8b60ce05c1decfe3ad16b72230967de01f640b7e4729b49fce"
    ],
    [
     [
      50
     ],
     "sha256:124d5d90a650dbf4964dd44649ff4149f6390b4b8d20fc842acbade38d09791b"
    ],
    [
     [
      69
     ],
     "sha256:7a51ab353ad81771ff0119fbdb8f8634da8a2e25dde3687abed40feba74e1381"
    ]
   ],
   "pistas": [
    "A recursão simples recalcula tudo: O(2^n). Guarde resultados (memoização) ou itere.",
    "Basta guardar os dois últimos valores: a, b = b, a + b."
   ],
   "es": {
    "titulo": "Fibonacci",
    "enunciado": "Retorna el n-ésimo número de Fibonacci (fib(0)=0, fib(1)=1). Debe funcionar rápido para n=70 (la recursión ingenua es demasiado lenta).",
    "pistas": [
     "La recursión simple recalcula todo: O(2^n). Guarda resultados (memoización) o itera.",
     "Basta con guardar los dos últimos valores: a, b = b, a + b."
    ]
   }
  },
  {
   "titulo": "Mesclar listas ordenadas",
   "nivel": "médio",
   "nombre_funcion": "fusionar",
   "firma": "def fusionar(a, b):",
   "enunciado": "a e b estão ordenadas. Retorne uma nova lista ordenada com todos os elementos, sem usar sort()/sorted() (é o passo do merge sort).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [],
      [
       -3,
       -2
      ]
     ],
     "sha256:a2adc1c2d63a723bd9388faa56944ff916c94b14598af79d56c186508fb7f271"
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
     "sha256:e61b9f584dbe27741cef6e9ee440831d7d94470c0871b0871541f0308916efea"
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
     "sha256:92f52bcb7ca310069b8ea6be6f4e3a760d645c42a0e04f23e9f4cc508e52079b"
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
     "sha256:ef58d7c6937c627ace93d94e1045c06ff884c23bbb9f4aa5c1bb276842be4629"
    ]
   ],
   "pistas": [
    "Use um índice para cada lista e vá pegando o menor dos dois.",
    "Quando uma acabar, acrescente o resto da outra de uma vez."
   ],
   "es": {
    "titulo": "Combinar listas ordenadas",
    "enunciado": "a y b están ordenadas. Devuelve una nueva lista ordenada con todos los elementos, sin usar sort()/sorted() (es el paso de merge sort).",
    "pistas": [
     "Usa un índice para cada lista y ve tomando el menor de los dos.",
     "Cuando una termine, añade el resto de la otra de una vez."
    ]
   }
  },
  {
   "titulo": "Maior soma de subarray (Kadane)",
   "nivel": "difícil",
   "nombre_funcion": "mayor_subarray",
   "firma": "def mayor_subarray(numeros):",
   "enunciado": "Retorne a maior soma possível de um subarray contínuo e não vazio de numeros. Meta: O(n).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      [
       -2,
       0,
       -1
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:6f4b6612125fb3a0daecd2799dfd6c9c299424fd920f9b308110a2c1fbd8f443"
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
     "sha256:e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683"
    ]
   ],
   "pistas": [
    "Para cada posição: vale mais continuar o subarray anterior ou começar de novo aqui?",
    "atual = max(num, atual + num); melhor = max(melhor, atual). Cuidado com tudo negativo."
   ],
   "es": {
    "titulo": "Máxima suma de subarray (Kadane)",
    "enunciado": "Devuelve la mayor suma posible de un subarray continuo y no vacío de numeros. Objetivo: O(n).",
    "pistas": [
     "Para cada posición: ¿conviene más continuar el subarray anterior o comenzar de nuevo aquí?",
     "atual = max(num, atual + num); melhor = max(melhor, atual). Ten cuidado con todos los valores negativos."
    ]
   }
  },
  {
   "titulo": "Rotacionar matriz",
   "nivel": "difícil",
   "nombre_funcion": "rotar",
   "firma": "def rotar(matriz):",
   "enunciado": "Recebe uma matriz quadrada n x n (lista de listas) e retorna-a girada 90° no sentido horário.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      []
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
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
     "sha256:e3c7b18aa5ecad17efd6d8986b886d300fc13c24eda761ff5c22f8db33e76df0"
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
     "sha256:7cd3acaf890021ca0b63b1648123d2ddd221c0c0fa99380810b51593beeb402f"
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
     "sha256:6a11635323cb89294761c9f789d566636bb07ce975b79aeee009a1132154fe2e"
    ]
   ],
   "pistas": [
    "Girar 90° horário = transpor (linha vira coluna) e depois inverter cada linha.",
    "Transpor: troque m[i][j] com m[j][i] só para j > i."
   ],
   "es": {
    "titulo": "Rotar matriz",
    "enunciado": "Recibe una matriz cuadrada n x n (lista de listas) y la devuelve rotada 90° en el sentido horario.",
    "pistas": [
     "Rotar 90° en sentido horario = transponer (fila pasa a ser columna) y luego invertir cada fila.",
     "Transponer: intercambia m[i][j] con m[j][i] solo para j > i."
    ]
   }
  },
  {
   "titulo": "Maior substring sem repetição",
   "nivel": "difícil",
   "nombre_funcion": "mayor_sin_repeticion",
   "firma": "def mayor_sin_repeticion(s):",
   "enunciado": "Retorne o tamanho da maior substring de s que não tem caracteres repetidos.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "tmmzuxt"
     ],
     "sha256:ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d"
    ],
    [
     [
      "anviaj"
     ],
     "sha256:ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d"
    ],
    [
     [
      " "
     ],
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ],
    [
     [
      "abcdeafghij"
     ],
     "sha256:4a44dc15364204a80fe80e9039455cc1608281820fe2b24f1e5233ade6af1dd5"
    ]
   ],
   "pistas": [
    "Técnica da janela deslizante: dois ponteiros marcando o começo e o fim da janela.",
    "Guarde a última posição de cada caractere; ao repetir, pule o início para depois dela."
   ],
   "es": {
    "titulo": "Subcadena más larga sin repeticiones",
    "enunciado": "Devuelve la longitud de la subcadena más larga de s que no tiene caracteres repetidos.",
    "pistas": [
     "Técnica de ventana deslizante: dos punteros que marcan el inicio y el final de la ventana.",
     "Guarda la última posición de cada carácter; al repetirse, salta el inicio hasta después de ella."
    ]
   }
  },
  {
   "titulo": "Agrupar anagramas",
   "nivel": "médio",
   "nombre_funcion": "agrupar_anagramas",
   "firma": "def agrupar_anagramas(palabras: list[str]) -> list[list[str]]:",
   "enunciado": "Dada uma lista de palabras, agrupe as palabras que são anagramas entre si. Retorne cada grupo ordenado alfabeticamente e a lista de grupos ordenada pelo primeiro elemento de cada grupo. Considere letras minúsculas.",
   "pruebas": [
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
     "sha256:5482bfa5ae47d1c709aa2ec9b203e25f7ad136d7100c870cc149c85251d7f34d"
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
     "sha256:3a56ddda1ddc0c01fe92a652d809d3f30e59c5e2ce2afb69eb4666ec04a66e18"
    ],
    [
     [
      [
       "z",
       "y",
       "x"
      ]
     ],
     "sha256:27429f0d189778147175aa015a23cd12ff5ea7b8a166e2365cf8aa38a13f41b8"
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
     "sha256:d0210a564d27976f6bcb727c93e32829e5f00c3936456ab06891bc36d4fc6984"
    ]
   ],
   "pistas": [
    "Uma palavra e qualquer um de seus anagramas têm as mesmas letras após serem ordenadas.",
    "Use a representação ordenada das letras como chave de um dicionário e, ao final, ordene os grupos para garantir uma saída determinística."
   ],
   "es": {
    "titulo": "Agrupar anagramas",
    "enunciado": "Dada una lista de palabras, agrupa las palabras que son anagramas entre sí. Devuelve cada grupo ordenado alfabéticamente y la lista de grupos ordenada por el primer elemento de cada grupo. Considera letras minúsculas.",
    "pistas": [
     "Una palabra y cualquiera de sus anagramas tienen las mismas letras después de ordenarlas.",
     "Usa la representación ordenada de las letras como clave de un diccionario y, al final, ordena los grupos para garantizar una salida determinista."
    ]
   }
  },
  {
   "titulo": "Top k elementos mais frequentes",
   "nivel": "médio",
   "nombre_funcion": "top_k_frecuentes",
   "firma": "def top_k_frecuentes(numeros: list[int], k: int) -> list[int]:",
   "enunciado": "Dada uma lista de inteiros e um inteiro k, retorne os k valores mais frequentes. A saída deve estar em ordem decrescente de frequência; em caso de empate, o menor valor deve vir primeiro. Considere que 1 <= k <= quantidade de valores distintos.",
   "pruebas": [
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
     "sha256:dd64ef9726f585cf0d057f89edc13c0f057fd55ae71b518247b3851254539f2f"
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
     "sha256:def4fe4f74f38325f2f5e330fcb0e51d476035250b64f6158662026485f0e557"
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
     "sha256:3d8bc1f086dfaa28168bf1215a58499f4f89f241a9176519424d34b3adaafa40"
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
     "sha256:c5ce94aa85bcec97e0fbf1e0e31824bd08736f5c5530c6b5723ab707cacd6db3"
    ]
   ],
   "pistas": [
    "Primeiro, conte quantas vezes cada número aparece.",
    "Depois, ordene os pares usando frequência negativa e valor crescente como critério de desempate."
   ],
   "es": {
    "titulo": "Top k elementos más frecuentes",
    "enunciado": "Dada una lista de enteros y un entero k, retorna los k valores más frecuentes. La salida debe estar en orden descendente de frecuencia; en caso de empate, el menor valor debe aparecer primero. Considera que 1 <= k <= cantidad de valores distintos.",
    "pistas": [
     "Primero, cuenta cuántas veces aparece cada número.",
     "Luego, ordena los pares usando frecuencia negativa y valor creciente como criterio de desempate."
    ]
   }
  },
  {
   "titulo": "Mesclar intervalos sobrepostos",
   "nivel": "médio",
   "nombre_funcion": "fusionar_intervalos",
   "firma": "def fusionar_intervalos(intervalos: list[list[int]]) -> list[list[int]]:",
   "enunciado": "Dada uma lista de intervalos fechados [inicio, fim], mescle todos os intervalos que se sobrepõem ou se tocam. Retorne os intervalos resultantes ordenados por início. Cada intervalo de entrada possui inicio <= fim.",
   "pruebas": [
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
     "sha256:5f525ae753315d47472e40f56f0618b2aa855597828eb022e4e8717bce05a379"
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
     "sha256:f46afd02f2464a23d31748cb17f23fdd1399ba3dffad03041af8fa8f3d75ca45"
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
     "sha256:6e5f0c1cfdf9dc9a9dadcdd7a0911638317eef4c7410aed1a7889363889195b0"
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
     "sha256:e220a7bba036faebb7270e3475028270063e4c7ca32d94c12f5a28997b3c06fe"
    ]
   ],
   "pistas": [
    "Ordene os intervalos pelo valor inicial antes de percorrê-los.",
    "Compare o início do intervalo atual com o fim do último intervalo já mesclado para decidir se deve unir ou adicionar um novo intervalo."
   ],
   "es": {
    "titulo": "Combinar intervalos superpuestos",
    "enunciado": "Dada una lista de intervalos cerrados [inicio, fin], combina todos los intervalos que se superponen o se tocan. Devuelve los intervalos resultantes ordenados por inicio. Cada intervalo de entrada tiene inicio <= fin.",
    "pistas": [
     "Ordena los intervalos por el valor inicial antes de recorrerlos.",
     "Compara el inicio del intervalo actual con el final del último intervalo ya combinado para decidir si debes unirlos o agregar un nuevo intervalo."
    ]
   }
  },
  {
   "titulo": "Número de ilhas",
   "nivel": "difícil",
   "nombre_funcion": "contar_islas",
   "firma": "def contar_islas(cuadricula: list[list[str]]) -> int:",
   "enunciado": "Dada uma cuadricula formada pelos caracteres '1' (terra) e '0' (água), retorne a quantidade de ilhas. Uma ilha é um grupo de células de terra conectadas horizontalmente ou verticalmente. As bordas da cuadricula são cercadas por água.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       "0"
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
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
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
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
     "sha256:ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d"
    ]
   ],
   "pistas": [
    "Percorra todas as células da cuadricula. Ao encontrar uma terra ainda não visitada, você encontrou uma nova ilha.",
    "Use busca em profundidade ou em largura para marcar todas as terras conectadas à célula atual como visitadas."
   ],
   "es": {
    "titulo": "Número de islas",
    "enunciado": "Dada una cuadrícula formada por los caracteres '1' (tierra) y '0' (agua), devuelve la cantidad de islas. Una isla es un grupo de celdas de tierra conectadas horizontal o verticalmente. Los bordes de la cuadrícula están rodeados de agua.",
    "pistas": [
     "Recorre todas las celdas de la cuadrícula. Al encontrar una tierra aún no visitada, has encontrado una nueva isla.",
     "Usa búsqueda en profundidad o en anchura para marcar como visitadas todas las tierras conectadas a la celda actual."
    ]
   }
  },
  {
   "titulo": "Troco com menor número de moedas",
   "nivel": "difícil",
   "nombre_funcion": "menor_numero_monedas",
   "firma": "def menor_numero_monedas(monedas: list[int], valor: int) -> int:",
   "enunciado": "Receba uma lista de valores inteiros positivos de monedas e um valor inteiro não negativo. Retorne o menor número de monedas necessário para formar exatamente o valor informado. Retorne -1 se não for possível formar o valor. Cada tipo de moeda pode ser usado quantas vezes for necessário.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [],
      0
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      [
       5
      ],
      10
     ],
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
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
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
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
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
    ]
   ],
   "pistas": [
    "Defina um subproblema: qual é a menor quantidade de monedas para formar cada valor entre 0 e o valor desejado?",
    "Use um vetor onde a posição v armazena o melhor resultado para v. Para cada moeda, tente construir v a partir de v - moeda."
   ],
   "es": {
    "titulo": "Cambio con el menor número de monedas",
    "enunciado": "Recibe una lista de valores enteros positivos de monedas y un valor entero no negativo. Devuelve el menor número de monedas necesario para formar exactamente el valor indicado. Devuelve -1 si no es posible formar el valor. Cada tipo de moneda puede usarse tantas veces como sea necesario.",
    "pistas": [
     "Define un subproblema: ¿cuál es la menor cantidad de monedas para formar cada valor entre 0 y el valor deseado?",
     "Usa un vector donde la posición v almacena el mejor resultado para v. Para cada moneda, intenta construir v a partir de v - moneda."
    ]
   }
  },
  {
   "titulo": "Subir escadas",
   "nivel": "fácil",
   "nombre_funcion": "cantidad_formas_escaleras",
   "firma": "def cantidad_formas_escaleras(n: int) -> int:",
   "enunciado": "Uma pessoa precisa subir uma escada com n degraus. Em cada movimento, ela pode subir exatamente 1 ou 2 degraus. Retorne quantas sequências diferentes de movimentos permitem chegar exatamente ao topo. Para n igual a 0, existe uma forma: não realizar nenhum movimento.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      3
     ],
     "sha256:4e07408562bedb8b60ce05c1decfe3ad16b72230967de01f640b7e4729b49fce"
    ],
    [
     [
      4
     ],
     "sha256:ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d"
    ],
    [
     [
      20
     ],
     "sha256:d4e08c44af3e8fe24867644d38ca665667ce33963d9442651478adc5dd610bef"
    ],
    [
     [
      50
     ],
     "sha256:b0306686265cfda7aa5042d2c399d20ec9af08d3c3c101aaafc925af3b322c18"
    ]
   ],
   "pistas": [
    "Para chegar ao degrau n, o último movimento veio do degrau n - 1 ou do degrau n - 2.",
    "Isso gera a mesma recorrência de Fibonacci. Você só precisa guardar os dois resultados anteriores."
   ],
   "es": {
    "titulo": "Subir escaleras",
    "enunciado": "Una persona necesita subir una escalera con n escalones. En cada movimiento, puede subir exactamente 1 o 2 escalones. Devuelve cuántas secuencias diferentes de movimientos permiten llegar exactamente a la cima. Para n igual a 0, existe una forma: no realizar ningún movimiento.",
    "pistas": [
     "Para llegar al escalón n, el último movimiento vino del escalón n - 1 o del escalón n - 2.",
     "Esto genera la misma recurrencia de Fibonacci. Solo necesitas guardar los dos resultados anteriores."
    ]
   }
  },
  {
   "titulo": "Contar vogais e consoantes",
   "nivel": "fácil",
   "nombre_funcion": "contar_vocales_consonantes",
   "firma": "def contar_vocales_consonantes(texto):",
   "enunciado": "Receba uma string e retorne uma lista no formato [vogais, consoantes]. Ignore espaços, números e pontuação. Considere vogais com ou sem acento.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "bcdfg"
     ],
     "sha256:f5750294f8a1785ce1f95f294d731e272e53b5c440fcfceb08f2dfa54be9a816"
    ],
    [
     [
      "aeiouAEIOU"
     ],
     "sha256:7253fa9f25847e60fd3d386d4a4ad50484fb9a8d94611c89f25080d7c1d42552"
    ],
    [
     [
      "a1b2C3!"
     ],
     "sha256:49a64717d5d4cb19952e6eac2946415cf6879adacf9908e7d872332d32c6e684"
    ],
    [
     [
      "yY"
     ],
     "sha256:45e1c0b7597006d357bb6b74965c9d19ee076dc5bf7ff45406f375e146f187df"
    ]
   ],
   "pistas": [
    "Use isalpha() para ignorar caracteres que não são letras.",
    "Converta cada letra para minúscula e verifique se ela pertence ao conjunto de vogais."
   ],
   "es": {
    "titulo": "Contar vocales y consonantes",
    "enunciado": "Recibe una cadena y devuelve una lista con el formato [vocales, consonantes]. Ignora espacios, números y puntuación. Considera vocales con o sin acento.",
    "pistas": [
     "Usa isalpha() para ignorar caracteres que no son letras.",
     "Convierte cada letra a minúscula y verifica si pertenece al conjunto de vocales."
    ]
   }
  },
  {
   "titulo": "Comprimir string",
   "nivel": "fácil",
   "nombre_funcion": "comprimir_string",
   "firma": "def comprimir_string(texto):",
   "enunciado": "Comprima grupos consecutivos de caracteres, escrevendo cada caractere seguido de sua quantidade. Por exemplo, \"aaabcc\" vira \"a3b1c2\". Retorne a string original se a versão comprimida ficar maior (se ficar do mesmo tamanho, retorne a comprimida).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "aa"
     ],
     "sha256:52e5110ee5a7b7bd5d10911b68281da3b5ff573a036637a14ce27394f5cae364"
    ],
    [
     [
      "aaaaaaaaaaa"
     ],
     "sha256:5427f6bf0e74f8cb7aeb139093eff96506a28bd04e28ded906af901e51f25501"
    ],
    [
     [
      "aabb"
     ],
     "sha256:6799f78f0545fe3d8a5b3af639468b7c1f17ded8789e6ba03619ce94e62d1ffc"
    ],
    [
     [
      "aaAA"
     ],
     "sha256:7a1214686d14315fffbaad250dcc2821db31d69de1e6e856dea4ae34dd748709"
    ]
   ],
   "pistas": [
    "Percorra a string mantendo o caractere atual e a quantidade de vezes que ele apareceu consecutivamente.",
    "Quando o caractere mudar, adicione o caractere anterior e sua contagem ao resultado."
   ],
   "es": {
    "titulo": "Comprimir cadena",
    "enunciado": "Comprime grupos consecutivos de caracteres, escribiendo cada carácter seguido de su cantidad. Por ejemplo, \"aaabcc\" se convierte en \"a3b1c2\". Retorna la cadena original si la versión comprimida queda más larga (si queda del mismo tamaño, retorna la comprimida).",
    "pistas": [
     "Recorre la cadena manteniendo el carácter actual y la cantidad de veces que apareció consecutivamente.",
     "Cuando cambie el carácter, agrega el carácter anterior y su conteo al resultado."
    ]
   }
  },
  {
   "titulo": "Verificar rotação de string",
   "nivel": "fácil",
   "nombre_funcion": "son_rotaciones",
   "firma": "def son_rotaciones(original, candidata):",
   "enunciado": "Retorne True se candidata puder ser obtida ao mover zero ou mais caracteres do início de original para o fim. As duas strings precisam ter o mesmo tamanho.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "a",
      "a"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "a",
      "b"
     ],
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ],
    [
     [
      "waterbottle",
      "erbottlewat"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      "abcde",
      "cdeab"
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ]
   ],
   "pistas": [
    "Uma rotação sempre preserva o tamanho da string.",
    "Se uma string é rotação da outra, ela aparece dentro da concatenação da original consigo mesma."
   ],
   "es": {
    "titulo": "Verificar rotación de cadenas",
    "enunciado": "Devuelve True si candidata puede obtenerse al mover cero o más caracteres del inicio de original al final. Ambas cadenas deben tener el mismo tamaño.",
    "pistas": [
     "Una rotación siempre conserva el tamaño de la cadena.",
     "Si una cadena es una rotación de la otra, aparece dentro de la concatenación de original consigo misma."
    ]
   }
  },
  {
   "titulo": "Produto do array exceto a própria posição",
   "nivel": "médio",
   "nombre_funcion": "producto_excepto_posicion",
   "firma": "def producto_excepto_posicion(numeros: list[int]) -> list[int]:",
   "enunciado": "Dada uma lista de números inteiros, retorne uma nova lista em que cada posição contém o produto de todos os outros elementos, exceto o elemento da própria posição. Não use divisão.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      []
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
    ],
    [
     [
      [
       0
      ]
     ],
     "sha256:080a9ed428559ef602668b4c00f114f1a11c3f6b02a435f0bdc154578e4d7f22"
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
     "sha256:fd76db5c8ad0929aeca788d3e83adb863069b1dc11c4c707e9c14286388dc970"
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
     "sha256:a73c7561cf183328ea85f5bf11dd3c7058b14bd020e6e137c1e8b2da8255d21e"
    ]
   ],
   "pistas": [
    "Crie uma lista de resposta inicialmente preenchida com 1.",
    "Faça uma passagem acumulando produtos à esquerda e outra acumulando produtos à direita."
   ],
   "es": {
    "titulo": "Producto del arreglo excepto la propia posición",
    "enunciado": "Dada una lista de números enteros, devuelve una nueva lista en la que cada posición contiene el producto de todos los demás elementos, excepto el elemento de la propia posición. No uses división.",
    "pistas": [
     "Crea una lista de respuesta inicialmente llena de 1.",
     "Haz una pasada acumulando productos a la izquierda y otra acumulando productos a la derecha."
    ]
   }
  },
  {
   "titulo": "Mover zeros para o final",
   "nivel": "fácil",
   "nombre_funcion": "mover_ceros_al_final",
   "firma": "def mover_ceros_al_final(numeros: list[int]) -> list[int]:",
   "enunciado": "Dada uma lista de números, retorne uma nova lista com todos os zeros movidos para o final. A ordem relativa dos elementos diferentes de zero deve ser preservada.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     "sha256:d0bca111f8628137adc4c16f123496dcdd1d590d06cb5d9acd68b39fe656fb97"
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
     "sha256:c4b6eb04efb3f42ec2e9d8f1c791e2af10bfb9916c70dc12dfd08762d17cfa37"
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
     "sha256:6de40e82a4b9c024c3f3eadc64d68193eef13cbb52c293529054afc8ce24d405"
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
     "sha256:6d24596c83964e6977d89131e1a58aedc875992e734c42857621bc738b4bcf47"
    ]
   ],
   "pistas": [
    "Percorra a lista separando os valores diferentes de zero.",
    "Depois de adicionar os valores não nulos, complete o resultado com a quantidade necessária de zeros."
   ],
   "es": {
    "titulo": "Mover ceros al final",
    "enunciado": "Dada una lista de números, devuelve una nueva lista con todos los ceros movidos al final. Debe conservarse el orden relativo de los elementos distintos de cero.",
    "pistas": [
     "Recorre la lista separando los valores distintos de cero.",
     "Después de añadir los valores no nulos, completa el resultado con la cantidad necesaria de ceros."
    ]
   }
  },
  {
   "titulo": "Encontrar o número que falta",
   "nivel": "fácil",
   "nombre_funcion": "encontrar_numero_faltante",
   "firma": "def encontrar_numero_faltante(numeros: list[int]) -> int:",
   "enunciado": "Você recebe uma lista com n números distintos pertencentes ao intervalo de 0 até n. Exatamente um número desse intervalo está ausente. Retorne o número que falta.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       2,
       1
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:4fc82b26aecb47d2868c4efbe3581732a3e7cbcc6c2efb32062c08170a05eeb8"
    ]
   ],
   "pistas": [
    "Se a lista possui n elementos, os valores possíveis vão de 0 até n.",
    "Compare a soma esperada de todos os valores do intervalo com a soma dos valores recebidos."
   ],
   "es": {
    "titulo": "Encontrar el número faltante",
    "enunciado": "Recibes una lista con n números distintos pertenecientes al intervalo de 0 a n. Exactamente un número de ese intervalo está ausente. Devuelve el número faltante.",
    "pistas": [
     "Si la lista tiene n elementos, los valores posibles van de 0 a n.",
     "Compara la suma esperada de todos los valores del intervalo con la suma de los valores recibidos."
    ]
   }
  },
  {
   "titulo": "Maior subsequência comum",
   "nivel": "difícil",
   "nombre_funcion": "mayor_subsecuencia_comun",
   "firma": "def mayor_subsecuencia_comun(texto1, texto2):",
   "enunciado": "Dadas duas strings, retorne o tamanho da maior subsequência comum entre elas. Uma subsequência mantém a ordem dos caracteres, mas não precisa ser formada por caracteres consecutivos.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "",
      ""
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      "aaaa",
      "aa"
     ],
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
    ],
    [
     [
      "abc",
      "cba"
     ],
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ],
    [
     [
      "axbxcxd",
      "abcd"
     ],
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
    ]
   ],
   "pistas": [
    "Crie uma tabela em que cada posição representa a resposta para prefixos das duas strings.",
    "Se os caracteres atuais forem iguais, use o resultado dos prefixos anteriores mais um; caso contrário, escolha o maior resultado ao ignorar um caractere de uma das strings."
   ],
   "es": {
    "titulo": "Mayor subsecuencia común",
    "enunciado": "Dadas dos cadenas, devuelve el tamaño de la mayor subsecuencia común entre ellas. Una subsecuencia mantiene el orden de los caracteres, pero no necesita estar formada por caracteres consecutivos.",
    "pistas": [
     "Crea una tabla en la que cada posición represente la respuesta para prefijos de las dos cadenas.",
     "Si los caracteres actuales son iguales, usa el resultado de los prefijos anteriores más uno; de lo contrario, elige el mayor resultado al ignorar un carácter de una de las cadenas."
    ]
   }
  },
  {
   "titulo": "Distância de edição",
   "nivel": "difícil",
   "nombre_funcion": "distancia_edicion",
   "firma": "def distancia_edicion(texto1, texto2):",
   "enunciado": "Dadas duas strings, retorne o número mínimo de operações necessárias para transformar texto1 em texto2. As operações permitidas são inserir, remover ou substituir um caractere.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "",
      ""
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      "a",
      "b"
     ],
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ],
    [
     [
      "ab",
      "ba"
     ],
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
    ],
    [
     [
      "banana",
      "bandana"
     ],
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ]
   ],
   "pistas": [
    "Pense em uma tabela onde cada célula representa a distância entre dois prefixos das strings.",
    "Quando os caracteres forem diferentes, escolha a menor entre inserir, remover ou substituir, somando uma operação."
   ],
   "es": {
    "titulo": "Distancia de edición",
    "enunciado": "Dadas dos cadenas, retorna el número mínimo de operaciones necesarias para transformar texto1 en texto2. Las operaciones permitidas son insertar, eliminar o sustituir un carácter.",
    "pistas": [
     "Piensa en una tabla donde cada celda representa la distancia entre dos prefijos de las cadenas.",
     "Cuando los caracteres sean distintos, elige la menor entre insertar, eliminar o sustituir, sumando una operación."
    ]
   }
  },
  {
   "titulo": "Ladrão de casas",
   "nivel": "médio",
   "nombre_funcion": "mayor_valor_robado",
   "firma": "def mayor_valor_robado(casas):",
   "enunciado": "Você quer roubar casas alinhadas em uma rua. Cada número da lista representa o valor disponível em uma casa, mas não é permitido roubar duas casas vizinhas. Retorne o maior valor total que pode ser roubado.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       0
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ],
    [
     [
      [
       0,
       0,
       0
      ]
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:8527a891e224136950ff32ca212b45bc93f69fbb801c3b1ebedac52775f99e61"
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
     "sha256:27badc983df1780b60c2b3fa9d3a19a00e46aac798451f0febdca52920faaddf"
    ]
   ],
   "pistas": [
    "Para cada casa, decida entre roubá-la e pular a anterior, ou ignorá-la e manter o melhor resultado anterior.",
    "Você não precisa guardar todos os resultados: apenas os dois melhores valores mais recentes."
   ],
   "es": {
    "titulo": "Ladrón de casas",
    "enunciado": "Quieres robar casas alineadas en una calle. Cada número de la lista representa el valor disponible en una casa, pero no está permitido robar dos casas vecinas. Devuelve el mayor valor total que se puede robar.",
    "pistas": [
     "Para cada casa, decide entre robarla y saltar la anterior, o ignorarla y mantener el mejor resultado anterior.",
     "No necesitas guardar todos los resultados: solo los dos mejores valores más recientes."
    ]
   }
  },
  {
   "titulo": "Menor caminho no labirinto",
   "nivel": "difícil",
   "nombre_funcion": "menor_camino_laberinto",
   "firma": "def menor_camino_laberinto(cuadricula: list[list[int]]) -> int:",
   "enunciado": "Dada uma cuadricula em que 0 representa uma célula livre e 1 representa uma parede, retorne o menor número de passos para sair do canto superior esquerdo e chegar ao canto inferior direito. É permitido mover apenas para cima, baixo, esquerda ou direita. Retorne -1 se não houver caminho ou se a cuadricula estiver vazia.",
   "pruebas": [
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
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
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
     "sha256:1bad6b8cf97131fceab8543e81f7757195fbb1d36b376ee994ad1cf17699c464"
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
     "sha256:d4735e3a265e16eee03f59718b9b5d03019c07d8b6c51f90da3a666eec13ab35"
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
     "sha256:e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683"
    ]
   ],
   "pistas": [
    "Como todos os movimentos têm o mesmo custo, a busca em largura encontra o caminho mais curto.",
    "Coloque na fila a posição e a quantidade de passos até ela. Marque uma célula como visitada assim que ela entrar na fila."
   ],
   "es": {
    "titulo": "Camino más corto en el laberinto",
    "enunciado": "Dada una cuadrícula en la que 0 representa una celda libre y 1 representa una pared, devuelve el menor número de pasos para salir de la esquina superior izquierda y llegar a la esquina inferior derecha. Solo puedes moverte hacia arriba, abajo, izquierda o derecha. Devuelve -1 si no hay camino o si la cuadrícula está vacía.",
    "pistas": [
     "Como todos los movimientos tienen el mismo costo, la búsqueda en anchura encuentra el camino más corto.",
     "Pon en la cola la posición y la cantidad de pasos hasta ella. Marca una celda como visitada en cuanto entre en la cola."
    ]
   }
  },
  {
   "titulo": "Concluir cursos com pré-requisitos",
   "nivel": "difícil",
   "nombre_funcion": "puede_completar_cursos",
   "firma": "def puede_completar_cursos(cantidad_cursos: int, prerequisitos: list[list[int]]) -> bool:",
   "enunciado": "Dada a quantidade de cursos, numerados de 0 até cantidad_cursos - 1, e uma lista de pares [curso, pre_requisito], retorne True se for possível concluir todos os cursos. Um curso só pode ser concluído depois de seus pré-requisitos. Retorne False se houver uma dependência circular.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      0,
      []
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ],
    [
     [
      1,
      []
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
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
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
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
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ]
   ],
   "pistas": [
    "Modele cada pré-requisito como uma aresta: pre_requisito aponta para curso.",
    "Conte quantos pré-requisitos cada curso possui. Processe primeiro os cursos cuja contagem é zero; se todos forem processados, não há ciclo."
   ],
   "es": {
    "titulo": "Completar cursos con prerrequisitos",
    "enunciado": "Dada la cantidad de cursos, numerados de 0 hasta cantidad_cursos - 1, y una lista de pares [curso, pre_requisito], devuelve True si es posible completar todos los cursos. Un curso solo puede completarse después de sus prerrequisitos. Devuelve False si hay una dependencia circular.",
    "pistas": [
     "Modela cada prerrequisito como una arista: pre_requisito apunta a curso.",
     "Cuenta cuántos prerrequisitos tiene cada curso. Procesa primero los cursos cuya cantidad es cero; si se procesan todos, no hay ciclo."
    ]
   }
  },
  {
   "titulo": "Sequência válida de operações de pilha",
   "nivel": "médio",
   "nombre_funcion": "secuencia_pila_valida",
   "firma": "def secuencia_pila_valida(apilados: list[int], desapilados: list[int]) -> bool:",
   "enunciado": "Dadas as sequências apilados e desapilados, determine se desapilados pode ser a sequência de remoções de uma pilha inicialmente vazia, após inserir os valores de apilados na ordem dada. Cada valor de apilados é inserido uma única vez e só é possível remover o elemento que está no topo da pilha.",
   "pruebas": [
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
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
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
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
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
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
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
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
    ]
   ],
   "pistas": [
    "Simule uma pilha comum: adicione cada valor de apilados.",
    "Após cada inserção, enquanto o topo da pilha for igual ao próximo valor esperado em desapilados, remova-o."
   ],
   "es": {
    "titulo": "Secuencia válida de operaciones de pila",
    "enunciado": "Dadas las secuencias apilados y desapilados, determina si desapilados puede ser la secuencia de extracciones de una pila inicialmente vacía, después de insertar los valores de apilados en el orden dado. Cada valor de apilados se inserta una única vez y solo es posible extraer el elemento que está en la cima de la pila.",
    "pistas": [
     "Simula una pila común: agrega cada valor de apilados.",
     "Después de cada inserción, mientras la cima de la pila sea igual al siguiente valor esperado en desapilados, extráelo."
    ]
   }
  },
  {
   "titulo": "Altura máxima da árvore binária",
   "nivel": "fácil",
   "nombre_funcion": "altura_maxima",
   "firma": "def altura_maxima(valores: list) -> int:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [3,9,20,null,null,15,7] representa uma raiz 3, com filhos 9 e 20; o nó 20 possui filhos 15 e 7. Retorne a altura máxima da árvore, isto é, a quantidade de nós no caminho mais longo entre a raiz e uma folha. Uma árvore vazia tem altura 0.",
   "pruebas": [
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
    ]
   ],
   "pistas": [
    "Pense no que acontece com a altura quando você conhece as alturas dos dois filhos.",
    "Monte a árvore usando uma fila e calcule a altura recursivamente como 1 mais o maior valor entre os filhos."
   ],
   "es": {
    "titulo": "Altura máxima del árbol binario",
    "enunciado": "Recibe un árbol binario como una lista en orden por niveles, con el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [3,9,20,null,null,15,7] representa una raíz 3, con hijos 9 y 20; el nodo 20 tiene hijos 15 y 7. Devuelve la altura máxima del árbol, es decir, la cantidad de nodos en el camino más largo entre la raíz y una hoja. Un árbol vacío tiene altura 0.",
    "pistas": [
     "Piensa en qué sucede con la altura cuando conoces las alturas de los dos hijos.",
     "Construye el árbol usando una cola y calcula la altura recursivamente como 1 más el mayor valor entre los hijos."
    ]
   }
  },
  {
   "titulo": "Árvore binária simétrica",
   "nivel": "médio",
   "nombre_funcion": "es_simetrica",
   "firma": "def es_simetrica(valores: list) -> bool:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [1,2,2,3,4,4,3] representa uma árvore cuja metade esquerda espelha exatamente a metade direita. Retorne true se a árvore for simétrica em relação ao centro da raiz; caso contrário, retorne false. Uma árvore vazia é considerada simétrica.",
   "pruebas": [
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
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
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
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ]
   ],
   "pistas": [
    "Compare nós que ocupam posições espelhadas, e não apenas nós do mesmo nível.",
    "Dois nós são espelhados quando seus valores são iguais e o filho esquerdo de um corresponde ao filho direito do outro."
   ],
   "es": {
    "titulo": "Árbol binario simétrico",
    "enunciado": "Recibe un árbol binario como una lista en orden de nivel, en el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [1,2,2,3,4,4,3] representa un árbol cuya mitad izquierda refleja exactamente la mitad derecha. Retorna true si el árbol es simétrico con respecto al centro de la raíz; de lo contrario, retorna false. Un árbol vacío se considera simétrico.",
    "pistas": [
     "Compara nodos que ocupan posiciones reflejadas, y no solo nodos del mismo nivel.",
     "Dos nodos están reflejados cuando sus valores son iguales y el hijo izquierdo de uno corresponde al hijo derecho del otro."
    ]
   }
  },
  {
   "titulo": "Validar árvore de busca binária",
   "nivel": "difícil",
   "nombre_funcion": "es_bst_valida",
   "firma": "def es_bst_valida(valores: list) -> bool:",
   "enunciado": "Receba uma árvore binária como uma lista em ordem de nível, no formato usado pelo LeetCode. O valor null indica um filho ausente. Por exemplo, [5,1,7,null,null,6,8] representa uma raiz 5, com 1 à esquerda e 7 à direita; o nó 7 possui filhos 6 e 8. Retorne true somente se a árvore for uma árvore de busca binária válida: todo valor da subárvore esquerda deve ser estritamente menor que o nó, e todo valor da subárvore direita deve ser estritamente maior. Valores repetidos tornam a árvore inválida. Uma árvore vazia é válida.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       0,
       -1,
       1
      ]
     ],
     "sha256:b5bea41b6c623f7c09f1bf24dcae58ebab3c0cdd90ad966bc43a45b44867e12b"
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
     "sha256:fcbcf165908dd18a9e49f7ff27810176db8e9f63b4352213741664245224f8aa"
    ]
   ],
   "pistas": [
    "A comparação com o pai imediato não é suficiente para validar todos os descendentes.",
    "Ao descer pela árvore, mantenha os limites mínimo e máximo que cada nó pode assumir."
   ],
   "es": {
    "titulo": "Validar árbol binario de búsqueda",
    "enunciado": "Recibe un árbol binario como una lista en orden por niveles, en el formato usado por LeetCode. El valor null indica un hijo ausente. Por ejemplo, [5,1,7,null,null,6,8] representa una raíz 5, con 1 a la izquierda y 7 a la derecha; el nodo 7 tiene hijos 6 y 8. Devuelve true solo si el árbol es un árbol binario de búsqueda válido: todo valor del subárbol izquierdo debe ser estrictamente menor que el nodo, y todo valor del subárbol derecho debe ser estrictamente mayor. Los valores repetidos hacen que el árbol sea inválido. Un árbol vacío es válido.",
    "pistas": [
     "La comparación con el padre inmediato no es suficiente para validar todos los descendientes.",
     "Al descender por el árbol, mantén los límites mínimo y máximo que puede asumir cada nodo."
    ]
   }
  },
  {
   "titulo": "Subconjuntos únicos ordenados",
   "nivel": "fácil",
   "nombre_funcion": "generar_subconjuntos",
   "firma": "def generar_subconjuntos(numeros: list[int]) -> list[list[int]]:",
   "enunciado": "Receba uma lista de inteiros e retorne todos os seus subconjuntos únicos. Cada subconjunto deve estar em ordem crescente. A lista final deve estar em ordem lexicográfica, com a lista vazia primeiro. Valores repetidos na entrada não devem gerar subconjuntos repetidos.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       -1,
       0,
       1
      ]
     ],
     "sha256:874d0de45234e5ddcb632068c318db1e7bf7b2699cdaf30e5c92fdc574fc6b33"
    ],
    [
     [
      [
       0,
       0,
       0
      ]
     ],
     "sha256:7f6c558c713f15c29d699d0abf0be6a8674f730eb867bd0c635bb99aedcd3a25"
    ]
   ],
   "pistas": [
    "Ordene os números antes de explorar as escolhas.",
    "Use recursão e pule valores iguais no mesmo nível da busca."
   ],
   "es": {
    "titulo": "Subconjuntos únicos ordenados",
    "enunciado": "Recibe una lista de enteros y devuelve todos sus subconjuntos únicos. Cada subconjunto debe estar en orden creciente. La lista final debe estar en orden lexicográfico, con la lista vacía primero. Los valores repetidos en la entrada no deben generar subconjuntos repetidos.",
    "pistas": [
     "Ordena los números antes de explorar las elecciones.",
     "Usa recursión y omite valores iguales en el mismo nivel de la búsqueda."
    ]
   }
  },
  {
   "titulo": "Permutações únicas de caracteres",
   "nivel": "médio",
   "nombre_funcion": "permutaciones_unicas",
   "firma": "def permutaciones_unicas(texto: str) -> list[str]:",
   "enunciado": "Receba uma string e retorne todas as suas permutações únicas. A lista final deve estar em ordem lexicográfica crescente. Se a string for vazia, retorne uma lista contendo apenas a string vazia.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "112"
     ],
     "sha256:c1359b295935080bea5f9d6b20b6c3ba9816911e0bad9043bd1d9086ff1d9eac"
    ],
    [
     [
      "!!a"
     ],
     "sha256:e7cc1dbf731e365a835cc0ed6a2d9c0bd6296173e92d306ba02dcea6783a5b8a"
    ]
   ],
   "pistas": [
    "Monte a resposta escolhendo um caractere ainda não utilizado a cada passo.",
    "Após ordenar os caracteres, ignore uma repetição se a ocorrência anterior igual ainda não foi usada."
   ],
   "es": {
    "titulo": "Permutaciones únicas de caracteres",
    "enunciado": "Recibe una cadena y devuelve todas sus permutaciones únicas. La lista final debe estar en orden lexicográfico ascendente. Si la cadena está vacía, devuelve una lista que contiene solo la cadena vacía.",
    "pistas": [
     "Construye la respuesta eligiendo un carácter que aún no se haya usado en cada paso.",
     "Después de ordenar los caracteres, ignora una repetición si la ocurrencia igual anterior todavía no se ha usado."
    ]
   }
  },
  {
   "titulo": "Combinações que atingem o alvo",
   "nivel": "difícil",
   "nombre_funcion": "combinaciones_objetivo",
   "firma": "def combinaciones_objetivo(candidatos: list[int], objetivo: int) -> list[list[int]]:",
   "enunciado": "Receba uma lista de inteiros positivos e um objetivo não negativo. Retorne todas as combinações únicas cuja soma seja exatamente o objetivo. Cada candidato pode ser usado quantas vezes forem necessárias. Cada combinação deve estar em ordem crescente, e a lista final deve estar em ordem lexicográfica crescente. Para objetivo igual a zero, a única combinação é a lista vazia.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       4,
       5
      ],
      3
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
    ],
    [
     [
      [
       1,
       2
      ],
      0
     ],
     "sha256:cf1cbb66a638b4860a516671fb74850e6ccf787fe6c4c8d29e9c04efe880bd05"
    ]
   ],
   "pistas": [
    "Ao escolher um candidato, permita escolhê-lo novamente na próxima chamada recursiva.",
    "Ordene e remova candidatos repetidos; interrompa um caminho quando o próximo valor ultrapassar o restante."
   ],
   "es": {
    "titulo": "Combinaciones que alcanzan el objetivo",
    "enunciado": "Recibe una lista de enteros positivos y un objetivo no negativo. Devuelve todas las combinaciones únicas cuya suma sea exactamente el objetivo. Cada candidato puede usarse tantas veces como sea necesario. Cada combinación debe estar en orden ascendente y la lista final debe estar en orden lexicográfico ascendente. Para un objetivo igual a cero, la única combinación es la lista vacía.",
    "pistas": [
     "Al elegir un candidato, permite elegirlo nuevamente en la siguiente llamada recursiva.",
     "Ordena y elimina candidatos repetidos; detén un camino cuando el siguiente valor supere el restante."
    ]
   }
  },
  {
   "titulo": "Raiz quadrada inteira",
   "nivel": "fácil",
   "nombre_funcion": "raiz_cuadrada_entera",
   "firma": "def raiz_cuadrada_entera(n: int) -> int:",
   "enunciado": "Dado um inteiro não negativo n, retorne a maior raiz quadrada inteira cujo quadrado seja menor ou igual a n. Não use math.sqrt. Por exemplo, para n = 8, retorne 2, pois 2² = 4 e 3² = 9 é maior que 8.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      16
     ],
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
    ],
    [
     [
      2147395599
     ],
     "sha256:41b978529ae40c73de3e4dd57a153e28884dec5f5d8389071cfd9d732b861ac7"
    ]
   ],
   "pistas": [
    "A resposta está entre 0 e n; evite testar todos os valores.",
    "Use busca binária e compare o quadrado do valor central com n."
   ],
   "es": {
    "titulo": "Raíz cuadrada entera",
    "enunciado": "Dado un entero no negativo n, devuelve la mayor raíz cuadrada entera cuyo cuadrado sea menor o igual que n. No uses math.sqrt. Por ejemplo, para n = 8, devuelve 2, pues 2² = 4 y 3² = 9 es mayor que 8.",
    "pistas": [
     "La respuesta está entre 0 y n; evita probar todos los valores.",
     "Usa búsqueda binaria y compara el cuadrado del valor central con n."
    ]
   }
  },
  {
   "titulo": "Primeira e última posição",
   "nivel": "médio",
   "nombre_funcion": "primera_ultima_posicion",
   "firma": "def primera_ultima_posicion(numeros: list, objetivo: int) -> list:",
   "enunciado": "Receba uma lista de inteiros ordenada em ordem crescente e um valor objetivo. Retorne uma lista com os índices da primeira e da última ocorrência do objetivo. Caso o objetivo não exista, retorne [-1, -1]. A solução deve usar busca binária.",
   "pruebas": [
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
     "sha256:a6e8b1626f61876aee3c4e3bbb807e3163cc8e8f13c04eb40c91609404579cb6"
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
     "sha256:96a1b00defb1967c7cf00050b628583790af1e6c99f03d56b560be04e26d36ec"
    ]
   ],
   "pistas": [
    "Encontrar uma ocorrência não garante que ela seja a primeira ou a última.",
    "Faça duas buscas binárias: uma que continue à esquerda após encontrar o objetivo e outra que continue à direita."
   ],
   "es": {
    "titulo": "Primera y última posición",
    "enunciado": "Recibe una lista de enteros ordenada en orden ascendente y un valor objetivo. Retorna una lista con los índices de la primera y la última aparición del objetivo. Si el objetivo no existe, retorna [-1, -1]. La solución debe usar búsqueda binaria.",
    "pistas": [
     "Encontrar una aparición no garantiza que sea la primera o la última.",
     "Haz dos búsquedas binarias: una que continúe hacia la izquierda después de encontrar el objetivo y otra que continúe hacia la derecha."
    ]
   }
  },
  {
   "titulo": "Menor capacidade de entrega",
   "nivel": "difícil",
   "nombre_funcion": "menor_capacidad_entrega",
   "firma": "def menor_capacidad_entrega(pesos: list, dias: int) -> int:",
   "enunciado": "Uma transportadora precisa enviar pacotes na ordem dada em pesos. Em cada dia, ela pode enviar uma sequência contínua de pacotes, sem ultrapassar a capacidade diária do navio. Retorne a menor capacidade inteira necessária para entregar todos os pacotes em no máximo dias dias. Se pesos estiver vazia, retorne 0.",
   "pruebas": [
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
     "sha256:4ec9599fc203d176a301536c2e091a19bc852759b255bd6818810a42c5fed14a"
    ],
    [
     [
      [],
      3
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
    ]
   ],
   "pistas": [
    "A capacidade mínima possível é o maior peso, e a máxima é a soma de todos os pesos.",
    "Para uma capacidade candidata, simule quantos dias são necessários; então aplique busca binária sobre a capacidade."
   ],
   "es": {
    "titulo": "Menor capacidad de entrega",
    "enunciado": "Una empresa de transporte necesita enviar paquetes en el orden dado en pesos. Cada día, puede enviar una secuencia continua de paquetes, sin superar la capacidad diaria del barco. Devuelve la menor capacidad entera necesaria para entregar todos los paquetes en como máximo dias días. Si pesos está vacía, devuelve 0.",
    "pistas": [
     "La capacidad mínima posible es el mayor peso y la máxima es la suma de todos los pesos.",
     "Para una capacidad candidata, simula cuántos días son necesarios; luego aplica búsqueda binaria sobre la capacidad."
    ]
   }
  },
  {
   "titulo": "Par com soma alvo em lista ordenada",
   "nivel": "fácil",
   "nombre_funcion": "indices_suma_objetivo",
   "firma": "def indices_suma_objetivo(numeros: list, objetivo: int) -> list:",
   "enunciado": "Receba uma lista de inteiros ordenada em ordem não decrescente e um valor objetivo. Retorne uma lista com os dois índices distintos cujos valores somam objetivo. Se existir mais de um par possível, retorne o que tem o menor primeiro índice. Retorne [] se não houver par.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [],
      5
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
    ],
    [
     [
      [
       4
      ],
      8
     ],
     "sha256:4f53cda18c2baa0c0354bb5f9a3ecbe5ed12ab4d8e11ba873c2f11161202b945"
    ]
   ],
   "pistas": [
    "Compare os extremos da lista e observe como a soma muda ao mover cada ponta.",
    "Use dois ponteiros, um no início e outro no fim. Se a soma for menor que o objetivo, avance o ponteiro esquerdo; se for maior, recue o direito."
   ],
   "es": {
    "titulo": "Par con suma objetivo en lista ordenada",
    "enunciado": "Recibe una lista de enteros ordenada en orden no decreciente y un valor objetivo. Devuelve una lista con los dos índices distintos cuyos valores suman el objetivo. Si existe más de un par posible, devuelve el que tiene el menor primer índice. Devuelve [] si no hay par.",
    "pistas": [
     "Compara los extremos de la lista y observa cómo cambia la suma al mover cada extremo.",
     "Usa dos punteros, uno al inicio y otro al final. Si la suma es menor que el objetivo, avanza el puntero izquierdo; si es mayor, retrocede el derecho."
    ]
   }
  },
  {
   "titulo": "Recipiente com mais água",
   "nivel": "médio",
   "nombre_funcion": "mayor_area",
   "firma": "def mayor_area(alturas: list) -> int:",
   "enunciado": "Receba uma lista de inteiros não negativos, em que cada valor representa a altura de uma linha vertical em uma posição. Escolha duas linhas que, junto ao eixo horizontal, formem um recipiente. Retorne a maior quantidade inteira de água que pode ser armazenada. A área é a menor das duas alturas multiplicada pela distância entre seus índices. Retorne 0 se não houver pelo menos duas linhas.",
   "pruebas": [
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
     "sha256:4a44dc15364204a80fe80e9039455cc1608281820fe2b24f1e5233ade6af1dd5"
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
     "sha256:e7f6c011776e8db7cd330b54174fd76f7d0216b612387a5ffcfb81e6f0919683"
    ]
   ],
   "pistas": [
    "A área depende tanto da menor altura quanto da distância entre as linhas escolhidas.",
    "Comece pelas extremidades. Após calcular a área, mova apenas o ponteiro que aponta para a menor altura."
   ],
   "es": {
    "titulo": "Recipiente con más agua",
    "enunciado": "Recibe una lista de enteros no negativos, donde cada valor representa la altura de una línea vertical en una posición. Elige dos líneas que, junto con el eje horizontal, formen un recipiente. Devuelve la mayor cantidad entera de agua que puede almacenarse. El área es la menor de las dos alturas multiplicada por la distancia entre sus índices. Devuelve 0 si no hay al menos dos líneas.",
    "pistas": [
     "El área depende tanto de la menor altura como de la distancia entre las líneas elegidas.",
     "Empieza por los extremos. Después de calcular el área, mueve solo el puntero que apunta a la menor altura."
    ]
   }
  },
  {
   "titulo": "Três números com soma zero",
   "nivel": "difícil",
   "nombre_funcion": "tres_suma_cero",
   "firma": "def tres_suma_cero(numeros: list) -> list:",
   "enunciado": "Receba uma lista de inteiros e retorne todas as triplas distintas [a, b, c] cuja soma seja 0. Cada tripla deve estar em ordem não decrescente. A lista final deve estar em ordem lexicográfica crescente, e triplas repetidas devem aparecer apenas uma vez. Retorne [] se não existir nenhuma tripla.",
   "pruebas": [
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
     "sha256:533c8164eb489b009e86e5e873cbc177939664e8ca593f321e21d4269b8c909b"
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
     "sha256:5de00e3739b23391362f18ecab5c3bdf9b56e41f84a5c6ebde70cdf65f545e25"
    ]
   ],
   "pistas": [
    "Ordenar os números permite fixar um valor e procurar os outros dois de maneira eficiente.",
    "Para cada posição, use dois ponteiros à direita dela. Ignore valores iguais ao avançar ou recuar os ponteiros para evitar triplas repetidas."
   ],
   "es": {
    "titulo": "Tres números con suma cero",
    "enunciado": "Recibe una lista de enteros y devuelve todas las ternas distintas [a, b, c] cuya suma sea 0. Cada terna debe estar en orden no decreciente. La lista final debe estar en orden lexicográfico ascendente, y las ternas repetidas deben aparecer solo una vez. Devuelve [] si no existe ninguna terna.",
    "pistas": [
     "Ordenar los números permite fijar un valor y buscar los otros dos de manera eficiente.",
     "Para cada posición, usa dos punteros a su derecha. Ignora valores iguales al avanzar o retroceder los punteros para evitar ternas repetidas."
    ]
   }
  },
  {
   "titulo": "K-ésimo maior elemento",
   "nivel": "fácil",
   "nombre_funcion": "k_esimo_mayor",
   "firma": "def k_esimo_mayor(numeros: list[int], k: int) -> int:",
   "enunciado": "Dada uma lista não vazia de inteiros e um inteiro k válido, retorne o k-ésimo maior elemento. Elementos repetidos contam separadamente: em [5, 5, 3], o segundo maior elemento é 5.",
   "pruebas": [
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
     "sha256:e5e0093f285a4fb94c3fcc2ad7fd04edd10d429ccda87a9aa5e4718efadf182e"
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
     "sha256:19581e27de7ced00ff1ce50b2047e7a567c76b1cbaebabe5ef03f7c3017bb5b7"
    ]
   ],
   "pistas": [
    "Mantenha apenas os k maiores valores vistos até agora.",
    "Uma min-heap de tamanho k deixa o menor entre os candidatos sempre no topo."
   ],
   "es": {
    "titulo": "K-ésimo elemento mayor",
    "enunciado": "Dada una lista no vacía de enteros y un entero k válido, devuelve el k-ésimo elemento mayor. Los elementos repetidos cuentan por separado: en [5, 5, 3], el segundo elemento mayor es 5.",
    "pistas": [
     "Mantén solo los k valores mayores vistos hasta ahora.",
     "Un montículo mínimo (min-heap) de tamaño k deja siempre arriba el menor entre los candidatos."
    ]
   }
  },
  {
   "titulo": "K pontos mais próximos da origem",
   "nivel": "médio",
   "nombre_funcion": "puntos_mas_proximos",
   "firma": "def puntos_mas_proximos(puntos: list[list[int]], k: int) -> list[list[int]]:",
   "enunciado": "Receba uma lista não vazia de puntos [x, y] e um inteiro k válido. Retorne os k puntos mais próximos da origem [0, 0], ordenados pela distância ao quadrado crescente. Em caso de empate de distância, ordene primeiro por x crescente e depois por y crescente. A distância ao quadrado de [x, y] é x*x + y*y.",
   "pruebas": [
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
     "sha256:020738b89ae8e8d2ad3b265dfb09cfee0978bbaa3491d00b47bc9335318b25f1"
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
     "sha256:21f5f2213d85c2042f9e2413c57d2adbf3a3278b0ae4bfda9f843299ae3edb71"
    ]
   ],
   "pistas": [
    "Compare puntos usando a distância ao quadrado para evitar calcular raízes.",
    "Use uma heap para descartar o pior ponto entre os k candidatos mantidos."
   ],
   "es": {
    "titulo": "K puntos más cercanos al origen",
    "enunciado": "Recibe una lista no vacía de puntos [x, y] y un entero k válido. Retorna los k puntos más cercanos al origen [0, 0], ordenados por distancia al cuadrado ascendente. En caso de empate de distancia, ordena primero por x ascendente y luego por y ascendente. La distancia al cuadrado de [x, y] es x*x + y*y.",
    "pistas": [
     "Compara puntos usando la distancia al cuadrado para evitar calcular raíces.",
     "Usa un montículo (heap) para descartar el peor punto entre los k candidatos mantenidos."
    ]
   }
  },
  {
   "titulo": "Mesclar k listas ordenadas",
   "nivel": "difícil",
   "nombre_funcion": "fusionar_k_listas",
   "firma": "def fusionar_k_listas(listas: list[list[int]]) -> list[int]:",
   "enunciado": "Receba uma lista de listas de inteiros, em que cada lista interna já está ordenada em ordem não decrescente. Mescle todas elas em uma única lista também ordenada em ordem não decrescente. Listas internas vazias são permitidas.",
   "pruebas": [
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
     "sha256:d4a0d7ce9ce3fe0b5b359ba1b470fb4b01c201622c55fff7aa9b50dd6417d690"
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
     "sha256:1cf22d03041b3d11a2e84ff862039137fbab15080070141265f82ba7f7137efc"
    ]
   ],
   "pistas": [
    "Em vez de juntar tudo e ordenar no fim, observe que cada lista já está ordenada.",
    "Coloque o primeiro elemento de cada lista em uma heap e insira o próximo elemento da mesma lista após removê-lo."
   ],
   "es": {
    "titulo": "Combinar k listas ordenadas",
    "enunciado": "Recibe una lista de listas de enteros, donde cada lista interna ya está ordenada en orden no decreciente. Combínalas todas en una única lista también ordenada en orden no decreciente. Se permiten listas internas vacías.",
    "pistas": [
     "En lugar de juntar todo y ordenar al final, observa que cada lista ya está ordenada.",
     "Coloca el primer elemento de cada lista en un montículo (heap) e inserta el siguiente elemento de la misma lista después de extraerlo."
    ]
   }
  },
  {
   "titulo": "Próximo maior elemento à direita",
   "nivel": "fácil",
   "nombre_funcion": "siguiente_mayor_derecha",
   "firma": "def siguiente_mayor_derecha(numeros: list[int]) -> list[int]:",
   "enunciado": "Receba uma lista de números inteiros e retorne uma nova lista em que cada posição contém o primeiro número maior que aparece à direita do elemento correspondente. Se não existir um número maior à direita, use -1. A solução deve percorrer a lista em tempo O(n).",
   "pruebas": [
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
   "ocultos": [
    [
     [
      [
       2,
       2,
       2
      ]
     ],
     "sha256:50cdb22fecc4d830aab8dfb5280dca39a4e18974f0adbe1f68cfcf2ce4ac497b"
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
     "sha256:3e13ba7c8c9a45309c778865cf4f2e189bd3a9dcc547240f92336af1d4c3490a"
    ]
   ],
   "pistas": [
    "Pense em quais elementos ainda não encontraram uma resposta enquanto você percorre a lista.",
    "Use uma pilha de índices. Quando encontrar um valor maior, resolva os índices no topo da pilha enquanto isso for possível."
   ],
   "es": {
    "titulo": "Siguiente elemento mayor a la derecha",
    "enunciado": "Recibe una lista de números enteros y devuelve una nueva lista en la que cada posición contiene el primer número mayor que aparece a la derecha del elemento correspondiente. Si no existe un número mayor a la derecha, usa -1. La solución debe recorrer la lista en tiempo O(n).",
    "pistas": [
     "Piensa en qué elementos aún no han encontrado una respuesta mientras recorres la lista.",
     "Usa una pila de índices. Al encontrar un valor mayor, resuelve los índices en la cima de la pila mientras sea posible."
    ]
   }
  },
  {
   "titulo": "Quantidade de subarrays com soma igual a k",
   "nivel": "médio",
   "nombre_funcion": "contar_subarrays_suma_k",
   "firma": "def contar_subarrays_suma_k(numeros: list[int], k: int) -> int:",
   "enunciado": "Receba uma lista de inteiros e um inteiro k. Retorne quantos subarrays contíguos possuem soma exatamente igual a k. Um subarray pode ter um ou mais elementos. A solução deve ter complexidade O(n).",
   "pruebas": [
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ]
   ],
   "pistas": [
    "Considere a soma acumulada até cada posição.",
    "Se a soma atual é S, procure quantas vezes a soma S - k já apareceu antes."
   ],
   "es": {
    "titulo": "Cantidad de subarreglos con suma igual a k",
    "enunciado": "Recibe una lista de enteros y un entero k. Devuelve cuántos subarreglos contiguos tienen una suma exactamente igual a k. Un subarreglo puede tener uno o más elementos. La solución debe tener complejidad O(n).",
    "pistas": [
     "Considera la suma acumulada hasta cada posición.",
     "Si la suma actual es S, busca cuántas veces apareció antes la suma S - k."
    ]
   }
  },
  {
   "titulo": "Maior sequência consecutiva",
   "nivel": "difícil",
   "nombre_funcion": "mayor_secuencia_consecutiva",
   "firma": "def mayor_secuencia_consecutiva(numeros: list[int]) -> int:",
   "enunciado": "Receba uma lista não ordenada de números inteiros e retorne o tamanho da maior sequência de valores consecutivos distintos. Os valores da sequência não precisam estar em posições adjacentes na lista. Por exemplo, [100,4,200,1,3,2] possui a sequência ordenada [1,2,3,4], de tamanho 4. A solução deve ter complexidade média O(n).",
   "pruebas": [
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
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
     "sha256:6b86b273ff34fce19d6b804eff5a3f5747ada4eaa22f1d49c01e52ddb7875b4b"
    ]
   ],
   "pistas": [
    "Evite ordenar a lista, pois isso aumentaria a complexidade para O(n log n).",
    "Use um conjunto e inicie uma contagem apenas quando o número anterior da possível sequência não estiver presente."
   ],
   "es": {
    "titulo": "Mayor secuencia consecutiva",
    "enunciado": "Recibe una lista no ordenada de números enteros y devuelve la longitud de la mayor secuencia de valores consecutivos distintos. Los valores de la secuencia no necesitan estar en posiciones adyacentes de la lista. Por ejemplo, [100,4,200,1,3,2] tiene la secuencia ordenada [1,2,3,4], de longitud 4. La solución debe tener complejidad promedio O(n).",
    "pistas": [
     "Evita ordenar la lista, ya que eso aumentaría la complejidad a O(n log n).",
     "Usa un conjunto e inicia un conteo solo cuando el número anterior de la posible secuencia no esté presente."
    ]
   }
  },
  {
   "titulo": "Maior soma de k elementos consecutivos",
   "nivel": "fácil",
   "nombre_funcion": "mayor_suma_ventana",
   "firma": "def mayor_suma_ventana(numeros: list, k: int) -> int:",
   "enunciado": "Dada uma lista não vazia de inteiros e um inteiro k válido, retorne a maior soma possível de k elementos consecutivos. Considere que 1 <= k <= tamanho da lista.",
   "pruebas": [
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
     "sha256:7902699be42c8a8e46fbbb4501726517e86b22c56a189f7625a6da49081b2451"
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
     "sha256:e629fa6598d732768f7c726b4b621285f9c3b85303900aa912017db7617d8bdb"
    ]
   ],
   "pistas": [
    "Calcule a soma da primeira janela antes de percorrer o restante da lista.",
    "Ao avançar a janela, subtraia o elemento que saiu e some o elemento que entrou."
   ],
   "es": {
    "titulo": "Mayor suma de k elementos consecutivos",
    "enunciado": "Dada una lista no vacía de enteros y un entero k válido, devuelve la mayor suma posible de k elementos consecutivos. Considera que 1 <= k <= tamaño de la lista.",
    "pistas": [
     "Calcula la suma de la primera ventana antes de recorrer el resto de la lista.",
     "Al desplazar la ventana, resta el elemento que salió y suma el elemento que entró."
    ]
   }
  },
  {
   "titulo": "Menor sublista com soma mínima",
   "nivel": "médio",
   "nombre_funcion": "menor_sublista_suma",
   "firma": "def menor_sublista_suma(objetivo: int, numeros: list) -> int:",
   "enunciado": "Dado um inteiro objetivo positivo e uma lista de inteiros positivos, retorne o tamanho da menor sublista contínua cuja soma seja maior ou igual ao objetivo. Retorne 0 se nenhuma sublista atingir o objetivo.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      100,
      []
     ],
     "sha256:5feceb66ffc86f38d952786c6d696c79c2dbc239dd4e91b46729d73a27fb57e9"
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
     "sha256:4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a"
    ]
   ],
   "pistas": [
    "Mantenha uma janela contínua e acompanhe sua soma.",
    "Quando a soma alcançar o objetivo, tente remover elementos pela esquerda enquanto a condição continuar sendo satisfeita."
   ],
   "es": {
    "titulo": "Sublista más pequeña con suma mínima",
    "enunciado": "Dado un entero objetivo positivo y una lista de enteros positivos, retorna el tamaño de la sublista continua más pequeña cuya suma sea mayor o igual al objetivo. Retorna 0 si ninguna sublista alcanza el objetivo.",
    "pistas": [
     "Mantén una ventana continua y sigue su suma.",
     "Cuando la suma alcance el objetivo, intenta eliminar elementos por la izquierda mientras se siga cumpliendo la condición."
    ]
   }
  },
  {
   "titulo": "Menor janela que contém todos os caracteres",
   "nivel": "difícil",
   "nombre_funcion": "menor_ventana",
   "firma": "def menor_ventana(texto: str, patron: str) -> str:",
   "enunciado": "Dadas as strings texto e patron, retorne a menor substring contínua de texto que contenha todos os caracteres de patron, respeitando suas quantidades. Se houver mais de uma menor substring com o mesmo tamanho, retorne a que aparece primeiro em texto. Retorne uma string vazia se não existir janela válida ou se patron for vazio.",
   "pruebas": [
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
   "ocultos": [
    [
     [
      "abc",
      ""
     ],
     "sha256:12ae32cb1ec02d01eda3581b127c1fee3b0dc53572ed6baf239721a03d82e126"
    ],
    [
     [
      "cabwefgewcwaefgcf",
      "cae"
     ],
     "sha256:229cb23e2f6853173a98ed54d5359fb3476364840afb5408ae08e5ff145e1dd4"
    ]
   ],
   "pistas": [
    "Conte quantas vezes cada caractere do padrão precisa aparecer.",
    "Expanda a janela até ela ser válida e, então, mova a esquerda para tentar reduzi-la sem perder caracteres necessários."
   ],
   "es": {
    "titulo": "Ventana mínima que contiene todos los caracteres",
    "enunciado": "Dadas las cadenas texto y patron, devuelve la subcadena continua más corta de texto que contenga todos los caracteres de patron, respetando sus cantidades. Si hay más de una subcadena mínima del mismo tamaño, devuelve la que aparece primero en texto. Devuelve una cadena vacía si no existe una ventana válida o si patron está vacío.",
    "pistas": [
     "Cuenta cuántas veces debe aparecer cada carácter del patrón.",
     "Expande la ventana hasta que sea válida y, luego, mueve la izquierda para intentar reducirla sin perder los caracteres necesarios."
    ]
   }
  }
 ],
 "preguntas": [
  {
   "pregunta": "Qual a complexidade de buscar um item numa lista NÃO ordenada?",
   "opciones": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n²)"
   ],
   "respuesta": 2,
   "explicacion": "No pior caso é preciso olhar todos os elementos: O(n).",
   "es": {
    "pregunta": "¿Cuál es la complejidad de buscar un elemento en una lista NO ordenada?",
    "opciones": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n²)"
    ],
    "explicacion": "En el peor caso es necesario revisar todos los elementos: O(n)."
   }
  },
  {
   "pregunta": "Qual a complexidade média de buscar uma chave num dict do Python?",
   "opciones": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n log n)"
   ],
   "respuesta": 0,
   "explicacion": "dict é uma tabela hash: acesso médio O(1) (pior caso O(n) com muitas colisões).",
   "es": {
    "pregunta": "¿Cuál es la complejidad promedio de buscar una clave en un dict de Python?",
    "opciones": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n log n)"
    ],
    "explicacion": "dict es una tabla hash: acceso promedio O(1) (peor caso O(n) con muchas colisiones)."
   }
  },
  {
   "pregunta": "Qual a complexidade do merge sort?",
   "opciones": [
    "O(n)",
    "O(n log n)",
    "O(n²)",
    "O(2^n)"
   ],
   "respuesta": 1,
   "explicacion": "Divide em log n níveis e cada nível faz O(n) de trabalho: O(n log n) sempre.",
   "es": {
    "pregunta": "¿Cuál es la complejidad de merge sort?",
    "opciones": [
     "O(n)",
     "O(n log n)",
     "O(n²)",
     "O(2^n)"
    ],
    "explicacion": "Divide en log n niveles y cada nivel realiza O(n) de trabajo: siempre O(n log n)."
   }
  },
  {
   "pregunta": "Qual estrutura segue a regra LIFO (último a entrar, primeiro a sair)?",
   "opciones": [
    "Fila",
    "Pilha",
    "Heap",
    "Árvore"
   ],
   "respuesta": 1,
   "explicacion": "Pilha (stack). Fila (queue) é FIFO.",
   "es": {
    "pregunta": "¿Qué estructura sigue la regla LIFO (último en entrar, primero en salir)?",
    "opciones": [
     "Cola",
     "Pila",
     "Heap",
     "Árbol"
    ],
    "explicacion": "Pila (stack). Cola (queue) es FIFO."
   }
  },
  {
   "pregunta": "Para fazer uma busca em largura (BFS) num grafo, a estrutura usada é:",
   "opciones": [
    "Pilha",
    "Fila",
    "Dicionário ordenado",
    "Heap máximo"
   ],
   "respuesta": 1,
   "explicacion": "BFS usa fila; DFS usa pilha (ou recursão).",
   "es": {
    "pregunta": "Para realizar una búsqueda en anchura (BFS) en un grafo, la estructura utilizada es:",
    "opciones": [
     "Pila",
     "Cola",
     "Diccionario ordenado",
     "Montículo máximo"
    ],
    "explicacion": "BFS usa una cola; DFS usa una pila (o recursión)."
   }
  },
  {
   "pregunta": "Em Python, qual destes tipos é imutável?",
   "opciones": [
    "list",
    "dict",
    "set",
    "tuple"
   ],
   "respuesta": 3,
   "explicacion": "tuple é imutável (por isso pode ser chave de dict). list, dict e set são mutáveis.",
   "es": {
    "pregunta": "En Python, ¿cuál de estos tipos es inmutable?",
    "opciones": [
     "list",
     "dict",
     "set",
     "tuple"
    ],
    "explicacion": "tuple es inmutable (por eso puede ser clave de dict). list, dict y set son mutables."
   }
  },
  {
   "pregunta": "O que acontece em: def f(x, lista=[]): lista.append(x); return lista — chamando f(1) e depois f(2)?",
   "opciones": [
    "[1] e [2]",
    "[1] e [1, 2]",
    "Erro",
    "[2] e [2]"
   ],
   "respuesta": 1,
   "explicacion": "O valor padrão é criado UMA vez. Use lista=None e crie a lista dentro da função.",
   "es": {
    "pregunta": "¿Qué sucede en: def f(x, lista=[]): lista.append(x); return lista - al llamar a f(1) y luego a f(2)?",
    "opciones": [
     "[1] e [2]",
     "[1] e [1, 2]",
     "Error",
     "[2] e [2]"
    ],
    "explicacion": "El valor predeterminado se crea UNA sola vez. Usa lista=None y crea la lista dentro de la función."
   }
  },
  {
   "pregunta": "Qual a diferença entre '==' e 'is' em Python?",
   "opciones": [
    "Nenhuma",
    "'is' compara identidade (mesmo objeto); '==' compara valor",
    "'==' compara identidade; 'is' compara valor",
    "'is' só funciona com números"
   ],
   "respuesta": 1,
   "explicacion": "Use 'is' para None (x is None) e '==' para comparar valores.",
   "es": {
    "pregunta": "¿Cuál es la diferencia entre '==' e 'is' en Python?",
    "opciones": [
     "Ninguna",
     "'is' compara identidad (el mismo objeto); '==' compara valor",
     "'==' compara identidad; 'is' compara valor",
     "'is' solo funciona con números"
    ],
    "explicacion": "Usa 'is' para None (x is None) y '==' para comparar valores."
   }
  },
  {
   "pregunta": "Em SQL, qual cláusula filtra resultados DEPOIS de um GROUP BY?",
   "opciones": [
    "WHERE",
    "HAVING",
    "ORDER BY",
    "LIMIT"
   ],
   "respuesta": 1,
   "explicacion": "WHERE filtra linhas antes de agrupar; HAVING filtra os grupos.",
   "es": {
    "pregunta": "En SQL, ¿qué cláusula filtra resultados DESPUÉS de un GROUP BY?",
    "opciones": [
     "WHERE",
     "HAVING",
     "ORDER BY",
     "LIMIT"
    ],
    "explicacion": "WHERE filtra filas antes de agrupar; HAVING filtra los grupos."
   }
  },
  {
   "pregunta": "Um LEFT JOIN entre A e B retorna:",
   "opciones": [
    "Só linhas com par nas duas tabelas",
    "Todas as linhas de A, com B quando houver par",
    "Todas as linhas de B",
    "O produto cartesiano"
   ],
   "respuesta": 1,
   "explicacion": "Linhas de A sem par em B aparecem com NULL nas colunas de B.",
   "es": {
    "pregunta": "Un LEFT JOIN entre A y B devuelve:",
    "opciones": [
     "Solo filas con coincidencia en ambas tablas",
     "Todas las filas de A, con B cuando haya coincidencia",
     "Todas las filas de B",
     "El producto cartesiano"
    ],
    "explicacion": "Las filas de A sin coincidencia en B aparecen con NULL en las columnas de B."
   }
  },
  {
   "pregunta": "Qual comando do Git cria um novo commit que desfaz um commit anterior, sem reescrever o histórico?",
   "opciones": [
    "git reset --hard",
    "git revert",
    "git checkout",
    "git stash"
   ],
   "respuesta": 1,
   "explicacion": "git revert é seguro em branches compartilhadas; reset reescreve o histórico.",
   "es": {
    "pregunta": "¿Qué comando de Git crea un nuevo commit que deshace un commit anterior, sin reescribir el historial?",
    "opciones": [
     "git reset --hard",
     "git revert",
     "git checkout",
     "git stash"
    ],
    "explicacion": "git revert es seguro en ramas compartidas; reset reescribe el historial."
   }
  },
  {
   "pregunta": "O que faz 'git rebase'?",
   "opciones": [
    "Apaga a branch",
    "Reaplica seus commits em cima de outra base",
    "Envia commits ao servidor",
    "Junta dois repositórios"
   ],
   "respuesta": 1,
   "explicacion": "Deixa o histórico linear. Nunca faça rebase de commits que outras pessoas já baixaram.",
   "es": {
    "pregunta": "¿Qué hace 'git rebase'?",
    "opciones": [
     "Elimina la branch",
     "Reaplica tus commits sobre otra base",
     "Envía commits al servidor",
     "Une dos repositorios"
    ],
    "explicacion": "Deja el historial lineal. Nunca hagas rebase de commits que otras personas ya descargaron."
   }
  },
  {
   "pregunta": "Em POO, 'polimorfismo' significa:",
   "opciones": [
    "Esconder atributos",
    "Objetos de classes diferentes responderem à mesma interface/método",
    "Uma classe herdar de várias",
    "Criar objetos sem classe"
   ],
   "respuesta": 1,
   "explicacion": "Ex.: forma.area() funciona para Circulo e Quadrado, cada um com sua implementação.",
   "es": {
    "pregunta": "En POO, «polimorfismo» significa:",
    "opciones": [
     "Ocultar atributos",
     "Objetos de clases diferentes que responden a la misma interfaz/método",
     "Una clase hereda de varias",
     "Crear objetos sin clase"
    ],
    "explicacion": "Ej.: forma.area() funciona para Circulo y Quadrado, cada uno con su propia implementación."
   }
  },
  {
   "pregunta": "O 'S' de SOLID significa:",
   "opciones": [
    "Single Responsibility (responsabilidade única)",
    "Static typing",
    "Separation of data",
    "Simple design"
   ],
   "respuesta": 0,
   "explicacion": "Cada classe deve ter um único motivo para mudar.",
   "es": {
    "pregunta": "La 'S' de SOLID significa:",
    "opciones": [
     "Single Responsibility (responsabilidad única)",
     "Static typing",
     "Separation of data",
     "Simple design"
    ],
    "explicacion": "Cada clase debe tener un único motivo para cambiar."
   }
  },
  {
   "pregunta": "Qual a complexidade de inserir no INÍCIO de uma list do Python (list.insert(0, x))?",
   "opciones": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n²)"
   ],
   "respuesta": 2,
   "explicacion": "Todos os elementos andam uma posição. Para isso use collections.deque (appendleft é O(1)).",
   "es": {
    "pregunta": "¿Cuál es la complejidad de insertar al INICIO de una list de Python (list.insert(0, x))?",
    "opciones": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n²)"
    ],
    "explicacion": "Todos los elementos se desplazan una posición. Para ello usa collections.deque (appendleft es O(1))."
   }
  },
  {
   "pregunta": "Uma função recursiva sem caso base vai:",
   "opciones": [
    "Retornar None",
    "Rodar até estourar o limite de recursão (RecursionError)",
    "Ser otimizada pelo Python",
    "Retornar 0"
   ],
   "respuesta": 1,
   "explicacion": "Python não otimiza recursão de cauda; o limite padrão é ~1000 chamadas.",
   "es": {
    "pregunta": "Una función recursiva sin caso base va a:",
    "opciones": [
     "Devolver None",
     "Ejecutarse hasta superar el límite de recursión (RecursionError)",
     "Ser optimizada por Python",
     "Devolver 0"
    ],
    "explicacion": "Python no optimiza la recursión de cola; el límite predeterminado es de ~1000 llamadas."
   }
  },
  {
   "pregunta": "Qual a altura de uma árvore binária de busca BALANCEADA com n nós?",
   "opciones": [
    "O(1)",
    "O(log n)",
    "O(n)",
    "O(n log n)"
   ],
   "respuesta": 1,
   "explicacion": "Por isso busca/inserção nela custam O(log n). Desbalanceada pode virar O(n).",
   "es": {
    "pregunta": "¿Cuál es la altura de un árbol binario de búsqueda BALANCEADO con n nodos?",
    "opciones": [
     "O(1)",
     "O(log n)",
     "O(n)",
     "O(n log n)"
    ],
    "explicacion": "Por eso buscar/insertar en él cuesta O(log n). Si está desbalanceado puede convertirse en O(n)."
   }
  },
  {
   "pregunta": "Qual a complexidade de inserir um elemento no INÍCIO de uma lista encadeada?",
   "opciones": [
    "O(n log n)",
    "O(n)",
    "O(1)",
    "O(log n)"
   ],
   "respuesta": 2,
   "explicacion": "Basta criar o nó e apontá-lo para a antiga cabeça: O(1). Inserir no meio exige percorrer até a posição: O(n).",
   "es": {
    "pregunta": "¿Cuál es la complejidad de insertar un elemento al INICIO de una lista enlazada?",
    "opciones": [
     "O(n log n)",
     "O(n)",
     "O(1)",
     "O(log n)"
    ],
    "explicacion": "Solo hay que crear el nodo y apuntarlo a la antigua cabeza: O(1). Insertar en medio requiere recorrer hasta la posición: O(n)."
   }
  },
  {
   "pregunta": "Qual estrutura é a mais eficiente para buscar um valor a partir de uma chave?",
   "opciones": [
    "Grafo",
    "Tabela hash (dict)",
    "Lista ordenada",
    "Heap"
   ],
   "respuesta": 1,
   "explicacion": "A tabela hash (dict em Python) faz busca por chave em O(1) em média.",
   "es": {
    "pregunta": "¿Qué estructura es la más eficiente para buscar un valor a partir de una clave?",
    "opciones": [
     "Grafo",
     "Tabla hash (dict)",
     "Lista ordenada",
     "Heap"
    ],
    "explicacion": "La tabla hash (dict en Python) realiza búsquedas por clave en O(1) en promedio."
   }
  },
  {
   "pregunta": "O que o GIL (Global Interpreter Lock) faz no CPython?",
   "opciones": [
    "Permite que threads rodem em vários núcleos ao mesmo tempo",
    "Garante que só uma thread execute bytecode Python por vez",
    "Criptografa o código",
    "Acelera operações de I/O"
   ],
   "respuesta": 1,
   "explicacion": "Por causa do GIL, threads não aceleram código que só usa CPU; para isso use multiprocessing. Para I/O, threads ainda ajudam.",
   "es": {
    "pregunta": "¿Qué hace el GIL (Global Interpreter Lock) en CPython?",
    "opciones": [
     "Permite que los threads se ejecuten en varios núcleos al mismo tiempo",
     "Garantiza que solo un thread ejecute bytecode de Python a la vez",
     "Cifra el código",
     "Acelera operaciones de I/O"
    ],
    "explicacion": "Debido al GIL, los threads no aceleran código que solo usa CPU; para eso usa multiprocessing. Para I/O, los threads siguen ayudando."
   }
  },
  {
   "pregunta": "Qual a principal vantagem de um gerador (x for x in dados) sobre uma list comprehension [x for x in dados]?",
   "opciones": [
    "Permite acessar por índice",
    "Pode ser percorrido várias vezes",
    "É sempre mais rápido",
    "Produz os valores sob demanda, usando pouca memória"
   ],
   "respuesta": 3,
   "explicacion": "O gerador não monta a lista inteira na memória; em compensação só pode ser percorrido uma vez.",
   "es": {
    "pregunta": "¿Cuál es la principal ventaja de un generador (x for x in dados) sobre una list comprehension [x for x in dados]?",
    "opciones": [
     "Permite acceder por índice",
     "Puede recorrerse varias veces",
     "Es siempre más rápido",
     "Produce los valores bajo demanda, usando poca memoria"
    ],
    "explicacion": "El generador no construye la lista completa en memoria; a cambio, solo puede recorrerse una vez."
   }
  },
  {
   "pregunta": "Qual comando SQL é usado para criar índices em uma tabela?",
   "opciones": [
    "INSERT INTO",
    "CREATE INDEX",
    "ALTER TABLE",
    "UPDATE"
   ],
   "respuesta": 1,
   "explicacion": "O comando CREATE INDEX é usado para adicionar índices a uma tabela para melhorar a eficiência de consultas.",
   "es": {
    "pregunta": "¿Qué comando SQL se usa para crear índices en una tabla?",
    "opciones": [
     "INSERT INTO",
     "CREATE INDEX",
     "ALTER TABLE",
     "UPDATE"
    ],
    "explicacion": "El comando CREATE INDEX se usa para añadir índices a una tabla y mejorar la eficiencia de las consultas."
   }
  },
  {
   "pregunta": "Qual método HTTP é usado para recuperar dados de um servidor?",
   "opciones": [
    "PUT",
    "DELETE",
    "GET",
    "POST"
   ],
   "respuesta": 2,
   "explicacion": "O método GET é usado para solicitar dados de um servidor.",
   "es": {
    "pregunta": "¿Qué método HTTP se utiliza para recuperar datos de un servidor?",
    "opciones": [
     "PUT",
     "DELETE",
     "GET",
     "POST"
    ],
    "explicacion": "El método GET se utiliza para solicitar datos de un servidor."
   }
  },
  {
   "pregunta": "Qual é a vantagem de usar decorators em Python?",
   "opciones": [
    "Aumentar a segurança do código",
    "Facilitar a manutenção do código",
    "Adicionar funcionalidades a funções ou métodos",
    "Aumentar a velocidade de execução"
   ],
   "respuesta": 2,
   "explicacion": "Decorators permitem adicionar funcionalidades adicionais a funções ou métodos de forma concisa e modular.",
   "es": {
    "pregunta": "¿Cuál es la ventaja de usar decorators en Python?",
    "opciones": [
     "Aumentar la seguridad del código",
     "Facilitar el mantenimiento del código",
     "Añadir funcionalidades a funciones o métodos",
     "Aumentar la velocidad de ejecución"
    ],
    "explicacion": "Los decorators permiten añadir funcionalidades adicionales a funciones o métodos de forma concisa y modular."
   }
  },
  {
   "pregunta": "Qual é a diferença entre *args e **kwargs em Python?",
   "opciones": [
    "Ambos são usados para passar argumentos",
    "*args é usado para passar argumentos nomeados, **kwargs para argumentos posicionais",
    "Não há diferença",
    "*args é usado para passar argumentos posicionais, **kwargs para argumentos nomeados"
   ],
   "respuesta": 3,
   "explicacion": "*args é usado para passar argumentos posicionais, enquanto **kwargs é usado para passar argumentos nomeados.",
   "es": {
    "pregunta": "¿Cuál es la diferencia entre *args y **kwargs en Python?",
    "opciones": [
     "Ambos se utilizan para pasar argumentos",
     "*args se utiliza para pasar argumentos con nombre, **kwargs para argumentos posicionales",
     "No hay diferencia",
     "*args se utiliza para pasar argumentos posicionales, **kwargs para argumentos con nombre"
    ],
    "explicacion": "*args se utiliza para pasar argumentos posicionales, mientras que **kwargs se utiliza para pasar argumentos con nombre."
   }
  },
  {
   "pregunta": "Qual é o propósito do JOIN em SQL?",
   "opciones": [
    "Filtrar linhas com base em uma condição",
    "Ordenar os resultados de uma consulta",
    "Combinar linhas de várias tabelas",
    "Limitar o número de resultados"
   ],
   "respuesta": 2,
   "explicacion": "O JOIN é usado para combinar linhas de várias tabelas com base em uma condição de relacionamento.",
   "es": {
    "pregunta": "¿Cuál es el propósito de JOIN en SQL?",
    "opciones": [
     "Filtrar filas según una condición",
     "Ordenar los resultados de una consulta",
     "Combinar filas de varias tablas",
     "Limitar el número de resultados"
    ],
    "explicacion": "JOIN se usa para combinar filas de varias tablas según una condición de relación."
   }
  },
  {
   "pregunta": "Qual é a diferença entre testes unitários e testes de integração?",
   "opciones": [
    "Testes unitários testam a interação entre componentes, testes de integração testam unidades de código",
    "Ambos são usados para testar a mesma coisa",
    "Não há diferença",
    "Testes unitários testam unidades de código, testes de integração testam a interação entre componentes"
   ],
   "respuesta": 3,
   "explicacion": "Testes unitários se concentram em unidades de código individuais, enquanto testes de integração avaliam a interação entre diferentes partes do sistema.",
   "es": {
    "pregunta": "¿Cuál es la diferencia entre pruebas unitarias y pruebas de integración?",
    "opciones": [
     "Las pruebas unitarias prueban la interacción entre componentes, las pruebas de integración prueban unidades de código",
     "Ambas se utilizan para probar lo mismo",
     "No hay diferencia",
     "Las pruebas unitarias prueban unidades de código, las pruebas de integración prueban la interacción entre componentes"
    ],
    "explicacion": "Las pruebas unitarias se centran en unidades de código individuales, mientras que las pruebas de integración evalúan la interacción entre diferentes partes del sistema."
   }
  },
  {
   "pregunta": "Qual é o conceito de POO (Programação Orientada a Objetos)?",
   "opciones": [
    "Programação baseada em eventos",
    "Programação baseada em funções",
    "Programação baseada em classes e objetos",
    "Programação baseada em procedimentos"
   ],
   "respuesta": 2,
   "explicacion": "POO é uma abordagem de programação que usa classes e objetos para organizar e estruturar o código.",
   "es": {
    "pregunta": "¿Cuál es el concepto de POO (Programación Orientada a Objetos)?",
    "opciones": [
     "Programación basada en eventos",
     "Programación basada en funciones",
     "Programación basada en clases y objetos",
     "Programación basada en procedimientos"
    ],
    "explicacion": "La POO es un enfoque de programación que usa clases y objetos para organizar y estructurar el código."
   }
  },
  {
   "pregunta": "Qual é a função do método __init__ em uma classe Python?",
   "opciones": [
    "Gerenciar exceções",
    "Definir métodos da classe",
    "Exibir mensagens",
    "Inicializar os atributos do objeto (instância)"
   ],
   "respuesta": 3,
   "explicacion": "O método __init__ é chamado automaticamente quando uma instância de uma classe é criada, usada para inicializar os atributos.",
   "es": {
    "pregunta": "¿Cuál es la función del método __init__ en una clase de Python?",
    "opciones": [
     "Gestionar excepciones",
     "Definir métodos de la clase",
     "Mostrar mensajes",
     "Inicializar los atributos del objeto (instancia)"
    ],
    "explicacion": "El método __init__ se llama automáticamente cuando se crea una instancia de una clase y se utiliza para inicializar los atributos."
   }
  },
  {
   "pregunta": "Para que serve a cláusula GROUP BY em SQL?",
   "opciones": [
    "Limitar o número de resultados",
    "Agrupar linhas com base em uma ou mais colunas",
    "Ordenar os resultados de uma consulta",
    "Filtrar linhas com base em uma condição"
   ],
   "respuesta": 1,
   "explicacion": "O GROUP BY é usado para agrupar linhas com base em uma ou mais colunas, permitindo a aplicação de funções agregadas como SUM ou AVG.",
   "es": {
    "pregunta": "¿Para qué sirve la cláusula GROUP BY en SQL?",
    "opciones": [
     "Limitar el número de resultados",
     "Agrupar filas según una o más columnas",
     "Ordenar los resultados de una consulta",
     "Filtrar filas según una condición"
    ],
    "explicacion": "GROUP BY se usa para agrupar filas según una o más columnas, permitiendo aplicar funciones agregadas como SUM o AVG."
   }
  }
 ],
 "comportamentales": [
  {
   "pregunta": "Conte uma vez em que você teve um conflito com um colega de trabalho.",
   "categoria": "história (STAR)",
   "que_evaluan": "Como você lida com conflitos sem prejudicar a colaboração e a entrega.",
   "pistas": [
    "Explique o fato sem atacar a pessoa",
    "Mostre como ouviu o outro lado",
    "Feche com um resultado prático"
   ],
   "star": {
    "situacion": "Durante uma entrega de integração, eu e outro desenvolvedor discordávamos sobre quem deveria corrigir falhas na API.",
    "tarea": "Precisávamos resolver os erros sem atrasar o deploy previsto para a semana.",
    "accion": "Marquei uma conversa curta, levantamos os logs e dividimos as responsabilidades com base na origem de cada problema.",
    "resultado": "Corrigimos 12 falhas antes do deploy e mantivemos uma relação de trabalho mais clara."
   },
   "respuesta_modelo": "Em uma entrega de integração, um colega e eu começamos a discordar sobre a origem de erros que apareciam no ambiente de homologação. A conversa estava ficando improdutiva porque cada um acreditava que o problema vinha do código do outro. Em vez de continuar discutindo no chat, sugeri uma chamada de 20 minutos. Levamos logs, exemplos de requisição e o histórico de mudanças. Descobrimos que havia uma validação incompleta no meu serviço e uma inconsistência no contrato da API dele. Dividimos as correções e combinamos testes conjuntos. Em dois dias, corrigimos 12 erros e o deploy ocorreu no prazo. Depois disso, criamos uma checklist de integração para evitar o mesmo tipo de atrito.",
   "evita": [
    "Culpar o colega durante toda a resposta",
    "Dizer que nunca teve conflitos"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que tuviste un conflicto con un compañero de trabajo.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Cómo manejas los conflictos sin perjudicar la colaboración ni la entrega.",
    "pistas": [
     "Explica el hecho sin atacar a la persona",
     "Muestra cómo escuchaste la otra perspectiva",
     "Termina con un resultado práctico"
    ],
    "star": {
     "situacion": "Durante una entrega de integración, otro desarrollador y yo no estábamos de acuerdo sobre quién debía corregir fallos en la API.",
     "tarea": "Necesitábamos resolver los errores sin retrasar el despliegue previsto para la semana.",
     "accion": "Programé una conversación breve, revisamos los logs y dividimos las responsabilidades según el origen de cada problema.",
     "resultado": "Corregimos 12 fallos antes del despliegue y mantuvimos una relación de trabajo más clara."
    },
    "respuesta_modelo": "En una entrega de integración, un compañero y yo empezamos a discrepar sobre el origen de los errores que aparecían en el entorno de pruebas. La conversación se estaba volviendo improductiva porque cada uno creía que el problema provenía del código del otro. En lugar de seguir discutiendo en el chat, sugerí una llamada de 20 minutos. Llevamos logs, ejemplos de solicitudes y el historial de cambios. Descubrimos que había una validación incompleta en mi servicio y una inconsistencia en el contrato de su API. Dividimos las correcciones y acordamos pruebas conjuntas. En dos días, corregimos 12 errores y el despliegue se realizó a tiempo. Después de eso, creamos una lista de verificación de integración para evitar el mismo tipo de fricción.",
    "evita": [
     "Culpar al compañero durante toda la respuesta",
     "Decir que nunca has tenido conflictos"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você cometeu um erro em um projeto.",
   "categoria": "história (STAR)",
   "que_evaluan": "Se você assume responsabilidade, corrige impactos e aprende com falhas.",
   "pistas": [
    "Assuma sua parte claramente",
    "Mostre a correção imediata",
    "Explique o aprendizado aplicado"
   ],
   "star": {
    "situacion": "Eu publiquei uma alteração de banco sem considerar um relatório que ainda dependia de uma coluna antiga.",
    "tarea": "Restaurar o funcionamento do relatório e reduzir o impacto para os usuários.",
    "accion": "Acionei o time, reverti a migração, corrigi o código e adicionei validações ao processo de deploy.",
    "resultado": "O serviço foi normalizado em 35 minutos e a falha não voltou a ocorrer."
   },
   "respuesta_modelo": "Em um projeto interno, eu removi uma coluna do banco depois de atualizar a aplicação principal, mas deixei passar um relatório agendado que ainda consultava essa coluna. Na manhã seguinte, o relatório falhou e cerca de 18 pessoas ficaram sem acesso aos dados atualizados. Assim que identifiquei o problema, avisei o time e assumi a responsabilidade. Reverti a migração, corrigi a consulta do relatório e validei o fluxo em homologação antes de publicar novamente. O serviço voltou ao normal em aproximadamente 35 minutos. Depois disso, propus uma checklist para mudanças de schema, incluindo jobs, relatórios e integrações. Ela passou a ser usada nos deploys e evitou recorrências semelhantes.",
   "evita": [
    "Tentar transformar o erro em culpa de outra pessoa",
    "Escolher um erro sem impacto nem aprendizado"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que cometiste un error en un proyecto.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Si asumes la responsabilidad, corriges los impactos y aprendes de los errores.",
    "pistas": [
     "Asume claramente tu parte",
     "Muestra la corrección inmediata",
     "Explica el aprendizaje aplicado"
    ],
    "star": {
     "situacion": "Publiqué un cambio en la base de datos sin considerar un informe que aún dependía de una columna antigua.",
     "tarea": "Restaurar el funcionamiento del informe y reducir el impacto para los usuarios.",
     "accion": "Contacté al equipo, revertí la migración, corregí el código y añadí validaciones al proceso de despliegue.",
     "resultado": "El servicio se normalizó en 35 minutos y el error no volvió a ocurrir."
    },
    "respuesta_modelo": "En un proyecto interno, eliminé una columna de la base de datos después de actualizar la aplicación principal, pero pasé por alto un informe programado que aún consultaba esa columna. A la mañana siguiente, el informe falló y unas 18 personas se quedaron sin acceso a los datos actualizados. En cuanto identifiqué el problema, avisé al equipo y asumí la responsabilidad. Revertí la migración, corregí la consulta del informe y validé el flujo en el entorno de pruebas antes de publicar de nuevo. El servicio volvió a la normalidad en aproximadamente 35 minutos. Después de eso, propuse una lista de verificación para los cambios de esquema, incluidos jobs, informes e integraciones. Empezó a utilizarse en los despliegues y evitó incidencias similares.",
    "evita": [
     "Intentar convertir el error en culpa de otra persona",
     "Elegir un error sin impacto ni aprendizaje"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você trabalhou com um prazo apertado.",
   "categoria": "história (STAR)",
   "que_evaluan": "Como você prioriza, comunica riscos e entrega valor sob pressão.",
   "pistas": [
    "Explique como definiu o essencial",
    "Comunique riscos e trade-offs",
    "Mostre o que foi entregue"
   ],
   "star": {
    "situacion": "Uma regra fiscal mudou e precisava estar no sistema em quatro dias úteis.",
    "tarea": "Entregar a funcionalidade com segurança antes do fechamento mensal.",
    "accion": "Quebrei o escopo em partes, alinhei um MVP com produto e implementei testes para os casos críticos.",
    "resultado": "A regra entrou em produção um dia antes do prazo, sem incidentes nos primeiros 30 dias."
   },
   "respuesta_modelo": "Em um produto de gestão, recebemos uma mudança de regra fiscal que precisava ser entregue em quatro dias úteis, antes do fechamento mensal de clientes. Eu analisei o impacto com uma pessoa de produto e percebemos que havia funcionalidades secundárias que poderiam ficar para uma segunda etapa. Organizei o trabalho em três blocos: cálculo da regra, validação dos dados e tela de acompanhamento. Avisei diariamente o time sobre riscos e progresso. Também priorizei testes automatizados para 15 cenários críticos, incluindo casos de borda. Conseguimos publicar a funcionalidade um dia antes do prazo. Nos 30 dias seguintes, processamos mais de 8 mil registros sem incidentes relacionados à mudança. A melhoria visual planejada foi entregue na sprint seguinte.",
   "evita": [
    "Dizer que apenas trabalhou mais horas",
    "Ignorar riscos, testes ou comunicação"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que trabajaste con un plazo ajustado.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Cómo priorizas, comunicas riesgos y entregas valor bajo presión.",
    "pistas": [
     "Explica cómo definiste lo esencial",
     "Comunica riesgos y compensaciones",
     "Muestra lo que se entregó"
    ],
    "star": {
     "situacion": "Una regla fiscal cambió y debía estar en el sistema en cuatro días hábiles.",
     "tarea": "Entregar la funcionalidad de forma segura antes del cierre mensual.",
     "accion": "Dividí el alcance en partes, alineé un MVP con producto e implementé pruebas para los casos críticos.",
     "resultado": "La regla llegó a producción un día antes del plazo, sin incidentes durante los primeros 30 días."
    },
    "respuesta_modelo": "En un producto de gestión, recibimos un cambio en una regla fiscal que debía entregarse en cuatro días hábiles, antes del cierre mensual de los clientes. Analicé el impacto con una persona de producto y vimos que había funcionalidades secundarias que podían dejarse para una segunda etapa. Organicé el trabajo en tres bloques: cálculo de la regla, validación de datos y pantalla de seguimiento. Informé diariamente al equipo sobre los riesgos y el progreso. También prioricé pruebas automatizadas para 15 escenarios críticos, incluidos casos límite. Conseguimos publicar la funcionalidad un día antes del plazo. Durante los 30 días siguientes, procesamos más de 8 mil registros sin incidentes relacionados con el cambio. La mejora visual prevista se entregó en el siguiente sprint.",
    "evita": [
     "Decir que solo trabajaste más horas",
     "Ignorar riesgos, pruebas o comunicación"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você discordou de uma decisão técnica.",
   "categoria": "história (STAR)",
   "que_evaluan": "Sua capacidade de defender ideias com dados e aceitar decisões do time.",
   "pistas": [
    "Baseie a discordância em evidências",
    "Proponha uma alternativa viável",
    "Mostre respeito pela decisão final"
   ],
   "star": {
    "situacion": "O time queria reescrever um módulo legado inteiro para resolver problemas de performance.",
    "tarea": "Avaliar se a reescrita era necessária dentro do prazo disponível.",
    "accion": "Medi gargalos, apresentei uma prova de conceito e comparei custo, risco e ganho esperado.",
    "resultado": "Otimizamos consultas e cache, reduzindo o tempo médio de resposta de 2,8 para 0,7 segundo."
   },
   "respuesta_modelo": "Em um sistema legado, parte do time sugeriu reescrever um módulo inteiro porque algumas telas estavam lentas. Eu concordava que havia um problema, mas achei arriscado fazer uma reescrita perto de uma campanha importante. Em vez de apenas discordar, medi as principais rotas e identifiquei que 80% da lentidão vinha de duas consultas sem índice e de chamadas repetidas ao mesmo serviço. Preparei uma prova de conceito com índices, paginação e cache de cinco minutos. Apresentei os resultados e os riscos da reescrita. O time decidiu seguir a otimização primeiro e manter a reescrita como melhoria futura. O tempo médio de resposta caiu de 2,8 para 0,7 segundo, sem alterar o comportamento da funcionalidade.",
   "evita": [
    "Tratar a ideia do time como ruim sem dados",
    "Insistir na própria solução após uma decisão coletiva"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que no estuviste de acuerdo con una decisión técnica.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Tu capacidad para defender ideas con datos y aceptar las decisiones del equipo.",
    "pistas": [
     "Basa el desacuerdo en evidencias",
     "Propón una alternativa viable",
     "Muestra respeto por la decisión final"
    ],
    "star": {
     "situacion": "El equipo quería reescribir por completo un módulo heredado para resolver problemas de rendimiento.",
     "tarea": "Evaluar si la reescritura era necesaria dentro del plazo disponible.",
     "accion": "Medí los cuellos de botella, presenté una prueba de concepto y comparé costo, riesgo y beneficio esperado.",
     "resultado": "Optimizamos consultas y caché, reduciendo el tiempo medio de respuesta de 2,8 a 0,7 segundos."
    },
    "respuesta_modelo": "En un sistema heredado, parte del equipo sugirió reescribir un módulo completo porque algunas pantallas eran lentas. Estaba de acuerdo en que había un problema, pero me pareció arriesgado hacer una reescritura cerca de una campaña importante. En lugar de limitarme a discrepar, medí las rutas principales e identifiqué que el 80% de la lentitud provenía de dos consultas sin índice y de llamadas repetidas al mismo servicio. Preparé una prueba de concepto con índices, paginación y caché de cinco minutos. Presenté los resultados y los riesgos de la reescritura. El equipo decidió seguir primero con la optimización y mantener la reescritura como una mejora futura. El tiempo medio de respuesta bajó de 2,8 a 0,7 segundos, sin alterar el comportamiento de la funcionalidad.",
    "evita": [
     "Tratar la idea del equipo como mala sin datos",
     "Insistir en tu propia solución después de una decisión colectiva"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você recebeu um feedback difícil.",
   "categoria": "história (STAR)",
   "que_evaluan": "Se você recebe feedback com maturidade e transforma isso em melhoria concreta.",
   "pistas": [
    "Não tente se justificar demais",
    "Mostre a mudança de comportamento",
    "Traga evidência de evolução"
   ],
   "star": {
    "situacion": "Recebi feedback de que minhas explicações em code reviews eram muito curtas e pouco didáticas.",
    "tarea": "Tornar minhas revisões mais úteis sem travar o fluxo do time.",
    "accion": "Passei a separar bloqueios de sugestões e a explicar o impacto técnico de cada comentário.",
    "resultado": "O tempo médio para aprovação caiu e os colegas passaram a pedir minhas revisões em mudanças mais sensíveis."
   },
   "respuesta_modelo": "Em uma conversa de acompanhamento, minha liderança comentou que meus code reviews eram tecnicamente corretos, mas pareciam secos e pouco claros para pessoas menos experientes. No início, fiquei desconfortável porque eu achava que estava sendo objetivo. Depois, pedi exemplos concretos e percebi que eu apontava o problema sem explicar o impacto ou sugerir um caminho. Passei a classificar comentários como bloqueio, sugestão ou dúvida, sempre explicando o motivo. Também comecei a reconhecer pontos positivos quando fazia sentido. Em cerca de dois meses, o tempo médio de ajustes por pull request caiu de três para duas rodadas. Um colega júnior comentou que os reviews passaram a ajudá-lo a entender melhor as decisões do projeto.",
   "evita": [
    "Responder que feedback difícil nunca aconteceu",
    "Dizer que mudou sem explicar como"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que recibiste comentarios difíciles.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Si recibes comentarios con madurez y los transformas en una mejora concreta.",
    "pistas": [
     "No intentes justificarte demasiado",
     "Muestra el cambio de comportamiento",
     "Aporta evidencia de evolución"
    ],
    "star": {
     "situacion": "Recibí comentarios de que mis explicaciones en las revisiones de código eran muy breves y poco didácticas.",
     "tarea": "Hacer mis revisiones más útiles sin bloquear el flujo del equipo.",
     "accion": "Empecé a separar los bloqueos de las sugerencias y a explicar el impacto técnico de cada comentario.",
     "resultado": "El tiempo promedio de aprobación disminuyó y los compañeros empezaron a pedir mis revisiones en cambios más delicados."
    },
    "respuesta_modelo": "En una conversación de seguimiento, mi responsable comentó que mis revisiones de código eran técnicamente correctas, pero parecían secas y poco claras para personas menos experimentadas. Al principio me sentí incómodo porque creía que estaba siendo objetivo. Después, pedí ejemplos concretos y entendí que señalaba el problema sin explicar el impacto ni sugerir un camino. Empecé a clasificar los comentarios como bloqueo, sugerencia o duda, explicando siempre el motivo. También comencé a reconocer los puntos positivos cuando tenía sentido. En unos dos meses, el tiempo promedio de ajustes por pull request bajó de tres a dos rondas. Un compañero junior comentó que las revisiones empezaron a ayudarle a comprender mejor las decisiones del proyecto.",
    "evita": [
     "Responder que los comentarios difíciles nunca ocurrieron",
     "Decir que cambiaste sin explicar cómo"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você precisou aprender algo rapidamente.",
   "categoria": "história (STAR)",
   "que_evaluan": "Sua autonomia para aprender e aplicar uma tecnologia em um contexto real.",
   "pistas": [
    "Diga por que precisou aprender",
    "Explique sua estratégia prática",
    "Mostre aplicação e resultado"
   ],
   "star": {
    "situacion": "O projeto precisava integrar uma fila de mensagens que eu ainda não conhecia.",
    "tarea": "Implementar o processamento assíncrono de notificações em uma semana.",
    "accion": "Estudei a documentação, montei um protótipo local e validei o fluxo com testes de falha e reprocessamento.",
    "resultado": "A integração processou 25 mil eventos no primeiro mês com menos de 0,2% de falhas."
   },
   "respuesta_modelo": "Em um projeto, precisávamos tirar o envio de notificações do fluxo síncrono porque ele aumentava o tempo de resposta da aplicação. Eu ainda não tinha trabalhado diretamente com fila de mensagens. Tive uma semana para implementar a primeira versão. Comecei pela documentação oficial e por um curso curto focado nos conceitos necessários. Em seguida, criei um protótipo local com produtor, consumidor e fila de erro. Antes de integrar ao sistema, testei mensagens duplicadas, indisponibilidade do consumidor e reprocessamento. A solução entrou em produção e reduziu o tempo da operação principal de 1,9 segundo para 600 milissegundos. No primeiro mês, processamos cerca de 25 mil eventos com menos de 0,2% de falhas, todas recuperadas automaticamente.",
   "evita": [
    "Falar só que assistiu aulas",
    "Escolher algo aprendido sem aplicação prática"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que necesitaste aprender algo rápidamente.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Tu autonomía para aprender y aplicar una tecnología en un contexto real.",
    "pistas": [
     "Di por qué necesitaste aprenderlo",
     "Explica tu estrategia práctica",
     "Muestra la aplicación y el resultado"
    ],
    "star": {
     "situacion": "El proyecto necesitaba integrar una cola de mensajes que todavía no conocía.",
     "tarea": "Implementar el procesamiento asíncrono de notificaciones en una semana.",
     "accion": "Estudié la documentación, monté un prototipo local y validé el flujo con pruebas de fallo y reprocesamiento.",
     "resultado": "La integración procesó 25 mil eventos en el primer mes con menos del 0,2% de fallos."
    },
    "respuesta_modelo": "En un proyecto, necesitábamos sacar el envío de notificaciones del flujo síncrono porque aumentaba el tiempo de respuesta de la aplicación. Aún no había trabajado directamente con una cola de mensajes. Tuve una semana para implementar la primera versión. Empecé por la documentación oficial y un curso corto centrado en los conceptos necesarios. Después, creé un prototipo local con productor, consumidor y cola de errores. Antes de integrarlo al sistema, probé mensajes duplicados, indisponibilidad del consumidor y reprocesamiento. La solución entró en producción y redujo el tiempo de la operación principal de 1,9 segundos a 600 milisegundos. En el primer mes, procesamos unos 25 mil eventos con menos del 0,2% de fallos, todos recuperados automáticamente.",
    "evita": [
     "Decir solo que viste clases",
     "Elegir algo aprendido sin aplicación práctica"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você assumiu liderança ou tomou uma iniciativa.",
   "categoria": "história (STAR)",
   "que_evaluan": "Se você identifica problemas e mobiliza pessoas para melhorar o trabalho.",
   "pistas": [
    "Mostre o problema observado",
    "Explique a iniciativa sem exagerar autoridade",
    "Quantifique o impacto quando possível"
   ],
   "star": {
    "situacion": "Os deploys causavam retrabalho frequente porque o time não tinha um processo padrão de validação.",
    "tarea": "Reduzir falhas sem depender de uma mudança grande de infraestrutura.",
    "accion": "Mapeei as etapas, criei uma checklist e conduzi uma sessão curta para alinhar o time.",
    "resultado": "Os rollbacks mensais caíram de quatro para um em três meses."
   },
   "respuesta_modelo": "Percebi que o time tinha vários problemas pequenos após deploys: configuração esquecida, variável de ambiente ausente e testes manuais feitos de forma diferente por cada pessoa. Não era uma demanda formal minha, mas propus mapear o processo. Conversei com desenvolvimento, QA e uma pessoa de infraestrutura para entender os pontos de falha. Com isso, criei uma checklist simples de pré-deploy e pós-deploy, incluindo validação de migrations, feature flags e métricas básicas. Também organizei uma sessão de 30 minutos para apresentar o fluxo e ouvir ajustes. Nos três meses seguintes, os rollbacks mensais caíram de quatro para um. A iniciativa não resolveu tudo, mas criou uma base comum e facilitou depois a automação de parte dessas verificações.",
   "evita": [
    "Confundir liderança com mandar nos outros",
    "Atribuir todo o resultado apenas a si"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que asumiste liderazgo o tomaste una iniciativa.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Si identificas problemas y movilizas a las personas para mejorar el trabajo.",
    "pistas": [
     "Muestra el problema observado",
     "Explica la iniciativa sin exagerar tu autoridad",
     "Cuantifica el impacto cuando sea posible"
    ],
    "star": {
     "situacion": "Los despliegues causaban retrabajo frecuente porque el equipo no tenía un proceso estándar de validación.",
     "tarea": "Reducir fallos sin depender de un gran cambio de infraestructura.",
     "accion": "Mapeé las etapas, creé una lista de verificación y dirigí una sesión breve para alinear al equipo.",
     "resultado": "Los rollbacks mensuales bajaron de cuatro a uno en tres meses."
    },
    "respuesta_modelo": "Noté que el equipo tenía varios problemas pequeños después de los despliegues: configuraciones olvidadas, variables de entorno ausentes y pruebas manuales realizadas de forma distinta por cada persona. No era una responsabilidad formal mía, pero propuse mapear el proceso. Hablé con desarrollo, QA y una persona de infraestructura para entender los puntos de fallo. Con ello, creé una lista de verificación sencilla de predespliegue y posdespliegue, que incluía la validación de migrations, feature flags y métricas básicas. También organicé una sesión de 30 minutos para presentar el flujo y escuchar ajustes. Durante los tres meses siguientes, los rollbacks mensuales bajaron de cuatro a uno. La iniciativa no resolvió todo, pero creó una base común y facilitó después la automatización de parte de estas verificaciones.",
    "evita": [
     "Confundir liderazgo con dar órdenes a los demás",
     "Atribuirte todo el resultado solo a ti"
    ]
   }
  },
  {
   "pregunta": "Conte uma vez em que você resolveu um problema técnico difícil.",
   "categoria": "história (STAR)",
   "que_evaluan": "Como você investiga problemas complexos, testa hipóteses e chega a uma solução confiável.",
   "pistas": [
    "Descreva o impacto do problema",
    "Mostre seu raciocínio investigativo",
    "Explique como preveniu recorrência"
   ],
   "star": {
    "situacion": "Uma aplicação apresentava erros intermitentes apenas em horários de pico.",
    "tarea": "Encontrar a causa sem interromper o serviço para todos os usuários.",
    "accion": "Correlacionei logs, métricas e traces, reproduzi a carga e identifiquei esgotamento de conexões no banco.",
    "resultado": "A taxa de erro caiu de 3,5% para menos de 0,1% após ajustes e monitoramento."
   },
   "respuesta_modelo": "Em uma aplicação de pedidos, começamos a receber erros intermitentes nos horários de pico, mas não conseguíamos reproduzir o problema em desenvolvimento. A taxa de erro chegava a 3,5% entre 12h e 14h, afetando principalmente a confirmação de pedidos. Eu reuni logs, métricas de banco e traces das requisições. Percebi que as falhas coincidiam com o limite de conexões do banco sendo atingido. Montei um teste de carga parecido com o tráfego real e confirmei a hipótese. Ajustamos o pool de conexões, corrigimos uma consulta que demorava demais e adicionamos alertas antes do limite ser alcançado. Após a publicação, a taxa de erro ficou abaixo de 0,1% e não tivemos novos picos durante o mês seguinte.",
   "evita": [
    "Pular direto para a solução sem investigação",
    "Focar só na tecnologia e esquecer o impacto"
   ],
   "es": {
    "pregunta": "Cuéntame una ocasión en la que resolviste un problema técnico difícil.",
    "categoria": "historia (STAR)",
    "que_evaluan": "Cómo investigas problemas complejos, pruebas hipótesis y llegas a una solución confiable.",
    "pistas": [
     "Describe el impacto del problema",
     "Muestra tu razonamiento de investigación",
     "Explica cómo evitaste que se repitiera"
    ],
    "star": {
     "situacion": "Una aplicación presentaba errores intermitentes solo en horas pico.",
     "tarea": "Encontrar la causa sin interrumpir el servicio para todos los usuarios.",
     "accion": "Correlacioné logs, métricas y traces, reproduje la carga e identifiqué agotamiento de conexiones en la base de datos.",
     "resultado": "La tasa de errores bajó del 3,5% a menos del 0,1% tras los ajustes y la monitorización."
    },
    "respuesta_modelo": "En una aplicación de pedidos, empezamos a recibir errores intermitentes en las horas pico, pero no conseguíamos reproducir el problema en desarrollo. La tasa de errores llegaba al 3,5% entre las 12 h y las 14 h, afectando principalmente la confirmación de pedidos. Reuní logs, métricas de base de datos y traces de las solicitudes. Noté que los fallos coincidían con que se alcanzaba el límite de conexiones de la base de datos. Monté una prueba de carga parecida al tráfico real y confirmé la hipótesis. Ajustamos el pool de conexiones, corregimos una consulta que tardaba demasiado y añadimos alertas antes de alcanzar el límite. Tras la publicación, la tasa de errores quedó por debajo del 0,1% y no tuvimos nuevos picos durante el mes siguiente.",
    "evita": [
     "Ir directamente a la solución sin investigar",
     "Centrarte solo en la tecnología y olvidar el impacto"
    ]
   }
  },
  {
   "pregunta": "Fale sobre você.",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer entender sua trajetória, foco técnico e aderência à vaga.",
   "pistas": [
    "Comece pelo momento profissional atual",
    "Cite tecnologias e entregas relevantes",
    "Conecte sua experiência à vaga"
   ],
   "star": null,
   "respuesta_modelo": "Sou desenvolvedor full stack com cerca de três anos de experiência, atuando principalmente com JavaScript, TypeScript, React e Node.js. No meu trabalho atual, participo de um produto SaaS usado por aproximadamente 4 mil clientes, com foco em novas funcionalidades, correções em produção e melhoria da estabilidade. Recentemente, liderei a revisão de um fluxo de cadastro que reduziu erros de preenchimento em 28% e diminuiu em 20% os chamados relacionados a esse processo. Gosto de trabalhar próximo de produto e QA, porque isso evita desenvolver algo tecnicamente correto, mas pouco útil para quem usa. Estou buscando uma vaga em que eu possa aprofundar minha atuação em arquitetura e entregar funcionalidades com impacto mensurável.",
   "evita": [
    "Contar toda a vida pessoal",
    "Recitar o currículo sem relação com a vaga"
   ],
   "es": {
    "pregunta": "Háblame de ti.",
    "categoria": "clásica",
    "que_evaluan": "El entrevistador quiere entender tu trayectoria, enfoque técnico y adecuación al puesto.",
    "pistas": [
     "Empieza por tu momento profesional actual",
     "Menciona tecnologías y entregas relevantes",
     "Conecta tu experiencia con el puesto"
    ],
    "star": null,
    "respuesta_modelo": "Soy desarrollador full stack con cerca de tres años de experiencia, trabajando principalmente con JavaScript, TypeScript, React y Node.js. En mi trabajo actual, participo en un producto SaaS utilizado por aproximadamente 4 mil clientes, con enfoque en nuevas funcionalidades, correcciones en producción y mejora de la estabilidad. Recientemente, lideré la revisión de un flujo de registro que redujo los errores de cumplimentación en un 28% y disminuyó en un 20% los tickets relacionados con ese proceso. Me gusta trabajar cerca de producto y QA, porque eso evita desarrollar algo técnicamente correcto, pero poco útil para quien lo usa. Busco un puesto en el que pueda profundizar mi trabajo en arquitectura y entregar funcionalidades con impacto medible.",
    "evita": [
     "Contar toda tu vida personal",
     "Recitar el currículum sin relación con el puesto"
    ]
   }
  },
  {
   "pregunta": "Por que quer trabalhar aqui?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer descobrir se você pesquisou a empresa e tem uma motivação alinhada ao contexto da vaga.",
   "pistas": [
    "Pesquise produto e desafios da empresa",
    "Relacione a vaga à sua experiência",
    "Seja específico sem elogios vazios"
   ],
   "star": null,
   "respuesta_modelo": "Quero trabalhar aqui porque vejo uma combinação interessante entre o desafio técnico da vaga e o impacto do produto. Pelo que pesquisei, a empresa está em uma fase de crescimento e precisa manter velocidade de entrega sem perder qualidade, que é um tipo de cenário em que já atuei. No meu trabalho atual, ajudamos a reduzir o tempo médio de deploy de duas horas para cerca de 35 minutos, automatizando validações e melhorando a comunicação entre desenvolvimento e QA. Também me chamou atenção o foco da vaga em colaboração entre times e evolução contínua do produto. Eu busco um ambiente em que possa contribuir com experiência prática em desenvolvimento web, aprender com pessoas mais experientes e acompanhar de perto o resultado das entregas para os usuários.",
   "evita": [
    "Dizer apenas que a empresa é famosa",
    "Usar uma resposta genérica para qualquer empresa"
   ],
   "es": {
    "pregunta": "¿Por qué quieres trabajar aquí?",
    "categoria": "clásica",
    "que_evaluan": "La persona entrevistadora quiere descubrir si investigaste la empresa y tienes una motivación alineada con el contexto de la vacante.",
    "pistas": [
     "Investiga el producto y los desafíos de la empresa",
     "Relaciona la vacante con tu experiencia",
     "Sé específico sin elogios vacíos"
    ],
    "star": null,
    "respuesta_modelo": "Quiero trabajar aquí porque veo una combinación interesante entre el desafío técnico de la vacante y el impacto del producto. Por lo que investigué, la empresa está en una fase de crecimiento y necesita mantener la velocidad de entrega sin perder calidad, que es un tipo de escenario en el que ya he trabajado. En mi trabajo actual, ayudamos a reducir el tiempo medio de despliegue de dos horas a unos 35 minutos, automatizando validaciones y mejorando la comunicación entre desarrollo y QA. También me llamó la atención el enfoque de la vacante en la colaboración entre equipos y la evolución continua del producto. Busco un entorno en el que pueda contribuir con experiencia práctica en desarrollo web, aprender de personas más experimentadas y seguir de cerca el resultado de las entregas para los usuarios.",
    "evita": [
     "Decir solo que la empresa es famosa",
     "Usar una respuesta genérica para cualquier empresa"
    ]
   }
  },
  {
   "pregunta": "Qual é seu ponto fraco?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer avaliar autoconhecimento, maturidade e sua capacidade de melhorar comportamentos.",
   "pistas": [
    "Escolha um ponto real e gerenciável",
    "Mostre ações concretas de melhoria",
    "Não transforme qualidade em falso defeito"
   ],
   "star": null,
   "respuesta_modelo": "Um ponto que venho trabalhando é a tendência de tentar resolver sozinho um problema por tempo demais antes de pedir ajuda. No início da minha carreira, eu associava pedir apoio a não dominar o assunto, então às vezes gastava horas investigando algo que outra pessoa poderia contextualizar em poucos minutos. Hoje eu estabeleço um limite: se, após cerca de 40 minutos de investigação estruturada, eu não avanço, organizo o que já testei e peço ajuda com uma pergunta objetiva. Isso melhorou bastante minha produtividade e também a comunicação com o time. Em um incidente recente, essa prática ajudou a identificar uma configuração incorreta em menos de uma hora, evitando que o problema se prolongasse durante o horário de maior uso.",
   "evita": [
    "Responder que não tem defeitos",
    "Citar algo grave sem mostrar evolução"
   ],
   "es": {
    "pregunta": "¿Cuál es tu punto débil?",
    "categoria": "clásica",
    "que_evaluan": "El entrevistador quiere evaluar tu autoconocimiento, madurez y capacidad para mejorar comportamientos.",
    "pistas": [
     "Elige un punto real y manejable",
     "Muestra acciones concretas de mejora",
     "No conviertas una cualidad en un defecto falso"
    ],
    "star": null,
    "respuesta_modelo": "Un punto en el que he estado trabajando es la tendencia a intentar resolver un problema solo durante demasiado tiempo antes de pedir ayuda. Al inicio de mi carrera, asociaba pedir apoyo con no dominar el tema, así que a veces dedicaba horas a investigar algo que otra persona podía contextualizar en pocos minutos. Hoy establezco un límite: si, después de unos 40 minutos de investigación estructurada, no avanzo, organizo lo que ya probé y pido ayuda con una pregunta concreta. Esto mejoró mucho mi productividad y también la comunicación con el equipo. En un incidente reciente, esta práctica ayudó a identificar una configuración incorrecta en menos de una hora, evitando que el problema se prolongara durante el horario de mayor uso.",
    "evita": [
     "Responder que no tienes defectos",
     "Mencionar algo grave sin mostrar evolución"
    ]
   }
  },
  {
   "pregunta": "Onde se vê em 5 anos?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer entender suas ambições e se elas são compatíveis com as possibilidades da empresa.",
   "pistas": [
    "Mostre direção, não um cargo inflexível",
    "Inclua evolução técnica e colaboração",
    "Conecte seu plano ao impacto no produto"
   ],
   "star": null,
   "respuesta_modelo": "Em cinco anos, quero ser uma pessoa de referência técnica em um time de produto, capaz de transformar problemas de negócio em soluções simples, confiáveis e bem mantidas. Tenho interesse em evoluir para um nível sênior, principalmente fortalecendo conhecimentos em arquitetura, observabilidade, segurança e decisões de escalabilidade. Também quero desenvolver a parte de colaboração: fazer boas revisões de código, apoiar pessoas mais novas e ajudar o time a entregar com previsibilidade. Não vejo esse objetivo apenas como uma mudança de título. Para mim, significa assumir problemas mais amplos e gerar impacto mensurável, como reduzir incidentes, melhorar desempenho e encurtar o ciclo entre uma necessidade do usuário e uma funcionalidade em produção. Quero construir esse caminho contribuindo de forma consistente no dia a dia.",
   "evita": [
    "Exigir promoção em prazo fixo",
    "Dar uma resposta sem objetivo profissional"
   ],
   "es": {
    "pregunta": "¿Dónde te ves en 5 años?",
    "categoria": "clásica",
    "que_evaluan": "La persona entrevistadora quiere entender tus ambiciones y si son compatibles con las posibilidades de la empresa.",
    "pistas": [
     "Muestra dirección, no un cargo inflexible",
     "Incluye evolución técnica y colaboración",
     "Conecta tu plan con el impacto en el producto"
    ],
    "star": null,
    "respuesta_modelo": "En cinco años, quiero ser una persona de referencia técnica en un equipo de producto, capaz de transformar problemas de negocio en soluciones simples, confiables y bien mantenidas. Me interesa evolucionar hacia un nivel sénior, sobre todo reforzando conocimientos en arquitectura, observabilidad, seguridad y decisiones de escalabilidad. También quiero desarrollar la parte de colaboración: hacer buenas revisiones de código, apoyar a personas más nuevas y ayudar al equipo a entregar con previsibilidad. No veo este objetivo solo como un cambio de título. Para mí, significa asumir problemas más amplios y generar un impacto medible, como reducir incidentes, mejorar el rendimiento y acortar el ciclo entre una necesidad del usuario y una funcionalidad en producción. Quiero construir este camino contribuyendo de forma constante en el día a día.",
    "evita": [
     "Exigir un ascenso en un plazo fijo",
     "Dar una respuesta sin objetivo profesional"
    ]
   }
  },
  {
   "pregunta": "Por que quer sair do emprego atual ou mudar de área?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer entender sua motivação, postura profissional e se a mudança é consciente.",
   "pistas": [
    "Fale do que busca, não do que odeia",
    "Mantenha respeito pela empresa atual",
    "Relacione a mudança ao próximo desafio"
   ],
   "star": null,
   "respuesta_modelo": "Aprendi bastante no meu emprego atual, especialmente sobre manutenção de sistemas em produção, comunicação com suporte e entregas em ciclos curtos. Neste momento, porém, sinto que o produto e a estrutura do time oferecem menos espaço para os desafios que quero desenvolver, como participar mais de decisões de arquitetura e trabalhar com uma base técnica mais ampla. Não é uma saída motivada por conflito; tenho uma boa relação com o time e quero fazer uma transição responsável, documentando o que estiver sob minha responsabilidade. Estou buscando uma oportunidade em que eu possa continuar entregando com autonomia, mas também aprender em um ambiente com desafios diferentes. A vaga parece alinhada porque envolve produto em evolução, colaboração entre áreas e uma stack próxima da que venho usando.",
   "evita": [
    "Falar mal de gestores ou colegas",
    "Focar somente em salário ou benefícios"
   ],
   "es": {
    "pregunta": "¿Por qué quieres salir de tu empleo actual o cambiar de área?",
    "categoria": "clásica",
    "que_evaluan": "El entrevistador quiere entender tu motivación, actitud profesional y si el cambio es consciente.",
    "pistas": [
     "Habla de lo que buscas, no de lo que odias",
     "Mantén el respeto por la empresa actual",
     "Relaciona el cambio con el siguiente desafío"
    ],
    "star": null,
    "respuesta_modelo": "He aprendido mucho en mi empleo actual, especialmente sobre mantenimiento de sistemas en producción, comunicación con soporte y entregas en ciclos cortos. Sin embargo, en este momento siento que el producto y la estructura del equipo ofrecen menos espacio para los desafíos que quiero desarrollar, como participar más en decisiones de arquitectura y trabajar con una base técnica más amplia. No es una salida motivada por un conflicto; tengo una buena relación con el equipo y quiero hacer una transición responsable, documentando lo que esté bajo mi responsabilidad. Busco una oportunidad en la que pueda seguir entregando con autonomía, pero también aprender en un entorno con desafíos diferentes. El puesto parece alineado porque implica un producto en evolución, colaboración entre áreas y una stack similar a la que he estado utilizando.",
    "evita": [
     "Hablar mal de responsables o compañeros",
     "Centrarte solo en el salario o los beneficios"
    ]
   }
  },
  {
   "pregunta": "Qual é sua pretensão salarial?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer verificar se suas expectativas estão dentro da faixa e se você negocia com clareza.",
   "pistas": [
    "Pesquise a faixa do mercado",
    "Informe um intervalo realista",
    "Considere remuneração total e escopo"
   ],
   "star": null,
   "respuesta_modelo": "Considerando minha experiência com desenvolvimento full stack, o escopo da vaga e as faixas que pesquisei para posições semelhantes, busco uma remuneração entre R$ X e R$ Y mensais (troque pela faixa que você pesquisou) no regime CLT. Estou aberto a conversar, porque também considero fatores como desafios técnicos, plano de desenvolvimento, benefícios e modelo de trabalho. Meu principal critério é que exista compatibilidade entre a responsabilidade esperada, o nível da posição e a remuneração total. Caso a empresa já tenha uma faixa definida para a vaga, fico à vontade para entender melhor e avaliar se estamos próximos. Tenho interesse real na oportunidade, então prefiro conduzir essa conversa de forma transparente e baseada no escopo que discutimos.",
   "evita": [
    "Responder sem pesquisar uma faixa",
    "Dar um número inflexível sem contexto"
   ],
   "es": {
    "pregunta": "¿Cuál es tu expectativa salarial?",
    "categoria": "clásica",
    "que_evaluan": "La persona entrevistadora quiere verificar si tus expectativas están dentro del rango y si negocias con claridad.",
    "pistas": [
     "Investiga el rango de mercado",
     "Indica un intervalo realista",
     "Considera la remuneración total y el alcance"
    ],
    "star": null,
    "respuesta_modelo": "Considerando mi experiencia en desarrollo full stack, el alcance de la vacante y los rangos que investigué para puestos similares, busco una remuneración de entre R$ X y R$ Y mensuales (sustituye por el rango que investigaste) bajo contrato CLT. Estoy abierto a conversarlo, porque también considero factores como los desafíos técnicos, el plan de desarrollo, los beneficios y el modelo de trabajo. Mi criterio principal es que exista compatibilidad entre la responsabilidad esperada, el nivel del puesto y la remuneración total. Si la empresa ya tiene un rango definido para la vacante, estaré encantado de entenderlo mejor y evaluar si estamos cerca. Tengo un interés real en la oportunidad, así que prefiero llevar esta conversación de forma transparente y basándome en el alcance que hablamos.",
    "evita": [
     "Responder sin investigar un rango",
     "Dar una cifra inflexible sin contexto"
    ]
   }
  },
  {
   "pregunta": "De qual projeto você mais se orgulha?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer avaliar impacto, profundidade técnica, colaboração e senso de responsabilidade.",
   "pistas": [
    "Escolha um projeto com problema claro",
    "Explique sua contribuição específica",
    "Quantifique o resultado alcançado"
   ],
   "star": {
    "situacion": "O checkout de um produto SaaS apresentava falhas intermitentes e gerava muitos chamados ao suporte.",
    "tarea": "Investigar a causa, reduzir os erros e liberar uma solução sem interromper vendas.",
    "accion": "Analisei logs, reproduzi o problema, ajustei integrações assíncronas, incluí monitoramento e trabalhei com QA e produto na validação.",
    "resultado": "A taxa de falhas caiu de 3,8% para 0,7% e os chamados sobre pagamento reduziram 42% em dois meses."
   },
   "respuesta_modelo": "O projeto de que mais me orgulho foi a estabilização do checkout de uma plataforma SaaS. Tínhamos uma taxa de falha de 3,8% nas tentativas de pagamento e o suporte recebia muitos chamados, principalmente em horários de pico. Minha responsabilidade foi investigar o problema e coordenar a correção com outro desenvolvedor, QA e produto. Analisei logs e métricas, reproduzi cenários de timeout e identificamos que a integração assíncrona com o provedor não tratava bem respostas duplicadas. Implementamos idempotência, novas tentativas controladas e alertas para erros críticos. Também criamos testes de integração para os fluxos principais. Depois da entrega, a taxa de falha caiu para 0,7% e os chamados relacionados a pagamento reduziram 42% em dois meses. Foi importante porque combinou investigação técnica, impacto direto no negócio e trabalho em equipe.",
   "evita": [
    "Atribuir todo o mérito só a si",
    "Explicar tecnologia sem mostrar impacto"
   ],
   "es": {
    "pregunta": "¿De qué proyecto te sientes más orgulloso?",
    "categoria": "clásica",
    "que_evaluan": "El entrevistador quiere evaluar impacto, profundidad técnica, colaboración y sentido de responsabilidad.",
    "pistas": [
     "Elige un proyecto con un problema claro",
     "Explica tu contribución específica",
     "Cuantifica el resultado alcanzado"
    ],
    "star": {
     "situacion": "El checkout de un producto SaaS presentaba fallos intermitentes y generaba muchos tickets al soporte.",
     "tarea": "Investigar la causa, reducir los errores y lanzar una solución sin interrumpir las ventas.",
     "accion": "Analicé logs, reproduje el problema, ajusté integraciones asíncronas, añadí monitorización y trabajé con QA y producto en la validación.",
     "resultado": "La tasa de fallos bajó del 3,8% al 0,7% y los tickets sobre pagos se redujeron un 42% en dos meses."
    },
    "respuesta_modelo": "El proyecto del que más me enorgullezco fue la estabilización del checkout de una plataforma SaaS. Teníamos una tasa de fallo del 3,8% en los intentos de pago y soporte recibía muchos tickets, principalmente en horarios pico. Mi responsabilidad fue investigar el problema y coordinar la corrección con otro desarrollador, QA y producto. Analicé logs y métricas, reproduje escenarios de timeout e identificamos que la integración asíncrona con el proveedor no gestionaba bien las respuestas duplicadas. Implementamos idempotencia, reintentos controlados y alertas para errores críticos. También creamos pruebas de integración para los flujos principales. Después de la entrega, la tasa de fallo bajó al 0,7% y los tickets relacionados con pagos se redujeron un 42% en dos meses. Fue importante porque combinó investigación técnica, impacto directo en el negocio y trabajo en equipo.",
    "evita": [
     "Atribuirte todo el mérito solo a ti",
     "Explicar tecnología sin mostrar impacto"
    ]
   }
  },
  {
   "pregunta": "Que perguntas você tem para nós?",
   "categoria": "clássica",
   "que_evaluan": "O entrevistador quer descobrir seu interesse pela oportunidade e sua capacidade de avaliar o ambiente de trabalho.",
   "pistas": [
    "Pergunte sobre desafios reais da vaga",
    "Explore expectativas dos primeiros meses",
    "Busque entender time e processo técnico"
   ],
   "star": null,
   "respuesta_modelo": "Tenho algumas perguntas para entender melhor como eu poderia contribuir. Quais são os principais problemas técnicos ou de produto que essa pessoa deverá enfrentar nos primeiros 90 dias? Como o time define prioridades e equilibra entrega de funcionalidades, correção de bugs e redução de dívida técnica? Também gostaria de saber como funciona o processo de code review e quais práticas usam para garantir qualidade antes de uma mudança chegar à produção. Por fim, como vocês avaliam que uma pessoa está indo bem nessa posição depois dos primeiros seis meses? Essas respostas me ajudam a entender as expectativas reais da vaga, a dinâmica de colaboração e onde minha experiência com manutenção de sistemas, testes e entregas iterativas pode gerar mais valor desde o início.",
   "evita": [
    "Dizer que não tem perguntas",
    "Perguntar apenas sobre férias e benefícios logo no início"
   ],
   "es": {
    "pregunta": "¿Qué preguntas tienes para nosotros?",
    "categoria": "clásica",
    "que_evaluan": "La persona entrevistadora quiere descubrir tu interés por la oportunidad y tu capacidad para evaluar el entorno de trabajo.",
    "pistas": [
     "Pregunta sobre los desafíos reales de la vacante",
     "Explora las expectativas de los primeros meses",
     "Busca entender el equipo y el proceso técnico"
    ],
    "star": null,
    "respuesta_modelo": "Tengo algunas preguntas para entender mejor cómo podría contribuir. ¿Cuáles son los principales problemas técnicos o de producto que esta persona deberá afrontar en los primeros 90 días? ¿Cómo define el equipo las prioridades y equilibra la entrega de funcionalidades, la corrección de bugs y la reducción de deuda técnica? También me gustaría saber cómo funciona el proceso de code review y qué prácticas utilizan para garantizar la calidad antes de que un cambio llegue a producción. Por último, ¿cómo evalúan que una persona está teniendo un buen desempeño en este puesto después de los primeros seis meses? Estas respuestas me ayudan a entender las expectativas reales de la vacante, la dinámica de colaboración y dónde mi experiencia con mantenimiento de sistemas, pruebas y entregas iterativas puede generar más valor desde el inicio.",
    "evita": [
     "Decir que no tienes preguntas",
     "Preguntar solo por vacaciones y beneficios desde el principio"
    ]
   }
  }
 ],
 "nombres_antiguos": {
  "fizzbuzz": "fizzbuzz",
  "inverter": "invertir",
  "eh_palindromo": "es_palindromo",
  "two_sum": "two_sum",
  "sao_anagramas": "son_anagramas",
  "primeiro_unico": "primero_unico",
  "busca_binaria": "busqueda_binaria",
  "parenteses_validos": "parentesis_validos",
  "fibonacci": "fibonacci",
  "mesclar": "fusionar",
  "maior_subarray": "mayor_subarray",
  "rotacionar": "rotar",
  "maior_sem_repeticao": "mayor_sin_repeticion",
  "agrupar_anagramas": "agrupar_anagramas",
  "top_k_frequentes": "top_k_frecuentes",
  "mesclar_intervalos": "fusionar_intervalos",
  "contar_ilhas": "contar_islas",
  "menor_numero_moedas": "menor_numero_monedas",
  "quantidade_formas_escadas": "cantidad_formas_escaleras",
  "contar_vogais_consoantes": "contar_vocales_consonantes",
  "comprimir_string": "comprimir_string",
  "sao_rotacoes": "son_rotaciones",
  "produto_exceto_posicao": "producto_excepto_posicion",
  "mover_zeros_para_final": "mover_ceros_al_final",
  "encontrar_numero_faltante": "encontrar_numero_faltante",
  "maior_subsequencia_comum": "mayor_subsecuencia_comun",
  "distancia_edicao": "distancia_edicion",
  "maior_valor_roubado": "mayor_valor_robado",
  "menor_caminho_labirinto": "menor_camino_laberinto",
  "pode_concluir_cursos": "puede_completar_cursos",
  "sequencia_pilha_valida": "secuencia_pila_valida",
  "altura_maxima": "altura_maxima",
  "eh_simetrica": "es_simetrica",
  "eh_bst_valida": "es_bst_valida",
  "gerar_subconjuntos": "generar_subconjuntos",
  "permutacoes_unicas": "permutaciones_unicas",
  "combinacoes_alvo": "combinaciones_objetivo",
  "raiz_quadrada_inteira": "raiz_cuadrada_entera",
  "primeira_ultima_posicao": "primera_ultima_posicion",
  "menor_capacidade_entrega": "menor_capacidad_entrega",
  "indices_soma_alvo": "indices_suma_objetivo",
  "maior_area": "mayor_area",
  "tres_soma_zero": "tres_suma_cero",
  "k_esimo_maior": "k_esimo_mayor",
  "pontos_mais_proximos": "puntos_mas_proximos",
  "mesclar_k_listas": "fusionar_k_listas",
  "proximo_maior_direita": "siguiente_mayor_derecha",
  "contar_subarrays_soma_k": "contar_subarrays_suma_k",
  "maior_sequencia_consecutiva": "mayor_secuencia_consecutiva",
  "maior_soma_janela": "mayor_suma_ventana",
  "menor_sublista_soma": "menor_sublista_suma",
  "menor_janela": "menor_ventana"
 }
};
