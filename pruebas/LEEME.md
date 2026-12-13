# Pruebas automáticas de Codestudio

Suite en `node:test` + `node:assert`, sin dependencias nuevas,
más un archivo de `unittest` de Python para el puente SQLite.

## Cómo correr

```sh
node pruebas/correr.mjs
```

o, por partes:

```sh
node --test
node --test "pruebas/*.test.mjs"
node --test pruebas/git_seguro.test.mjs
python3 pruebas/sqlite_puente.test.py
```

> `node --test pruebas/` no funciona en Node v24.22.1 ni en Node
> v22.23.5: el runner trata el directorio como si fuera un archivo
> y falla con `Cannot find module '.../pruebas'`. Por eso se usa
> `node --test` (descubre los `*.test.mjs` desde la raíz) o el glob
> entre comillas. `pruebas/correr.mjs` corre Node y Python y
> resume: sale 0 si todo pasa, 1 si algo falla.
> `correr.mjs` pasa `--test-reporter=spec` explícito y acepta
> también el formato TAP (`# tests N`): sin él, Node 22 con la
> salida por pipe usa TAP por defecto y el resumen salía `?/?`
> aunque todo pasara.

## Reglas

- Solo archivos `*.test.mjs` se ejecutan; `ayuda.mjs`,
  `ayuda_editor_pc.mjs` y `d1_falso.mjs` son utilidades compartidas,
  no pruebas; `medir_*.mjs` son medidas que se corren a mano.
- Las pruebas nunca tocan el HOME real: crean un HOME y un
  `XDG_CONFIG_HOME` temporales por prueba y los borran al terminar.
- Nunca abren red fuera de `127.0.0.1` y nunca llaman a
  zenity/Electron.
- Ninguna prueba cambia archivos del producto: si una prueba revela
  un bug real, se marca con `{ todo: "bug: ..." }` y se avisa al
  coordinador, sin corregir el producto aquí.

## Archivos

- `correr.mjs` — corre todo (Node + Python) e imprime el resumen.
  `--node` o `--python` corren solo una parte.
- `git_seguro.test.mjs` — protecciones de git (fsmonitor, hooks,
  diff externo, filtros, textconv, credential.helper, sshCommand,
  submódulos, protocolo `ext::`).
- `secretos.test.mjs` — patrones de claves, varredura en ventanas
  solapadas, borda de 1 MB y lista de archivos sensibles.
- `d1_falso.mjs` — D1 falso en memoria para `worker.js` (tablas
  usuarios, sesiones, progreso, ejercicios) y ayuda para pedir al
  Worker. Lanza si llega una consulta no soportada.
- `ayuda_editor_pc.mjs` — saca de `web/index.html` el código real de
  la carga de archivos del PC del Editor (`leerArchivoPcIde`, la carga
  en masa, los lotes) y lo corre en `node:vm` con la pantalla imitada.
- `editor_carga_pc.test.mjs` — esa carga contra `puente_disco.mjs`: el
  archivo activo antes de la carga en masa, lotes de 40, como mucho 2
  pedidos a la vez entre proyectos, pausa con lecturas de la persona,
  prisa de quien espera, ayudante antiguo sin `/pc/fs/leer-varios`,
  `limite` y lecturas viejas que no pisan cambios.
- `medir_editor.mjs` — medida a mano (no es de la suite):
  `node pruebas/medir_editor.mjs antes|despues`. HOME y proyectos
  temporales (3 × 200 archivos), puente en otro proceso con puerta
  libre, disco lento imitado (`MEDIR_LENTO_MS`, 3 ms por operación),
  agente HTTP de 6 conexiones como el Chromium; mide el archivo activo
  y los clics durante la carga en masa. «antes» usa el `web/index.html`
  de `MEDIR_COMMIT_ANTES` (a77e499); para el puente antiguo también,
  correrlo en un `git worktree` de ese commit.
- `worker.test.mjs` — cuentas, sesiones, progreso y ejercicios del
  Worker; las rutas de IA solo por su camino de error sin clave.
- `puente_pc.test.mjs` — Host estrito, token, bilhete SSE (30 s,
  uso único, ligado ao canal) y allowlist de portas do `/pc/http`.
