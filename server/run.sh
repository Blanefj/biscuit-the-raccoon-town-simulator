#!/usr/bin/env bash
# Keeps Biscuit going from a computer at home, all day. It does what .github/workflows/life.yml does, without the waiting.
# Every push is an ordinary one, so if GitHub got there first this one simply starts its round again.
set -u
HOME_DIR=${MOSSBELL_HOME:-$HOME/mossbell}
REPO=${MOSSBELL_REPO:-Blanefj/biscuit-the-raccoon-town-simulator}
CODE=$HOME_DIR/code
LIFE=$HOME_DIR/life
MIND=http://127.0.0.1:8080
say() { echo "$(date '+%H:%M:%S') $*"; }

# The token goes to git through its environment, so it is never in a web address, a file in the checkout or a list of programs.
export GIT_TERMINAL_PROMPT=0 GIT_CONFIG_COUNT=1
export GIT_CONFIG_KEY_0=credential.https://github.com.helper
# The keeper drops LETTERS_TOKEN before it calls git, so git has a copy under another name.
export MOSSBELL_GIT_TOKEN=${LETTERS_TOKEN:-}
export GIT_CONFIG_VALUE_0='!f() { echo username=x-access-token; echo "password=$MOSSBELL_GIT_TOKEN"; }; f'
export GIT_AUTHOR_NAME=mossbell-home GIT_AUTHOR_EMAIL=mossbell-home@users.noreply.github.com
export GIT_COMMITTER_NAME=$GIT_AUTHOR_NAME GIT_COMMITTER_EMAIL=$GIT_AUTHOR_EMAIL

refresh() {
  [ -d "$CODE/.git" ] || git clone --quiet --branch main "https://github.com/$REPO.git" "$CODE" || return 1
  git -C "$CODE" fetch --quiet origin main && git -C "$CODE" checkout --quiet --detach FETCH_HEAD || return 1
  local sha; sha=$(git -C "$CODE" rev-parse HEAD)
  if [ "$(cat "$HOME_DIR/built" 2>/dev/null)" != "$sha" ]; then
    say "building ${sha:0:7}"
    (cd "$CODE" && npm ci --silent --no-audit --no-fund && npx vite build --mode keeper --logLevel error) || return 1
    echo "$sha" > "$HOME_DIR/built"
  fi
  # His life lives in one place only, on GitHub. This is a fresh copy of it, every time.
  [ -d "$LIFE/.git" ] || git clone --quiet --depth 1 --branch life "https://github.com/$REPO.git" "$LIFE" || return 1
  git -C "$LIFE" fetch --quiet --depth 1 origin life && git -C "$LIFE" reset --quiet --hard FETCH_HEAD
}

mkdir -p "$HOME_DIR"
while true; do
  if ! refresh; then say "couldn’t reach GitHub, trying again in a minute"; sleep 60; continue; fi
  up=''; curl -fs --max-time 5 "$MIND/health" > /dev/null && up=$MIND
  [ -n "$up" ] || say "his mind isn’t up yet"
  # Without a mind, GitHub does it better.
  if [ -z "$up" ]; then sleep 20; continue; fi
  (cd "$CODE" && LIFE_DIR=$LIFE LIFE_BRANCH=life LOCAL_MIND=$up GITHUB_REPOSITORY=$REPO GITHUB_REF_NAME=main \
    GITHUB_SHA=$(git rev-parse HEAD) node dist-keeper/main.js) || say "that round stopped early"
  # Caught up with himself. A word from his owner is still heard within a couple of minutes.
  sleep "${MOSSBELL_REST:-90}"
done
