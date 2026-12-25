#!/usr/bin/env bash
# How long would one choice take on this computer? Run it after setup.sh. It never touches his life.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd); HOME_DIR=${MOSSBELL_HOME:-$HOME/mossbell}; . "$HERE/mind.env"
MODEL=${1:-$HOME_DIR/mind/${MODEL_FILES[0]:?no mind has been chosen yet}}; PORT=8091; NODE=$HOME_DIR/node/bin/node
LD_LIBRARY_PATH=$HOME_DIR/mind/llama "$HOME_DIR/mind/llama/llama-server" -m "$MODEL" --host 127.0.0.1 --port $PORT $MIND_ARGS > "$HOME_DIR/check.log" 2>&1 & P=$!
trap 'kill $P 2> /dev/null || true' EXIT
echo "Waking his mind. This can take a few minutes the first time."
for _ in $(seq 600); do curl -fs http://127.0.0.1:$PORT/health > /dev/null && break; kill -0 $P 2> /dev/null || { echo "It didn’t start:"; tail -5 "$HOME_DIR/check.log"; exit 1; }; sleep 1; done
PORT=$PORT "$NODE" "$HERE/check.mjs"
echo "Memory still free: $(free -m | awk 'NR==2{print $7}') MB"
