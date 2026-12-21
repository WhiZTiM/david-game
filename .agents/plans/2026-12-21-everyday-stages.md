# Plan: more stages and cases, from everyday things a toddler names

Status: built, to playtest

**Goal:** no new levels. More stages and cases in each game, built from everyday things a toddler sees at home and names: keys, phone, glasses, socks, shoes, a spoon and fork, milk, cake, the potty, a hammer and a screw, the sun, moon, stars and rain, and a few sea animals. Doing words (walk, run, march) become something the child picks.

## Rules

- Every new case is built around one everyday thing the child can name, and that thing is the star (the one to find, give or name), not a background detail.
- The words come from a private list of words the child knows, kept out of the repo in the git-ignored `.notes/`.
- New stages are picked like Bunny's rooms (`context.choice`, with "in turn" first), and the menu remembers the choice.
- Reuse the art already drawn; new art follows the house style. Dutch for every word.

## Per game

- **Where's Bunny?**
  - New stage **"Where are the keys?"**: the same hide-and-seek, but the lost thing changes: the keys, the phone, the TV remote, the glasses, a shoe, a sock. They hide around the home: under the blanket, behind the TV, on the stairs, in the jacket pocket, under the book, behind the vacuum cleaner.
  - New stage **"The stairs"**: Bunny on the stairs, under the stairs, behind the door at the top.
- **Who's Behind the Door?**
  - New stage **"The sea door"**, a porthole: the starfish, the jellyfish, the octopus and the orca.
  - Each one gets questions the child acts out: the octopus waves its arms, the orca splashes, the jellyfish wobbles, the starfish spins.
  - New visitors at the front door:
    - the phone (ring ring, "hello!");
    - the keys (jingle);
    - the vacuum cleaner (its hum; the press makes it suck up the crumbs, then the bag is full and it puffs);
    - the elephant, already there, gets a "march!" question.
  - New stage **"Night"**: a dark door with the moon and stars; the visitors are sleepy, and one question is "turn on the light".
- **Help Teddy:** new everyday troubles:
  - **cold:** jacket and hat (silly: a sock on his head);
  - **cold feet:** socks, then shoes;
  - **hungry:** an egg with a spoon, meat with a fork (silly: soup with a fork);
  - **thirsty:** milk;
  - **a birthday:** cake;
  - **needs the toilet:** potty, then toilet paper;
  - **dark:** the light, then the moon and stars at the window;
  - **can't see:** glasses (silly: glasses on his feet);
  - **crumbs everywhere after the cookie:** the vacuum cleaner;
  - **rain:** already there, and it keeps the umbrella;
  - **bored:** a book, or crayons;
  - **his toy car lost a wheel:** wheel, then screw, then hammer.
  - Stages: morning, mealtime, evening.
- **Build a Bridge**
  - New stage **"Fix it"**: when the right bridge drops in, the child's press fixes it: bang with the hammer, turn the screw, nut on. Then the crosser goes over.
  - **Walk, run or march:** before a crossing, the adult asks "Should the elephant walk, run or march?". The child's key picks it, and over it goes that way, with matching footsteps. This works for every crosser.
  - New stages: **sunny**, **rainy** (puddles and splashes) and **night** (moon and stars).
  - The elephant already crosses; any new crossers are everyday things too.
- **Take Off!**
  - New stage **"The car's wheel"**: before "ready, steady, go!", the car gets its wheel back: "wheel on!", "screw it!", "bang bang!".
  - New stage **"Night flight"**: the plane takes off past the moon and stars, and lands in the morning sun. **"Rain"**: take off in the rain, then land in the sun.
- **Traffic Lights**
  - New stage **"The crossing"**: people wait on red, and on green they walk, run or march over. The adult asks which; the child's key chooses.
  - Weather stages: **sunny**, **rain** (umbrellas, wipers left out) and **night** (moon, stars, lights on the cars).

## Order: one game at a time, playtested and deployed before the next

- [x] 1. Help Teddy: the new troubles.
- [x] 2. Where's Bunny?: "Where are the keys?" and the stairs.
- [x] 3. Who's Behind the Door?: the sea door, the phone and the keys.
- [x] 4. Build a Bridge: walk, run or march; then "Fix it" with the hammer, screw and nut.
- [x] 5. Traffic Lights: the crossing (walk, run, march), then night and rain.
- [x] 6. Take Off!: the car's wheel, then the night flight.
- [ ] After each: an e2e test of a round, a playtest note in `.agents/notes/`, and a deploy.

## How we know it works

- Unit tests: every stage deals full rounds without repeats.
- The child names things on screen, and goes to find the real keys, spoon or shoe afterwards.
