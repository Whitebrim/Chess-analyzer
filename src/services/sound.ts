export type SoundEvent = 'move' | 'capture' | 'check' | 'castle' | 'promote' | 'end';

type SampleKey = 'move' | 'capture' | 'notify';

const SAMPLE_URLS: Record<SampleKey, string> = {
  move: 'sound/Move.mp3',
  capture: 'sound/Capture.mp3',
  notify: 'sound/GenericNotify.mp3',
};

let ctx: AudioContext | null = null;
const rawBytes = new Map<SampleKey, ArrayBuffer>();
const rawFetching = new Map<SampleKey, Promise<ArrayBuffer | null>>();
const buffers = new Map<SampleKey, AudioBuffer>();
const decoding = new Map<SampleKey, Promise<AudioBuffer | null>>();
let lastPlayedAt = 0;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) {
    try {
      ctx = new AC();
    } catch {
      return null;
    }
  }
  return ctx;
}

function fetchRaw(key: SampleKey): Promise<ArrayBuffer | null> {
  const cached = rawBytes.get(key);
  if (cached) return Promise.resolve(cached);
  const inflight = rawFetching.get(key);
  if (inflight) return inflight;

  const p = fetch(SAMPLE_URLS[key])
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
    .then((ab) => {
      rawBytes.set(key, ab);
      return ab;
    })
    .catch(() => null)
    .finally(() => {
      rawFetching.delete(key);
    });

  rawFetching.set(key, p);
  return p;
}

function loadSample(key: SampleKey, ac: AudioContext): Promise<AudioBuffer | null> {
  const cached = buffers.get(key);
  if (cached) return Promise.resolve(cached);
  const inflight = decoding.get(key);
  if (inflight) return inflight;

  const p = fetchRaw(key)
    .then((ab) => (ab ? ac.decodeAudioData(ab.slice(0)) : null))
    .then((buf) => {
      if (buf) buffers.set(key, buf);
      return buf;
    })
    .catch(() => null)
    .finally(() => {
      decoding.delete(key);
    });

  decoding.set(key, p);
  return p;
}

function trigger(key: SampleKey, volume: number, delaySec = 0) {
  const ac = audio();
  if (!ac) return;

  const startBuf = (buf: AudioBuffer | null) => {
    if (!buf) return;
    const play = () => {
      try {
        const src = ac.createBufferSource();
        src.buffer = buf;
        const gain = ac.createGain();
        gain.gain.value = volume;
        src.connect(gain);
        gain.connect(ac.destination);
        src.start(ac.currentTime + delaySec);
      } catch {
        /* ignore */
      }
    };
    if (ac.state === 'suspended') {
      ac.resume().then(play).catch(() => {});
    } else {
      play();
    }
  };

  const cached = buffers.get(key);
  if (cached) {
    startBuf(cached);
  } else {
    loadSample(key, ac).then(startBuf);
  }
}

/** Prefetch MP3 bytes silently without instantiating AudioContext before a user gesture. */
export function preloadSounds(): void {
  if (typeof window === 'undefined') return;
  fetchRaw('move');
  fetchRaw('capture');
  fetchRaw('notify');
}

export function playSound(event: SoundEvent, enabled: boolean): void {
  if (!enabled) return;
  const now = performance.now();
  if (now - lastPlayedAt < 40) return;
  lastPlayedAt = now;

  switch (event) {
    case 'capture':
      trigger('capture', 0.56);
      break;
    case 'castle':
      trigger('move', 0.52, 0);
      trigger('move', 0.44, 0.085);
      break;
    case 'check':
      trigger('capture', 0.48);
      break;
    case 'end':
      trigger('move', 0.5, 0);
      trigger('notify', 0.25, 0.08);
      break;
    case 'promote':
    case 'move':
    default:
      trigger('move', 0.54);
      break;
  }
}
