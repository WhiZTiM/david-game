# David's Games

Small 2D browser games for a 2-3 year old, played on a laptop or desktop with an
adult beside him, or on a TV with a phone as the remote. They build language and problem solving. Games for adults come later.

Keep it simple: plain TypeScript, DOM, CSS and SVG on Vite. No UI framework or game
engine. Ask before adding a runtime dependency. The runtime dependencies now are `ws`
(the remote server) and `qrcode-generator` (the TV's QR code).

Two modes from one build: **standalone**, which is static files and the keyboard, and
**TV and phone**, where `server/` serves the games and passes the phone's presses to the
TV. Games do not know which mode they are in. See `docs/remote.md`.

## Design rules for toddler games

1. **The adult is the teacher.** The game sets up something to talk about, then waits.
2. **No losing.** No scores, lives, timers or "wrong" sounds. A wrong choice does
   something gentle or funny, and he tries again.
3. **Nothing advances by itself.** The adult moves on with a key.
4. **Calm screen.** One to three big things, no clutter, no constant motion.
5. **Child input is one key, or left/right.** Never dragging, aiming, hovering or reading.
   The adult has the mouse.
6. **Real words, said clearly.** Short, concrete words used in everyday life.

Keys (defined in `src/lib/input.ts`): letters, numbers and space are the child's.
Adult: Esc menu, → ← step one at a time, Shift → ← skip a whole turn, ↑ harder,
↓ easier, Enter repeat.

## Layout

| Path                         | What                                                    |
| ---------------------------- | ------------------------------------------------------- |
| `src/main.ts`, `src/shell/`  | Routing, menu, asset gallery                            |
| `src/remote/`                | Phone remote page, TV pairing, messages, screen state   |
| `server/`                    | Remote server: static files and WebSocket, Node + `ws`  |
| `docs/remote.md`             | How the TV and phone mode works and runs                |
| `deployment/`                | Debian install scripts, Docker                          |
| `src/games/<id>/`            | One folder per game, exporting a `Game` from `index.ts` |
| `src/games/registry.ts`      | Games in menu order                                     |
| `src/lib/`                   | Code shared by games                                    |
| `src/assets/svg/<category>/` | Vector art, loaded with `svgAsset("animals/cow")`       |
| `src/assets/audio/`          | Sounds and recorded words                               |
| `src/assets/CREDITS.md`      | Source and licence of third-party assets                |
| `tests/unit/`, `tests/e2e/`  | Vitest, Playwright                                      |
| `.agents/plans/`             | Plans, see its README                                   |
| `.agents/notes/`             | Discussions, decisions, playtest observations           |
| `.agents/skills/`            | Skills (`.claude/skills` links here)                    |

## Commands

`make` lists shortcuts for all of these; `make check` runs every check in parallel.

- `npm run dev` starts the app at http://localhost:5180 (fixed, so open tabs reconnect). Routes: `#/`, `#/play/<id>`, `#/gallery`, `#/tv`, `#/remote`.
- `make remote` starts the dev server and the remote server together, to work on the TV and phone mode.
- `make serve` builds and serves the games with the phone remote on port 5190.
- `make release` builds a release for a Debian server; `deployment/debian/deploy.sh user@host` installs it.
- The server runs as TypeScript on Node 22.18+, and as one bundled file (`npm run build:server`) on Node 20+. Keep `server/` and `src/remote/protocol.ts` free of TypeScript that Node cannot strip (no enums or parameter properties), and import with `.ts` extensions there.
- `npm run fix` formats and applies safe lint fixes.
- `npm run check` runs typecheck, lint, unit and e2e. The four parts are independent,
  so they can run in parallel. E2E uses the installed Google Chrome, and starts the
  remote server on port 5198 for `tests/e2e/remote.spec.ts`.

## Adding a game

1. Look in `src/lib/` and the gallery first, and reuse what is there.
2. Keep rules and content (rounds, choices, levels) in pure functions or data with unit
   tests. Keep DOM code thin.
3. Register input through `context.input`. Use `context.audio` for speech and clips.
   Spoken words are off by default, so a game must still work with only its clips.
   Sounds made in code use `audio.context()`, so the menu's mute silences them too.
   `context.player` is live: the ⚙ popup can change language or voice mid-game.
   Animate asset parts with `animate(svg, { part, move })` from `src/lib/motion.ts`. Stop
   timers on `context.signal`. Write words as `{ en, nl }`; Dutch is optional.
   Give the game a `menu` with its buttons and keys; add options of its own with
   `context.toggle` and `context.choice`, which also appear on the phone remote. The menu
   remembers the adult's choices in the browser. Anything that runs by itself, such as a
   timer, is an adult option that starts off, unless the adult asked otherwise (Traffic
   Lights' lights change by themselves at first). If a click
   on the screen picks one of several things, name them with `context.picks(names)` and
   handle `onPick(index)` in `context.input`, so the phone can pick them too. A game where
   the child has one key gives it a name with `menu.childKey`. Report the level and round
   with `context.status`, for the phone's steppers.
4. Add the game to the registry, and an e2e test that plays one full round by keyboard.
5. Playtest it in a real browser with the `playtest` skill.

Move code into `src/lib/` when a second game needs it, not before.

## Assets

Draw simple things with the `draw-svg-asset` skill. For third-party assets prefer CC0
(for example Kenney). Check the licence at the source, and record the file in
`CREDITS.md`. Avoid non-commercial licences and branded characters.

## Privacy

This repo has a GitHub remote. Do not commit family photos, voice recordings or
personal details. Such files belong in `src/assets/private/`, which is git-ignored.

## Commits

Commit only when asked. Short imperative subject. No AI co-author trailer.
