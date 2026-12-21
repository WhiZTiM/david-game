/** The vacuum cleaner's hum, made in code: soft noise that swells and fades. */
export function hum(context: AudioContext, seconds = 1.6): void {
  const now = context.currentTime + 0.02;
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(260, now);
  filter.frequency.linearRampToValueAtTime(520, now + seconds * 0.4);
  filter.frequency.linearRampToValueAtTime(300, now + seconds);
  filter.Q.value = 1.4;
  const gain = context.createGain();
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.35, now + 0.2);
  gain.gain.setValueAtTime(0.35, now + seconds - 0.4);
  gain.gain.linearRampToValueAtTime(0, now + seconds);
  noise.connect(filter).connect(gain).connect(context.destination);
  noise.start(now);
  noise.stop(now + seconds);
}