- `puente_espacios.test.mjs` — layout del editor (L3, L4, L18):
  espacios de trabajo en `~/.config/codestudio/espacios.json` (0600),
  recientes (10, sin repetir), guardados con nombre, carpetas borradas
  o desvinculadas filtradas sin error, archivo roto → `.corrompido`;
  búsqueda en varias carpetas y rama de cada carpeta; selector nativo
  del programa (código fuente, sin Electron). Rutas nuevas, todas con
  el token:
  - `GET /pc/espacios` → `{ actual: { nombre|null, proyectos: [P] },
    recientes: [{ tipo: "carpeta"|"espacio", nombre|null, proyectos:
    [P], usado }], guardados: [{ nombre, proyectos: [P] }] }`, con
    `P = { id, nombre, ruta, existe }`.
  - `POST /pc/espacios` `{ accion: "abrir", proyectos, nombre? }`,
    `{ accion: "agregar"|"quitar", proyecto }`,
    `{ accion: "guardar"|"borrar", nombre }` → lo mismo que `GET`.
  - `GET /pc/buscar?proyectos=id1,id2&q=texto[&mayusculas=1]` (o
    `?proyecto=id`) → `{ proyectos: [P], archivos: [{ proyecto,
    nombreProyecto, ruta }], coincidencias: [{ proyecto,
    nombreProyecto, ruta, linea, columna, texto }], truncado }`.
  - `GET /pc/git/ramas?proyectos=id1,id2` → `{ ramas: [{ id, nombre,
    rama|null }] }`.
  - Programa: `window.codestudioNativo.abrirCarpeta()` (IPC
    `codestudio:abrirCarpeta`) → `{ id, nombre, ruta }` o `null`.
- `demo_local.test.mjs` — resumen del proyecto, publicación
  (guion) y servidor de demo web: secreto + cookies, Host estrito,
  archivos sensibles 404, una demo por vez, métodos que cambian
  estado exigen la Origin de la demo. Nunca ejecuta código Flask
  o Node del proyecto (esos caminos solo se prueban por su rechazo).
- `video_local.test.mjs` — escapes y nombres de vídeo, infoVideo
  con vídeo real de ffmpeg, preparación de la exportación (solo
  validación) y grabación en trozos.
- `migraciones.test.mjs` — leerMigraciones y accionMigraciones
  con un doble de ejecutarSqlite; el SQLite real se prueba en
  `sqlite_puente.test.py`.
- `venv_python.test.mjs` — estado sin ejecutar el python del
  proyecto, crear (nunca borra un `.venv` que no sea un venv) e
  instalar. Crear un venv real tarda unos segundos.
- `formatear.test.mjs` — formatear el texto recibido por stdin.
  Sin black ni google-java-format instalados se prueba el 404;
  con ellos, el formateado de verdad (adaptativo).
- `sqlite_puente.test.py` — puente SQLite por subproceso:
  esquema, filas, consulta solo lectura, exportar/importar,
  migraciones (BEGIN/COMMIT, SAVEPOINT, `;` en textos) y CRUD.
- `ayuda_crm.mjs` — ayuda del CRM: HOME falso, cofre y asesoría
  ficticios, `pedir`/`ok` contra `atenderCrm` y `reiniciarCrm()`
  (cofre nuevo por prueba, para que ninguna contamine a otra).
- `crm_facturas.test.mjs` — Revisión Muse 6, `{ todo: "bug: ..." }`:
  R6-1 (anular fatura paga deixa o cobrado) e R6-3 (fatura de
  total negativo emite e paga).
- `crm_ia.test.mjs` — Revisión Muse 6, `{ todo: "bug: ..." }`:
  R6-2 (a data de nascimento vaza no prompt da IA, com Ollama
  falso em 127.0.0.1) e R6-4 (palavra de 2 letras do nome vaza só).
- `crm_rgpd.test.mjs` — Revisión Muse 6, `{ todo: "bug: ..." }`:
  R6-8 (a exportação RGPD não inclui o conteúdo dos documentos).
- `crm_telas.test.mjs` — Revisión Muse 6, `{ todo: "bug: ..." }`:
  R6-5, R6-6 e R6-7 (telas que ignoram dados que a ponte já
  devolve); sem DOM na suite, checam o código em `web/index.html`.
