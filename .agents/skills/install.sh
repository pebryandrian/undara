#!/usr/bin/env bash
# Pakai: ./install.sh /path/proyek   (skill yang sudah ada tidak ditimpa)
set -euo pipefail
[ $# -eq 1 ] && [ -d "$1" ] || { echo "Pakai: $0 /path/proyek"; exit 1; }
src="$(cd "$(dirname "$0")" && pwd)"
for base in .claude/skills .agents/skills; do
  mkdir -p "$1/$base"
  for s in "$src"/skills/*; do
    d="$1/$base/$(basename "$s")"
    if [ -e "$d" ]; then echo "lewati  $d"; else cp -R "$s" "$d"; echo "pasang  $d"; fi
  done
done
for f in AGENTS.md CLAUDE.md; do
  if [ -e "$1/$f" ]; then echo "$f sudah ada: gabungkan isi AGENTS.md library secara manual"
  else cp "$src/AGENTS.md" "$1/$f"; fi
done
