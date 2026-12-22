# Mossbell

A tiny riverside village with one raccoon, Biscuit, living in it. He lives on a server, around the clock, and
everyone who opens the page is watching the same moment. Visitors can look around but can't affect him.

## Running it on your own computer

```bash
npm ci
npm run build
PLAIN_DISK_IS_FINE=yes npm start
```

Then open http://localhost:8787. `npm test` runs the tests. For work on the page, keep the server running and use
`npm run dev` beside it.

## Putting it online

It needs one small server that is always on, with a disk that survives restarts. `Dockerfile` works on any host that
offers that. `render.yaml` sets it up on Render: New → Blueprint, choose this repository and branch.

| Setting | What it does |
| --- | --- |
| `ANTHROPIC_API_KEY` | Lets him use Claude at meaningful moments. Only the server ever sees it. Without it he runs on his own ideas. |
| `DATA_DIR` | Where he is kept. Must be on the lasting disk (`/data` in the Docker image). |
| `DAILY_LIMIT` | Dollars a day for the AI. 1 is both the default and the most it will accept. |
| `MOVE_CODE`, `MOVE_FROM` | For moving a saved life in, once. See below. |
| `SEARCH_DOMAINS` | Optional comma-separated list. If set, his searches only look at these sites. |
| `PLAIN_DISK_IS_FINE` | `yes` allows AI when `DATA_DIR` is an ordinary folder. Don't set it in a container: spending would be forgotten on restart. |

Never run two servers for one Biscuit, and never put the key in this repository.

### GitHub Pages

The page can also stay at its GitHub Pages address and show him from the server. Set the repository variable
`TOWN_SERVER` (Settings → Secrets and variables → Actions → Variables) to the server's https address *before* merging
to `main`. Without it the workflow stops and the site that is already up is left alone.

### Moving a saved life in

A life from the old version is stored in one browser on one device, at the old address. Once the new page is up there:

1. Open it on that device, in the same place he was kept (Safari and the Home Screen app each have their own).
2. About Biscuit → scroll to the end → Move my Biscuit here. It shows which day he is on.
3. Enter the `MOVE_CODE`.

He keeps his age, friends, tastes, habits, memories and diary, and lives through the time since. It works once; the
stand-in who was there before is kept in `life-before-move.json`, and the copy in the browser is not touched. Delete
`MOVE_CODE` afterwards.

## How he works

- `src/sim/` is the simulation: seeded, fixed timestep, no drawing (a test enforces this). The server and every page run the same code
- `activities.ts` lists what he can do, `mind.ts` scores it and explains the choice, `simulation.ts` carries it out
- `growth.ts` is how he changes: practice shifts his odds, experience changes what he likes, friends and events pull him toward interests, and interests and usefulness shape what he builds
- `crafts.ts` is what can be made. A design is a list of simple shapes. Whether it is a seat, a swing, shelter, a light or a place to grow food is worked out from where the shapes are, so nothing about how it gets used is written in advance. Neighbours decide for themselves whether to use it
- `diary.ts` writes a page each night from things that really happened
- `server/life.ts` runs him, saves him every ten seconds and lives through any time the server was off
- `src/live.ts` receives a snapshot every few seconds and runs the same rules in between, so the picture is smooth and matches everyone else's

## What the AI may do

Ordinary code runs him. `server/brain.ts` asks Claude for help at four kinds of moment: taking up an interest, looking
something up, designing something to build, and some diary pages. If there is no answer in time, he uses his own idea.

- **Money.** `server/ledger.ts` sets aside the most a call could cost, on disk, before it is made, and refuses if that would pass the day's limit (days are UTC). A lost answer stays charged in full. There are no automatic retries. A model refusal is not retried on another model, since that would cost more
- **Web.** One separate call can use Anthropic's web search tool and nothing else. It isn't told about the town and can only return up to three short sentences with their sources
- **Text from the web is never an instruction.** It is filtered, passed on only as marked data, and shown only as text
- **No generated code runs, anywhere.** Designs and pages are checked piece by piece against fixed lists and limits. The older search tool is used because the newer ones let the model run code to filter results
- **Visitors.** The server only answers requests to look. The single exception is the one-time move, which needs the code

`server/claude.ts` holds the models and their prices. If prices change, change them there.