- `revisao7_ponte.test.mjs` — Revisión Muse 7 (todos corrigidos; já sem `{ todo }`):
  R7-1 (um `debugpy/` no projeto faz sombra ao adaptador), R7-2
  (`/pc/dap/conectar` liga a qualquer porta local), R7-3 (os pontos
  de restauração copiam o `.env`), R7-4 (modelos Flask com
  `debug=True`), R7-5 (rotas do ajudante sem token, só o Origin) e
  R7-6 (`pedirIa` passa o código sem limite como argv). R7-3 é
  comportamental, com HOME temporário e a trava de `reiniciarCrm`.
- `revisao7_electron.test.mjs` — Revisión Muse 7 (todos corrigidos; já sem `{ todo }`):
  R7-7 (Electron 33 sem suporte), R7-8 (a atualização copia sem
  verificar hash/assinatura), R7-9 (a lista de janelas/telas vai para
  o site sem gesto), R7-10 (microfone/câmera/área de transferência
  liberados em silêncio), R7-11 (`ia_local` lê o corpo sem limite) e
  R7-12 (`CODESTUDIO_URL` sem validar o esquema). Testes de
  código-fonte em `escritorio/`, sem Electron; o R7-12 testa
  `escritorio/sitio.mjs` de verdade.
- `ia_local.test.mjs` — R7-11 de verdade: `escritorio/ia_local.mjs`
  copiado para uma pasta temporária com um Claude falso; corpo com
  Content-Length acima do limite → 413 sem ler, corpo em streaming
  cortado no limite, pedido normal segue para o Worker.
- Comportamento dos outros R7 da ponte: R7-2 em
  `puente_lenguajes.test.mjs` (porta não aberta pela ponte → 403 sem
  conectar), R7-3 em `copias_local.test.mjs` (.env, chaves e .ssh fora
  dos pontos; .env de ponto antigo sai do índice e não é restaurado),
  R7-4 em `plantillas.test.mjs`, R7-5 em `ayudante.test.mjs` (401 sem
  token em /pulir e /archivo; com a porta 8790 ocupada os testes
  pulam — rode com `unshare -rn` para não pular) e R7-6 em
  `puente_pc.test.mjs` (codex/gemini falsos recebem o pedido por
  stdin; acima de 1 MB → 413).
- `revisao7_worker.test.mjs` — Revisión Muse 7, `{ todo: "bug: ..." }`:
  R7-14 (a cabecera `preparar` devolve o prompt do sistema), R7-15
  (`Respuesta-Local` inventa a resposta do modelo), R7-16 (o bypass
  de admin confia na cabecera forjável), R7-17 (o entrevistador é
  público e gasta a chave da Groq), R7-18 (a mídia é servida sem
  sessão), R7-19 (os rate limits falham abertos), R7-20 (o registro
  enumera e-mails), R7-21 (progresso aninhado dá 500), R7-22 (o
  limite de login de admin usa chave global) e R7-23 (rotas de
  escrita sem rate limit). Comportamentais com o D1 falso, sem rede
  e sem chamar a Groq; R7-22 e R7-23 são de código-fonte.
- `revisao7_web.test.mjs` — Revisión Muse 7, `{ todo: "bug: ..." }`:
  R7-24 (self-XSS na busca avançada do editor) e R7-25 (CodeMirror
  via CDN sem SRI). Testes de código-fonte em `web/index.html`.
- `plantillas.test.mjs` — Testes parte 7: os 6 modelos, id
  desconhecido → 400, `.gitignore` com `.env` em todos, conteúdo em
  disco de cada modelo e nomes com `<script>` ou `..` neutralizados.
- `copias_local.test.mjs` — Testes parte 7: criar/listar ponto de
  restauração, sem mudanças → `null`, exclusões (node_modules/dist/
  .venv fora, `.db` guardada), diff, restaurar (volta o arquivo,
  guarda ponto "Antes de restaurar", só rotas pedidas), id inválido
  → 400 e `POST /pc/copias/ahora`. HOME falso; o bug R7-3 (.env no
  ponto) não é retestado aqui (já está em revisao7_ponte).
- `puente_disco.test.mjs` — Testes parte 7: `dentroReal` (traversal
  e symlinks para fora → 400, symlink para dentro aceite) e rotas
  `/pc/fs/` (árvore, ler texto/binário, escrever com `mtimeEsperado`
  → 409, criar, renomear, borrar para a papelera do HOME falso).
