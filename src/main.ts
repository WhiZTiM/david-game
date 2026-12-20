import { games } from "./games/registry";
import { createAudio } from "./lib/audio";
import { type InputHandlers, listen, pauseChild } from "./lib/input";
import { loadPlayer } from "./lib/player";
import { createDrawer } from "./shell/drawer";
import { galleryPage, menuPage } from "./shell/pages";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app is missing from index.html");

let session = new AbortController();

function render(root: HTMLElement): void {
  session.abort();
  session = new AbortController();
  const { signal } = session;
  root.replaceChildren();
  pauseChild(false);

  const [, route, id] = location.hash.split("/");
  const game = route === "play" ? games.find((candidate) => candidate.id === id) : undefined;

  if (game) {
    const player = loadPlayer();
    const drawer = createDrawer(player, game.menu);
    const escapeKey: InputHandlers = {
      onAdult: (action) => {
        if (action !== "menu") return;
        if (drawer.isOpen()) drawer.close();
        else location.hash = "#/";
      },
    };
    listen(escapeKey, signal);
    const stage = document.createElement("div");
    stage.className = "stage";
    root.append(stage, drawer.root);
    game.start({
      stage,
      player,
      signal,
      audio: createAudio(player, signal),
      input: (handlers) => listen(handlers, signal),
      menu: drawer.add,
    });
  } else {
    root.append(route === "gallery" ? galleryPage() : menuPage(games));
  }
}

window.addEventListener("hashchange", () => render(app));
render(app);
