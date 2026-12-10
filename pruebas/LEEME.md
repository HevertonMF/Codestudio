# Pruebas automáticas de Codestudio

Suite en `node:test` + `node:assert`, sin dependencias nuevas.

## Cómo correr

```sh
node --test
```

o, para un solo archivo:

```sh
node --test "pruebas/*.test.mjs"
node --test pruebas/git_seguro.test.mjs
node --test pruebas/secretos.test.mjs
node --test pruebas/worker.test.mjs
node --test pruebas/puente_pc.test.mjs
```

> `node --test pruebas/` no funciona en Node v24.22.1 ni en Node
> v22.23.5: el runner trata el directorio como si fuera un archivo
> y falla con `Cannot find module '.../pruebas'`. Por eso se usa
> `node --test` (descubre los `*.test.mjs` desde la raíz) o el glob
> entre comillas.

## Reglas

- Solo archivos `*.test.mjs` se ejecutan; `ayuda.mjs` y
  `d1_falso.mjs` son utilidades compartidas, no pruebas.
- Las pruebas nunca tocan el HOME real: crean un HOME y un
  `XDG_CONFIG_HOME` temporales por prueba y los borran al terminar.
- Nunca abren red fuera de `127.0.0.1` y nunca llaman a
  zenity/Electron.
- Ninguna prueba cambia archivos del producto: si una prueba revela
  un bug real, se marca con `{ todo: "bug: ..." }` y se avisa al
  coordinador, sin corregir el producto aquí.

## Archivos

- `git_seguro.test.mjs` — protecciones de git (fsmonitor, hooks,
  diff externo, filtros, textconv, credential.helper, sshCommand,
  submódulos, protocolo `ext::`).
- `secretos.test.mjs` — patrones de claves, varredura en ventanas
  solapadas, borda de 1 MB y lista de archivos sensibles.
- `d1_falso.mjs` — D1 falso en memoria para `worker.js` (tablas
  usuarios, sesiones, progreso, ejercicios) y ayuda para pedir al
  Worker. Lanza si llega una consulta no soportada.
- `worker.test.mjs` — cuentas, sesiones, progreso y ejercicios del
  Worker; las rutas de IA solo por su camino de error sin clave.
- `puente_pc.test.mjs` — Host estrito, token, bilhete SSE (30 s,
  uso único, ligado ao canal) y allowlist de portas do `/pc/http`.
