// Small table sounds made on the spot, so there's nothing to download and they work offline.
export type Sound = 'draw' | 'land' | 'cast' | 'attack' | 'hit' | 'die' | 'turn' | 'end';
let ctx: AudioContext | undefined, noise: AudioBuffer | undefined;

/** Phones only allow sound after a touch, so call this from one. */
export function wakeSound() {
  try { ctx ??= new AudioContext(); if (ctx.state !== 'running') void ctx.resume(); } catch { /* No sound here. */ }
}
function tone(from: number, to: number, at: number, long: number, loud: number, type: OscillatorType = 'sine') {
  const c = ctx!, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + long + 0.02);
}
function rustle(from: number, to: number, at: number, long: number, loud: number) {
  const c = ctx!; if (!noise) { noise = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
  s.buffer = noise; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(loud, t + long * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  s.connect(f).connect(g).connect(c.destination); s.start(t); s.stop(t + long + 0.02);
}
export function sound(what: Sound) {
  if (ctx?.state !== 'running') return;
  if (what === 'draw') rustle(2600, 5200, 0, 0.14, 0.10);
  else if (what === 'land') { rustle(900, 300, 0, 0.12, 0.16); tone(150, 70, 0.02, 0.18, 0.22); }
  else if (what === 'cast') { rustle(1200, 4200, 0, 0.4, 0.05); tone(392, 396, 0, 0.5, 0.07, 'triangle'); tone(587, 590, 0.09, 0.6, 0.06, 'triangle'); }
  else if (what === 'attack') rustle(500, 2600, 0, 0.3, 0.16);
  else if (what === 'hit') { rustle(1600, 200, 0, 0.16, 0.22); tone(130, 45, 0, 0.26, 0.34); }
  else if (what === 'die') { rustle(1800, 250, 0.05, 0.5, 0.09); tone(220, 90, 0.05, 0.45, 0.06, 'triangle'); }
  else if (what === 'turn') tone(523, 526, 0, 0.45, 0.05, 'triangle');
  else for (const [i, f] of [262, 330, 392, 523].entries()) tone(f, f * 1.003, i * 0.12, 1.2, 0.08, 'triangle');
}
