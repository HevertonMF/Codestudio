# Pruebas automáticas de Codestudio

Suite en `node:test` + `node:assert`, sin dependencias nuevas: 54 archivos
de Node (`*.test.mjs`) y 4 de Python (`*.test.py`, `unittest`).

## Cómo correr

```sh
npm test                              # todo: Node + Python, con resumen
node pruebas/correr.mjs --node        # solo Node
node pruebas/correr.mjs --python      # solo Python
node --test pruebas/git_seguro.test.mjs
python3 pruebas/sqlite_puente.test.py
```

`pruebas/correr.mjs` corre Node y Python y resume pasadas, omitidas y
duración por parte: sale 0 si todo pasa, 1 si algo falla o falta. Pasa
`--test-reporter=spec` explícito y acepta también el formato TAP, porque
Node 22 con la salida por pipe usa TAP por defecto y el resumen salía
`?/?`. No usar `node --test pruebas/`: el runner trata el directorio
como un archivo y falla con `Cannot find module`.

En GitHub, `.github/workflows/pruebas.yml` corre `npm test` con
Node 24 y Python 3.12, permiso de solo lectura, sin despliegue ni
secretos. El workflow solo corre cuando el código suba, y subir
necesita la autorización de Heverton.

## Reglas

- Solo se ejecutan `*.test.mjs` y `*.test.py`. `ayuda.mjs`,
  `ayuda_crm.mjs`, `ayuda_editor_pc.mjs` y `d1_falso.mjs` son utilidades
  compartidas; `medir_*.mjs` son medidas que se corren a mano;
  `correr.mjs` es el corredor de la suite.
- Las pruebas nunca tocan el HOME real: crean un HOME y un
  `XDG_CONFIG_HOME` temporales y los borran al terminar. Al correr la
  suite a mano, conviene hacer lo mismo:

  ```sh
  tmp=$(mktemp -d) && HOME=$tmp XDG_CONFIG_HOME=$tmp/.config npm test
  ```

- Nunca abren red fuera de `127.0.0.1` y nunca llaman a servicios de
  verdad (Groq, wrangler, agentes y Ollama van con dobles falsos).
- Ninguna prueba cambia archivos del producto. Si una prueba revela un
  bug real, se marca `{ todo: "bug: ..." }` y se avisa al coordinador,
  sin corregir el producto en la prueba.
- Pruebas de pantalla: ejecutar pintar/render dos veces seguidas en un
  DOM falso, además de las comprobaciones de texto. En `web/index.html`
  no escribir literales `<!--`, `<script` ni `</script` dentro del
  script grande (usar `\x3C`); los techos actuales son 4 / 11 / 0.

## Estado real (diciembre de 2026)

- Sin ningún `{ todo }` activo: las Revisiones Muse 6 y 7 ya están
  corregidas; los comentarios de cabecera de esos archivos son historia.
- Un skip permanente y aceptado: R7-20 en `revisao7_worker.test.mjs`
  (el registro revela si un e-mail ya tiene cuenta; riesgo aceptado,
  decisión de Heverton pendiente si algún día se quiere cerrar).
- Skips adaptativos según el PC: sin ffmpeg, sin Flask, puerto 8790 u
  11434 ocupado, o herramientas reales instaladas que tapan a las falsas
  del PATH. El resumen de `correr.mjs` enseña cuántas se omitieron.
- La suite no está verde en el entorno de revisión: quedan 8 fallos
  anteriores conocidos (Node) con Python 42/42. No afirmar «suite
  verde» sin correrla y ver el resumen completo.

## Archivos de Node

