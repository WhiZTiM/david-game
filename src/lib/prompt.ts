import type { Player } from "./player";
import { localize, type Text } from "./text";

/** Fired on window when the player changes a setting mid-game. */
export const SETTINGS_CHANGED = "settings-changed";

/** The small line at the bottom that helps the adult: what to ask, and which keys. */
export function createPrompt(stage: HTMLElement, player: Player, signal: AbortSignal) {
  const root = document.createElement("p");
  root.className = "prompt";
  const question = document.createElement("span");
  const keys = document.createElement("small");
  root.append(question, keys);
  stage.append(root);

  let shown: [Text, Text] | undefined;
  const show = (ask: Text, hint: Text): void => {
    shown = [ask, hint];
    question.textContent = localize(ask, player.language).text;
    keys.textContent = localize(hint, player.language).text;
  };
  window.addEventListener(SETTINGS_CHANGED, () => shown && show(...shown), { signal });
  return show;
}
