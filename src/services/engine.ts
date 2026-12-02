import type { EngineKind, EngineLine, EnginePref, EvalRecord, PackedEval, PresetKey } from '../core/types';

export const ENGINES = {
  full: {
    js: 'engine/stockfish-19-single.js',
    base: 'engine/sf19-full-',
    parts: 7,
    size: 99169054,
    key: 'sf19-full-99169054',
    label: 'Stockfish 19',
    mb: 99,
  },
  lite: {
    js: 'engine/stockfish-19-lite-single.js',
    wasm: 'engine/stockfish-19-lite-single.wasm',
    label: 'Stockfish 19 Lite',
    mb: 2,
  },
  asm: {
    js: 'engine/stockfish-19-asm.js',
    label: 'Stockfish 19 (asm.js)',
    mb: 3,
  },
} as const;

export const PRESETS: Record<PresetKey, { depth: number; movetime: number }> = {
  fast: { depth: 12, movetime: 1200 },
  normal: { depth: 14, movetime: 2500 },
  deep: { depth: 18, movetime: 6000 },
};

export const LIVE_LIMITS = { depth: 22, movetime: 10000, mpv: 3 };
export const ENGINE_RANK: Record<string, number> = { asm: 0, lite: 1, full: 2 };

export function defaultEngine(): EnginePref {
  if (typeof navigator === 'undefined') return 'lite';
  const ua = navigator.userAgent || '';
  const ios =
    /iPhone|iPad|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  return ios || (mem && mem < 4) ? 'lite' : 'full';
}

export function packEval(r: EvalRecord): PackedEval {
  return [
    r.d,
    r.f,
    r.lim || 0,
    r.lines.map((l) => [l.cp, l.mate, l.pv.join(' ')]),
    r.e || '',
  ];
}

export function unpackEval(a: PackedEval | EvalRecord): EvalRecord {
  if (!Array.isArray(a)) return a;
  const lines: EngineLine[] = a[3].map(([cp, mate, pv]) => ({
    cp,
    mate,
    pv: pv ? pv.split(' ') : [],
  }));
  return {
    d: a[0],
    f: a[1],
    lim: a[2],
    k: lines.length,
    lines,
    e: (a[4] || '') as EngineKind | '',
  };
}

export interface SearchOptions {
  depth: number;
  movetime: number;
  mpv: number;
  expect?: number;
}

export interface SearchProgress {
  d: number;
  lines: EngineLine[];
  nps: number;
}

export interface SearchResult {
  d: number;
  lines: EngineLine[];
  cancelled: boolean;
  crashed: boolean;
}

export interface EngineSnapshot {
  ready: boolean;
  failed: boolean;
  kind: EngineKind | null;
  loading: EngineKind | null;
  progress: { loaded: number; total: number; cached: boolean } | null;
  error: string;
  fellBack: boolean;
}

interface InternalJob {
  lines: EngineLine[];
  tmp: EngineLine[];
  d: number;
  nps: number;
  cancelled: boolean;
  done: boolean;
  info: (l: string) => void;
  finish: (crashed: boolean) => void;
  cancel: () => void;
}

export class StockfishEngine {
  private worker: Worker | null = null;
  private job: InternalJob | null = null;
  private mpv = 1;
  private gen = 0;

  public ready = false;
  public failed = false;
  public kind: EngineKind | null = null;
  public name = '';
  public error = '';
  public loading: EngineKind | null = null;
  public progress: { loaded: number; total: number; cached: boolean } | null = null;
  public fellBack = false;
  public listeners = new Set<(snap: EngineSnapshot) => void>();

  snapshot(): EngineSnapshot {
    return {
      ready: this.ready,
      failed: this.failed,
      kind: this.kind,
      loading: this.loading,
      progress: this.progress ? { ...this.progress } : null,
      error: this.error,
      fellBack: this.fellBack,
    };
  }

  emit(): void {
    const snap = this.snapshot();
    for (const f of this.listeners) f(snap);
  }

  async restart(pref: EnginePref): Promise<boolean> {
    const j = this.job;
    this.job = null;
    if (j) j.finish(true);
    this.kill();
    this.mpv = 1;
    return this.start(pref);
  }

