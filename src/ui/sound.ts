let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (ctx === null) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
    } catch {
      return null;
    }
  }
  return ctx;
}

function tone(freq: number, duration: number, type: OscillatorType, gain: number): void {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') {
    void c.resume();
  }
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.linearRampToValueAtTime(gain, c.currentTime + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  osc.connect(g);
  g.connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + duration + 0.03);
}

export type SoundName =
  | 'card'
  | 'deal'
  | 'tap'
  | 'bet'
  | 'accept'
  | 'run'
  | 'win'
  | 'lose'
  | 'coin';

export function playSound(name: SoundName, enabled: boolean): void {
  if (!enabled) return;
  switch (name) {
    case 'card':
      tone(320, 0.08, 'triangle', 0.05);
      break;
    case 'deal':
      tone(420, 0.06, 'triangle', 0.04);
      break;
    case 'tap':
      tone(520, 0.05, 'square', 0.03);
      break;
    case 'bet':
      tone(660, 0.12, 'square', 0.05);
      window.setTimeout(() => tone(880, 0.12, 'square', 0.05), 110);
      break;
    case 'accept':
      tone(520, 0.1, 'triangle', 0.05);
      window.setTimeout(() => tone(780, 0.14, 'triangle', 0.05), 100);
      break;
    case 'run':
      tone(300, 0.14, 'sawtooth', 0.05);
      window.setTimeout(() => tone(200, 0.18, 'sawtooth', 0.05), 120);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => {
        window.setTimeout(() => tone(f, 0.18, 'triangle', 0.06), i * 110);
      });
      break;
    case 'lose':
      [440, 370, 294].forEach((f, i) => {
        window.setTimeout(() => tone(f, 0.22, 'sawtooth', 0.05), i * 140);
      });
      break;
    case 'coin':
      tone(880, 0.09, 'triangle', 0.05);
      window.setTimeout(() => tone(1320, 0.14, 'triangle', 0.05), 80);
      break;
  }
}