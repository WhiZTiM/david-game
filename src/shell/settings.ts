import { type Player, rename, savePlayer } from "../lib/player";
import { SETTINGS_CHANGED } from "../lib/prompt";

/**
 * Controls for the adult. Changes are saved, written into `player` (the same object the
 * running game reads), and announced with SETTINGS_CHANGED.
 */
export function settingsForm(
  player: Player,
  options: { withName: boolean; withPrompt?: boolean; signal?: AbortSignal },
): HTMLFormElement {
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

  const mute = document.createElement("input");
  mute.type = "checkbox";
  mute.name = "muted";
  mute.checked = player.muted;
  mute.addEventListener("change", () => {
    changed({ muted: mute.checked });
    mute.blur();
  });

  form.append(
    labelled("Language", language),
    labelled("Spoken words", voice),
    labelled("Mute all sounds", mute),
  );

  if (options.withPrompt) {
    const hide = document.createElement("input");
    hide.type = "checkbox";
    hide.name = "hidePrompt";
    hide.checked = player.hidePrompt;
    hide.addEventListener("change", () => {
      changed({ hidePrompt: hide.checked });
      hide.blur();
    });
    form.append(labelled("Hide the prompt (read it on the phone)", hide));
  }

  // Changed elsewhere, such as from the phone remote: show it here too.
  window.addEventListener(
    SETTINGS_CHANGED,
    () => {
      language.value = player.language;
      voice.checked = player.voice;
      mute.checked = player.muted;
      const hide = form.querySelector<HTMLInputElement>('input[name="hidePrompt"]');
      if (hide) hide.checked = player.hidePrompt;
    },
    options.signal ? { signal: options.signal } : undefined,
  );
  return form;
}

function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.append(`${text} `, control);
  return label;
}
