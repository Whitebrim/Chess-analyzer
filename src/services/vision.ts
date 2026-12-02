/**
 * Local in-browser chessboard detector and CNN piece classifier (data/pieces.bin).
 * Format: concatenated PCN1 float16 models.
 */
const IN = 32;
const CH = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];
const SHAPES = [
  [16, 3, 3, 3],
  [16],
  [32, 16, 3, 3],
  [32],
  [64, 32, 3, 3],
  [64],
  [64, 1024],
  [64],
  [13, 64],
  [13],
];

type NetWeights = Float32Array[];

let nets: NetWeights[] | null = null;
let loading: Promise<NetWeights[]> | null = null;

function half(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

export function parsePcn1Buffer(buf: ArrayBuffer): NetWeights[] {
  const dv = new DataView(buf);
  const list: NetWeights[] = [];
  let off = 0;
  while (off < buf.byteLength) {
    if (
      off + 4 > buf.byteLength ||
      String.fromCharCode(
        dv.getUint8(off),
        dv.getUint8(off + 1),
        dv.getUint8(off + 2),
        dv.getUint8(off + 3),
      ) !== 'PCN1'
    ) {
      throw new Error('Unknown model format');
    }
    off += 4;
    list.push(
      SHAPES.map((sh) => {
        const n = sh.reduce((a, b) => a * b, 1);
        const a = new Float32Array(n);
        if (off + 2 * n > buf.byteLength) throw new Error('Corrupt model file');
        for (let i = 0; i < n; i++, off += 2) a[i] = half(dv.getUint16(off, true));
        return a;
      }),
    );
  }
  if (!list.length) throw new Error('Empty model file');
  return list;
}

export function classifyRgbTile(rgb32: Uint8Array, models: NetWeights[]): Float32Array {
  const inp = new Float32Array(3 * IN * IN);
  for (let i = 0, j = 0; i < IN * IN; i++, j += 3) {
    inp[i] = rgb32[j] / 255 - 0.5;
    inp[IN * IN + i] = rgb32[j + 1] / 255 - 0.5;
    inp[2 * IN * IN + i] = rgb32[j + 2] / 255 - 0.5;
  }
  const p = new Float32Array(13);
  for (const net of models) {
    const q = forward(inp, net);
    for (let k = 0; k < 13; k++) p[k] += q[k] / models.length;
  }
  return p;
}

export function loadNet(): Promise<NetWeights[]> {
  if (nets) return Promise.resolve(nets);
  if (!loading) {
    loading = fetch('data/pieces.bin')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((buf) => {
        nets = parsePcn1Buffer(buf);
        return nets;
      })
      .catch((e) => {
        loading = null;
        throw e;
      });
  }
  return loading;
}

function convBlock(
  inp: Float32Array,
  C: number,
  N: number,
  w: Float32Array,
  b: Float32Array,
  O: number,
): Float32Array {
  const P = N + 2;
  const pad = new Float32Array(C * P * P);
  for (let c = 0; c < C; c++) {
    for (let y = 0; y < N; y++) {
      pad.set(inp.subarray((c * N + y) * N, (c * N + y + 1) * N), (c * P + y + 1) * P + 1);
    }
  }
  const acc = new Float32Array(N * N);
  const M = N >> 1;
  const out = new Float32Array(O * M * M);
  for (let o = 0; o < O; o++) {
    acc.fill(b[o]);
    for (let c = 0; c < C; c++) {
      const k = (o * C + c) * 9;
      const base = c * P * P;
      const w0 = w[k],
        w1 = w[k + 1],
        w2 = w[k + 2];
      const w3 = w[k + 3],
        w4 = w[k + 4],
        w5 = w[k + 5];
      const w6 = w[k + 6],
        w7 = w[k + 7],
        w8 = w[k + 8];
      for (let y = 0; y < N; y++) {
        let r0 = base + y * P;
        let r1 = r0 + P;
        let r2 = r1 + P;
        const ay = y * N;
        for (let x = 0; x < N; x++, r0++, r1++, r2++) {
          acc[ay + x] +=
            w0 * pad[r0] +
            w1 * pad[r0 + 1] +
            w2 * pad[r0 + 2] +
            w3 * pad[r1] +
            w4 * pad[r1 + 1] +
            w5 * pad[r1 + 2] +
            w6 * pad[r2] +
            w7 * pad[r2 + 1] +
            w8 * pad[r2 + 2];
        }
      }
    }
    const ob = o * M * M;
    for (let y = 0; y < M; y++) {
      for (let x = 0; x < M; x++) {
        const i = 2 * y * N + 2 * x;
        const m = Math.max(acc[i], acc[i + 1], acc[i + N], acc[i + N + 1]);
        out[ob + y * M + x] = m > 0 ? m : 0;
      }
    }
  }
  return out;
}

function forward(x: Float32Array, net: NetWeights): Float32Array {
  const [w1, b1, w2, b2, w3, b3, f1w, f1b, f2w, f2b] = net;
  let a = convBlock(x, 3, 32, w1, b1, 16);
  a = convBlock(a, 16, 16, w2, b2, 32);
  a = convBlock(a, 32, 8, w3, b3, 64);
  const h = new Float32Array(64);
  for (let o = 0; o < 64; o++) {
    let s = f1b[o];
    const k = o * 1024;
    for (let i = 0; i < 1024; i++) s += f1w[k + i] * a[i];
    h[o] = s > 0 ? s : 0;
  }
  const z = new Float32Array(13);
  let mx = -Infinity;
  for (let o = 0; o < 13; o++) {
    let s = f2b[o];
    for (let i = 0; i < 64; i++) s += f2w[o * 64 + i] * h[i];
    z[o] = s;
    if (s > mx) mx = s;
  }
  let sum = 0;
  for (let o = 0; o < 13; o++) {
    z[o] = Math.exp(z[o] - mx);
    sum += z[o];
  }
  for (let o = 0; o < 13; o++) z[o] /= sum;
  return z;
}

export async function toCanvas(blob: Blob): Promise<HTMLCanvasElement> {
  let src: ImageBitmap | HTMLImageElement;
  try {
    src = await createImageBitmap(blob);
  } catch {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    try {
      img.src = url;
      await img.decode();
    } finally {
      URL.revokeObjectURL(url);
    }
    src = img;
  }
  const w0 = 'naturalWidth' in src ? src.naturalWidth : src.width;
  const h0 = 'naturalHeight' in src ? src.naturalHeight : src.height;
  if (!w0 || !h0) throw new Error('Empty image');
  const k = Math.min(1, 2600 / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * k));
  c.height = Math.max(1, Math.round(h0 * k));
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height);
  if ('close' in src) src.close();
  return c;
}

