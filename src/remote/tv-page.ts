import qrcode from "qrcode-generator";
import { newCode, reconnect, startTv, stopTv, type TvStatus, tvStatus, watchTv } from "./tv";

const SVG = "http://www.w3.org/2000/svg";

/** The phone's address with the code in it, so scanning it pairs at once. */
export function phoneLink(status: TvStatus): string | undefined {
  const base = status.address ?? location.origin;
  return status.code ? `${base}/#/remote/${status.code}` : undefined;
}

/** A QR code drawn as one SVG path, dark squares on white. */
export function qrSvg(text: string): SVGSVGElement {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const count = qr.getModuleCount();
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("viewBox", `-2 -2 ${count + 4} ${count + 4}`);
  svg.setAttribute("class", "tv-qr");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `QR code for ${text}`);
  let d = "";
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (qr.isDark(row, column)) d += `M${column} ${row}h1v1h-1z`;
    }
  }
  const background = document.createElementNS(SVG, "rect");
  for (const [k, v] of Object.entries({ x: -2, y: -2, width: count + 4, height: count + 4 })) {
    background.setAttribute(k, String(v));
  }
  background.setAttribute("fill", "#fff");
  const path = document.createElementNS(SVG, "path");
  path.setAttribute("d", d);
  path.setAttribute("fill", "#3b3346");
  svg.append(background, path);
  return svg;
}

/**
 * #/tv: this screen becomes the TV. It shows how a phone pairs with it, and waits for a
 * press on the TV itself, which browsers need before a page may make sounds.
 */
export function tvPage(signal: AbortSignal): HTMLElement {
  startTv();
  const root = document.createElement("section");
  root.className = "page tv-page";
  const heading = document.createElement("h1");
  heading.textContent = "Phone remote";
  const body = document.createElement("div");
  body.className = "tv-pair";
  const start = document.createElement("button");
  start.type = "button";
  start.className = "tv-start";
  start.textContent = "Press OK to start";
  start.addEventListener("click", () => {
    location.hash = "#/";
  });
  root.append(heading, body, start);
  queueMicrotask(() => start.focus());

  watchTv((status) => {
    body.replaceChildren(...pairing(status, "large"));
  }, signal);
  return root;
}

/** How to pair, for the TV page and the menu. */
function pairing(status: TvStatus, size: "large" | "small"): HTMLElement[] {
  const line = (text: string, className = "") => {
    const p = document.createElement("p");
    p.textContent = text;
    if (className) p.className = className;
    return p;
  };
  if (!status.connected || !status.code) {
    return [
      line("Looking for the remote server…"),
      line(
        "This needs the games served by `make serve` (see the README). Played from plain files, there is no remote.",
        "tv-note",
      ),
    ];
  }
  const link = phoneLink(status) as string;
  const parts: HTMLElement[] = [];
  if (size === "large") {
    const qr = document.createElement("div");
    qr.className = "tv-qr-box";
    qr.append(qrSvg(link));
    parts.push(qr);
  }
  const how = document.createElement("div");
  how.className = "tv-how";
  how.append(
    line(size === "large" ? "Scan with the phone, or open" : "On the phone, open"),
    line(`${status.address ?? location.origin}/#/remote`, "tv-url"),
    line("and type"),
    line(status.code, "tv-code"),
    line(
      status.phones === 0
        ? "No phone yet"
        : status.phones === 1
          ? "1 phone connected"
          : `${status.phones} phones connected`,
      "tv-phones",
    ),
  );
  parts.push(how);
  return parts;
}

/** The remote's part of the adult's menu on the TV. */
export function tvMenu(signal: AbortSignal): HTMLElement {
  const root = document.createElement("div");
  root.className = "settings tv-menu";
  const info = document.createElement("div");
  const buttons = document.createElement("div");
  buttons.className = "drawer-buttons";
  const button = (label: string, onClick: () => void) => {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.addEventListener("click", () => {
      onClick();
      element.blur();
    });
    return element;
  };
  buttons.append(
    button("Show the QR code", () => {
      location.hash = "#/tv";
    }),
    button("New code", newCode),
    button("Stop the remote", () => {
      stopTv();
      location.hash = "#/";
    }),
  );
  root.append(info, buttons);
  watchTv((status) => info.replaceChildren(...pairing(status, "small")), signal);
  return root;
}

/** Covers the screen when another screen took over as the TV. */
export function replacedCover(signal: AbortSignal): HTMLElement {
  const cover = document.createElement("div");
  cover.className = "tv-replaced";
  const text = document.createElement("p");
  text.textContent = "The games are on another screen now.";
  const again = document.createElement("button");
  again.type = "button";
  again.textContent = "Play here";
  again.addEventListener("click", reconnect);
  cover.append(text, again);
  watchTv((status) => {
    cover.hidden = !status.replaced;
  }, signal);
  cover.hidden = !tvStatus().replaced;
  return cover;
}
