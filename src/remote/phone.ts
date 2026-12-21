import { svgAsset } from "../lib/assets";
import { connect } from "./link";
import type { RemoteInput, RemoteSettings, ScreenState, Side, ToPhone } from "./protocol";

const TOKEN_KEY = "remote-token";

const SIDES: [Side, string][] = [
  ["left", "◀ Left"],
  ["middle", "● Middle"],
  ["right", "Right ▶"],
];

const UNPAIRED: Record<string, string> = {
  new: "Type the code shown on the TV.",
  "wrong-code": "That is not the code on the TV. Try again.",
  "too-many-tries": "Too many tries. Wait a minute, then try again.",
  "code-changed": "The TV has a new code. Type it to pair again.",
};

/**
 * #/remote: the phone remote. It pairs with the TV by its code, then shows what the TV
 * shows and sends what the adult or child presses. `code` comes from a scanned QR code.
 */
export function phonePage(signal: AbortSignal, code?: string): HTMLElement {
  document.title = "Remote";
  const root = document.createElement("main");
  root.className = "phone";

  const status = document.createElement("p");
  status.className = "phone-status";
  const pairing = pairForm();
  const waiting = note("Waiting for the TV. On the TV, open this address with /#/tv at the end.");
  const notStarted = note("Press OK or click once on the TV, so it may make sounds.");
  notStarted.classList.add("phone-warn");
  const games = document.createElement("div");
  games.className = "phone-games";
  const game = document.createElement("section");
  game.className = "phone-game";
  const settings = document.createElement("details");
  settings.className = "phone-settings";
  root.append(status, pairing.root, waiting, notStarted, games, game, settings);

  let paired = false;
  let screen: ScreenState | null = null;
  let tried = false;

  const link = connect({
    hello: () => {
      const token = localStorage.getItem(TOKEN_KEY);
      return token ? { type: "phone", token } : { type: "phone" };
    },
    onStatus: (connected) => {
      if (!connected) status.textContent = "Connecting to the server…";
      root.dataset.connected = String(connected);
    },
    onMessage: (message) => receive(message as ToPhone),
  });
  signal.addEventListener("abort", () => link.close());

  const send = (input: RemoteInput) => link.send({ type: "input", input });

  function receive(message: ToPhone): void {
    if (message.type === "paired") {
      localStorage.setItem(TOKEN_KEY, message.token);
      paired = true;
      // A scanned code pairs once; afterwards, the plain address is enough.
      if (location.hash !== "#/remote") history.replaceState(null, "", "#/remote");
    }
    if (message.type === "unpaired") {
      paired = false;
      localStorage.removeItem(TOKEN_KEY);
      // A code from the QR code is tried once, by itself.
      if (code && !tried && message.reason === "new") {
        tried = true;
        link.send({ type: "pair", code });
      }
      pairing.say(UNPAIRED[message.reason] ?? UNPAIRED.new ?? "");
    }
    if (message.type === "screen") screen = message.state;
    show();
  }

  function show(): void {
    root.dataset.paired = String(paired);
    pairing.root.hidden = paired;
    waiting.hidden = !paired || screen !== null;
    status.textContent = !paired ? "Not paired" : screen ? "TV connected" : "TV is off";
    notStarted.hidden = !paired || !screen || screen.started;
    games.hidden = !paired || !screen || Boolean(screen.game);
    game.hidden = !paired || !screen?.game;
    settings.hidden = !paired || !screen;
    root.dataset.game = screen?.game?.id ?? "";
    if (!paired || !screen) return;
    showGames(screen);
    showGame(screen);
    showSettings(screen.settings);
  }

  pairing.onPair((typed) => link.send({ type: "pair", code: typed }));

  let listed = "";
  function showGames(state: ScreenState): void {
    if (state.game) {
      listed = "";
      return;
    }
    built = "";
    const shape = JSON.stringify(state.games);
    if (shape === listed) return;
    listed = shape;
    const heading = document.createElement("h2");
    heading.textContent = "Play a game";
    const grid = document.createElement("div");
    grid.className = "phone-grid";
    for (const each of state.games) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "phone-card";
      card.dataset.game = each.id;
      try {
        card.append(svgAsset(each.icon));
      } catch {
        // An icon this build does not have: the name is enough.
      }
      card.append(each.title);
      card.addEventListener("click", () => send({ kind: "go", game: each.id }));
      grid.append(card);
    }
    games.replaceChildren(heading, grid);
  }

  // The prompt changes every turn; the buttons only with the game. Rebuilding them only
  // when they change keeps a tap or an open list from being lost.
  const ask = document.createElement("p");
  ask.className = "phone-ask";
  const labels = document.createElement("p");
  labels.className = "phone-labels";
  const prompt = document.createElement("div");
  prompt.className = "phone-prompt";
  prompt.append(ask, labels);
  let built = "";

  function showGame(state: ScreenState): void {
    if (!state.game) return;
    ask.textContent = state.prompt?.ask ?? "";
    labels.textContent = state.prompt?.labels.join(" · ") ?? "";
    const shape = JSON.stringify([state.game, state.picks, state.controls, state.options]);
    if (shape === built) return;
    built = shape;
    const top = document.createElement("div");
    top.className = "phone-top";
    const title = document.createElement("h2");
    title.textContent = state.game.title;
    top.append(
      title,
      button("Games", () => send({ kind: "go" })),
    );

    const parts: HTMLElement[] = [top, prompt];
    if (state.picks.length > 0) {
      const picks = document.createElement("div");
      picks.className = "phone-picks";
      state.picks.forEach((name, index) => {
        const label = name.replace(/^./, (first) => first.toUpperCase());
        const pick = button(label, () => send({ kind: "pick", index }));
        pick.dataset.pick = String(index);
        picks.append(pick);
      });
      parts.push(heading("Tap what is pointed at"), picks);
    }

    const pad = document.createElement("div");
    pad.className = "phone-pad";
    for (const [side, label] of SIDES) {
      const press = button(label, () => send({ kind: "child", side }));
      press.dataset.side = side;
      pad.append(press);
    }
    parts.push(heading("The child's keys"), pad);

    const controls = document.createElement("div");
    controls.className = "phone-controls";
    for (const [label, action] of state.controls) {
      const control = button(label, () => send({ kind: "adult", action }));
      control.dataset.action = action;
      controls.append(control);
    }
    parts.push(controls);

    if (state.options.length > 0) {
      const options = document.createElement("div");
      options.className = "phone-options";
      for (const option of state.options) {
        const label = document.createElement("label");
        if (option.kind === "toggle") {
          const box = document.createElement("input");
          box.type = "checkbox";
          box.checked = option.value;
          box.addEventListener("change", () =>
            send({ kind: "option", id: option.id, value: box.checked }),
          );
          label.append(box, ` ${option.label}`);
        } else {
          const select = document.createElement("select");
          for (const [value, text] of option.choices) select.append(new Option(text, value));
          select.value = option.value;
          select.addEventListener("change", () =>
            send({ kind: "option", id: option.id, value: select.value }),
          );
          label.append(`${option.label} `, select);
        }
        options.append(label);
      }
      parts.push(heading("Options"), options);
    }
    game.replaceChildren(...parts);
  }

  // Built once, so typing a name is not interrupted by updates from the TV.
  const name = document.createElement("input");
  name.maxLength = 30;
  name.autocomplete = "off";
  const language = document.createElement("select");
  language.append(new Option("English", "en"), new Option("Nederlands", "nl"));
  const toggles = {
    voice: checkbox("Spoken words"),
    muted: checkbox("Mute all sounds"),
    hidePrompt: checkbox("Hide the prompt on the TV"),
  };
  const change = (patch: Partial<RemoteSettings>) => send({ kind: "settings", settings: patch });
  name.addEventListener("change", () => change({ name: name.value }));
  language.addEventListener("change", () =>
    change({ language: language.value === "nl" ? "nl" : "en" }),
  );
  for (const [key, toggle] of Object.entries(toggles) as [
    keyof typeof toggles,
    ReturnType<typeof checkbox>,
  ][]) {
    toggle.box.addEventListener("change", () => change({ [key]: toggle.box.checked }));
  }
  const summary = document.createElement("summary");
  summary.textContent = "Settings";
  const form = document.createElement("div");
  form.className = "phone-options";
  const nameLabel = document.createElement("label");
  nameLabel.append("Who is playing? ", name);
  const languageLabel = document.createElement("label");
  languageLabel.append("Language ", language);
  form.append(
    nameLabel,
    languageLabel,
    toggles.voice.label,
    toggles.muted.label,
    toggles.hidePrompt.label,
  );
  const forget = button("Unpair this phone", () => {
    localStorage.removeItem(TOKEN_KEY);
    paired = false;
    pairing.say(UNPAIRED.new ?? "");
    show();
  });
  settings.append(summary, form, forget);

  function showSettings(state: RemoteSettings): void {
    if (document.activeElement !== name) name.value = state.name;
    language.value = state.language;
    toggles.voice.box.checked = state.voice;
    toggles.muted.box.checked = state.muted;
    toggles.hidePrompt.box.checked = state.hidePrompt;
  }

  show();
  return root;
}

