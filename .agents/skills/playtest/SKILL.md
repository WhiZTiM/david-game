---

name: playtest
description: Playtest a game in a real browser as a toddler and as the adult. Use after building or changing a game, before calling it done.
---

# Playtest a game

Run `npm run dev` and open `#/play/<id>`. Use browser tools if you have them (for example
Claude in Chrome), otherwise a throwaway Playwright script with screenshots. Screenshot
each state and look at it.

**As the child**

- Play a full round with one key, then with left/right if the game uses choices.
- Mash several keys, hold one down, and tap quickly. Nothing may skip or break.
- Pick every "wrong" option. Is the result kind, and can he try again?

**As the adult**

- Try next, back, harder, easier, repeat and menu at each step.
- Leave it alone for 30 seconds. It should wait quietly.
- Leave mid-animation and mid-sound. Sound must stop, and reopening must start clean.

**Look and listen**

- Is it obvious from two metres away what matters on the screen?
- Check 1280x800 and a large window. Nothing clipped, no scrolling.
- Are words and sounds clear, and does the game still work muted?
- Does the browser console stay free of errors?

Fix what you find, and add a test for any real bug. Automation cannot tell whether the
game is fun or gets them talking, so leave that for the family to judge, and say so.
