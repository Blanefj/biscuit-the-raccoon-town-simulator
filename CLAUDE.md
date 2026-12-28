# Mossbell

Biscuit is a simulated raccoon in a small town, and he is alive right now. `README.md` explains how it all works. This file is the rules for changing it.

## What a push does

- **Anything on `main` goes live within minutes.** The laptop at home (`~/mossbell/run.sh`) and the backup on GitHub both build the newest `main` before their next round. There is no staging copy.
- **Commit and push only when Blane says so, one push at a time.** A yes to one push is not a yes to the next.
- **Other Claude sessions push to `main` too.** Before starting and again before pushing: `git fetch`, read what is new, and build on it. Never force a push.
- **Changes to `src/config.ts`, `src/timeline.ts` or `src/sim/` change the town's rules** (`__RULES__` in `vite.config.ts`). Choices he has already planned can be dropped, and his mind has to make them again. Put such changes in one push, not several.
- **`~/mossbell/run.sh` does not update itself.** If `server/run.sh` changes, somebody has to copy it across and restart `biscuit.service`. Ask first.
- **Never edit, reset or delete the `life` branch.** It is his whole life, and there is no other copy of today.

## Keys

- Never open, print or copy `~/.config/mossbell/keys.env`, and never ask for a key or token in chat. `server/setup.sh` asks for them in Blane's own terminal.
- Never show a token in output, a web address, a commit or a log.
- Run only one copy of `setup.sh`, and don't stop one that is running.

## How the town works

- The same life file has to replay to exactly the same life everywhere. In `src/sim/`, use only the simulation's own random numbers and `exact.ts` for awkward maths. No `Date`, no `Math.random`, nothing from the network.
- A tick is 50 ms. 1,200 ticks are one town hour, which is one real minute. A town day is 24 real minutes.
- New fields need a default for lives saved before they existed.
- His mind picks from what the code says he could do, and finds the words. It never invents what happened.
- His diary is written only by the local models: the laptop's first, then GitHub's. Not Gemini or Groq.
- Only Biscuit has a mind. The neighbours run on ordinary code, and that is how Blane wants it. The one exception is a proper talk with Biscuit, once or twice a day: his mind finds the words for both of them (`talks.ts`).

## How it is told

- Plain words, short sentences, British spelling. That goes for the comments and commit messages too.
- Biscuit is “he”. A neighbour is always a name or “they”, never he or she.
- He is never told that a wish was built for him. He finds it in the town.
- Nobody tells him what is down the well.
- He only knows what he has noticed, been told or worked out.

## Checking a change

Node is only here: `export PATH=$HOME/mossbell/node/bin:$PATH`

- `npx tsc --noEmit` takes about 10 seconds.
- `npx vitest run tests/<name>.test.ts` for the part you changed.
- Everything, about 3 minutes on this laptop: `npx vitest run --testTimeout=120000 --exclude tests/away.test.ts --exclude tests/pastimes.test.ts`, then those two by themselves. The laptop is also running his mind, so `away`, `pastimes`, `heard` and `pages` can run out of time without anything being wrong. Run them again alone before believing it, and say so if they still fail.
- If the page changed, look at it: build it, open it in headless Chrome, and take a screenshot at phone width. New lists on his card need adding to the list rules in `src/style.css`.
- Add a test for anything new he can do.
- `check.yml` runs all of this on GitHub for any branch but `main`, on both versions of Node in use. Look at it before asking to go live.
- Actions in the workflows are pinned to an exact commit, and packages can't run scripts while they install (`.npmrc`). Keep it that way.
- The page may only talk to the places listed in the security line at the top of `index.html`. Anything new it has to reach needs adding there.

## The laptop

- `biscuit.service` runs his rounds and `biscuit-mind.service` runs his mind. Both are user services. Don't stop, restart or change them without asking.
- No sudo, and leave everything outside `~/mossbell` and this folder alone unless asked.
- Stop anything you start, such as a preview server.
- `/mossbell-status` says how everything is doing, and changes nothing.
