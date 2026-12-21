/**
 * A WebSocket to the remote server that comes back by itself: after the Wi-Fi drops, the
 * TV wakes up, or the server restarts. `hello` is sent each time it connects.
 */
export interface Link {
  send(message: object): void;
  readonly connected: boolean;
  close(): void;
}

export function serverUrl(): string {
  return `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`;
}

export function connect(options: {
  hello: () => object;
  onMessage: (message: unknown) => void;
  onStatus?: (connected: boolean) => void;
}): Link {
  let socket: WebSocket | undefined;
  let closed = false;
  let wait = 500;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    if (closed) return;
    const current = new WebSocket(serverUrl());
    socket = current;
    current.addEventListener("open", () => {
      wait = 500;
      current.send(JSON.stringify(options.hello()));
      options.onStatus?.(true);
    });
    current.addEventListener("message", (event) => {
      try {
        options.onMessage(JSON.parse(String(event.data)));
      } catch {
        // Not JSON: ignore it.
      }
    });
    current.addEventListener("close", () => {
      if (socket !== current) return;
      socket = undefined;
      options.onStatus?.(false);
      if (closed) return;
      timer = setTimeout(open, wait);
      wait = Math.min(wait * 2, 10_000);
    });
  };

  // Back from sleep or a hidden tab: try again at once.
  const wake = () => {
    if (document.visibilityState !== "visible" || socket || closed) return;
    clearTimeout(timer);
    wait = 500;
    open();
  };
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  open();

  return {
    send(message) {
      if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    },
    get connected() {
      return socket?.readyState === WebSocket.OPEN;
    },
    close() {
      closed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      socket?.close();
      socket = undefined;
    },
  };
}
