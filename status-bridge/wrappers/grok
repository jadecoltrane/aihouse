#!/bin/bash
# wrappers/agy|codex|grok — 可选的 PATH 透明包装（默认不启用）。
# 启用方法：export PATH="$HOME/workspace/goals/ai/status-bridge/wrappers:$PATH"
# 它们只调 bridge-exec 做事件上报，真实二进制按 PATH（跳过本目录）解析，不会递归。
# 不改 shell profile、不全局启用，避免打断已有的 agy/codex 调用。
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NAME="$(basename "$0")"
REAL=""
OLDIFS="$IFS"; IFS=":"
for d in $PATH; do
  [ "$d" = "$HERE" ] && continue
  if [ -x "$d/$NAME" ]; then REAL="$d/$NAME"; break; fi
done
IFS="$OLDIFS"
if [ -z "$REAL" ]; then
  echo "bridge wrapper: real $NAME not found on PATH (excluding $HERE)" >&2
  exit 127
fi
exec "$HERE/../bin/bridge-exec" -- "$REAL" "$@"
