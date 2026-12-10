#!/bin/sh
# Development helper: serve the shell with the host daemon.
set -eu
ROOT=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
cd "$ROOT"

PORT="${PORT:-8642}"
python3 host/opencelld.py --shell shell --port "$PORT" &
DAEMON=$!
trap 'kill $DAEMON 2>/dev/null || true' EXIT

sleep 1
URL="http://127.0.0.1:$PORT/"
echo "OpenCell-OS shell: $URL"
if command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 || true
fi
wait $DAEMON
