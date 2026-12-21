import type { Game } from "../games/types";
import { assetNames, svgAsset } from "../lib/assets";
import type { Player } from "../lib/player";
import { SETTINGS_CHANGED } from "../lib/prompt";
import { withName } from "../lib/text";
import { settingsForm } from "./settings";

function page(title: string, cards: HTMLElement[]): HTMLElement {
  const root = document.createElement("section");
  root.className = "page";
  const heading = document.createElement("h1");
  heading.textContent = title;
  const grid = document.createElement("div");
  grid.className = "grid";
  grid.append(...cards);
  root.append(heading, grid);
  return root;
}

function card(tag: "a" | "div", icon: string, label: string): HTMLElement {
  const element = document.createElement(tag);
  element.className = "card";
  element.append(svgAsset(icon), label);
  return element;
}

/** The games, and settings. On a TV with a phone remote, also how to pair a phone. */
export function menuPage(games: Game[], player: Player, remote?: HTMLElement): HTMLElement {
  const cards = games.map((game) => {
    const link = card("a", game.icon, game.title) as HTMLAnchorElement;
    link.href = `#/play/${game.id}`;
    return link;
  });
  const root = page(withName("Let's play", player.name), cards);
  const heading = root.querySelector("h1") as HTMLElement;
  window.addEventListener(SETTINGS_CHANGED, () => {
    heading.textContent = withName("Let's play", player.name);
  });
  root.append(settingsForm(player, { withName: true, withPrompt: Boolean(remote) }));
  if (remote) {
    const part = document.createElement("section");
    part.className = "menu-remote";
    const title = document.createElement("h2");
    title.textContent = "Phone remote";
    part.append(title, remote);
    root.append(part);
  }
  return root;
}

/** Development page for eyeballing every asset at once. */
export function galleryPage(): HTMLElement {
  return page(
    "Asset gallery",
    assetNames().map((name) => card("div", name, name)),
  );
}
