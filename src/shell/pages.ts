import type { Game } from "../games/types";
import { assetNames, svgAsset } from "../lib/assets";
import { loadPlayer } from "../lib/player";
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

export function menuPage(games: Game[]): HTMLElement {
  const cards = games.map((game) => {
    const link = card("a", game.icon, game.title) as HTMLAnchorElement;
    link.href = `#/play/${game.id}`;
    return link;
  });
  const player = loadPlayer();
  const root = page(withName("Let's play", player.name), cards);
  const heading = root.querySelector("h1") as HTMLElement;
  window.addEventListener(SETTINGS_CHANGED, () => {
    heading.textContent = withName("Let's play", player.name);
  });
  root.append(settingsForm(player, { withName: true }));
  return root;
}

/** Development page for eyeballing every asset at once. */
export function galleryPage(): HTMLElement {
  return page(
    "Asset gallery",
    assetNames().map((name) => card("div", name, name)),
  );
}
