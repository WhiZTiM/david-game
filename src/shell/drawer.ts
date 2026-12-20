import type { GameMenu } from "../games/types";
import { pauseChild, sendAdult } from "../lib/input";
import type { Player } from "../lib/player";
import { settingsForm } from "./settings";

/**
 * The adult's menu, sliding in from the right: game controls, settings and keys.
 * While it is open the child's keys are paused.
 */
export function createDrawer(player: Player, menu: GameMenu) {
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
  const controls = document.createElement("div");
  controls.className = "drawer-buttons";
  for (const [label, action] of menu.controls) {
    controls.append(button(label, () => sendAdult(action)));
  }
  controls.append(
    button("Main menu", () => {
      location.hash = "#/";
    }),
  );
  play.append(controls);

  const settings = section("Settings");
  settings.append(settingsForm(player, { withName: false }));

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
  panel.append(close, play, own, settings, keys);
  root.append(toggle, backdrop, panel);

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
    /** A section of the game's own options, shown under the play buttons. */
    add: (title: string, content: HTMLElement) => {
      const part = section(title);
      part.append(content);
      own.append(part);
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