- `puente_lenguajes.test.mjs` — Testes parte 7: `leerTsv`,
  `sqlSoloLectura` (embrulho READ ONLY…ROLLBACK e rejeições),
  `exigirConfirmacion` (428), MySQL com cliente `mysql` falso no
  PATH (registra args/stdin; `--skip-commands`, senha só em
  `MYSQL_PWD`), rotas `/pc/mysql/*` (428 sem confirmado) e SQLite
  real (migrações aplicar/estado/seed/reverter com confirmado).
- `publicar_web.test.mjs` — Testes parte 7: `listarSitio` (segredos
  e symlinks fora), `secretosEnCopia`, publicar com wrangler FALSO
  no PATH (nunca publica de verdade), secreto → 422 com a cópia
  apagada, `volver` e `variables` (valor redigido com `•••`).
- `requisitos_pc.test.mjs` — Testes parte 7: a sonda devolve 22
  itens com estado; ferramentas reais detetadas com versão,
  ausentes com o detalhe certo; ferramentas falsas no PATH/HOME
  falso detetadas; a sonda nunca instala nem escreve.
- `java_pruebas.test.mjs` — Testes parte 7: sem Java nesta VM,
  404 sem JUnit, só `*Test.java`/`*Tests.java`, cobertura sem
  JaCoCo → 404, arquivo/método inválidos → 400, `.java` válido sem
  `javac` falha suave sem deixar temporais.
- `claude_local.test.mjs` — Testes parte 7: 503 `sin_claude` sem
  binário e, com um `claude` falso, formato do pedido, `json=true`,
  `result` com erro → 502, cancelada → 499, máximo 3 ao mesmo tempo
  (429) e processo quente morto → descarta e arranca outro (antes
  era um `{ todo }`, corrigido).
- `ia_completar.test.mjs` — Testes parte 7: cortes de
  `pedidoCompletar`, limpeza de `limpiarCompletado` e volta completa
  com Ollama SIMULADO em 127.0.0.1 (o módulo é puro; o Ollama vive
  no chamador).
- `voz_local.test.mjs` — Testes parte 7: estado sem motor, `sin_voz`/
  `sin_texto`, cortes (30 cenas, 300 caracteres), idioma inválido
  vira `pt`, `POST /pc/voz/muestra` (WAV com modo 0600, curta ou
  com magia má → 400, mais de 12 MB → 413). Sem modelo nem microfone.
- `ayudante.test.mjs` — Testes parte 7: roteamento e autenticação
  do ajudante como processo filho na porta 8790 (se a porta estiver
  ocupada, os testes saltam): `/pc/*` sem token ou com token errado
  → 401, Origin estranha → 403, Host distinto → 403, `/estado` sem
  token → 200, `/archivo` com traversal → 404. A autenticação de
  `/pulir` não é testada aqui (bug R7-5, em revisao7_ponte).
- `local.test.py` — Testes parte 7 (unittest): `scripts/local.py`
  como subprocesso contra Ollama falso em 127.0.0.1:11434 (modelo por
  defeito, `-m`, `--json`, stdin, unicode, Ollama em baixo → erro sem
  travar). Se a porta 11434 estiver ocupada, os testes saltam.
- `clave_admin.test.py` — Testes parte 7 (unittest):
  `scripts/clave_admin.py`: `cifrar()` (formato, sal, verificação),
  `pedir_contrasena()` com `getpass` simulado e `main()` (`--mostrar`
  imprime o valor cifrado; sem wrangler avisa e não envia nada).
- `narrar_voz.test.py` — Testes parte 7 (unittest):
  `scripts/narrar_voz.py` só com a lógica que não precisa do modelo:
  sem texto/guion avisa e sai antes de importar torch; guion txt e
  JSON (ordem e silêncios), `--idioma` e `--pausa`, amostra existente
  ou inexistente. Nunca baixa nem carrega modelo (torch falso via
  `PYTHONPATH` temporário).
- `correr.mjs` — a secção Python agora corre TODOS os
  `pruebas/*.test.py` (antes só `sqlite_puente.test.py`), cada um no
  seu processo, somando os totais; o rótulo passou a `Python (unittest)`.
