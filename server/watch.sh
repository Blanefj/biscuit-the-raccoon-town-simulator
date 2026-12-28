#!/usr/bin/env bash
# Whether GitHub has to look after him, or a computer at home already is. Writes awake=true if it is, and again=true if somebody should go on watching.
# A computer on battery can go to sleep at any moment, and GitHub's timer is often hours late. So while it is on battery
# this stays and watches, until it is plugged in again or has gone quiet.
set -uo pipefail
EVERY=${WATCH_EVERY:-300}
STAY=${WATCH_FOR:-19800}
# The one at home rests for up to 23 minutes on battery, and a round takes a few more.
QUIET=${WATCH_QUIET:-2700}
out=${GITHUB_OUTPUT:-/dev/stdout}
began=$SECONDS
seen=''
missed=0
while true; do
  last=$(gh api "repos/$GITHUB_REPOSITORY/commits/life" --jq '.commit.author.name + "|" + .commit.committer.name + "|" + .commit.committer.date') || last=''
  if [ -z "$last" ] && [ -n "$seen" ] && [ "$missed" -lt 3 ]; then
    missed=$((missed + 1)); echo "couldn’t look, trying again"; sleep "$EVERY"; continue
  fi
  missed=0; seen=yes
  IFS='|' read -r author committer date <<< "$last"
  echo "last saved by: ${committer:-nobody} at ${date:-no time}"
  if [ "$author" != mossbell-home ] || [ $(( $(date +%s) - $(date -d "$date" +%s) )) -ge "$QUIET" ]; then
    echo 'nobody is home, so GitHub looks after him'; echo 'awake=false' >> "$out"; exit 0
  fi
  if [ "$committer" != 'mossbell-home on battery' ]; then
    echo 'at home and plugged in, so there is nothing to do'; echo 'awake=true' >> "$out"; exit 0
  fi
  if [ $((SECONDS - began)) -ge "$STAY" ]; then
    echo 'still on battery, so the next one goes on watching'; printf 'awake=true\nagain=true\n' >> "$out"; exit 0
  fi
  echo 'at home, but on battery. Watching'
  sleep "$EVERY"
done
