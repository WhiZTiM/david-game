import type { Player } from "./player";
import { localize, type Text } from "./text";

/** Fired on window when the player changes a setting mid-game. */
export const SETTINGS_CHANGED = "settings-changed";

/**
 * The bar at the bottom, for the adult: the question to ask on the left, and on the
 * right a few short labels, such as where we are and what the child's key does now.
 * The full list of keys lives in the menu.
 */
export function createPrompt(stage: HTMLElement, player: Player, signal: AbortSignal) {
  const root = document.createElement("div");
  root.className = "prompt";
  const question = document.createElement("p");
  question.className = "prompt-ask";
  const labels = document.createElement("div");
  labels.className = "prompt-labels";
  root.append(question, labels);
  stage.append(root);

  let shown: [Text, Text[]] | undefined;
  const show = (ask: Text, chips: Text[]): void => {
    shown = [ask, chips];
    question.textContent = localize(ask, player.language).text;
    labels.replaceChildren(
      ...chips.map((chip) => {
        const label = document.createElement("span");
        label.className = "prompt-label";
        label.textContent = localize(chip, player.language).text;
        return label;
      }),
    );
  };
  window.addEventListener(SETTINGS_CHANGED, () => shown && show(...shown), { signal });
  return show;
}
