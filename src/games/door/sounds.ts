import type { Noise } from "./content";

/**
 * Plays the door's sounds made in code: the phone's ring, the keys' jingle, the vacuum
 * cleaner's hum. A sound asked for while another still plays is left out, so mashing
 * the key never piles them up.
 */
export function createNoises(
  context: () => AudioContext,
  signal: AbortSignal,
): (noise: Noise) => void {
  let busyUntil = 0;
  let noiseBuffer: AudioBuffer | undefined;

  return (noise) => {
    if (signal.aborted) return;
    const made = context();
    const now = made.currentTime + 0.02;
    if (now < busyUntil) return;
    if (!noiseBuffer || noiseBuffer.sampleRate !== made.sampleRate) noiseBuffer = white(made);
    busyUntil = now + SOUNDS[noise](made, now, noiseBuffer);
  };
}

/** Each sound starts at `at` and returns how long it lasts, in seconds. */
type Maker = (context: AudioContext, at: number, noise: AudioBuffer) => number;

const SOUNDS: Record<Noise, Maker> = {
  /** Ring ring: two bursts of a quick two-note trill. */
  ring: (context, at) => {
    for (const start of [0, 0.7]) {
      for (let i = 0; i < 10; i++) {
        tone(context, i % 2 ? 1320 : 1660, at + start + i * 0.045, 0.05, 0.07, "triangle");
      }
    }
    return 1.2;
  },
  /** Little metal tinkles, close together. */
  jingle: (context, at) => {
    const pitches = [3100, 4200, 2600, 3800, 2900, 4500, 3300, 2700, 4000];
    pitches.forEach((pitch, i) => {
      const when = at + i * 0.07 + (i % 3) * 0.02;
      tone(context, pitch, when, 0.25, 0.05, "sine");
      tone(context, pitch * 1.5, when, 0.12, 0.02, "sine");
    });
    return 0.9;
  },
  /** A low motor hum that swells and fades. */
  hum: (context, at) => {
    hum(context, at, 1.8);
    return 1.8;
  },
  /** The hum, with air rushing in, rising. */
  suck: (context, at, buffer) => {
    hum(context, at, 2);
    rush(context, buffer, at + 0.1, 1.6, [500, 2400], 0.12);
    return 2;
  },
  /** One soft puff of air. */
  puff: (context, at, buffer) => {
    rush(context, buffer, at, 0.45, [900, 300], 0.35);
    return 0.5;
  },
  /** Stomp, stomp: heavy low thumps, in time with the march. */
  stomp: (context, at, buffer) => {
    for (let i = 0; i < 4; i++) {
      const when = at + 0.75 + i * 0.755; // each time a foot comes down
      thump(context, when);
      rush(context, buffer, when, 0.15, [300, 150], 0.15);
    }
    return 3.4;
  },
  /** A rising twinkle of high bell notes. */
  sparkle: (context, at) => {
    [1568, 2093, 2637, 3136, 2637, 3136].forEach((pitch, i) => {
      tone(context, pitch, at + i * 0.11, 0.6, 0.06, "sine");
    });
    return 1.1;
  },
  /** A soft whoosh that rises and falls, for spinning round. */
  whoosh: (context, at, buffer) => {
    rush(context, buffer, at, 1.1, [300, 1500, 300], 0.25);
    return 1.1;
  },
};

/** A struck note that fades away. */
function tone(
  context: AudioContext,
  pitch: number,
  at: number,
  length: number,
  level: number,
  type: OscillatorType,
): void {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
  gain.connect(context.destination);
  const osc = context.createOscillator();
  osc.type = type;
  osc.frequency.value = pitch;
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + length + 0.05);
}

/** A motor: a low buzz through a soft filter, swelling in and fading out. */
function hum(context: AudioContext, at: number, length: number): void {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.09, at + 0.25);
  gain.gain.setValueAtTime(0.09, at + length - 0.35);
  gain.gain.linearRampToValueAtTime(0, at + length);
  const filter = context.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 700;
  filter.connect(gain).connect(context.destination);
  for (const pitch of [98, 147]) {
    const osc = context.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(pitch * 0.8, at);
    osc.frequency.linearRampToValueAtTime(pitch, at + 0.3);
    osc.connect(filter);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }
}

/** Air: filtered noise whose pitch glides through `sweep`, in hertz. */
function rush(
  context: AudioContext,
  buffer: AudioBuffer,
  at: number,
  length: number,
  sweep: number[],
  level: number,
): void {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.2;
  sweep.forEach((pitch, i) => {
    const when = at + (length * i) / Math.max(1, sweep.length - 1);
    if (i === 0) filter.frequency.setValueAtTime(pitch, when);
    else filter.frequency.exponentialRampToValueAtTime(pitch, when);
  });
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(level, at + Math.min(0.1, length / 3));
  gain.gain.linearRampToValueAtTime(0, at + length);
  source.connect(filter).connect(gain).connect(context.destination);
  source.start(at);
  source.stop(at + length + 0.05);
}

/** A heavy footstep: a low note that drops fast. */
function thump(context: AudioContext, at: number): void {
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(0.4, at + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, at + 0.3);
  gain.connect(context.destination);
  const osc = context.createOscillator();
  osc.frequency.setValueAtTime(110, at);
  osc.frequency.exponentialRampToValueAtTime(40, at + 0.25);
  osc.connect(gain);
  osc.start(at);
  osc.stop(at + 0.35);
}

/** One second of white noise, looped for air sounds. Made without `Math.random`. */
function white(context: AudioContext): AudioBuffer {
  const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 1;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  return buffer;
}
