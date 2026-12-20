import type { Game } from "../games/types";
import { assetNames, svgAsset } from "../lib/assets";
import { loadPlayer, rename, savePlayer } from "../lib/player";
import { withName } from "../lib/text";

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
  const root = page(withName("Let's play", loadPlayer().name), cards);
  root.append(settings(root.querySelector("h1") as HTMLElement));
  return root;
}

/** The child's name and language. Saved as soon as they change. */
function settings(heading: HTMLElement): HTMLElement {
  let player = loadPlayer();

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
    player = rename(player, name.value);
    savePlayer(player);
    name.value = player.name;
    heading.textContent = withName("Let's play", player.name);
    listNames();
  });

  const language = document.createElement("select");
  language.append(new Option("English", "en"), new Option("Nederlands", "nl"));
  language.value = player.language;
  language.addEventListener("change", () => {
    player = { ...player, language: language.value === "nl" ? "nl" : "en" };
    savePlayer(player);
  });

  const root = document.createElement("form");
  root.className = "settings";
  root.addEventListener("submit", (event) => event.preventDefault());
  root.append(labelled("Who is playing?", name), labelled("Language", language), names);
  return root;
}

function labelled(text: string, control: HTMLElement): HTMLElement {
  const label = document.createElement("label");
  label.append(`${text} `, control);
  return label;
}

/** Development page for eyeballing every asset at once. */
export function galleryPage(): HTMLElement {
  return page(
    "Asset gallery",
    assetNames().map((name) => card("div", name, name)),
  );
}
