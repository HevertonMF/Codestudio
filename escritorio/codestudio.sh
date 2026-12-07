#!/bin/sh
# Abre una carpeta en Codestudio desde el terminal, como «code .»:  codestudio [carpeta]
# Se instala en ~/.local/bin/codestudio (cp escritorio/codestudio.sh ~/.local/bin/codestudio && chmod +x ~/.local/bin/codestudio)
dir="$(realpath "${1:-.}")" || exit 1
[ -d "$dir" ] || { echo "codestudio: «$1» no es una carpeta" >&2; exit 1; }
nohup "$HOME/.local/share/codestudio-app/codestudio" "$dir" >/dev/null 2>&1 &
