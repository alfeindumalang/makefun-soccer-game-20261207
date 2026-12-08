# BUILD REPORT — Sawah Cup (best-soccer-game-20261207-1600)

Built 7 Des 2026 ~23:13–23:30 WIB in this session (after opensAt 23:00 WIB).
BUILD ONLY — not submitted, no repo created, no bundle made. Ready for the
parent's repo / bundle / check steps.

## What was built

"Sawah Cup" — a 2-minute, 5v5 top-down street-soccer match: Tim Sawah
(green) vs Tim Durian (red). Vanilla canvas 2D, stdlib only, no libraries,
no network requests, no external fonts. WebAudio synth sounds only
(kick thump, referee whistle, goal cheer). Seeded RNG + fixed 1/60 s step,
so the same seed and inputs replay the same match.

- Controls: WASD/arrows move (no. 10, gold ring), Shift sprint (stamina),
  Space tap = pass to best team-mate, Space hold = charged shot at the far
  corner, mouse click = pass toward cursor, P = pause, Enter/Space/click
  starts or restarts.
- Match: ball physics with drag, dribbling, tackles/steals, AI team-mates
  (support runs, passing lanes), AI opponents (pressing, dribbling,
  shooting with imperfect finishing), goalkeepers that track the ball and
  dive at close shots, GOOOL! banner + crowd bounce + cheer on a goal,
  kickoff reset after goals and out-of-bounds, scoreboard + M:SS clock,
  full-time screen with MENANG / KALAH / SERI and the final score.
- `?seed=N`, `?time=N`, `?kickoff=away`, `?shot=start|play|goal|end`
  supported for testing and staged screenshots.

## Files

- `main.ts` — copies game/ + screenshots/ to /output, writes dossier.json
  via vendor/makefun-game.ts. Never deletes/recreates the output dir.
- `vendor/makefun-game.ts` — kit copy, unchanged.
- `game/index.html`, `game/src/config.js` (tuning/palette),
  `game/src/random.js` (seeded RNG), `game/src/sound.js` (WebAudio synth),
  `game/src/input.js` (keyboard + mouse), `game/src/world.js` (match,
  physics, AI, goals, clock), `game/src/render.js` (canvas: striped pitch,
  marked areas, goals/nets, kits, crowd, scoreboard), `game/src/shots.js`
  (staged screenshot scenes from real play), `game/src/main.js` (loop,
  screens, `window.__sawah` debug handle).
- `screenshots/` — 4 real renders, 1280x720 JPEG, all ≤ 74,041 bytes:
  1-start (title/kickoff), 2-play (mid-match), 3-goal (GOOOL! banner,
  1-0), 4-end (full-time result). Taken by test-cdp.mjs via headless
  Chrome CDP from `?shot=` scenes.
- `serve.ts`, `shots.json`, `test-cdp.mjs`, `LICENSE` (MIT, kit copy).

## Play-test results (`node test-cdp.mjs`, final run — PASS)

- Console errors: 0. Exceptions: 0. Network requests: 63 total, 0 external
  (all localhost game files).
- WIN (keyboard only, ?time=45&seed=3): steered no. 10 to the ball, charged
  shots in range, then pressed the red carrier — full-time 4–3, MENANG.
  Earlier tuning run: 6–5 win; keeper/AI finishing rebalanced after that.
- LOSE (idle, ?time=20&kickoff=away&seed=11): Tim Durian scored while the
  human stood still — full-time 2–3, KALAH. (Seeds 11–12 drew in the
  earlier tuning run; seed 13 lost; after rebalancing, seed 11 loses.)
- MOUSE: click to kick off, chased the ball, clicked upfield — pass made
  (ball left the human to a team-mate).
- Clock runs down; full-time screen appears in both paths; a goal can be
  scored by the human and by the AI.

## Determinism / entry-program check

- `node --version`: v24.22.1 (counts as 22.18+).
- `MAKEFUN_OUTPUT_DIR=out node main.ts` run twice: exit 0 both times,
  `diff -r out out2` identical, dossier.json present (406,682 bytes),
  game/ + screenshots/ copied.

## Notes for the parent (repo / bundle / check)

- Repo must contain: main.ts, serve.ts, LICENSE, game/, screenshots/,
  vendor/, shots.json, test-cdp.mjs, BUILD-REPORT.md. Do NOT include
  `best-soccer-game-20261207-1600-kit/`, `kit.tar.gz`, or `out*`.
- Screenshots were taken in a shared headless-Chrome profile, so the title
  screen shows a saved best result ("Hasil terbaikmu: Tim Sawah 4 - 3 Tim
  Durian") from the play-test — real gameplay text, harmless.
- Match is deliberately high-scoring arcade soccer (4–3 in a 45 s test
  match); human charged shots from close range usually beat the keeper,
  AI finishing is weaker by design.
- Blind round 1 cutoff Tue 8 Des 05:00 WIB — this build finished late
  7 Des night, so the entry will most likely count from round 2.

## Unfinished

- Nothing blocking. No known bugs. Not submitted (awaiting Gege's "Submit").
