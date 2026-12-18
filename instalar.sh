#!/bin/sh
# Instala o Codestudio (ou só o Orquestrador) no Linux, sem administrador, a partir
# dos Releases do GitHub. Uso:
#   curl -fsSL https://raw.githubusercontent.com/HevertonMF/treino-entrevista/main/instalar.sh | sh
#   curl -fsSL https://raw.githubusercontent.com/HevertonMF/treino-entrevista/main/instalar.sh | CODESTUDIO_VARIANTE=orquestrador sh
set -eu

REPO="HevertonMF/treino-entrevista"
VARIANTE="${CODESTUDIO_VARIANTE:-completo}"
case "$VARIANTE" in
  completo)
    ASSET="Codestudio-Linux.AppImage"
    NOME="Codestudio"
    PASTA="$HOME/.local/share/codestudio"
    EXECUTAVEL="Codestudio.AppImage"
    DESKTOP="codestudio.desktop"
    ;;
  orquestrador)
    ASSET="Codestudio-Orquestrador-Linux.AppImage"
    NOME="Codestudio Orquestrador"
    PASTA="$HOME/.local/share/codestudio-orquestrador"
    EXECUTAVEL="Codestudio-Orquestrador.AppImage"
    DESKTOP="codestudio-orquestrador.desktop"
    ;;
  *)
    echo "Variante desconhecida: $VARIANTE (usa completo ou orquestrador)" >&2
    exit 1
    ;;
esac

BASE="https://github.com/$REPO/releases/latest/download"
command -v curl >/dev/null 2>&1 || { echo "Falta o curl. Instala-o e tenta outra vez." >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT INT TERM

echo "A descarregar $NOME de $BASE/$ASSET ..."
curl -fL --proto '=https' --tlsv1.2 -o "$TMP/$ASSET" "$BASE/$ASSET"
curl -fL --proto '=https' --tlsv1.2 -o "$TMP/SHA256SUMS.txt" "$BASE/SHA256SUMS.txt"

# Verificação: tamanho mínimo, magia ELF do AppImage e SHA-256 da release.
TAMANHO="$(wc -c < "$TMP/$ASSET" | tr -d ' ')"
[ "$TAMANHO" -gt 1000000 ] || { echo "Download demasiado pequeno ($TAMANHO bytes); abortado." >&2; exit 1; }
MAGIA="$(head -c 4 "$TMP/$ASSET" | od -An -tx1 | tr -d ' \n')"
[ "$MAGIA" = "7f454c46" ] || { echo "O ficheiro descarregado não é um AppImage válido; abortado." >&2; exit 1; }
ESPERADO="$(awk -v a="$ASSET" '$2 == a || $2 == "*" a { print $1 }' "$TMP/SHA256SUMS.txt" | head -n 1)"
[ -n "$ESPERADO" ] || { echo "SHA256SUMS.txt não traz $ASSET; abortado." >&2; exit 1; }
if command -v sha256sum >/dev/null 2>&1; then
  OBTIDO="$(sha256sum "$TMP/$ASSET" | awk '{ print $1 }')"
else
  OBTIDO="$(shasum -a 256 "$TMP/$ASSET" | awk '{ print $1 }')"
fi
[ "$OBTIDO" = "$ESPERADO" ] || { echo "SHA-256 não confere; abortado sem instalar." >&2; exit 1; }

mkdir -p "$PASTA" "$HOME/.local/share/applications" "$HOME/.local/share/icons"
# Ícone (opcional: se falhar, instala na mesma sem ícone próprio)
curl -fsL --proto '=https' --tlsv1.2 -o "$HOME/.local/share/icons/codestudio.png" \
  "https://raw.githubusercontent.com/$REPO/main/escritorio/build/icon.png" || true

cp "$TMP/$ASSET" "$PASTA/$EXECUTAVEL.novo"
chmod +x "$PASTA/$EXECUTAVEL.novo"
mv "$PASTA/$EXECUTAVEL.novo" "$PASTA/$EXECUTAVEL"

cat > "$HOME/.local/share/applications/$DESKTOP" <<EOF
[Desktop Entry]
Type=Application
Name=$NOME
Comment=Editor e orquestração de agentes de IA
Exec=$PASTA/$EXECUTAVEL
Icon=$HOME/.local/share/icons/codestudio.png
Terminal=false
Categories=Development;
EOF

echo "$NOME instalado em $PASTA/$EXECUTAVEL"
echo "Abre-o pelo menu de aplicações ou corre: $PASTA/$EXECUTAVEL"
if [ "$VARIANTE" = "orquestrador" ]; then
  echo "Nota: o Orquestrador usa os teus agentes (Claude Code/Codex/Gemini/Ollama) instalados e com login na tua conta; gasta a tua cota."
fi
