export type SoundEvent =
  | 'move'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'brilliant'
  | 'blunder'
  | 'end';

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

function tone(
  ac: AudioContext,
  freq: number,
  endFreq: number,
  dur: number,
  gain: number,
  type: OscillatorType = 'triangle',
  delay = 0,
) {
  const now = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain, now + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(now);
  osc.stop(now + dur + 0.01);
}

function clickNoise(ac: AudioContext, dur: number, gain: number, bandFreq: number, delay = 0) {
  const now = ac.currentTime + delay;
  const bufSize = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, bufSize, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < bufSize; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp((-i / bufSize) * 8);
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = bandFreq;
  filter.Q.value = 1.4;
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, now);
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start(now);
}

export function playSound(event: SoundEvent, enabled: boolean): void {
  if (!enabled) return;
  const ac = audio();
  if (!ac) return;

  switch (event) {
    case 'move':
      tone(ac, 230, 110, 0.055, 0.14, 'triangle');
      clickNoise(ac, 0.035, 0.12, 950);
      break;
    case 'capture':
      tone(ac, 310, 95, 0.075, 0.2, 'triangle');
      clickNoise(ac, 0.055, 0.22, 1400);
      break;
    case 'castle':
      tone(ac, 220, 110, 0.05, 0.14, 'triangle', 0);
      clickNoise(ac, 0.035, 0.12, 950, 0);
      tone(ac, 260, 130, 0.055, 0.14, 'triangle', 0.08);
      clickNoise(ac, 0.035, 0.12, 1100, 0.08);
      break;
    case 'check':
      tone(ac, 540, 420, 0.11, 0.16, 'sine');
      tone(ac, 810, 620, 0.12, 0.1, 'triangle', 0.02);
      break;
    case 'promote':
      tone(ac, 440, 554, 0.09, 0.13, 'sine', 0);
      tone(ac, 659, 880, 0.14, 0.14, 'sine', 0.07);
      break;
    case 'brilliant':
      tone(ac, 587, 587, 0.12, 0.11, 'sine', 0);
      tone(ac, 880, 880, 0.16, 0.12, 'sine', 0.07);
      tone(ac, 1175, 1175, 0.22, 0.1, 'sine', 0.14);
      break;
    case 'blunder':
      tone(ac, 185, 125, 0.18, 0.16, 'sawtooth', 0);
      break;
    case 'end':
      tone(ac, 392, 392, 0.15, 0.12, 'sine', 0);
      tone(ac, 523, 523, 0.25, 0.13, 'sine', 0.12);
      break;
  }
}