function profile(
  g: Float32Array,
  W: number,
  H: number,
  axis: 'x' | 'y',
  lo: number,
  hi: number,
  smooth = false,
): Float64Array {
  const n = axis === 'x' ? W : H;
  const pos = new Float64Array(n);
  const neg = new Float64Array(n);
  for (let t = Math.max(1, lo); t < Math.min(axis === 'x' ? H : W, hi) - 1; t++) {
    for (let s = 1; s < n - 1; s++) {
      const d = axis === 'x' ? g[t * W + s + 1] - g[t * W + s - 1] : g[(s + 1) * W + t] - g[(s - 1) * W + t];
      if (d > 0) pos[s] += d;
      else neg[s] -= d;
    }
  }
  const p = new Float64Array(n);
  for (let s = 0; s < n; s++) p[s] = Math.sqrt(pos[s] * neg[s]);
  const m = new Float64Array(n);
  for (let s = 0; s < n; s++) {
    const a = s > 0 ? p[s - 1] : 0;
    const c = s < n - 1 ? p[s + 1] : 0;
    m[s] = smooth ? (a + 2 * p[s] + c) / 4 : Math.max(a, p[s], c);
  }
  return m;
}

function lattice(
  P: Float64Array,
  n: number,
  minStep: number,
  maxStep: number,
  lo = -1,
  hi = Infinity,
  dStep = 0.25,
  dStart = 0.5,
): { start: number; step: number; score: number } | null {
  let mean = 0;
  for (let s = 0; s < n; s++) mean += P[s];
  mean = mean / n || 1;
  let best: { start: number; step: number; score: number } | null = null;
  for (let step = minStep; step <= maxStep; step += dStep) {
    for (let start = lo; start <= hi && start + 8 * step <= n + 1; start += dStart) {
      let sc = 0;
      let weak = 0;
      for (let k = 1; k < 8; k++) {
        const t = start + k * step;
        const i = Math.floor(t);
        const f = t - i;
        const v = ((P[i] || 0) * (1 - f) + (P[i + 1] || 0) * f) / mean;
        sc += v;
        if (v < 1.5) weak++;
      }
      if (weak > 1) continue;
      if (!best || sc / 7 > best.score) best = { start, step, score: sc / 7 };
    }
  }
  return best;
}