  async start(pref: EnginePref = 'lite'): Promise<boolean> {
    const gen = ++this.gen;
    this.ready = false;
    this.failed = false;
    this.kind = null;
    this.error = '';
    this.fellBack = false;
    this.progress = null;
    this.emit();

    let wasmOk = typeof WebAssembly === 'object';
    if (wasmOk) {
      try {
        await WebAssembly.compile(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0]));
      } catch {
        wasmOk = false;
      }
    }

    const kinds: EngineKind[] = !wasmOk ? ['asm'] : pref === 'full' ? ['full', 'lite', 'asm'] : ['lite', 'asm'];
    for (const k of kinds) {
      if (gen !== this.gen) return false;
      try {
        this.loading = k;
        this.progress = null;
        this.emit();
        await this.boot(k);
        if (gen !== this.gen) {
          this.kill();
          return false;
        }
        this.kind = k;
        this.ready = true;
        this.failed = false;
        this.loading = null;
        this.emit();
        return true;
      } catch (e) {
        if (gen !== this.gen) return false;
        this.error = String(e && (e as Error).message ? (e as Error).message : e);
        if (k === pref) this.fellBack = true;
        console.warn(`Engine start failed (${k}):`, this.error);
        this.kill();
      }
    }
    this.loading = null;
    this.failed = true;
    this.emit();
    return false;
  }

  kill(): void {
    try {
      if (this.worker) this.worker.terminate();
    } catch {
      /* ignore */
    }
    this.worker = null;
  }

  private boot(kind: EngineKind): Promise<void> {
    return new Promise((resolve, reject) => {
      let url: string = ENGINES[kind].js;
      if (kind === 'lite') {
        url += '#' + encodeURIComponent(new URL(ENGINES.lite.wasm, location.href).href);
      } else if (kind === 'full') {
        const E = ENGINES.full;
        url += '#' + [encodeURIComponent(new URL(E.base, location.href).href), E.parts, E.size, E.key].join(',');
      }
      let w: Worker;
      try {
        w = new Worker(url);
      } catch (e) {
        reject(e);
        return;
      }
      this.worker = w;
      let stage = 0;
      let timer = 0;
      let done = false;
      const fail = (why: string) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        reject(new Error(why));
      };
      const arm = (ms: number) => {
        clearTimeout(timer);
        timer = window.setTimeout(() => fail('engine timeout'), ms);
      };
      arm(kind === 'lite' ? 20000 : 45000);

      w.onerror = (ev) => {
        if (ev?.preventDefault) ev.preventDefault();
        fail('worker error: ' + (ev?.message || 'unknown'));
      };
      w.onmessage = (ev) => {
        const line = String(ev.data);
        if (line.startsWith('info string sfdl')) {
          const t = line.split(' ');
          if (t[3] === 'stored') return;
          this.progress = { loaded: +t[3], total: +t[4], cached: t[5] === 'cached' };
          arm(45000);
          this.emit();
          return;
        }
        if (
          stage < 2 &&
          /Aborted|CompileError|failed to asynchronously prepare wasm|both async and sync fetching|out of memory/i.test(
            line,
          )
        ) {
          fail(line.replace(/^Aborted:\s*/, ''));
          return;
        }
        if (line.startsWith('id name')) this.name = line.slice(8).trim();
        if (stage === 0 && line === 'uciok') {
          stage = 1;
          w.postMessage('setoption name Hash value 32');
          w.postMessage('isready');
        } else if (stage === 1 && line === 'readyok') {
          stage = 2;
          done = true;
          clearTimeout(timer);
          w.onmessage = (e2) => this.onLine(String(e2.data));
          w.onerror = () => this.crash();
          resolve();
        }
      };
      w.postMessage('uci');
    });
  }

  private crash(): void {
    this.ready = false;
    this.failed = true;
    this.error = 'engine stopped';
    const j = this.job;
    this.job = null;
    if (j) j.finish(true);
    this.emit();
  }

  private onLine(l: string): void {
    if (l.startsWith('info string sfdl stored')) return;
    const j = this.job;
    if (!j) return;
    if (l.startsWith('info ') && l.includes(' pv ')) j.info(l);
    else if (l.startsWith('bestmove')) {
      this.job = null;
      j.finish(false);
    }
  }

  newGame(): void {
    if (this.worker && !this.job) this.worker.postMessage('ucinewgame');
  }

  search(
    fen: string,
    { depth, movetime, mpv, expect }: SearchOptions,
    onInfo?: (p: SearchProgress) => void,
  ): { promise: Promise<SearchResult>; cancel: () => void } {
    const w = this.worker!;
    if (mpv !== this.mpv) {
      w.postMessage('setoption name MultiPV value ' + mpv);
      this.mpv = mpv;
    }
    const want = Math.max(1, Math.min(mpv, expect || mpv));
    let resolve!: (res: SearchResult) => void;
    const promise = new Promise<SearchResult>((r) => {
      resolve = r;
    });

    const job: InternalJob = {
      lines: [],
      tmp: [],
      d: 0,
      nps: 0,
      cancelled: false,
      done: false,
      info: (l: string) => {
        const t = l.split(' ');
        let d = 0;
        let k = 1;
        let cp: number | null = null;
        let mate: number | null = null;
        let bound = false;
        let nps = 0;
        let pv: string[] | null = null;
        for (let i = 1; i < t.length; i++) {
          const x = t[i];
          if (x === 'depth') d = +t[++i];
          else if (x === 'multipv') k = +t[++i];
          else if (x === 'score') {
            const kind = t[++i];
            const v = +t[++i];
            if (kind === 'cp') cp = v;
            else mate = v;
          } else if (x === 'lowerbound' || x === 'upperbound') bound = true;
          else if (x === 'nps') nps = +t[++i];
          else if (x === 'pv') {
            pv = t.slice(i + 1).filter(Boolean);
            break;
          } else if (x === 'wdl') i += 3;
          else if (
            ['seldepth', 'time', 'nodes', 'hashfull', 'tbhits', 'currmove', 'currmovenumber'].includes(x)
          ) {
            i++;
          }
        }
        if (!pv || !pv.length || bound) return;
        if (nps) job.nps = nps;
        if (k === 1) job.tmp = [];
        job.tmp[k - 1] = { cp, mate, pv };
        if (k >= want && job.tmp.filter(Boolean).length >= want) {
          job.lines = job.tmp.slice(0, want);
          job.d = d;
          onInfo?.({ d: job.d, lines: job.lines.slice(), nps: job.nps });
        }
      },
      finish: (crashed: boolean) => {
        job.done = true;
        const lines = job.lines.length ? job.lines : job.tmp.filter(Boolean);
        resolve({ d: job.d || 0, lines, cancelled: job.cancelled || crashed, crashed });
      },
      cancel: () => {
        if (!job.done && !job.cancelled) {
          job.cancelled = true;
          w.postMessage('stop');
        }
      },
    };

    this.job = job;
    w.postMessage('position fen ' + fen);
    w.postMessage(`go depth ${depth}${movetime ? ' movetime ' + Math.round(movetime) : ''}`);
    return { promise, cancel: job.cancel };
  }
}

function engineDb(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    let r: IDBOpenDBRequest;
    try {
      r = indexedDB.open('sf-engine-cache', 1);
    } catch (e) {
      rej(e);
      return;
    }
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('files')) {
        r.result.createObjectStore('files');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function readEngineCache(): Promise<{ size: number; at?: number } | null> {
  try {
    const d = await engineDb();
    return await new Promise((res) => {
      const q = d.transaction('files').objectStore('files').get(ENGINES.full.key + ':meta');
      q.onsuccess = () => res(q.result && q.result.size ? q.result : null);
      q.onerror = () => res(null);
    });
  } catch {
    return null;
  }
}

export async function dropEngineCache(): Promise<void> {
  try {
    const d = await engineDb();
    await new Promise<void>((res) => {
      const tx = d.transaction('files', 'readwrite');
      tx.objectStore('files').delete(ENGINES.full.key);
      tx.objectStore('files').delete(ENGINES.full.key + ':meta');
      tx.oncomplete = () => res();
      tx.onerror = () => res();
      tx.onabort = () => res();
    });
  } catch {
    /* nothing stored */
  }
}
