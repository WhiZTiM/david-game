import { svgAsset } from "../../lib/assets";
import type { Step } from "../../lib/audio";
import { animate } from "../../lib/motion";
import { createPrompt } from "../../lib/prompt";
import { Rounds, shuffle } from "../../lib/rounds";
import { withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import {
  changeLevel,
  clueFor,
  type Level,
  peeks,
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
  start,
};

function start({ stage, player, audio, input, signal }: GameContext): void {
  const scene = document.createElement("div");
  scene.className = "door-scene";
  stage.append(scene);
  const prompt = createPrompt(stage, player, signal);

  let level: Level = 1;
  let rounds = new Rounds(shuffle(visitors), TURNS);
  let open = false;
  let questions: Question[] = [];
  /** Each visitor's question order, kept so going back shows the same order. */
  const orders = new Map<Visitor, Question[]>();
  let asking = 0;
  let creature: SVGSVGElement | undefined;
  let gift: HTMLElement | undefined;

  const greeting: Step = {
    say: { en: withName("Hello", player.name), nl: withName("Hallo", player.name) },
  };

  /** Draws the current turn with the door closed, or the ending. */
  function showTurn(...before: Step[]): void {
    open = false;
    const visitor = rounds.current;
    if (!visitor) {
      showEnding();
      return;
    }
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
      {
        en: `Space or any letter opens · → ← step · Shift → ← door · ↑↓ level ${level} · Enter clue again · Esc menu`,
        nl: `Letter of spatie opent · → ← stap · Shift → ← deur · ↑↓ niveau ${level} · Enter nog eens · Esc menu`,
      },
    );
    audio.play(...before, ...clueFor(visitor, level));
  }

  /** Opens the door at a question. Going back opens quietly, without the reveal. */
  function openDoor(visitor: Visitor, at: "first" | "last" = "first"): void {
    open = true;
    scene.dataset.state = "open";
    questions = orders.get(visitor) ?? shuffle(visitor.questions);
    orders.set(visitor, questions);
    asking = at === "first" ? 0 : questions.length - 1;
    showQuestion();
    if (at === "first") reveal(visitor);
  }

  function reveal(visitor: Visitor): void {
    audio.play({ say: visitor.reveal }, ...(visitor.clip ? [{ clip: visitor.clip }] : []));
  }

  function showQuestion(): void {
    const question = questions[asking];
    if (!question) return;
    gift?.replaceChildren();
    scene.dataset.question = String(asking);
    const last = asking === questions.length - 1;
    const count = `${asking + 1}/${questions.length}`;
    prompt(question.ask, {
      en: `Space or any letter: answer · → ${last ? "next door" : `next question ${count}`} · ← back · Shift → ← door · Enter hear again · Esc menu`,
      nl: `Spatie of een letter: antwoord · → ${last ? "volgende deur" : `volgende vraag ${count}`} · ← terug · Shift → ← deur · Enter nog eens · Esc menu`,
    });
  }

  /** The child's press: act out the answer to the current question. */
  function answer(visitor: Visitor): void {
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
    if (question.sound && visitor.clip) steps.push({ clip: visitor.clip });
    if (question.say) steps.push({ say: question.say });
    if (steps.length && !audio.playing) audio.play(...steps);
  }

  function showEnding(): void {
    const star = document.createElement("div");
    star.className = "door-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    star.append(svgAsset("props/star"), words);
    scene.replaceChildren(star);
    scene.dataset.state = "done";
    delete scene.dataset.question;
    prompt(
      { en: "Who did we see today?", nl: "Wie hebben we gezien?" },
      rounds.canAddTurn
        ? {
            en: "→ one more · ← back · Enter play again · Esc menu",
            nl: "→ nog eentje · ← terug · Enter opnieuw · Esc menu",
          }
        : { en: "← back · Enter play again · Esc menu", nl: "← terug · Enter opnieuw · Esc menu" },
    );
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
    else answer(visitor);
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
          rounds = new Rounds(shuffle(visitors), TURNS);
          showTurn();
        } else if (open) reveal(visitor);
        else audio.play(...clueFor(visitor, level));
      }
    },
  });

  showTurn(greeting);
}
