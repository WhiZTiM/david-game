import { svgAsset } from "../../lib/assets";
import type { Step } from "../../lib/audio";
import { animate, resetMotion } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Deck, Rounds, roundText, shuffle } from "../../lib/rounds";
import { withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  answerClip,
  changeLevel,
  clueFor,
  type Effect,
  type Level,
  peeks,
  pickClip,
  type Question,
  TURNS,
  type Visitor,
} from "./content";
import { createNoises } from "./sounds";
import { dealRound, type StageChoice, type StageId, stages, type Turn } from "./stages";
import "./door.css";

export const door: Game = {
  id: "door",
  title: "Who's Behind the Door?",
  icon: "scenery/door",
  audience: "toddler",
  menu: {
    childKey: "Open · Answer",
    controls: [
      ["← Back", "back"],
      ["Next →", "next"],
      ["⇤ Previous door", "skip-back"],
      ["Next door ⇥", "skip"],
      ["Easier", "easier"],
      ["Harder", "harder"],
      ["Hear again", "repeat"],
    ],
    keys: [
      ["Space or a letter", "The child's key: open, answer"],
      ["→  ←", "One step forward or back"],
      ["Shift + →  ←", "Next or previous door"],
      ["↑  ↓", "Harder or easier"],
      ["Enter", "Hear it again"],
    ],
  },
  start,
};

