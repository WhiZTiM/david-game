import { games } from "./games/registry";
import { createAudio } from "./lib/audio";
import { type InputHandlers, listen } from "./lib/input";
import { loadPlayer } from "./lib/player";
import { galleryPage, menuPage } from "./shell/pages";
import "./style.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app is missing from index.html");

let session = new AbortController();

function render(stage: HTMLElement): void {
  session.abort();
  session = new AbortController();
  const { signal } = session;
  stage.replaceChildren();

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
    game.start({
      stage,
      player,
      signal,
      audio: createAudio(player.language, signal),
      input: (handlers) => listen(handlers, signal),
    });
  } else {
    stage.append(route === "gallery" ? galleryPage() : menuPage(games));
  }
}

window.addEventListener("hashchange", () => render(app));
render(app);
