import { svgAsset } from "../../lib/assets";
import type { Step } from "../../lib/audio";
import { createPrompt } from "../../lib/prompt";
import { Rounds, shuffle } from "../../lib/rounds";
import { withName } from "../../lib/text";
import type { Game, GameContext } from "../types";
import { changeLevel, clueFor, type Level, TURNS, visitors } from "./content";
import "./door.css";

export const door: Game = {
  id: "door",
  title: "Who's Behind the Door?",
  icon: "scenery/door",
  audience: "toddler",
  start,
};

function start({ stage, player, audio, input }: GameContext): void {
  const scene = document.createElement("div");
  scene.className = "door-scene";
  stage.append(scene);
  const prompt = createPrompt(stage, player.language);

  let level: Level = 1;
  let rounds = new Rounds(shuffle(visitors), TURNS);
  let open = false;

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
    const creature = document.createElement("div");
    creature.className = "door-visitor";
    creature.append(svgAsset(visitor.icon));
    const panel = document.createElement("div");
    panel.className = "door-panel";
    panel.append(svgAsset("scenery/door"));
    scene.replaceChildren(creature, panel);
    scene.dataset.state = "closed";
    scene.dataset.level = String(level);
    prompt(
      { en: "Who could it be?", nl: "Wie zou het zijn?" },
      {
        en: `Any letter or space opens · Enter clue again · ↑↓ level ${level} · → skip · Esc menu`,
        nl: `Letter of spatie opent · Enter nog eens · ↑↓ niveau ${level} · → volgende · Esc menu`,
      },
    );
    audio.play(...before, clueFor(visitor, level));
  }

  function openDoor(): void {
    const visitor = rounds.current;
    if (!visitor) return;
    open = true;
    scene.dataset.state = "open";
    prompt(visitor.ask, {
      en: "→ next door · Enter hear again · ← back · Esc menu",
      nl: "→ volgende deur · Enter nog eens · ← terug · Esc menu",
    });
    sayVisitor();
  }

  function sayVisitor(): void {
    const visitor = rounds.current;
    if (visitor) audio.play({ say: visitor.reveal }, { clip: visitor.id });
  }

  function showEnding(): void {
    const star = document.createElement("div");
    star.className = "door-ending";
    const words = document.createElement("h1");
    words.textContent = player.language === "nl" ? "Klaar!" : "All done!";
    star.append(svgAsset("props/star"), words);
    scene.replaceChildren(star);
    scene.dataset.state = "done";
    prompt(
      { en: "Who did we see today?", nl: "Wie hebben we gezien?" },
      rounds.canAddTurn
        ? {
            en: "→ one more · Enter play again · Esc menu",
            nl: "→ nog eentje · Enter opnieuw · Esc menu",
          }
        : { en: "Enter play again · Esc menu", nl: "Enter opnieuw · Esc menu" },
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

  input({
    onChild: () => {
      if (!rounds.current) return;
      if (!open) openDoor();
      else if (!audio.playing) sayVisitor();
    },
    onAdult: (action) => {
      if (action === "next" && rounds.next()) showTurn();
      if (action === "back" && rounds.back()) showTurn();
      if (action === "harder") setLevel(1);
      if (action === "easier") setLevel(-1);
      if (action === "repeat") {
        const visitor = rounds.current;
        if (!visitor) {
          rounds = new Rounds(shuffle(visitors), TURNS);
          showTurn();
        } else if (open) sayVisitor();
        else audio.play(clueFor(visitor, level));
      }
    },
  });

  showTurn(greeting);
}
