#!/usr/bin/env bash
# Instala lo que necesita la cobertura de pruebas de Codestudio en ~/.local/share/codestudio-lsp (sin sudo, como pytest y JUnit):
#  - coverage + pytest-cov (Python): pip --target en codestudio-lsp/cobertura, versiones fijas y con hash
#    (scripts/requisitos-cobertura.txt, pip --require-hashes: si un archivo de PyPI no coincide, falla), sin volver a instalar pytest
#    (pytest ya está en codestudio-lsp/pytest; la puente pone las dos carpetas en PYTHONPATH)
#  - JaCoCo (Java): agente (jacocoagent.jar) y línea de comandos (jacococli.jar) de Maven Central en codestudio-lsp/jacoco,
#    comprobados con el SHA-256 fijado aquí y con el SHA-1 fijado, que además tiene que ser el que publica Maven Central.
# Se puede volver a ejecutar: si ya está bien instalado, no descarga nada.
set -euo pipefail

HERRAMIENTAS="${HOME}/.local/share/codestudio-lsp"
REQUISITOS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/requisitos-cobertura.txt"   # versiones y hashes fijos
VERSION_COVERAGE="7.18.0"
VERSION_PYTEST_COV="7.1.0"
VERSION_JACOCO="0.8.16"
SHA256_AGENTE="37ae2f374ad77e85c59c6e5b46565226c3ac3cb460ac19de0bcb844ac2f43e33"
SHA1_AGENTE="4325ec32eef129534b61041814d25ec88e3023ce"
SHA256_CLI="1f2a806225623fbd9f53d1ee0e42a6975323de0adebe01c12fc464ed147d756a"
SHA1_CLI="00718402b9bf534b3c8dceb66408b3c568907e64"
BASE_MAVEN="https://repo1.maven.org/maven2/org/jacoco"

# ---- coverage + pytest-cov ----
for fijo in "coverage==${VERSION_COVERAGE}" "pytest-cov==${VERSION_PYTEST_COV}"; do   # el archivo y el script tienen que decir lo mismo
  grep -q "^${fijo} " "${REQUISITOS}" || { echo "ERROR: ${fijo} no está en ${REQUISITOS}" >&2; exit 1; }
done
DIR_COB="${HERRAMIENTAS}/cobertura"
if python3 -I -c "import sys; sys.path.insert(0, '${DIR_COB}'); import coverage, importlib.metadata as m, pathlib
d = [x for x in m.distributions(path=['${DIR_COB}']) if x.metadata['Name'] in ('pytest-cov', 'pytest_cov')]
assert coverage.__version__ == '${VERSION_COVERAGE}' and d and d[0].version == '${VERSION_PYTEST_COV}'" 2>/dev/null; then
  echo "coverage ${VERSION_COVERAGE} y pytest-cov ${VERSION_PYTEST_COV} ya están en ${DIR_COB}"
else
  echo "Instalando coverage ${VERSION_COVERAGE} y pytest-cov ${VERSION_PYTEST_COV} en ${DIR_COB}…"
  rm -rf "${DIR_COB}.nuevo"
  # --no-deps: pytest y pluggy ya vienen de codestudio-lsp/pytest; coverage está en el archivo con su versión y su hash.
  # --require-hashes: cada rueda tiene que tener uno de los SHA-256 fijados; --only-binary: nunca compilar un sdist
  # (sus dependencias de compilación no pasarían por la comprobación de hashes).
  python3 -I -m pip install --quiet --disable-pip-version-check --no-cache-dir --no-deps --require-hashes --only-binary :all: \
    --target "${DIR_COB}.nuevo" -r "${REQUISITOS}"
  rm -rf "${DIR_COB}"; mv "${DIR_COB}.nuevo" "${DIR_COB}"
fi

# ---- JaCoCo ----
DIR_JACOCO="${HERRAMIENTAS}/jacoco"
AGENTE="${DIR_JACOCO}/jacocoagent.jar"; CLI="${DIR_JACOCO}/jacococli.jar"
bien() { [ -f "$1" ] && echo "$2  $1" | sha256sum -c --status; }
if bien "${AGENTE}" "${SHA256_AGENTE}" && bien "${CLI}" "${SHA256_CLI}"; then
  echo "JaCoCo ${VERSION_JACOCO} ya está en ${DIR_JACOCO}"
else
  echo "Descargando JaCoCo ${VERSION_JACOCO} (agente y cli) de Maven Central…"
  mkdir -p "${DIR_JACOCO}"
  TMP="$(mktemp -d)"; trap 'rm -rf "${TMP}"' EXIT
  descargar() {   # artefacto, nombre del jar, sha256 fijado, sha1 fijado, destino
    local url="${BASE_MAVEN}/$1/${VERSION_JACOCO}/$2"
    curl -fsSL --proto '=https' -o "${TMP}/$2" "${url}"
    local publicado; publicado="$(curl -fsSL --proto '=https' "${url}.sha1" | tr -d '[:space:]' | cut -c1-40)"
    echo "$3  ${TMP}/$2" | sha256sum -c --status || { echo "ERROR: el SHA-256 de $2 no coincide con el fijado" >&2; exit 1; }
    [ "${publicado}" = "$4" ] || { echo "ERROR: el SHA-1 publicado de $2 no coincide con el fijado" >&2; exit 1; }
    echo "$4  ${TMP}/$2" | sha1sum -c --status || { echo "ERROR: el SHA-1 de $2 no coincide" >&2; exit 1; }
    mv "${TMP}/$2" "$5"
  }
  descargar org.jacoco.agent "org.jacoco.agent-${VERSION_JACOCO}-runtime.jar" "${SHA256_AGENTE}" "${SHA1_AGENTE}" "${AGENTE}"
  descargar org.jacoco.cli "org.jacoco.cli-${VERSION_JACOCO}-nodeps.jar" "${SHA256_CLI}" "${SHA1_CLI}" "${CLI}"
  echo "${VERSION_JACOCO}" > "${DIR_JACOCO}/VERSION"
fi

# prueba rápida
PYTHONPATH="${DIR_COB}:${HERRAMIENTAS}/pytest" python3 -c "import coverage, pytest_cov" && echo "coverage + pytest-cov OK"
java -jar "${CLI}" version >/dev/null && echo "JaCoCo OK"
