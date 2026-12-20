import type { Game } from "../games/types";
import { assetNames, svgAsset } from "../lib/assets";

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
  const root = page("Let's play!", cards);
  if (games.length === 0) root.append("No games yet.");
  return root;
}

/** Development page for eyeballing every asset at once. */
export function galleryPage(): HTMLElement {
  return page(
    "Asset gallery",
    assetNames().map((name) => card("div", name, name)),
  );
}
