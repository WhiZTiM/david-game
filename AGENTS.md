# David's Games

Small 2D browser games for a 2-3 year old, played on a laptop or desktop with an
adult beside him. They build language and problem solving. Games for adults come later.

Keep it simple: plain TypeScript, DOM, CSS and SVG on Vite. No UI framework or game
engine. Ask before adding a runtime dependency.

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

- `npm run dev` starts the app at http://localhost:5180 (fixed, so open tabs reconnect). Routes: `#/`, `#/play/<id>`, `#/gallery`.
- `npm run fix` formats and applies safe lint fixes.
- `npm run check` runs typecheck, lint, unit and e2e. The four parts are independent,
  so they can run in parallel. E2E uses the installed Google Chrome.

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
   `context.menu`. Anything that runs by itself, such as a timer, is an adult option that
   starts off.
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
