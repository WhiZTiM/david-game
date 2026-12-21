import { setScreen } from "../remote/screen";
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
    root.hidden = player.hidePrompt;
    question.textContent = localize(ask, player.language).text;
    const texts = chips.map((chip) => localize(chip, player.language).text);
    labels.replaceChildren(
      ...texts.map((text) => {
        const label = document.createElement("span");
        label.className = "prompt-label";
        label.textContent = text;
        return label;
      }),
    );
    setScreen({ prompt: { ask: question.textContent, labels: texts } });
  };
  root.hidden = player.hidePrompt;
  window.addEventListener(
    SETTINGS_CHANGED,
    () => {
      root.hidden = player.hidePrompt;
      if (shown) show(...shown);
    },
    { signal },
  );
  return show;
}
