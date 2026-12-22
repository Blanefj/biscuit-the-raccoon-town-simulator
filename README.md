# Mossbell

A tiny riverside village with one raccoon, Biscuit, living in it.

- `npm run dev` runs it locally, `npm test` runs the tests, `npm run build` makes a static site in `dist/`
- `src/config.ts` holds every setting
- `src/sim/` is the headless simulation: seeded, fixed timestep, no rendering imports (a test enforces this)
- `src/render/` draws the town and Biscuit entirely in code
- `src/ui/sheet.ts` is the character sheet used to review his poses and moods

How he decides: `src/sim/activities.ts` lists everything he can do, `src/sim/mind.ts` scores it and explains
the choice, and `src/sim/simulation.ts` carries it out in stages and remembers what happened.

Life while you're away: saves carry the wall-clock time they are true for. On return, `src/sim/away.ts` lives through
the gap (up to seven real days) in slices, fusing ten ticks into one, and builds the recap from the events that came out.
A test checks that this faster life matches the one you watch.

His diary: `src/sim/diary.ts` holds his phrasings, keyed by activity and outcome, so a line can only appear when that
exact thing happened. It has its own random numbers, so writing never changes what he does.

On a phone: `npm run build` makes an installable app in `dist/` with an icon and offline support. Put it on any static
host with https, open it in Safari, then Share → Add to Home Screen. `src/sw.js` keeps the files on the device, and
`public/` holds the icons and manifest. Each browser, and the Home Screen app, keeps its own Biscuit.

Every push to `main` is tested, built and published to GitHub Pages by `.github/workflows/pages.yml`
(Settings → Pages → Source must be "GitHub Actions").
