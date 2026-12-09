#!/usr/bin/env bash
# Instala los formateadores de Codestudio en ~/.local/share/codestudio-lsp (sin sudo, como pytest/debugpy/JUnit):
#  - black (Python): pip --target en codestudio-lsp/black, versión fija
#  - google-java-format (Java): jar «all-deps» de Maven Central en codestudio-lsp/google-java-format,
#    comprobado con el SHA-256 fijado aquí (el mismo que publican Maven Central y el release de GitHub v2.0.0)
#    y con el SHA-1 que publica Maven Central.
# Se puede volver a ejecutar: si ya está bien instalado, no descarga nada.
set -euo pipefail

HERRAMIENTAS="${HOME}/.local/share/codestudio-lsp"
VERSION_BLACK="26.12.0"
VERSION_GJF="2.0.0"
SHA256_GJF="c78feb48c549fa7114b7ea11db3b456808f7b371ffe84e6643a44dd2f9588639"
BASE_MAVEN="https://repo1.maven.org/maven2/com/google/googlejavaformat/google-java-format/${VERSION_GJF}"
NOMBRE_JAR="google-java-format-${VERSION_GJF}-all-deps.jar"

# ---- black ----
DIR_BLACK="${HERRAMIENTAS}/black"
if PYTHONPATH="${DIR_BLACK}" python3 -I -c "import sys; sys.path.insert(0, '${DIR_BLACK}'); import black; assert black.__version__ == '${VERSION_BLACK}'" 2>/dev/null; then
  echo "black ${VERSION_BLACK} ya está en ${DIR_BLACK}"
else
  echo "Instalando black ${VERSION_BLACK} en ${DIR_BLACK}…"
  rm -rf "${DIR_BLACK}.nuevo"
  python3 -I -m pip install --quiet --disable-pip-version-check --no-cache-dir --target "${DIR_BLACK}.nuevo" "black==${VERSION_BLACK}"
  rm -rf "${DIR_BLACK}"; mv "${DIR_BLACK}.nuevo" "${DIR_BLACK}"
fi

# ---- google-java-format ----
DIR_GJF="${HERRAMIENTAS}/google-java-format"
JAR="${DIR_GJF}/google-java-format.jar"
if [ -f "${JAR}" ] && echo "${SHA256_GJF}  ${JAR}" | sha256sum -c --status; then
  echo "google-java-format ${VERSION_GJF} ya está en ${JAR}"
else
  echo "Descargando google-java-format ${VERSION_GJF} (all-deps) de Maven Central…"
  mkdir -p "${DIR_GJF}"
  TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
  curl -fsSL --proto '=https' -o "${TMP}/${NOMBRE_JAR}" "${BASE_MAVEN}/${NOMBRE_JAR}"
  SHA1_PUBLICADO="$(curl -fsSL --proto '=https' "${BASE_MAVEN}/${NOMBRE_JAR}.sha1" | tr -d '[:space:]' | cut -c1-40)"
  SHA256_PUBLICADO="$(curl -fsSL --proto '=https' "${BASE_MAVEN}/${NOMBRE_JAR}.sha256" | tr -d '[:space:]' | cut -c1-64)"
  echo "${SHA256_GJF}  ${TMP}/${NOMBRE_JAR}" | sha256sum -c --status || { echo "ERROR: el SHA-256 no coincide con el fijado" >&2; exit 1; }
  [ "${SHA256_PUBLICADO}" = "${SHA256_GJF}" ] || { echo "ERROR: el SHA-256 publicado en Maven Central no coincide con el fijado" >&2; exit 1; }
  echo "${SHA1_PUBLICADO}  ${TMP}/${NOMBRE_JAR}" | sha1sum -c --status || { echo "ERROR: el SHA-1 publicado no coincide" >&2; exit 1; }
  mv "${TMP}/${NOMBRE_JAR}" "${JAR}"
  echo "${VERSION_GJF}" > "${DIR_GJF}/VERSION"
fi

# prueba rápida de los dos
printf 'x  =  1\n' | PYTHONPATH="${DIR_BLACK}" python3 -m black -q - >/dev/null && echo "black OK"
printf 'class A{void f(){int x=1;}}\n' | java -jar "${JAR}" - >/dev/null && echo "google-java-format OK"
