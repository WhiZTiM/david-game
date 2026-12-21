import {
  type FromTv,
  parseFromPhone,
  parseFromTv,
  parseHello,
  type ScreenState,
  type ToPhone,
  type ToTv,
} from "../src/remote/protocol.ts";

/** One open connection, a TV or a phone. */
export interface Peer {
  send(text: string): void;
  close(): void;
}

export interface HubOptions {
  /** A new 4-digit pairing code. */
  newCode: () => string;
  /** A new secret for a paired phone. */
  newToken: () => string;
  /** The server's addresses on the network, for the link shown on the TV. */
  hosts: () => string[];
  /** The address phones open, if the server is behind a proxy. */
  publicUrl?: string;
  now?: () => number;
}

/** Wrong codes allowed per minute, from all phones together, before pairing pauses. */
const TRIES_PER_MINUTE = 10;
/** Paired phones remembered. The oldest is forgotten first. */
const MAX_TOKENS = 20;

/**
 * Connects one TV with the phones that control it. The TV shows a code; a phone that
 * sends the code gets a token, and with it may send input to the TV. Everything lives
 * in memory: restarting the server means pairing again.
 */
export class Hub {
  private code: string;
  private readonly tokens = new Set<string>();
  private tv: Peer | undefined;
  private screen: ScreenState | null = null;
  private readonly phones = new Map<Peer, boolean>();
  private failures: number[] = [];
  private readonly options: HubOptions;

  constructor(options: HubOptions) {
    this.options = options;
    this.code = options.newCode();
  }

  get pairingCode(): string {
    return this.code;
  }

  /** A new connection. Its first message says whether it is the TV or a phone. */
  join(peer: Peer): { receive: (text: string) => void; leave: () => void } {
    let role: "tv" | "phone" | undefined;
    return {
      receive: (text) => {
        if (!role) {
          const hello = parseHello(text);
          if (hello === "tv") {
            role = "tv";
            this.tvJoined(peer);
          } else if (hello) {
            role = "phone";
            this.phoneJoined(peer, hello.type === "phone" ? hello.token : undefined);
          } else peer.close();
          return;
        }
        if (role === "tv") {
          const message = parseFromTv(text);
          if (message && this.tv === peer) this.fromTv(message);
        } else this.fromPhone(peer, text);
      },
      leave: () => {
        if (role === "tv" && this.tv === peer) {
          this.tv = undefined;
          this.screen = null;
          this.toPhones({ type: "screen", state: null });
        }
        if (role === "phone") {
          const wasPaired = this.phones.get(peer);
          this.phones.delete(peer);
          if (wasPaired) this.sendCode();
        }
      },
    };
  }

  private tvJoined(peer: Peer): void {
    // One TV: a new one takes over, and the old one says so.
    if (this.tv) {
      send(this.tv, { type: "replaced" } satisfies ToTv);
      this.tv.close();
    }
    this.tv = peer;
    this.sendCode();
  }

  private fromTv(message: FromTv): void {
    if (message.type === "state") {
      this.screen = message.state;
      this.toPhones({ type: "screen", state: this.screen });
    }
    if (message.type === "new-code") {
      this.code = this.options.newCode();
      this.tokens.clear();
      for (const phone of this.phones.keys()) {
        this.phones.set(phone, false);
        send(phone, { type: "unpaired", reason: "code-changed" } satisfies ToPhone);
      }
      this.sendCode();
    }
  }

  private phoneJoined(peer: Peer, token: string | undefined): void {
    const paired = token !== undefined && this.tokens.has(token);
    this.phones.set(peer, paired);
    if (paired) {
      send(peer, { type: "paired", token } satisfies ToPhone);
      send(peer, { type: "screen", state: this.screen } satisfies ToPhone);
      this.sendCode();
    } else send(peer, { type: "unpaired", reason: "new" } satisfies ToPhone);
  }

  private fromPhone(peer: Peer, text: string): void {
    const message = parseFromPhone(text);
    if (!message) return;
    if (message.type === "pair") {
      this.pair(peer, message.code);
      return;
    }
    if (message.type !== "input") return;
    if (!this.phones.get(peer)) {
      send(peer, { type: "unpaired", reason: "new" } satisfies ToPhone);
      return;
    }
    if (this.tv) send(this.tv, { type: "input", input: message.input } satisfies ToTv);
  }

  private pair(peer: Peer, code: string): void {
    const now = this.options.now?.() ?? Date.now();
    this.failures = this.failures.filter((at) => now - at < 60_000);
    if (this.failures.length >= TRIES_PER_MINUTE) {
      send(peer, { type: "unpaired", reason: "too-many-tries" } satisfies ToPhone);
      return;
    }
    if (code !== this.code) {
      this.failures.push(now);
      send(peer, { type: "unpaired", reason: "wrong-code" } satisfies ToPhone);
      return;
    }
    const token = this.options.newToken();
    this.tokens.add(token);
    for (const old of this.tokens) {
      if (this.tokens.size <= MAX_TOKENS) break;
      this.tokens.delete(old);
    }
    this.phones.set(peer, true);
    send(peer, { type: "paired", token } satisfies ToPhone);
    send(peer, { type: "screen", state: this.screen } satisfies ToPhone);
    this.sendCode();
  }

  /** Tells the TV its code, where phones can find it, and how many are paired. */
  private sendCode(): void {
    if (!this.tv) return;
    const phones = [...this.phones.values()].filter(Boolean).length;
    send(this.tv, {
      type: "code",
      code: this.code,
      hosts: this.options.hosts(),
      ...(this.options.publicUrl ? { publicUrl: this.options.publicUrl } : {}),
      phones,
    } satisfies ToTv);
  }

  private toPhones(message: ToPhone): void {
    for (const [phone, paired] of this.phones) if (paired) send(phone, message);
  }
}

function send(peer: Peer, message: ToTv | ToPhone): void {
  peer.send(JSON.stringify(message));
}
