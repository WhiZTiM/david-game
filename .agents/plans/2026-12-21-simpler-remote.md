# A simpler phone remote, shaped by each game

Status: done

## Goal

The phone showed every game's 5–7 adult buttons with equal weight, a row of picks that
repeated the child's keys, and Left, Middle and Right even in games with one key. Make
it a few buttons, in the same places in every game, shaped by what the game needs.

## Design

- **The child's row** (bottom): one named key (`menu.childKey`), or the things on the TV
  by name (`context.picks`), or else Left, Middle and Right. Always the same height.
- **The main row** (above it): back, repeat and next, from the game's own labels. Next is
  wide and dark.
- **Level and Round** (top of the middle): steppers with the game's words, from
  `context.status`. A level that starts with the next turn says so.
- **Settings** folded away: the game's options, then the shared settings.
- **Games** asks "Leave?" before leaving.
- The TV's menu groups its buttons the same way (`groupControls` in `src/lib/controls.ts`).

## Steps

- [x] `menu.childKey`, `context.status`, `Rounds.position` and `roundText`; every game reports its level and round.
- [x] The phone's new dock, steppers and settings fold; the menu's buttons grouped to match.
- [x] Tests: control groups, round text, and the e2e check that the bar and dock never move.
- [x] Looked at every game on a 320 px and a 390 px phone.

## How we know it works

- `tests/e2e/remote.spec.ts`: named picks, the level stepper, "Leave?", Take Off's one key
  and missing previous round, and no docked button moving through a round.
