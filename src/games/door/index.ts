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
  type Level,
  peeks,
  pickClip,
  type Question,
  TURNS,
  type Visitor,
  visitors,
} from "./content";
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

function start({ stage, player, audio, input, signal, status }: GameContext): void {
  const report = () =>
    status({ level: { en: `Level ${level}`, nl: `Niveau ${level}` }, round: roundText(rounds) });
  const scene = document.createElement("div");
  scene.className = "door-scene";
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  let level: Level = 1;
  const deck = new Deck(visitors);
  let rounds = new Rounds(deck.upcoming(), TURNS);
  let open = false;
  let questions: Question[] = [];
  /** Each visitor's question order, kept so going back shows the same order. */
  const orders = new Map<Visitor, Question[]>();
  let asking = 0;
  let creature: SVGSVGElement | undefined;
  let gift: HTMLElement | undefined;
  /** The visitor's sound for this visit, picked when its turn is drawn. */
  let clip: string | undefined;

  const greeting: Step = {
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  };

  /** Draws the current turn with the door closed, or the ending. */
  function showTurn(...before: Step[]): void {
    open = false;
    report();
    const visitor = rounds.current;
    if (!visitor) {
      showEnding();
      return;
    }
    clip = pickClip(visitor);
    creature = svgAsset(visitor.icon);
    const holder = document.createElement("div");
    holder.className = "door-visitor";
    holder.append(creature);
    const panel = document.createElement("div");
    panel.className = "door-panel";
    panel.append(svgAsset("scenery/door"));
    gift = document.createElement("div");
    gift.className = "door-gift";
    scene.replaceChildren(holder, gift, panel);
    scene.dataset.state = "closed";
    scene.dataset.level = String(level);
    scene.dataset.peek = String(peeks(visitor, level));
    delete scene.dataset.question;
    prompt(
      // On the riddle level, the adult can read the clue aloud when the voice is off.
      level === 3 ? visitor.clue : { en: "Who could it be?", nl: "Wie zou het zijn?" },
      [
        { en: `Level ${level}`, nl: `Niveau ${level}` },
        { en: "Space: open the door", nl: "Spatie: deur open" },
      ],
    );
    audio.play(...before, ...clueFor(visitor, level, clip));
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
    audio.play({ say: visitor.reveal }, ...(clip ? [{ clip }] : []));
  }

  function showQuestion(): void {
    const question = questions[asking];
    if (!question) return;
    gift?.replaceChildren();
    // A plane that flew away comes back, unless this question follows on from the last.
    if (creature && !question.keep) resetMotion(creature);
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
      gift.append(svgAsset(question.gift));
      gift.animate(
        [{ transform: "scale(0)" }, { transform: "scale(1.15)" }, { transform: "scale(1)" }],
        {
          duration: 500,
          easing: "ease-out",
        },
      );
    }
    const steps: Step[] = [];
    const sound = answerClip(question, clip);
    if (sound) steps.push({ clip: sound });
    if (question.say) steps.push({ say: question.say });
    if (steps.length && !audio.playing) audio.play(...steps);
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

  function setLevel(step: 1 | -1): void {
    const changed = changeLevel(level, step);
    if (changed === level) return;
    level = changed;
    if (rounds.current && !open) showTurn();
  }

  /** One step: open the door, each question in turn, then the next door. */
  function next(): void {
    const visitor = rounds.current;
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
      const visitor = rounds.current;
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
    const visitor = rounds.current;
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
      const visitor = rounds.current;
      if (action === "next") next();
      if (action === "back") back();
      if (action === "skip") skip();
      if (action === "skip-back") skipBack();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") {
        if (!visitor) {
          deck.deal(rounds.dealt);
          rounds = new Rounds(deck.upcoming(), TURNS);
          showTurn();
        } else if (open) reveal(visitor);
        else audio.play(...clueFor(visitor, level, clip));
      }
    },
  });

  showTurn(greeting);
}
