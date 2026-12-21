import type { GameMenu, GameOption } from "../games/types";
import { type Control, groupControls } from "../lib/controls";
import { pauseChild, sendAdult } from "../lib/input";
import type { Player } from "../lib/player";
import type { OptionState } from "../remote/protocol";
import { settingsForm } from "./settings";

/**
 * The adult's menu, sliding in from the right: game controls, settings and keys.
 * While it is open the child's keys are paused.
 */
export function createDrawer(
  player: Player,
  menu: GameMenu,
  extras: {
    remote?: HTMLElement;
    onOptions?: (options: OptionState[]) => void;
    /** Remembers the game's options in this browser under this id. */
    gameId?: string;
  } = {},
) {
  const saved = savedOptions(extras.gameId);
  const root = document.createElement("div");
  root.className = "drawer";

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "drawer-toggle";
  toggle.textContent = "☰ Menu";

  const backdrop = document.createElement("div");
  backdrop.className = "drawer-backdrop";

  const panel = document.createElement("aside");
  panel.className = "drawer-panel";
  panel.setAttribute("aria-label", "Menu");

  const close = document.createElement("button");
  close.type = "button";
  close.className = "drawer-close";
  close.textContent = "✕";
  close.setAttribute("aria-label", "Close menu");

  const play = section("Play");
  // The same groups as on the phone remote: the main row, then level, then round.
  const groups = groupControls(menu.controls);
  for (const row of [groups.main, groups.level, groups.round]) {
    const present = (row as (Control | undefined)[]).filter((each) => each !== undefined);
    if (present.length === 0) continue;
    const controls = document.createElement("div");
    controls.className = "drawer-buttons";
    for (const [label, action] of present) {
      controls.append(button(label, () => sendAdult(action)));
    }
    play.append(controls);
  }
  const leave = document.createElement("div");
  leave.className = "drawer-buttons";
  leave.append(
    button("Main menu", () => {
      location.hash = "#/";
    }),
  );
  play.append(leave);

  const settings = section("Settings");
  settings.append(settingsForm(player, { withName: false, withPrompt: Boolean(extras.remote) }));

  // Folded away: the adult opens it when they need a reminder.
  const keys = document.createElement("details");
  keys.className = "drawer-keys";
  const summary = document.createElement("summary");
  summary.textContent = "Keys";
  keys.append(summary);
  const list = document.createElement("dl");
  const esc: [string, string] = ["Esc", "Close this menu, or go to the main menu"];
  for (const [key, meaning] of [...menu.keys, esc]) {
    const term = document.createElement("dt");
    term.textContent = key;
    const description = document.createElement("dd");
    description.textContent = meaning;
    list.append(term, description);
  }
  keys.append(list);

  const own = document.createElement("div");
  panel.append(close, play, own, settings);
  if (extras.remote) {
    const remote = section("Phone remote");
    remote.append(extras.remote);
    panel.append(remote);
  }
  panel.append(keys);
  root.append(toggle, backdrop, panel);

  // The game's own options, by id, so the phone can see and change them too.
  const state = new Map<string, OptionState>();
  const setters = new Map<string, (value: boolean | string) => void>();
  const announce = () => extras.onOptions?.([...state.values()]);
  const sections = new Map<string, HTMLElement>();
  const place = (title: string, control: HTMLElement) => {
    let part = sections.get(title);
    if (!part) {
      part = section(title);
      const form = document.createElement("div");
      form.className = "settings";
      part.append(form);
      own.append(part);
      sections.set(title, part);
    }
    part.querySelector(".settings")?.append(control);
  };

  const setOpen = (open: boolean) => {
    root.classList.toggle("open", open);
    panel.inert = !open;
    pauseChild(open);
  };
  setOpen(false);
  toggle.addEventListener("click", () => {
    setOpen(true);
    toggle.blur();
  });
  close.addEventListener("click", () => setOpen(false));
  backdrop.addEventListener("click", () => setOpen(false));

  return {
    root,
    isOpen: () => root.classList.contains("open"),
    close: () => setOpen(false),
    toggle: (option: GameOption<boolean>) => {
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = option.value;
      const set = (value: boolean) => {
        box.checked = value;
        state.set(option.id, { kind: "toggle", ...pick(option), value });
        saved.set(option.id, value);
        option.onChange(value);
        announce();
      };
      box.addEventListener("change", () => {
        set(box.checked);
        box.blur(); // the child's Space must not toggle it
      });
      setters.set(option.id, (value) => typeof value === "boolean" && set(value));
      state.set(option.id, { kind: "toggle", ...pick(option), value: option.value });
      place(option.section, labelled(option.label, box));
      announce();
      // The adult's last choice in this browser, over the game's default.
      const last = saved.get(option.id);
      if (typeof last === "boolean" && last !== option.value) set(last);
    },
    choice: (option: GameOption<string> & { choices: [string, string][] }) => {
      const select = document.createElement("select");
      for (const [value, label] of option.choices) select.append(new Option(label, value));
      select.value = option.value;
      const set = (value: string) => {
        if (!option.choices.some(([known]) => known === value)) return;
        select.value = value;
        state.set(option.id, { kind: "choice", ...pick(option), choices: option.choices, value });
        saved.set(option.id, value);
        option.onChange(value);
        announce();
      };
      select.addEventListener("change", () => {
        set(select.value);
        select.blur(); // the child's keys must not change it
      });
      setters.set(option.id, (value) => typeof value === "string" && set(value));
      state.set(option.id, {
        kind: "choice",
        ...pick(option),
        choices: option.choices,
        value: option.value,
      });
      place(option.section, labelled(option.label, select));
      announce();
      const last = saved.get(option.id);
      if (typeof last === "string" && last !== option.value) set(last);
    },
    /** Changes an option as if the adult did it here, for the phone remote. */
    setOption: (id: string, value: boolean | string) => setters.get(id)?.(value),
  };
}

const OPTIONS_KEY = "game-options";

/**
 * A game's options as the adult last set them in this browser, by option id. Without a
 * game id, or where storage is not allowed, nothing is remembered.
 */
export function savedOptions(gameId: string | undefined) {
  const read = (): Record<string, Record<string, boolean | string>> => {
    try {
      const all = JSON.parse(localStorage.getItem(OPTIONS_KEY) ?? "{}");
      return all && typeof all === "object" ? all : {};
    } catch {
      return {};
    }
  };
  return {
    get: (id: string): boolean | string | undefined =>
      gameId === undefined ? undefined : read()[gameId]?.[id],
    set: (id: string, value: boolean | string) => {
      if (gameId === undefined) return;
      const all = read();
      all[gameId] = { ...all[gameId], [id]: value };
      try {
        localStorage.setItem(OPTIONS_KEY, JSON.stringify(all));
      } catch {
        // Storage full or not allowed: the option still works for this visit.
      }
    },
  };
}

function section(title: string): HTMLElement {
  const root = document.createElement("section");
  const heading = document.createElement("h2");
  heading.textContent = title;
  root.append(heading);
  return root;
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", () => {
    onClick();
    element.blur(); // the child's Space must not press it again
  });
  return element;
}

function pick(option: { id: string; section: string; label: string }) {
  return { id: option.id, section: option.section, label: option.label };
}

function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.append(`${text} `, control);
  return label;
}
