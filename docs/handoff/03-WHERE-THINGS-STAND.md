# Handoff — where things stand

**Written 2026-08-12, the night the app first went live and got used.** Read
`docs/plan/README.md` for the plan and its correction list; `01` and `02` in this
folder for the two agent handoffs. This one records the live state, because that
is now a thing that can be wrong.

## What is live

| Thing | Where | State |
|---|---|---|
| Frontend | `crokinole.burkert.app` | Cloudflare Workers static, custom domain (was `games.burkert.app` until 2026-11-14) |
| Backend | `wooden-puffin-241` (Convex **dev**) | in sync with the branch |
| Old frontend | `wooden-puffin-241.convex.site` | retired — redirects |

The live frontend is built from **`feat/intake-settings-board-polish`**, which is
**8 commits ahead of `main`**. That is the most important sentence in this file.
Cloudflare serves the bundle that was uploaded, not whatever `main` says, so the
app works — but a deploy from a clean clone of `main` would regress every one of
those eight commits at once. **Merge before deploying from anywhere else.**

Backend sync was verified rather than assumed: `npx convex function-spec` lists
`admin.js:inviteCodes`, the one function the settings rebuild added. The frontend
is not calling anything that isn't deployed.

## The trap that took the site down, and why it couldn't be seen

`VITE_CONVEX_URL` is the one variable a human adds by hand, `.env.local` is
gitignored, and the deploy was run **from a git worktree**, where that file does
not exist. Vite inlined nothing, `main.tsx` fell through to `MissingConfig`, and
the build stayed green the whole way. Nothing failed. Every local check passed,
because building from the repo root works fine — which is exactly what made it
survive several rounds of "I'm looking at it and it's broken".

Fixed durably in `31dcb86`, two changes because either alone still leaves a way
to ship it:

- **Derive it.** The Convex CLI writes `CONVEX_URL` itself on every `convex dev`.
  It describes the same deployment, so a missing `VITE_CONVEX_URL` is a
  transcription step, not a decision.
- **Refuse to build without one.** A bundle with no backend is not worth
  uploading, and the worst failure is a broken deploy that looks like a working
  one. `vite dev` is exempt — `MissingConfig` explains itself there.

> ⚠️ **Verify a deploy against the live bundle, never a local build.** Fetch the
> hashed asset off the live URL and grep it for the deployment host. Checking
> locally is precisely what missed this. A service worker compounds it: every
> client stays a build behind, so "it's still broken" is unreliable evidence
> until you know which build the reporter is on.

## Retiring the old frontend

`wooden-puffin-241.convex.site` now serves a redirect to `games.burkert.app`, and
the upload cleaned out the previous app files, so it cannot hand anyone a stale
build again. Two frontends drifting is not hypothetical — it cost real round
trips when changes appeared on one and were asked for against the other.

**Still to do:** drop the `staticHosting` component from `convex.config.ts` and
redeploy, which is the actual teardown. Deferred deliberately: it touches the
deployment the game was about to run on, and a redirect got the whole user-facing
benefit at none of the risk.

## Moved to crokinole.burkert.app (2026-11-14)

`games.burkert.app` is now a games homepage linking crokinole and sudoku (repo
`mwburkert/games-home`). The `crokinole` Worker keeps serving the same uploaded build at
`crokinole.burkert.app`; only its Custom Domain changed, with no rebuild. The homepage protects
players in three ways:

- It forwards every old link: any path, `?code=`, or `#…` on games.burkert.app goes to the same
  place on crokinole.burkert.app. The `convex.site` redirect still points at games.burkert.app and
  reaches crokinole this way.
- It passes the saved passcode (`localStorage["crokinole:passcode"]`) along as `?code=`.
- Its `/sw.js` retires the old service worker on games.burkert.app.

`apps/web/wrangler.jsonc` now attaches `crokinole.burkert.app`. **Never deploy a build whose
config still says games.burkert.app**: that would take the homepage's address.

## Unmerged work

| Branch | Worktree | What |
|---|---|---|
| `feat/intake-settings-board-polish` | `C:/dev/crokinole` | **live** — intake, settings, board polish, standings |
| `chip-position-source-of-truth` | `C:/dev/crokinole-migration` | disc positions as the source of truth |
| `plan/tables` | `C:/dev/crokinole-plan` | §9 Tables — the host/join model |

## Outstanding, roughly in order

1. **Merge the live branch to `main`.** Everything else is downstream of this.
2. **Eyeball the +20 bounce.** Implemented — three phases, bounce off the edges,
   then settle — but never visually confirmed. The agent doing exactly that died
   mid-verification. Its work was committed, so nothing was lost.
3. **Retire the passcode** when Access lands (`02`). A temporary bypass that
   outlives its reason is how §3.2.5 stops being true.
4. **Wave 3 QA has still never run** (`02`). Agent H — proving every function
   calls `assertAllowlisted` — matters most now that real data is in there.
5. **`main` needs `ci` as a required check**, but only after a run has reported.
6. **meal-planner's three security items** are written up and unactioned.

## What tonight actually established

- Every bug that mattered was found by **using the app**, not by reading it. The
  standings bugs typechecked, passed 141 tests, and were still wrong.
- **Sitting out is not a score.** A player who hasn't played has a zero that ties
  with every real zero; sorting on money alone scatters them mid-table. `played`
  leads the comparison now.
- **Being marked in is not playing.** "Show inactive" unchecked means the people
  actually playing. The box starts checked because marking people in before the
  first game is the default view.