- `anotaciones.test.mjs` — modo anotación: puente /pc/anotaciones y recorte del programa.
- `anotaciones_telas.test.mjs` — modo anotación en las pantallas del programa.
- `api_local.test.mjs` — /api/* sin internet: Worker en el PC con D1 sobre node:sqlite e IA local falsa.
- `arreglar_video.test.mjs` — remux de .webm sin duración con ffmpeg (se salta sin ffmpeg).
- `ayudante.test.mjs` — ayudante como proceso hijo: enrutado, token, Origin y Host (salta si el puerto 8790 está ocupado).
- `bloco1_seguranca.test.mjs` — Bloque 1: portón de confianza en rutas que ejecutan código y varredura en commits.
- `bloque3_worker.test.mjs` — Bloque 3: protecciones del Worker (límites, cuota Groq, caché, cabeceras, acceso).
- `bloque4_puente.test.mjs` — Bloque 4: el puente impone MySQL, /pc/http, SSE, secretos, entorno, disco y navegador.
- `bloque5_telas.test.mjs` — Bloque 5: confianza 409, MySQL 428 y billete SSE con recurso, en DOM falso.
- `claude_local.test.mjs` — Claude del PC sin herramientas, con procesos calientes y Claude falso.
- `copias_local.test.mjs` — puntos de restauración locales y sus exclusiones.
- `crm_facturas.test.mjs` — CRM: facturas (Revisión Muse 6, ya corregido; sin { todo } activo).
- `crm_ia.test.mjs` — CRM: IA con Ollama falso y privacidad del prompt (sin { todo } activo).
- `crm_rgpd.test.mjs` — CRM: exportación RGPD (sin { todo } activo).
- `crm_telas.test.mjs` — CRM: pantallas contra lo que el puente ya devuelve (sin { todo } activo).
- `datos_generados.test.mjs` — sincronía de web/datos.js, web/interfaz_es.js y scripts/soluciones.mjs con exportar_web.py.
- `esconder_respuestas.test.mjs` — respuestas ocultas solo como huella y soluciones solo por /api/solucion.
- `demo_local.test.mjs` — resumen del proyecto, publicación y servidor de demo local.
- `editor_carga_pc.test.mjs` — carga de archivos del PC en el Editor contra el puente real.
- `editor_lixeira.test.mjs` — papelera del proyecto en el Editor, en DOM falso.
- `escritorio_cache.test.mjs` — caché del Inicio del programa (GET /pc/escritorio).
- `formatear.test.mjs` — formatear texto por stdin, adaptativo según herramientas instaladas.
- `git_seguro.test.mjs` — Git sin ejecutar nada del .git/config del proyecto; fail-closed.
- `ia_completar.test.mjs` — autocompletar: pedido y limpieza, con Ollama simulado.
- `ia_local.test.mjs` — IA local del programa: cuerpos grandes dan 413 sin leerlos enteros.
- `java_pruebas.test.mjs` — JUnit 5 en el PC y caminos de error sin Java.
- `layout_programa_telas.test.mjs` — disposición del programa en las pantallas.
- `migraciones.test.mjs` — migraciones SQLite/MySQL: leer, estado, aplicar, revertir.
- `navegador.test.mjs` — navegador interno del Editor: webview seguro, favoritos e historial.
- `navegador_telas.test.mjs` — navegador interno en la pantalla y guarda de literales del script (4/11/0).
- `orquestacion_telas.test.mjs` — panel de orquestación en las pantallas.
- `orquestracion.test.mjs` — orquestación: tareas, cuotas y estado en el puente.
- `orquestracion_esencial.test.mjs` — orquestación esencial: plan/confirmación, cuota, presupuesto, vigía, checkpoint, portones, corrección confirmada e informe.
- `orquestracion_cuotas.test.mjs` — reglas de cuota de los agentes en la orquestación.
- `orquestracion_ejecutar.test.mjs` — orquestación que ejecuta: agentes, flujos, cancelar, con dobles falsos.
- `orquestracion_muse.test.mjs` — Muse como orquestador: planear y revisar, con Muse falso.
- `panel_editor_telas.test.mjs` — panel del Editor en las pantallas.
- `plantillas.test.mjs` — modelos de proyecto nuevo y nombres neutralizados.
- `publicaciones_telas.test.mjs` — publicaciones en las pantallas.
- `publicar_web.test.mjs` — publicar en Cloudflare Pages con wrangler falso y varredura de secretos.
- `puente_disco.test.mjs` — disco del puente: árbol, leer/escribir, papelera, enlaces simbólicos.
- `puente_espacios.test.mjs` — espacios de trabajo, búsqueda en carpetas y ramas Git.
- `puente_lenguajes.test.mjs` — lenguajes: LSP/DAP, MySQL con cliente falso y SQLite real.
- `puente_pc.test.mjs` — puente principal: Host, token, billete SSE y /pc/http.
- `requisitos_pc.test.mjs` — panel de requisitos del PC, adaptativo según herramientas reales.
- `revisao7_electron.test.mjs` — Revisión Muse 7: programa Electron (corregido; sin { todo } activo).
- `revisao7_ponte.test.mjs` — Revisión Muse 7: puente local (corregido; sin { todo } activo).
- `revisao7_web.test.mjs` — Revisión Muse 7: pantallas web.
- `revisao7_worker.test.mjs` — Revisión Muse 7: Worker; un skip permanente aceptado (R7-20, enumeración de e-mail).
- `roteiro_auto.test.mjs` — guion automático de demo: sitio, Flask y Python con input().
- `secretos.test.mjs` — patrones y varredura de secretos, archivos sensibles, fail-closed.
- `telas_locales.test.mjs` — pantallas locales del programa servidas en 127.0.0.1.
- `venv_python.test.mjs` — venv de Python: estado sin ejecutar, crear e instalar.
- `video_local.test.mjs` — vídeo local: nombres, infoVideo con ffmpeg y grabación en trozos.
- `voz_local.test.mjs` — voz local: estado y muestras, sin modelo ni micrófono.
- `worker.test.mjs` — Worker: cuentas, sesiones, progreso y ejercicios con D1 falso.

## Archivos de Python

- `clave_admin.test.py` — clave de admin: cifrado y main sin enviar nada.
- `local.test.py` — scripts/local.py contra Ollama falso en 127.0.0.1:11434 (salta si el puerto está ocupado).
- `narrar_voz.test.py` — narrar_voz.py sin cargar modelo: guion, idioma y pausas.
- `sqlite_puente.test.py` — puente SQLite por subproceso: esquema, solo lectura, migraciones y CRUD.

## Utilidades y medidas (no son pruebas)

- `correr.mjs` — corredor de la suite (Node + Python) y resumen.
- `ayuda.mjs`, `ayuda_crm.mjs`, `ayuda_editor_pc.mjs` — ayudas compartidas
  (HOME falso, pedidos al puente/CRM y código real del Editor en `node:vm`).
- `d1_falso.mjs` — D1 falso en memoria para `worker.js`; lanza si llega
  una consulta no soportada.
- `medir_editor.mjs`, `medir_escritorio.mjs` — medidas de rendimiento a
  mano, con HOME y proyectos temporales; no entran en la suite.
