import { games } from "./games/registry";
import { createAudio } from "./lib/audio";
import { type InputHandlers, listen } from "./lib/input";
import { loadPlayer } from "./lib/player";
import { galleryPage, menuPage } from "./shell/pages";
import { settingsButton } from "./shell/settings";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app is missing from index.html");

let session = new AbortController();

function render(root: HTMLElement): void {
  session.abort();
  session = new AbortController();
  const { signal } = session;
  root.replaceChildren();

  const [, route, id] = location.hash.split("/");
  const game = route === "play" ? games.find((candidate) => candidate.id === id) : undefined;

  if (game) {
    const goToMenu: InputHandlers = {
      onAdult: (action) => {
        if (action === "menu") location.hash = "#/";
      },
    };
    listen(goToMenu, signal);
    const player = loadPlayer();
    const stage = document.createElement("div");
    stage.className = "stage";
    root.append(stage, settingsButton(player));
    game.start({
      stage,
      player,
      signal,
      audio: createAudio(player, signal),
      input: (handlers) => listen(handlers, signal),
    });
  } else {
    root.append(route === "gallery" ? galleryPage() : menuPage(games));
  }
}

window.addEventListener("hashchange", () => render(app));
render(app);
