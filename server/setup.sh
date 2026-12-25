#!/usr/bin/env bash
# Sets up a home server for Biscuit on Linux Mint or Ubuntu. Safe to run again. Everything goes in ~/mossbell.
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
HOME_DIR=$HOME/mossbell
. "$HERE/mind.env"
for need in git curl xz; do command -v $need > /dev/null || { echo "Please install $need first."; exit 1; }; done
mkdir -p "$HOME_DIR/mind/llama" "$HOME_DIR/node" ~/.config/mossbell ~/.config/systemd/user
free=$(df -BG --output=avail "$HOME_DIR" | tail -1 | tr -dc 0-9)
[ "$free" -ge 30 ] || { echo "About 30 GB of free disk is needed. There is $free GB."; exit 1; }

cd "$HOME_DIR/mind"
get() { # address, file, sha256
  [ -f "$2" ] && echo "$3  $2" | sha256sum -c --quiet - 2> /dev/null && return
  echo "Downloading $2"; curl -fL --retry 5 -C - -o "$2" "$1" || curl -fL --retry 5 -o "$2" "$1"
  echo "$3  $2" | sha256sum -c --quiet -
}
# His own copy of Node, so nothing on the computer has to change.
get "$NODE_URL" node.tar.xz "$NODE_SHA"
tar xJf node.tar.xz -C "$HOME_DIR/node" --strip-components=1
export PATH=$HOME_DIR/node/bin:$PATH
get "$LLAMA_URL" llama.tar.gz "$LLAMA_SHA"
tar xzf llama.tar.gz -C llama --strip-components=1
for i in "${!MODEL_URLS[@]}"; do get "${MODEL_URLS[$i]}" "${MODEL_FILES[$i]}" "${MODEL_SHAS[$i]}"; done
cp "$HERE/run.sh" "$HOME_DIR/run.sh"; chmod +x "$HOME_DIR/run.sh"

keys=~/.config/mossbell/keys.env
if [ ! -f "$keys" ]; then
  echo "Paste a GitHub token that can only reach this repository (contents and issues, read and write). It won’t show."
  read -rs LETTERS_TOKEN; echo "Paste his Gemini key, or press Enter to leave it out."; read -rs GEMINI
  (umask 077; printf 'LETTERS_TOKEN=%s\nGEMINI_API_KEY=%s\n' "$LETTERS_TOKEN" "$GEMINI" > "$keys")
fi
id=$(curl -fsS https://api.github.com/users/Blanefj | node -p 'JSON.parse(require("fs").readFileSync(0)).id')

cat > ~/.config/systemd/user/biscuit-mind.service <<U
[Unit]
Description=Biscuit's mind
[Service]
Environment=LD_LIBRARY_PATH=%h/mossbell/mind/llama
ExecStart=%h/mossbell/mind/llama/llama-server -m %h/mossbell/mind/${MODEL_FILES[0]} --host 127.0.0.1 --port 8080 $MIND_ARGS
Restart=always
RestartSec=15
Nice=10
[Install]
WantedBy=default.target
U
cat > ~/.config/systemd/user/biscuit.service <<U
[Unit]
Description=Biscuit's keeper
After=biscuit-mind.service
Wants=biscuit-mind.service
[Service]
Environment=PATH=%h/mossbell/node/bin:/usr/local/bin:/usr/bin:/bin
EnvironmentFile=%h/.config/mossbell/keys.env
Environment=GITHUB_REPOSITORY_OWNER_ID=$id
ExecStart=%h/mossbell/run.sh
Restart=always
RestartSec=30
Nice=10
[Install]
WantedBy=default.target
U
systemctl --user daemon-reload
echo
echo "Ready. Nothing has started yet."
echo "To start him:        systemctl --user enable --now biscuit-mind biscuit"
echo "To watch him think:  journalctl --user -fu biscuit"
echo "To stop him:         systemctl --user disable --now biscuit biscuit-mind"
echo "So he carries on when you log out:  sudo loginctl enable-linger $USER"
