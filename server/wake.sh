#!/usr/bin/env bash
# Wakes his mind on one of GitHub's machines: the same one as at home, or the small one if that won't fit, start or keep up.
# Prints where to find it. Everything fetched has to be exactly what is written down here or in mind.env.
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
. "$here/mind.env"
SMALL_URL=https://huggingface.co/bartowski/Qwen_Qwen3.5-4B-GGUF/resolve/4168f45a16a1290d65a4ec0fa312ae917a4c15d6/Qwen_Qwen3.5-4B-Q4_K_M.gguf
SMALL_SHA=13c16f426047e2de38cd075bdade4a7bcbc8c774384876f677740cda65f8a983
PORT=${MIND_PORT:-8080}
# Room for the model, and some over. And how long he may take over a question of an ordinary length.
NEEDS_GB=${MIND_NEEDS_GB:-27}
PATIENCE=${MIND_PATIENCE:-75}
mkdir -p "${MIND_DIR:?}" && cd "$MIND_DIR" || exit 1
say() { echo "$*" >&2; }
room() { df --output=avail -BG . | tail -1 | tr -dc 0-9; }
fetch() { curl -fsSL --retry 3 -o "$2" "$1" && echo "$3  $2" | sha256sum -c - >&2; }

# About 1,100 tokens to read and a few to say, which is what one of his choices takes.
question() {
  node -e 'const m = "He walked past the well and the bakery, and then he went home for his tea. ".repeat(60);
    console.log(JSON.stringify({ messages: [{ role: "user", content: process.argv[1] + " " + m + "Where did he go? One short sentence." }], max_tokens: 40, chat_template_kwargs: { enable_thinking: false } }))' "$1"
}
ask() { question "$1" | curl -fs --max-time "$2" -H 'Content-Type: application/json' -d @- "http://127.0.0.1:$PORT/v1/chat/completions" | grep '"content"' > /dev/null; }

pid=''
start() {
  local server; server=$(find "$MIND_DIR/llama" -name llama-server -type f | head -1)
  # shellcheck disable=SC2086
  LD_LIBRARY_PATH=$(dirname "$server") nohup "$server" -m "$1" --host 127.0.0.1 --port "$PORT" $MIND_ARGS > server.log 2>&1 &
  pid=$!
  for _ in $(seq 180); do
    curl -fs "http://127.0.0.1:$PORT/health" > /dev/null && break
    kill -0 "$pid" 2> /dev/null || { tail -5 server.log >&2; return 1; }
    sleep 1
  done
  # The first question reads the model in from the disk, so only the second one counts.
  ask first 300 || { say 'no answer'; return 1; }
  local from=$SECONDS
  ask second "$PATIENCE" || { say "too slow: nothing in $PATIENCE seconds"; return 1; }
  say "ready, and answers in $((SECONDS - from)) seconds"
}
stop() { [ -z "$pid" ] || { kill "$pid" 2> /dev/null; wait "$pid" 2> /dev/null; }; pid=''; }

big() {
  if [ "$(room)" -lt "$NEEDS_GB" ] && [ -n "${GITHUB_ACTIONS:-}" ]; then
    say "$(room) GB free, so out goes what he never uses"
    sudo rm -rf /usr/local/lib/android /usr/share/dotnet /opt/ghc /usr/local/.ghcup /opt/hostedtoolcache/CodeQL
  fi
  say "$(room) GB free"
  [ "$(room)" -ge "$NEEDS_GB" ] || return 1
  local jobs=() i ok=0
  for i in "${!MODEL_URLS[@]}"; do fetch "${MODEL_URLS[$i]}" "${MODEL_FILES[$i]}" "${MODEL_SHAS[$i]}" & jobs+=($!); done
  for i in "${jobs[@]}"; do wait "$i" || ok=1; done
  [ "$ok" = 0 ] && start "${MODEL_FILES[0]}"
}

fetch "$LLAMA_URL" llama.tar.gz "$LLAMA_SHA" && mkdir -p llama && tar xzf llama.tar.gz -C llama --strip-components=1 || exit 1
if big; then say "the bigger mind is awake"
else
  say 'the bigger mind won’t do here, so the small one it is'
  stop; rm -f "${MODEL_FILES[@]}"
  fetch "$SMALL_URL" small.gguf "$SMALL_SHA" && start small.gguf || { stop; exit 1; }
fi
echo "http://127.0.0.1:$PORT"