function start({ stage, player, audio, input, signal, status, choice }: GameContext): void {
  const report = () =>
    status({ level: { en: `Level ${level}`, nl: `Niveau ${level}` }, round: roundText(rounds) });
  const scene = document.createElement("div");
  scene.className = "door-scene";
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  const noises = createNoises(audio.context, signal);
  let level: Level = 1;
  let stageChoice: StageChoice = "all";
  const decks = Object.fromEntries(
    stages.map((each) => [each.id, new Deck(each.visitors)]),
  ) as Record<StageId, Deck<Visitor>>;
  const deal = () =>
    new Rounds(
      dealRound(stageChoice, (id) => decks[id].upcoming()),
      TURNS,
    );
  let rounds: Rounds<Turn> = deal();
  let started = false;
  let open = false;
  let questions: Question[] = [];
  /** Each visitor's question order, kept so going back shows the same order. */
  const orders = new Map<Visitor, Question[]>();
  let asking = 0;
  let creature: SVGSVGElement | undefined;
  let gift: HTMLElement | undefined;
  /** Bubbles, splashes and crumbs, drawn in code above the scene. */
  let effects: HTMLElement | undefined;
  /** The visitor's sound for this visit, picked when its turn is drawn. */
  let clip: string | undefined;

  const greeting: Step = {
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  };

  /** Draws the current turn with the door closed, or the ending. */
  function showTurn(...before: Step[]): void {
    started = true;
    open = false;
    report();
    const turn = rounds.current;
    if (!turn) {
      showEnding();
      return;
    }
    const { visitor } = turn;
    clip = pickClip(visitor);
    creature = svgAsset(visitor.icon);
    const holder = document.createElement("div");
    holder.className = "door-visitor";
    holder.append(creature);
    const panel = document.createElement("div");
    panel.className = "door-panel";
    if (turn.stage === "sea") {
      // Dark water behind the porthole's glass, so the visitor stays hidden.
      const deep = document.createElement("div");
      deep.className = "door-deep";
      panel.append(deep, svgAsset("scenery/porthole"));
    } else panel.append(svgAsset("scenery/door"));
    gift = document.createElement("div");
    gift.className = "door-gift";
    effects = document.createElement("div");
    effects.className = "door-effects";
    scene.replaceChildren(...backdrop(turn.stage), holder, gift, panel, effects);
    scene.dataset.stage = turn.stage;
    scene.dataset.visitor = visitor.id;
    scene.dataset.state = "closed";
    scene.dataset.level = String(level);
    scene.dataset.peek = String(peeks(visitor, level));
    delete scene.dataset.question;
    delete scene.dataset.light;
    prompt(
      // On the riddle level, the adult can read the clue aloud when the voice is off.
      level === 3 ? visitor.clue : { en: "Who could it be?", nl: "Wie zou het zijn?" },
      [
        { en: `Level ${level}`, nl: `Niveau ${level}` },
        turn.stage === "sea"
          ? { en: "Space: open the porthole", nl: "Spatie: patrijspoort open" }
          : { en: "Space: open the door", nl: "Spatie: deur open" },
      ],
    );
    audio.play(...before, ...clueFor(visitor, level, clip));
    if (level < 3 && visitor.noise) noises(visitor.noise);
  }

  /** The night sky behind the door: the moon and a few stars. Other stages have none. */
  function backdrop(where: StageId): HTMLElement[] {
    if (where !== "night") return [];
    const sky = document.createElement("div");
    sky.className = "door-sky";
    const moon = document.createElement("div");
    moon.className = "door-moon";
    moon.append(svgAsset("scenery/moon"));
    sky.append(moon);
    for (let i = 0; i < 4; i++) {
      const star = document.createElement("div");
      star.className = "door-star";
      star.append(svgAsset("props/star"));
      sky.append(star);
    }
    return [sky];
  }

  /** Opens the door at a question. Going back opens quietly, without the reveal. */
  function openDoor(visitor: Visitor, at: "first" | "last" = "first"): void {
    open = true;
    scene.dataset.state = "open";
    questions =
      orders.get(visitor) ?? (visitor.inOrder ? visitor.questions : shuffle(visitor.questions));
    orders.set(visitor, questions);
    asking = at === "first" ? 0 : questions.length - 1;
    showQuestion();
    if (at === "first") reveal(visitor);
  }

  function reveal(visitor: Visitor): void {
    audio.play(
      { say: visitor.reveal },
      ...(clip ? [{ clip }] : []),
      ...(visitor.yawns ? [{ clip: "yawn" }] : []),
    );
    if (visitor.noise) noises(visitor.noise);
  }

  function showQuestion(): void {
    const question = questions[asking];
    if (!question) return;
    // A plane that flew away comes back, unless this question follows on from the last.
    if (!question.keep) {
      gift?.replaceChildren();
      effects?.replaceChildren();
      delete scene.dataset.light;
      if (creature) resetMotion(creature);
    }
    if (question.crumbs) scatterCrumbs();
    scene.dataset.question = String(asking);
    prompt(question.ask, [
      {
        en: `Question ${asking + 1} of ${questions.length}`,
        nl: `Vraag ${asking + 1} van ${questions.length}`,
      },
      { en: "Space: answer", nl: "Spatie: antwoord" },
    ]);
  }

  /** The child's press: act out the answer to the current question. */
  function answer(): void {
    const question = questions[asking];
    if (!question || !creature) return;
    for (const motion of question.moves) animate(creature, motion);
    if (question.gift && gift && !gift.firstChild) {
      gift.dataset.name = question.gift;
      gift.append(svgAsset(question.gift));
      gift.animate(
        [{ transform: "scale(0)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }],
        {
          duration: 500,
          easing: "ease-out",
        },
      );
    }
    const giftArt = gift?.querySelector("svg");
    if (giftArt) for (const motion of question.giftMoves ?? []) animate(giftArt, motion);
    if (question.effect) play(question.effect);
    if (question.noise) noises(question.noise);
    const steps: Step[] = [];
    const sound = answerClip(question, clip);
    if (sound) steps.push({ clip: sound });
    if (question.say) steps.push({ say: question.say });
    if (steps.length && !audio.playing) audio.play(...steps);
  }

  /** Draws an effect in code, beside or around the visitor. */
  function play(effect: Effect): void {
    if (effect === "light-on") scene.dataset.light = "on";
    else if (effect === "light-off") delete scene.dataset.light;
    else if (effect === "glow") {
      creature?.parentElement?.animate(
        [
          { filter: "drop-shadow(0 0 0 #fff3a6)" },
          { filter: "drop-shadow(0 0 3vmin #fff3a6) brightness(1.2)", offset: 0.3 },
          { filter: "drop-shadow(0 0 3vmin #fff3a6) brightness(1.2)", offset: 0.7 },
          { filter: "drop-shadow(0 0 0 #fff3a6)" },
        ],
        { duration: 1800, easing: "ease-in-out" },
      );
    } else if (effect === "twinkle") {
      scene.querySelectorAll(".door-star").forEach((star, i) => {
        star.animate(
          [
            { transform: "scale(1) rotate(0)" },
            { transform: "scale(1.5) rotate(20deg)" },
            { transform: "scale(1) rotate(0)" },
          ],
          { duration: 700, delay: i * 180, easing: "ease-in-out" },
        );
      });
    } else if (effect === "bubbles") {
      // From the visitor's face, up towards the surface.
      const from = spot(0.5, 0.45);
      for (let i = 0; i < 8; i++) {
        const dx = ((i * 37) % 21) - 10; // spread across the visitor, in vmin
        drop(
          "door-bubble",
          { left: `calc(${from.left}px + ${dx}vmin)`, bottom: `${from.bottom}px` },
          [
            { transform: "translate(0, 0) scale(0.5)", opacity: 0 },
            { transform: "translate(0, -6vmin) scale(1)", opacity: 1, offset: 0.12 },
            {
              transform: `translate(${i % 2 ? 3 : -3}vmin, -24vmin) scale(1.1)`,
              opacity: 1,
              offset: 0.6,
            },
            { transform: `translate(${i % 2 ? -2 : 2}vmin, -42vmin) scale(1.3)`, opacity: 0 },
          ],
          { duration: 2400 + i * 120, delay: i * 160, easing: "ease-out" },
        );
      }
    } else if (effect === "splash") {
      // Drops fly up and out from under the visitor, and fall back.
      const from = spot(0.5, 0.85);
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (6 + ((i * 7) % 24));
        const y = 16 + ((i * 11) % 20);
        const frames: Keyframe[] = Array.from({ length: 7 }, (_, k) => {
          const t = k / 6;
          return {
            transform: `translate(${x * t}vmin, ${-4 * y * t * (1 - t) + 6 * t}vmin) scale(${0.6 + 0.4 * Math.sin(Math.PI * t)})`,
            opacity: k === 6 ? 0 : 1,
          };
        });
        drop("door-splash", { left: `${from.left}px`, bottom: `${from.bottom}px` }, frames, {
          duration: 1000 + (i % 3) * 150,
          delay: (i % 4) * 50,
          easing: "linear",
        });
      }
    } else if (effect === "suck") {
      effects?.querySelectorAll<HTMLElement>(".door-crumb").forEach((crumb, i) => {
        crumb.animate(
          [
            { transform: "translate(0, 0) scale(1)", opacity: 1 },
            { transform: "translate(-22vmin, -2vmin) scale(0.2)", opacity: 0 },
          ],
          { duration: 500, delay: 200 + i * 150, easing: "ease-in", fill: "forwards" },
        );
      });
    }
  }

  /**
   * A point on the visitor, as fractions of its width and height from its top left, in
   * pixels from the scene's left and bottom.
   */
  function spot(x: number, y: number): { left: number; bottom: number } {
    const room = scene.getBoundingClientRect();
    const box = creature?.getBoundingClientRect() ?? room;
    return {
      left: box.left - room.left + box.width * x,
      bottom: room.bottom - (box.top + box.height * y),
    };
  }

  /** A short-lived drop, bubble or splash, gone when its animation ends. */
  function drop(
    className: string,
    at: { left: string; bottom: string },
    frames: Keyframe[],
    timing: KeyframeAnimationOptions,
  ): void {
    if (!effects) return;
    const dot = document.createElement("div");
    dot.className = className;
    dot.style.left = at.left;
    dot.style.bottom = at.bottom;
    effects.append(dot);
    dot.animate(frames, { fill: "both", ...timing }).finished.then(
      () => dot.remove(),
      () => dot.remove(),
    );
  }

  /** Crumbs on the floor in front of the vacuum cleaner. */
  function scatterCrumbs(): void {
    if (!effects || effects.querySelector(".door-crumb")) return;
    for (let i = 0; i < 6; i++) {
      const crumb = document.createElement("div");
      crumb.className = "door-crumb";
      crumb.style.left = `calc(50% + ${31 + i * 3.5}vmin)`;
      crumb.style.bottom = `calc(17% + ${(i * 5) % 3}vmin)`;
      effects.append(crumb);
    }
  }

  function showEnding(): void {
    report();
    const star = document.createElement("div");
    star.className = "door-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    star.append(svgAsset("props/star"), words);
    scene.replaceChildren(star);
    scene.dataset.state = "done";
    delete scene.dataset.stage;
    delete scene.dataset.light;
    delete scene.dataset.question;
    prompt({ en: "Who did we see today?", nl: "Wie hebben we gezien?" }, [
      ...(rounds.canAddTurn ? [{ en: "→ one more", nl: "→ nog eentje" }] : []),
      { en: "Enter: play again", nl: "Enter: opnieuw" },
    ]);
    audio.play({
      say: {
        en: `All done! ${withName("Well done", player.name)}`,
        nl: `Klaar! ${withName("Goed gedaan", player.name)}`,
      },
    });
  }

  /** A new round: what this one showed goes to the back of each stage's deck. */
  function freshRound(): void {
    const dealt = rounds.dealt;
    for (const each of stages) {
      decks[each.id].deal(
        dealt.filter((turn) => turn.stage === each.id).map((turn) => turn.visitor),
      );
    }
    rounds = deal();
  }

  function setLevel(step: 1 | -1): void {
    const changed = changeLevel(level, step);
    if (changed === level) return;
    level = changed;
    if (rounds.current && !open) showTurn();
  }

  /** One step: open the door, each question in turn, then the next door. */
  function next(): void {
    const visitor = rounds.current?.visitor;
    if (visitor && !open) openDoor(visitor);
    else if (open && asking < questions.length - 1) {
      asking += 1;
      showQuestion();
    } else if (rounds.next()) showTurn();
  }

  /** The exact reverse of `next`, one step at a time. */
  function back(): void {
    if (open && asking > 0) {
      asking -= 1;
      showQuestion();
    } else if (open) {
      showTurn();
    } else if (rounds.back()) {
      showTurn();
      const visitor = rounds.current?.visitor;
      if (visitor) openDoor(visitor, "last");
    }
  }

  /** Straight to the next door, closed. */
  function skip(): void {
    if (rounds.next()) showTurn();
  }

  /** Restart an open door; from a closed one, go to the previous door, closed. */
  function skipBack(): void {
    if (open) showTurn();
    else if (rounds.back()) showTurn();
  }

  /** The child's key, or the adult's click on the scene. */
  function press(): void {
    const visitor = rounds.current?.visitor;
    if (!visitor) return;
    if (!open) openDoor(visitor);
    else answer();
  }

  scene.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target.closest(".door-panel, .door-visitor")) press();
  });

  input({
    onChild: press,
    onAdult: (action) => {
      const visitor = rounds.current?.visitor;
      if (action === "next") next();
      if (action === "back") back();
      if (action === "skip") skip();
      if (action === "skip-back") skipBack();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") {
        if (!visitor) {
          freshRound();
          showTurn();
        } else if (open) reveal(visitor);
        else audio.play(...clueFor(visitor, level, clip));
      }
    },
  });

  // The adult's choice of door. A remembered choice arrives here before the first door.
  choice({
    id: "stage",
    section: "Door",
    label: "Which door",
    value: "all",
    choices: [
      ["all", "Every door, in turn"],
      ...stages.map((each): [string, string] => [each.id, each.name.en]),
    ],
    onChange: (value) => {
      stageChoice = value as StageChoice;
      if (!started) {
        rounds = deal();
        return;
      }
      freshRound();
      showTurn();
    },
  });

  showTurn(greeting);
}
