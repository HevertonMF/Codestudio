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
```

> `node --test pruebas/` no funciona en Node v24.22.1: el runner
> trata el directorio como si fuera un archivo y falla con
> `Cannot find module '.../pruebas'`. Por eso se usa `node --test`
> (descubre los `*.test.mjs` desde la raíz) o el glob entre comillas.

## Reglas

- Solo archivos `*.test.mjs` se ejecutan; `ayuda.mjs` son utilidades
  compartidas, no una prueba.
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
