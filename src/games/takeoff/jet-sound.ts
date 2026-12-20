/**
 * A jet engine made in the browser, so it can follow the plane smoothly: spooling up,
 * settling at part power, roaring at take-off power, easing back for the climb, and
 * fading into the distance.
 *
 * Three layers, each shaped by the thrust:
 * - the roar: noise through a low-pass filter that opens up as thrust rises,
 * - the hiss of the exhaust: noise through a band-pass filter,
 * - the whine of the turbine fan: two slightly detuned tones whose pitch rises with thrust.
 */

/** Gains (0 to 1) and frequencies (Hz) for one moment of the engine. */
export interface JetMix {
  master: number;
  roar: number;
  roarCutoff: number;
  hiss: number;
  whine: number;
  whinePitch: number;
}

/**
 * The mix for a `thrust` from 0 (off) to 1 (take-off power), heard from `distance`
 * 0 (close by) to 1 (out of hearing).
 */
export function jetMix(thrust: number, distance: number): JetMix {
  const t = Math.min(1, Math.max(0, thrust));
  const near = 1 - Math.min(1, Math.max(0, distance));
  // Off is silent; even a little thrust is audible, as an engine starts.
  const running = Math.min(1, t / 0.08);
  return {
    master: 0.5 * running * near * near,
    roar: 0.15 + 0.85 * t * t,
    // Far away, only the low rumble carries.
    roarCutoff: (250 + 2600 * t ** 1.5) * (0.35 + 0.65 * near),
    hiss: 0.25 * t * t * near,
    whine: 0.06 + 0.06 * (1 - t),
    whinePitch: 420 + 1900 * t,
  };
}

/** Seconds over which a change in the mix eases in. */
const SMOOTH = 0.25;

export interface JetSound {
  /** Call every frame; cheap when nothing changes. */
  set: (thrust: number, distance: number) => void;
}

export function createJetSound(signal: AbortSignal): JetSound {
  let engine: ReturnType<typeof buildJet> | undefined;
  signal.addEventListener(
    "abort",
    () => void (engine?.context as AudioContext | undefined)?.close(),
  );

  return {
    set(thrust, distance) {
      if (signal.aborted) return;
      // Made on the first thrust, which follows a key press: browsers allow sound then.
      if (!engine) {
        if (thrust <= 0) return;
        engine = buildJet(new AudioContext());
      }
      const context = engine.context as AudioContext;
      if (context.state === "suspended") void context.resume();
      engine.apply(jetMix(thrust, distance), context.currentTime);
    },
  };
}

/** The engine's sound graph on `context`; `apply` eases it to a mix from time `at`. */
export function buildJet(context: BaseAudioContext) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  // Two seconds of white noise, looped, feeds both the roar and the hiss.
  const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;

  const roarFilter = context.createBiquadFilter();
  roarFilter.type = "lowpass";
  roarFilter.Q.value = 0.7;
  const roar = context.createGain();
  noise.connect(roarFilter).connect(roar).connect(master);

  const hissFilter = context.createBiquadFilter();
  hissFilter.type = "bandpass";
  hissFilter.frequency.value = 3500;
  hissFilter.Q.value = 0.8;
  const hiss = context.createGain();
  noise.connect(hissFilter).connect(hiss).connect(master);

  // Softened so the whine sings rather than buzzes.
  const whineFilter = context.createBiquadFilter();
  whineFilter.type = "lowpass";
  whineFilter.frequency.value = 2500;
  const whine = context.createGain();
  whineFilter.connect(whine).connect(master);
  const tones = [0, 1].map(() => {
    const tone = context.createOscillator();
    tone.type = "triangle";
    tone.connect(whineFilter);
    tone.start();
    return tone;
  });

  noise.start();
  const apply = (mix: JetMix, at: number) => {
    const ease = (param: AudioParam, value: number) => param.setTargetAtTime(value, at, SMOOTH);
    ease(master.gain, mix.master);
    ease(roar.gain, mix.roar);
    ease(roarFilter.frequency, mix.roarCutoff);
    ease(hiss.gain, mix.hiss);
    ease(whine.gain, mix.whine);
    for (const [i, tone] of tones.entries()) ease(tone.frequency, mix.whinePitch * (1 + i * 0.012));
  };
  return { context, apply };
}