function pairForm() {
  const root = document.createElement("form");
  root.className = "phone-pair";
  const heading = document.createElement("h1");
  heading.textContent = "Pair with the TV";
  const message = document.createElement("p");
  const input = document.createElement("input");
  input.inputMode = "numeric";
  input.autocomplete = "one-time-code";
  input.pattern = "\\d{4}";
  input.maxLength = 4;
  input.placeholder = "0000";
  input.setAttribute("aria-label", "Code");
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Pair";
  root.append(heading, message, input, submit);
  let onPair: (code: string) => void = () => {};
  root.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = input.value.trim();
    if (/^\d{4}$/.test(code)) onPair(code);
    else message.textContent = "The code has 4 numbers.";
  });
  return {
    root,
    say: (text: string) => {
      message.textContent = text;
      input.value = "";
    },
    onPair: (then: (code: string) => void) => {
      onPair = then;
    },
  };
}

function button(label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.addEventListener("click", onClick);
  return element;
}

function heading(text: string): HTMLElement {
  const element = document.createElement("h3");
  element.textContent = text;
  return element;
}

function note(text: string): HTMLElement {
  const element = document.createElement("p");
  element.className = "phone-note";
  element.textContent = text;
  return element;
}

function checkbox(text: string) {
  const label = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  label.append(box, ` ${text}`);
  return { label, box };
}