function grayOf(
  src: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  W: number,
  H: number,
): Float32Array {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) {
    g[i] = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
  }
  return g;
}

export interface BoardRect {
  x: number;
  y: number;
  s: number;
  score?: number;
}

export function detect(src: HTMLCanvasElement): BoardRect | null {
  const k = Math.min(1, 800 / Math.max(src.width, src.height));
  const W = Math.max(16, Math.round(src.width * k));
  const H = Math.max(16, Math.round(src.height * k));
  const g = grayOf(src, 0, 0, src.width, src.height, W, H);
  const minStep = Math.max(5, (Math.min(W, H) * 0.12) / 8);
  const maxStep = Math.min(W, H) / 8;

  let bx = lattice(profile(g, W, H, 'x', 0, H), W, minStep, maxStep);
  if (!bx) return null;
  const by = lattice(
    profile(g, W, H, 'y', Math.floor(bx.start), Math.ceil(bx.start + 8 * bx.step)),
    H,
    Math.max(minStep, bx.step * 0.93),
    Math.min(maxStep, bx.step * 1.07),
  );
  if (!by) return null;
  bx =
    lattice(
      profile(g, W, H, 'x', Math.floor(by.start), Math.ceil(by.start + 8 * by.step)),
      W,
      Math.max(minStep, by.step * 0.95),
      Math.min(maxStep, by.step * 1.05),
    ) || bx;

  const res: BoardRect = {
    x: bx.start / k,
    y: by.start / k,
    s: (bx.step + by.step) / 2 / k,
    score: Math.min(bx.score, by.score),
  };

  const s = res.s;
  const rx = Math.max(0, Math.floor(res.x - s));
  const ry = Math.max(0, Math.floor(res.y - s));
  const rw = Math.min(src.width, Math.ceil(res.x + 9 * s)) - rx;
  const rh = Math.min(src.height, Math.ceil(res.y + 9 * s)) - ry;
  const k2 = Math.min(1, 1600 / Math.max(rw, rh));
  const w2 = Math.max(16, Math.round(rw * k2));
  const h2 = Math.max(16, Math.round(rh * k2));
  const g2 = grayOf(src, rx, ry, rw, rh, w2, h2);
  const s2 = s * k2;
  const x2 = (res.x - rx) * k2;
  const y2 = (res.y - ry) * k2;

  const fx = lattice(
    profile(g2, w2, h2, 'x', Math.floor(y2), Math.ceil(y2 + 8 * s2), true),
    w2,
    s2 * 0.985,
    s2 * 1.015,
    x2 - 0.15 * s2,
    x2 + 0.15 * s2,
    0.05,
    0.25,
  );
  const fy = lattice(
    profile(g2, w2, h2, 'y', Math.floor(x2), Math.ceil(x2 + 8 * s2), true),
    h2,
    s2 * 0.985,
    s2 * 1.015,
    y2 - 0.15 * s2,
    y2 + 0.15 * s2,
    0.05,
    0.25,
  );
  if (fx && fy) {
    Object.assign(res, {
      x: rx + (fx.start + 0.5) / k2,
      y: ry + (fy.start + 0.5) / k2,
      s: (fx.step + fy.step) / 2 / k2,
    });
  }
  return res;
}

export function classify(src: HTMLCanvasElement, { x, y, s }: BoardRect): Float32Array[] {
  if (!nets) throw new Error('Model not loaded');
  const cut = document.createElement('canvas');
  cut.width = IN;
  cut.height = IN;
  const cx = cut.getContext('2d', { willReadFrequently: true })!;
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = 'high';
  const inp = new Float32Array(3 * IN * IN);
  const out: Float32Array[] = [];
  for (let v = 0; v < 64; v++) {
    cx.fillStyle = '#808080';
    cx.fillRect(0, 0, IN, IN);
    cx.drawImage(src, x + (v % 8) * s, y + Math.floor(v / 8) * s, s, s, 0, 0, IN, IN);
    const d = cx.getImageData(0, 0, IN, IN).data;
    for (let i = 0, j = 0; i < IN * IN; i++, j += 4) {
      inp[i] = d[j] / 255 - 0.5;
      inp[IN * IN + i] = d[j + 1] / 255 - 0.5;
      inp[2 * IN * IN + i] = d[j + 2] / 255 - 0.5;
    }
    const p = new Float32Array(13);
    for (const net of nets) {
      const q = forward(inp, net);
      for (let k = 0; k < 13; k++) p[k] += q[k] / nets.length;
    }
    out.push(p);
  }
  return out;
}

