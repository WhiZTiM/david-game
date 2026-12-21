# Plan: six games to play together

Status: in progress

**Goal:** six short games that get a child and an adult talking, built one at a time so David can play after step 1.

## Order of work

- [x] **1. Who's Behind the Door?** Now 36 visitors, each with 3-4 follow-up questions whose answer the child's press acts out (a part moves, a sound plays, or food or a toy appears). Hear a sound or see a tail, guess, press any key to open. Starts with 6 things he loves: cow, dog, duck, lion, car, airplane. Harder: smaller clues, then spoken clues ("It's big and says roar").
- [x] **Traffic Lights** (added on request) A light at a one-lane junction. Space changes it: green the cars go, yellow they slow down and stop, red they wait. The adult can let the lights change by themselves from the menu, and ↑ ↓ sets how many cars come. A small simulation in `src/games/traffic/sim/` drives it, so traffic can grow later (more lanes, a crossing road, people walking).
- [ ] **Play it with him** for a few days and write down what happened in `.agents/notes/`. Adjust the rest of this plan first.
- [x] **2. Take Off!** (2D, replaces Ready, Steady, Go!) The adult calls and presses →, he answers and presses any key: "V1" → "Rotate!" and the nose lifts; "Positive rate" → "Gear up!" and the wheels fold. An early press gets a funny wobble and a boing. Three levels (↓ ↑): a car with "ready, steady, go!", take off, and take off then land ("Runway ahead!" → "Gear down!", then "Touchdown!"). Longer waits are the adult's: they wait before each call. A flight model in `src/games/takeoff/flight.ts` moves the plane and the camera.
- [x] **3. Help Teddy.** Left or right key picks one of two things; Space wiggles both. Six troubles: rain, snow, sun, hungry, sleepy, muddy. The right thing goes on Teddy and the trouble plays again without bothering him (rain falls, he stays dry). A silly pick goes on him too (a banana as an umbrella), the trouble plays out, a boing, and it comes back to try again. Three levels: right or silly, right or alike (umbrella or woolly hat), then two things in a row (umbrella, then boots). → gives the right thing, then shows the adult's "why?" question. Bells are made on the spot in `chime.ts`. The `choice` piece stays in the game folder until game 6 needs it.
- [x] **4. Where's Bunny?** Bunny hides in, under or behind something in one of five rooms, picked in the menu or taking turns: the living room, bedroom, bathroom, kitchen or garden. There are 24 places and 35 ways to hide, from "sleeping in the bed" and "splashing in the bath" to "in the washing machine", "under the leaves" and "in the doghouse", each opening its own way. He says or points and the adult clicks; his left or right key (Space for the middle of three) looks there too. A wrong place has a friend in it (a cat, an owl, a duck...) that pops out with its sound and stays, so he can rule it out. Found, Bunny pops up with a "peekaboo" and the adult asks "Where was Bunny?". Three levels: two places with Bunny's ears or feet peeking out, three places with the clue "Bunny is under something" (one of each word), then two alike places in different colours ("in the red box"). The pop and rustle are made in code, and the side keys moved to `sideIndex` in `src/lib/input.ts`.
- [ ] **5. Silly Picture.** Find the odd thing (sock on Teddy's head), press to fix it. Starts with 6 pictures. Harder: two silly things.
- [x] **6. Build a Bridge.** (built before 4 and 5) An animal or vehicle wants to get over the river; coloured bridges wait in the sky, and the left or right key picks one. The one that fits drops in between the stone pillars with a thud, and over it goes: animals walk to a treat on the far bank with footsteps made in code, vehicles drive with their own sound. Too short falls in the river with a splash and floats; too long bonks on the pillars and wobbles; then it comes back to try again. Three levels: two bridges, three bridges (Space or a click picks the middle one), then two gaps with an island between. → puts the right bridge in, then asks "which one was too long?" with the others still there to point at. The ending lines up the round's crossers on one long bridge. Teddy's `choice` was not reused (three choices and sizes did not fit it); the bells moved to `src/lib/chime.ts`.

## Keeping his attention

- Rounds: 10 turns, then a clear "all done" ending. Stopping early is fine.
- One thing to look at, and one thing to do, at a time. Nothing moves or makes noise while he is thinking.
- Start with what he loves, and change one thing at a time when adding something new.
- Grow slowly: the adult adds a turn or a longer wait only when he is enjoying it. Take Off! is the main game for practising waiting and listening.

## Who is playing

- The adult types the child's name on the menu, or picks one used before. Names stay in that browser only.
- Games use the name in greetings, adult prompts and cheers ("Well done, David!"). With no name set, they just leave it out.
- No child's name is written into the game code, and the page title becomes "Let's Play!". Built with game 1.

## Language

- He speaks English in short phrases and sentences, so adult prompts invite more than a name: "What is the cow doing?", "Why does Teddy need boots?"
- English is the default. Dutch is an optional switch on the menu, for spoken words and adult prompts.
- To keep Dutch cheap, each game keeps its words in one small list per language, and Dutch uses the computer's Dutch voice if there is one. A missing Dutch word falls back to English.

## Shared pieces, each built with the first game that uses it

- Game 1: `audio` (plays a clip, falls back to the computer's voice, stops on exit), `rounds` (shuffle, next, back, level), and an adult prompt line in the corner.
- Game 3: `choice` (two big pictures, left/right), reused by game 6. Teddy is reused by game 5.
- Scenery and props go in the shared gallery, so later games need less new art.

## Assets

- Draw all pictures ourselves with the `draw-svg-asset` skill, about 5 to 10 new ones per game.
- Animal sounds: CC0 recordings, with source and licence checked and credited. If no good one exists, the adult makes the sound.
- Words: computer voice first. Your recorded voice and family photos can come later, kept out of git.

## Each game is done when

- A full round works by keyboard, and mashing or holding keys never skips ahead.
- Unit tests cover its rounds and levels, one browser test plays a full round, and `npm run check` passes.
- It passes the `playtest` skill in a real browser, with screenshots checked.

## Not now

- Accounts, saved progress, scores, touch, offline install, and the adult games.
- A simple 3D flight game. It gets its own plan once he enjoys Take Off! in 2D, and reuses its calls and sounds.
