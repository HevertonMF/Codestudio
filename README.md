# Codestudio

IDE y oficina personal de Heverton en Linux y Windows (Electron), usado en lugar de
VS Code: proyectos, editor, terminal, depuración, Git, publicación y
creación de aplicaciones web y móviles. En el mismo repositorio vive
también la app de entrenamiento para entrevistas (sitio estático +
Cloudflare Worker), que comparte pantallas y Worker con el programa.

> Estado: el trabajo reciente de seguridad, CI, Worker, puente y pantallas
> (bloques 1–6, diciembre de 2026) está hecho y probado en una copia local,
> pendiente de juntarse y subirse cuando Heverton lo autorice. Este README
> describe el proyecto tal como queda con ese trabajo; no afirma que ya
> esté en GitHub ni publicado.

## Instalación (Linux y Windows)

Hay dos programas: **Codestudio** completo (editor, proyectos,
publicaciones y orquestación) y **Codestudio Orquestrador** (solo el panel
de orquestación de agentes, sin editor ni publicaciones). Los instaladores
salen de los Releases de este repositorio y los comandos verifican el
SHA-256 antes de instalar.

Codestudio completo:

```sh
# Linux
curl -fsSL https://raw.githubusercontent.com/HevertonMF/Codestudio/main/instalar.sh | sh
```

```powershell
# Windows (PowerShell)
irm https://raw.githubusercontent.com/HevertonMF/Codestudio/main/instalar.ps1 | iex
```

> ⚠️ **Windows:** el instalador todavía no tiene firma digital, así que
> SmartScreen puede avisar. Se continúa con «Más información» →
> «Ejecutar de todas formas».

Solo el Orquestrador:

```sh
# Linux
curl -fsSL https://raw.githubusercontent.com/HevertonMF/Codestudio/main/instalar.sh | CODESTUDIO_VARIANTE=orquestrador sh
```

```powershell
# Windows (PowerShell)
$env:CODESTUDIO_VARIANTE='orquestrador'; irm https://raw.githubusercontent.com/HevertonMF/Codestudio/main/instalar.ps1 | iex
```

> ⚠️ **Windows:** el instalador todavía no tiene firma digital, así que
> SmartScreen puede avisar. Se continúa con «Más información» →
> «Ejecutar de todas formas».

Notas honestas:

- El Orquestrador usa los agentes **del propio usuario**: necesita Claude
  Code, Codex, Gemini u Ollama instalados y con sesión iniciada en su
  cuenta, y gasta su cuota.
- En Linux se instala sin sudo en `~/.local/share/` con icono en el menú.
  También hay versión portable de Windows en cada Release
  (`Codestudio-Windows-Portable.exe` y
  `Codestudio-Orquestrador-Windows-Portable.exe`).

## Estructura

- `escritorio/` — programa de Linux y Windows (Electron): ventana, navegador interno
  del editor, barra de foco/música y copias generadas del ayudante.
- `web/` — pantallas del sitio y del programa (`index.html`), cabeceras de
  seguridad (`_headers`) y datos generados (`datos.js`, `interfaz_es.js`:
  no editar a mano; salen de `datos/` con `python3 exportar_web.py`).
- `scripts/` — puente local (ayudante): disco, espacios de trabajo,
  lenguajes (LSP/DAP/MySQL/SQLite), Git seguro, secretos, publicación,
  orquestación de agentes y API local sin internet.
- `worker.js`, `wrangler.toml`, `migrations/` — Cloudflare Worker y base
  D1 `treino-entrevista-db` (cuentas, sesiones, progreso, ejercicios,
  medios y protecciones contra abuso). El nombre del Worker y de la base
  se quedan como están: cambiarlos cambiaría la dirección.
- `datos/` — problemas, preguntas y traducciones que alimentan la web.
- `pruebas/` — suite automática (Node + Python). Ver `pruebas/LEEME.md`.
- `AGENTS.md` — reglas del proyecto para las IAs que trabajan en él.
  `DESIGN.md` (raíz del repositorio) es la fuente visual elegida.
  `TAREFAS.md` es el histórico de tareas; no se borra ni se mueve.

## Seguridad y confianza

Un proyecto descargado no ejecuta código por abrirlo: instalar
dependencias, correr pruebas, compilar/publicar, depurar, arrancar el LSP
de Java/TypeScript y lanzar agentes pasan antes por el diálogo
«Confiar en este proyecto». Los agentes corren aislados de la
configuración del proyecto y con un entorno mínimo; Git se usa en modo
fail-closed y los commits del puente pasan una varredura de secretos que
solo enseña `archivo:línea:tipo`, nunca valores.

El puente impone las protecciones, no solo la pantalla: MySQL con
confirmación y TLS fuera de localhost, `/pc/http` sin filtrar el token del
puente, billetes SSE ligados al recurso, escáner de secretos fail-closed,
entorno mínimo por proceso, disco/búsqueda sin enlaces simbólicos ni
archivos sensibles, y navegador interno sin localhost libre por defecto.

En el Worker: límite de ritmo antes del trabajo pesado, cuota de Groq por
modelo con reserva para sesiones, medios privados sin caché larga,
cabeceras de seguridad (CSP en modo solo informe), espera progresiva por
cuenta tras fallos de acceso y sesión de admin revocable.

## Pruebas

```sh
npm test                              # suite completa (Node + Python)
node pruebas/correr.mjs --node        # solo Node
node pruebas/correr.mjs --python      # solo Python
node --test pruebas/git_seguro.test.mjs
```

Las pruebas usan HOME temporal y solo `127.0.0.1`; nunca tocan el HOME
real ni llaman a servicios de verdad. El resumen enseña también cuántas
pruebas se omitieron. En GitHub, `.github/workflows/pruebas.yml` corre lo
mismo con Node 24 y Python 3.12, con permiso de solo lectura.

## Publicación

Nada se sube a GitHub, se publica ni se despliega sin autorización
explícita de Heverton para ese paso. Antes de un futuro despliegue del
Worker hay que aplicar la migración
`migrations/0009_protecciones_worker.sql` a la base D1. Los secretos
(clave de Groq, etc.) viven en los secretos del Worker y en el entorno,
nunca en archivos del repositorio.