export function isChecker(src: HTMLCanvasElement, { x, y, s }: BoardRect): boolean {
  const C = 16;
  const c = document.createElement('canvas');
  c.width = c.height = 8 * C;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(src, x, y, 8 * s, 8 * s, 0, 0, 8 * C, 8 * C);
  const d = ctx.getImageData(0, 0, 8 * C, 8 * C).data;
  const med: number[][] = [];
  for (let v = 0; v < 64; v++) {
    const ch: number[][] = [[], [], []];
    for (let py = 0; py < C; py++) {
      for (let px = 0; px < C; px++) {
        const e = Math.min(px, py, C - 1 - px, C - 1 - py);
        if (e < 1 || e > 3) continue;
        const i = ((Math.floor(v / 8) * C + py) * 8 * C + (v % 8) * C + px) * 4;
        ch[0].push(d[i]);
        ch[1].push(d[i + 1]);
        ch[2].push(d[i + 2]);
      }
    }
    med.push(ch.map((a) => a.sort((p, q) => p - q)[a.length >> 1]));
  }
  const mean = (par: number) =>
    [0, 1, 2].map((k) => {
      const vals = med
        .filter((_, v) => ((v >> 3) + v) % 2 === par)
        .map((m) => m[k])
        .sort((p, q) => p - q);
      return vals[vals.length >> 1];
    });
  const A = mean(0);
  const B = mean(1);
  const dist = (m: number[], n: number[]) => Math.hypot(m[0] - n[0], m[1] - n[1], m[2] - n[2]);
  const agree = med.filter((m, v) => (dist(m, A) < dist(m, B)) === (((v >> 3) + v) % 2 === 0)).length / 64;
  return dist(A, B) >= 12 && agree >= 0.75;
}

const isWhite = (c: number) => c >= 1 && c <= 6;

export function guessFlip(probs: Float32Array[]): { flipped: boolean; sure: boolean } {
  let sc = 0;
  probs.forEach((p, v) => {
    let c = 0;
    for (let k = 1; k < 13; k++) if (p[k] > p[c]) c = k;
    if (!c) return;
    const wgt = c === 1 || c === 7 ? 2 : c === 6 || c === 12 ? 1.5 : 0.5;
    sc += (Math.floor(v / 8) - 3.5) * wgt * (isWhite(c) ? 1 : -1);
  });
  return { flipped: sc < -2, sure: Math.abs(sc) >= 6 };
}

export function decode(probs: Float32Array[], flipped: boolean): { cells: string[]; unsure: number[] } {
  const cls: number[] = new Array(64);
  const conf: number[] = new Array(64);
  const best = (p: Float32Array, ok: (k: number) => boolean) => {
    let c = -1;
    for (let k = 0; k < 13; k++) if (ok(k) && (c < 0 || p[k] > p[c])) c = k;
    return c;
  };
  for (let v = 0; v < 64; v++) {
    const i = flipped ? 63 - v : v;
    const p = probs[v];
    const edge = i < 8 || i >= 56;
    cls[i] = best(p, (k) => !(edge && (k === 1 || k === 7)));
    conf[i] = p[cls[i]];
  }
  for (const king of [6, 12]) {
    const at: number[] = [];
    for (let i = 0; i < 64; i++) if (cls[i] === king) at.push(i);
    at.sort((a, b) => conf[b] - conf[a]);
    for (const i of at.slice(1)) {
      const p = probs[flipped ? 63 - i : i];
      const edge = i < 8 || i >= 56;
      cls[i] = best(p, (k) => k !== king && !(edge && (k === 1 || k === 7)));
      conf[i] = p[cls[i]];
    }
  }
  return {
    cells: cls.map((c) => CH[c]),
    unsure: cls.map((_, i) => (conf[i] < 0.75 ? i : -1)).filter((i) => i >= 0),
  };
}
