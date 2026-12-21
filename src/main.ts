import { games } from "./games/registry";
import { createAudio } from "./lib/audio";
import { type InputHandlers, listen, pauseChild } from "./lib/input";
import { loadPlayer, type Player, rename, savePlayer } from "./lib/player";
import { SETTINGS_CHANGED } from "./lib/prompt";
import { localize } from "./lib/text";
import { phonePage } from "./remote/phone";
import type { RemoteSettings } from "./remote/protocol";
import { screenHooks, setScreen } from "./remote/screen";
import { isTv, startTv } from "./remote/tv";
import { replacedCover, tvMenu, tvPage } from "./remote/tv-page";
import { createDrawer } from "./shell/drawer";
import { galleryPage, menuPage } from "./shell/pages";
import "./style.css";
import "./remote/remote.css";

const app = document.querySelector<HTMLElement>("#app");
if (!app) throw new Error("#app is missing from index.html");

let session = new AbortController();

/** The phone remote may change these on the TV, as the settings form does. */
function applySettings(player: Player, change: Partial<RemoteSettings>): void {
  const { name, ...rest } = change;
  Object.assign(player, rest);
  if (name !== undefined) Object.assign(player, rename(player, name));
  savePlayer(player);
  window.dispatchEvent(new Event(SETTINGS_CHANGED));
}

function settingsOf(player: Player): RemoteSettings {
  const { name, language, voice, muted, hidePrompt } = player;
  return { name, language, voice, muted, hidePrompt };
}

function render(root: HTMLElement): void {
  session.abort();
  session = new AbortController();
  const { signal } = session;
  root.replaceChildren();
  pauseChild(false);

  const [, route, id] = location.hash.split("/");
  if (route === "remote") {
    // The phone: a remote only, never a TV.
    root.append(phonePage(signal, /^\d{4}$/.test(id ?? "") ? id : undefined));
    return;
  }

  const tv = route === "tv" || isTv();
  if (tv) startTv();
  const player = loadPlayer();
  screenHooks.applySettings = (change) => applySettings(player, change);
  screenHooks.setOption = undefined;
  window.addEventListener(SETTINGS_CHANGED, () => setScreen({ settings: settingsOf(player) }), {
    signal,
  });
  const game = route === "play" ? games.find((candidate) => candidate.id === id) : undefined;
  setScreen({
    game: game && {
      id: game.id,
      title: game.title,
      ...(game.menu.childKey ? { childKey: game.menu.childKey } : {}),
    },
    games: games.map(({ id, title, icon }) => ({ id, title, icon })),
    controls: game?.menu.controls ?? [],
    prompt: undefined,
    picks: [],
    status: {},
    options: [],
    settings: settingsOf(player),
  });

  if (game) {
    const drawer = createDrawer(player, game.menu, {
      gameId: game.id,
      ...(tv ? { remote: tvMenu(signal) } : {}),
      onOptions: (options) => setScreen({ options }),
    });
    screenHooks.setOption = drawer.setOption;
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
      toggle: drawer.toggle,
      choice: drawer.choice,
      picks: (names) => setScreen({ picks: names }),
      status: ({ level, round }) =>
        setScreen({
          status: {
            ...(level ? { level: localize(level, player.language).text } : {}),
            ...(round ? { round: localize(round, player.language).text } : {}),
          },
        }),
    });
  } else if (route === "tv") {
    root.append(tvPage(signal));
  } else {
    root.append(
      route === "gallery"
        ? galleryPage()
        : menuPage(games, player, tv ? tvMenu(signal) : undefined),
    );
  }
  if (tv) root.append(replacedCover(signal));
}

window.addEventListener("hashchange", () => render(app));
render(app);
