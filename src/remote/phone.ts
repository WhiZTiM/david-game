import { svgAsset } from "../lib/assets";
import { groupControls, type Pair } from "../lib/controls";
import type { AdultAction } from "../lib/input";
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
    status.title = status.textContent;
    notStarted.hidden = !paired || !screen || screen.started;
    games.hidden = !paired || !screen || Boolean(screen.game);
    game.hidden = !paired || !screen?.game;
    settings.hidden = !paired || !screen;
    root.dataset.game = screen?.game?.id ?? "";
    // In a game, the status, the reminder and the settings move into the scrolling
    // middle and the top bar, so nothing above the docked buttons can push them.
    const playing = !game.hidden;
    root.dataset.view = playing ? "game" : "list";
    if (playing) {
      if (status.parentElement !== bar) bar.insertBefore(status, goBack);
      if (notStarted.parentElement !== middle) steppers.after(notStarted);
      if (settings.parentElement !== middle) middle.append(settings);
    } else {
      if (status.parentElement !== root) root.prepend(status);
      if (notStarted.parentElement !== root) games.before(notStarted);
      if (settings.parentElement !== root) root.append(settings);
    }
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
    built = { controls: "", child: "", options: "" };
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

  // The game view: a top bar, a middle that scrolls, and a dock at the bottom. The
  // dock holds the adult's main row (back, again, next) and the child's row, which the
  // game shapes: one big key, the things on the TV by name, or Left, Middle and Right.
  // The bar and the dock keep their size during a game, so the buttons stay where the
  // thumb remembers them. Each part is rebuilt only when it changes.
  const title = document.createElement("h2");
  const goBack = button("Games", () => {
    // A mistaken tap must not end the game: the first tap asks, the second leaves.
    if (goBack.dataset.confirm === "true") {
      send({ kind: "go" });
      return;
    }
    goBack.dataset.confirm = "true";
    goBack.textContent = "Leave?";
    setTimeout(resetGoBack, 3000);
  });
  goBack.classList.add("phone-leave");
  const resetGoBack = () => {
    delete goBack.dataset.confirm;
    goBack.textContent = "Games";
  };
  const bar = document.createElement("div");
  bar.className = "phone-bar";
  bar.append(title, goBack);

  const levelRow = stepper("Level");
  const roundRow = stepper("Round");
  const steppers = document.createElement("div");
  steppers.className = "phone-steppers";
  steppers.append(levelRow.root, roundRow.root);

  const ask = document.createElement("p");
  ask.className = "phone-ask";
  const labels = document.createElement("p");
  labels.className = "phone-labels";
  const prompt = document.createElement("div");
  prompt.className = "phone-prompt";
  prompt.append(ask, labels);
  const middle = document.createElement("div");
  middle.className = "phone-middle";
  middle.append(steppers, prompt);

  const main = document.createElement("div");
  main.className = "phone-main";
  const child = document.createElement("div");
  child.className = "phone-child";
  const dock = document.createElement("div");
  dock.className = "phone-dock";
  dock.append(main, child);
  game.append(bar, middle, dock);

  let built = { controls: "", child: "", options: "" };

  function showGame(state: ScreenState): void {
    if (!state.game) return;
    title.textContent = state.game.title;
    title.title = state.game.title;
    ask.textContent = state.prompt?.ask ?? "";
    // The level is in its stepper already.
    labels.textContent = (state.prompt?.labels ?? [])
      .filter((label) => !/^(Level|Niveau) \d/.test(label))
      .join(" · ");
    levelRow.say(state.status.level ?? "");
    roundRow.say(state.status.round ?? "");

    const shape = {
      controls: JSON.stringify([state.game.id, state.controls]),
      child: JSON.stringify([state.game.childKey, state.picks]),
      options: JSON.stringify(state.options),
    };
    if (shape.controls !== built.controls) {
      resetGoBack();
      const groups = groupControls(state.controls);
      main.replaceChildren(
        ...groups.main.map(([label, action]) => {
          const control = button(label, () => send({ kind: "adult", action }));
          control.dataset.action = action;
          return control;
        }),
      );
      main.dataset.count = String(groups.main.length);
      levelRow.set(groups.level, (action) => send({ kind: "adult", action }));
      roundRow.set(groups.round, (action) => send({ kind: "adult", action }));
      steppers.hidden = [...groups.level, ...groups.round].every((each) => !each);
    }
    if (shape.child !== built.child) showChild(state);
    if (shape.options !== built.options) showOptions(state.options);
    built = shape;
  }

  function showChild(state: ScreenState): void {
    const childKey = state.game?.childKey;
    if (childKey) {
      const key = button(childKey, () => send({ kind: "child", side: "middle" }));
      key.dataset.side = "middle";
      key.classList.add("phone-one");
      child.replaceChildren(key);
      child.dataset.count = "1";
      return;
    }
    if (state.picks.length > 0 && state.picks.length <= 3) {
      // The things on the TV, by name, in the same order left to right.
      const sides = state.picks.length === 3 ? SIDES : [SIDES[0], SIDES[2]];
      child.replaceChildren(
        ...state.picks.map((name, index) => {
          const [side, hint] = sides[index] ?? SIDES[1] ?? ["middle", ""];
          const pick = button("", () => send({ kind: "pick", index }));
          pick.dataset.pick = String(index);
          pick.dataset.side = side;
          const where = document.createElement("span");
          where.className = "phone-where";
          where.textContent = hint;
          const what = document.createElement("span");
          what.className = "phone-what";
          what.textContent = name.replace(/^./, (first) => first.toUpperCase());
          pick.append(where, what);
          return pick;
        }),
      );
      child.dataset.count = String(state.picks.length);
      return;
    }
    child.replaceChildren(
      ...SIDES.map(([side, label]) => {
        const press = button(label, () => send({ kind: "child", side }));
        press.dataset.side = side;
        return press;
      }),
    );
    child.dataset.count = "pad";
  }

  // The game's own options, at the top of the folded-away settings.
  const options = document.createElement("div");
  function showOptions(list: ScreenState["options"]): void {
    if (list.length === 0) {
      options.replaceChildren();
      return;
    }
    const form = document.createElement("div");
    form.className = "phone-options";
    for (const option of list) {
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
      form.append(label);
    }
    options.replaceChildren(heading("This game"), form);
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
  summary.textContent = "⚙ Settings";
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
  settings.append(summary, options, heading("Every game"), form, forget);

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
  element.addEventListener("click", () => {
    navigator.vibrate?.(12); // a small tap to feel, where the phone allows it
    onClick();
  });
  return element;
}

/** A row such as Level: −, its name, +. Each button does an adult action. */
function stepper(name: string) {
  const root = document.createElement("div");
  root.className = "phone-stepper";
  root.dataset.stepper = name.toLowerCase();
  const label = document.createElement("span");
  label.className = "phone-stepper-name";
  label.textContent = name;
  const value = document.createElement("span");
  value.className = "phone-stepper-value";
  root.append(label, value);
  return {
    root,
    say: (text: string) => {
      value.textContent = text;
    },
    set: (controls: Pair, press: (action: AdultAction) => void) => {
      root.hidden = controls.every((each) => !each);
      root.querySelectorAll("button").forEach((each) => {
        each.remove();
      });
      const [down, up] = controls;
      const make = (control: [string, AdultAction] | undefined, symbol: string) => {
        const element = button(symbol, () => control && press(control[1]));
        element.disabled = !control;
        if (control) {
          element.setAttribute("aria-label", control[0]);
          element.dataset.action = control[1];
        }
        return element;
      };
      const isLevel = name === "Level";
      value.before(make(down, isLevel ? "−" : "⇤"));
      value.after(make(up, isLevel ? "+" : "⇥"));
    },
  };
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
