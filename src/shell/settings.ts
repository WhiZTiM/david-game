import { type Player, rename, savePlayer } from "../lib/player";
import { SETTINGS_CHANGED } from "../lib/prompt";

/**
 * Controls for the adult. Changes are saved, written into `player` (the same object the
 * running game reads), and announced with SETTINGS_CHANGED.
 */
export function settingsForm(player: Player, options: { withName: boolean }): HTMLFormElement {
  const changed = (update: Partial<Player>) => {
    Object.assign(player, update);
    savePlayer(player);
    window.dispatchEvent(new Event(SETTINGS_CHANGED));
  };

  const form = document.createElement("form");
  form.className = "settings";
  form.addEventListener("submit", (event) => event.preventDefault());

  if (options.withName) {
    const names = document.createElement("datalist");
    names.id = "recent-names";
    const listNames = () =>
      names.replaceChildren(...player.recentNames.map((name) => new Option(name, name)));
    listNames();
    const name = document.createElement("input");
    name.value = player.name;
    name.maxLength = 30;
    name.autocomplete = "off";
    name.setAttribute("list", names.id);
    name.addEventListener("change", () => {
      changed(rename(player, name.value));
      name.value = player.name;
      listNames();
    });
    form.append(labelled("Who is playing?", name), names);
  }

  const language = document.createElement("select");
  language.append(new Option("English", "en"), new Option("Nederlands", "nl"));
  language.value = player.language;
  language.addEventListener("change", () => {
    changed({ language: language.value === "nl" ? "nl" : "en" });
    language.blur(); // keep the child's keys for the game
  });

  const voice = document.createElement("input");
  voice.type = "checkbox";
  voice.checked = player.voice;
  voice.addEventListener("change", () => {
    changed({ voice: voice.checked });
    voice.blur();
  });

  form.append(labelled("Language", language), labelled("Spoken words", voice));
  return form;
}

/** A quiet corner button that opens the settings over a running game. */
export function settingsButton(player: Player): HTMLElement {
  const root = document.createElement("div");
  root.className = "game-settings";
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = "⚙";
  button.setAttribute("aria-label", "Settings");
  const panel = document.createElement("div");
  panel.className = "game-settings-panel";
  panel.hidden = true;
  panel.append(settingsForm(player, { withName: false }));
  button.addEventListener("click", () => {
    panel.hidden = !panel.hidden;
    button.blur();
  });
  root.append(button, panel);
  return root;
}

function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.append(`${text} `, control);
  return label;
}
