import { type Language, localize, type Text } from "./text";

/** The small line at the bottom that helps the adult: what to ask, and which keys. */
export function createPrompt(stage: HTMLElement, language: Language) {
  const root = document.createElement("p");
  root.className = "prompt";
  const question = document.createElement("span");
  const keys = document.createElement("small");
  root.append(question, keys);
  stage.append(root);

  return (ask: Text, hint: Text): void => {
    question.textContent = localize(ask, language).text;
    keys.textContent = localize(hint, language).text;
  };
}
