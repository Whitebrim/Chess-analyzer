/**
 * Local in-browser chessboard detector (clean screenshots + tilted/curved monitor photos)
 * and CNN piece classifier (data/pieces.bin).
 * Supports concatenated PCN2 (5-conv folded-BN, ~1.25 MB float16) and legacy PCN1 float16 models.
 */
const IN = 32;
const CH = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k'];

const PCN1_SHAPES = [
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

const PCN2_SHAPES = [
  [24, 3, 3, 3],
  [24],
  [48, 24, 3, 3],
  [48],
  [96, 48, 3, 3],
  [96],
  [96, 96, 3, 3],
  [96],
  [128, 96, 3, 3],
  [128],
  [128, 512],
  [128],
  [13, 128],
  [13],
];

export interface ParsedModel {
  version: 1 | 2;
  weights: Float32Array[];
}

export interface Pt {
  x: number;
  y: number;
}

export interface BoardRect {
  x: number;
  y: number;
  s: number;
  score?: number;
}

export interface BoardQuad {
  /** 4 corners in source-image pixel coords: [TL, TR, BR, BL] */
  corners: [Pt, Pt, Pt, Pt];
  /** Top edge vertical curve bow (board-height units; + bows down, - bows up) */
  bowTop: number;
  /** Bottom edge vertical curve bow (board-height units; + bows down, - bows up) */
  bowBot: number;
  /** Horizontal cylindrical compression/stretch: u' = u + curveX * 4 * u * (1 - u) * (u - 0.5) */
  curveX: number;
  score?: number;
}

let nets: ParsedModel[] | null = null;
let loading: Promise<ParsedModel[]> | null = null;

function half(h: number): number {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 0x1f;
  const f = h & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

export function parseModelBuffer(buf: ArrayBuffer): ParsedModel[] {
  const dv = new DataView(buf);
  const list: ParsedModel[] = [];
  let off = 0;
  while (off < buf.byteLength) {
    if (off + 4 > buf.byteLength) throw new Error('Corrupt model header');
    const magic = String.fromCharCode(
      dv.getUint8(off),
      dv.getUint8(off + 1),
      dv.getUint8(off + 2),
      dv.getUint8(off + 3),
    );
    off += 4;
    let version: 1 | 2;
    let shapes: number[][];
    if (magic === 'PCN2') {
      version = 2;
      shapes = PCN2_SHAPES;
    } else if (magic === 'PCN1') {
      version = 1;
      shapes = PCN1_SHAPES;
    } else {
      throw new Error('Unknown model format: ' + magic);
    }
    const weights = shapes.map((sh) => {
      const n = sh.reduce((a, b) => a * b, 1);
      const a = new Float32Array(n);
      if (off + 2 * n > buf.byteLength) throw new Error('Corrupt model file');
      for (let i = 0; i < n; i++, off += 2) a[i] = half(dv.getUint16(off, true));
      return a;
    });
    list.push({ version, weights });
  }
  if (!list.length) throw new Error('Empty model file');
  return list;
}

/** Backwards-compatible alias for parseModelBuffer. */
export const parsePcn1Buffer = parseModelBuffer;

export function classifyRgbTile(rgb32: Uint8Array, models: ParsedModel[]): Float32Array {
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

export function loadNet(): Promise<ParsedModel[]> {
  if (nets) return Promise.resolve(nets);
  if (!loading) {
    loading = fetch('data/pieces.bin')
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('HTTP ' + r.status))))
      .then((buf) => {
        nets = parseModelBuffer(buf);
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
  pool = true,
): Float32Array {
  const P = N + 2;
  const pad = new Float32Array(C * P * P);
  for (let c = 0; c < C; c++) {
    for (let y = 0; y < N; y++) {
      pad.set(inp.subarray((c * N + y) * N, (c * N + y + 1) * N), (c * P + y + 1) * P + 1);
    }
  }
  const acc = new Float32Array(N * N);
  const M = pool ? N >> 1 : N;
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
    if (pool) {
      for (let y = 0; y < M; y++) {
        for (let x = 0; x < M; x++) {
          const i = 2 * y * N + 2 * x;
          const m = Math.max(acc[i], acc[i + 1], acc[i + N], acc[i + N + 1]);
          out[ob + y * M + x] = m > 0 ? m : 0;
        }
      }
    } else {
      for (let i = 0; i < N * N; i++) {
        out[ob + i] = acc[i] > 0 ? acc[i] : 0;
      }
    }
  }
  return out;
}

function forwardLinearHead(
  feat: Float32Array,
  inDim: number,
  hidDim: number,
  f1w: Float32Array,
  f1b: Float32Array,
  f2w: Float32Array,
  f2b: Float32Array,
): Float32Array {
  const h = new Float32Array(hidDim);
  for (let o = 0; o < hidDim; o++) {
    let s = f1b[o];
    const k = o * inDim;
    for (let i = 0; i < inDim; i++) s += f1w[k + i] * feat[i];
    h[o] = s > 0 ? s : 0;
  }
  const z = new Float32Array(13);
  let mx = -Infinity;
  for (let o = 0; o < 13; o++) {
    let s = f2b[o];
    const k = o * hidDim;
    for (let i = 0; i < hidDim; i++) s += f2w[k + i] * h[i];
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

function forward(x: Float32Array, net: ParsedModel): Float32Array {
  if (net.version === 2) {
    const [w1, b1, w2, b2, w3, b3, w4, b4, w5, b5, f1w, f1b, f2w, f2b] = net.weights;
    let a = convBlock(x, 3, 32, w1, b1, 24, true); // 24x16x16
    a = convBlock(a, 24, 16, w2, b2, 48, true); // 48x8x8
    a = convBlock(a, 48, 8, w3, b3, 96, false); // 96x8x8
    a = convBlock(a, 96, 8, w4, b4, 96, true); // 96x4x4
    a = convBlock(a, 96, 4, w5, b5, 128, true); // 128x2x2 = 512
    return forwardLinearHead(a, 512, 128, f1w, f1b, f2w, f2b);
  }
  const [w1, b1, w2, b2, w3, b3, f1w, f1b, f2w, f2b] = net.weights;
  let a = convBlock(x, 3, 32, w1, b1, 16, true);
  a = convBlock(a, 16, 16, w2, b2, 32, true);
  a = convBlock(a, 32, 8, w3, b3, 64, true);
  return forwardLinearHead(a, 1024, 64, f1w, f1b, f2w, f2b);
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

// --- Homography & Curved-Monitor Geometry ---

export function rectToQuad(r: BoardRect): BoardQuad {
  const s8 = 8 * r.s;
  return {
    corners: [
      { x: r.x, y: r.y },
      { x: r.x + s8, y: r.y },
      { x: r.x + s8, y: r.y + s8 },
      { x: r.x, y: r.y + s8 },
    ],
    bowTop: 0,
    bowBot: 0,
    curveX: 0,
    score: r.score,
  };
}

/** Solve 3x3 projective homography mapping unit square [0,1]^2 -> quad corners [TL, TR, BR, BL]. */
export function solveHomography(corners: [Pt, Pt, Pt, Pt]): Float64Array {
  const [p0, p1, p2, p3] = corners;
  // Direct closed-form homography from unit square -> arbitrary convex quad!
  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const dy3 = p0.y - p1.y + p2.y - p3.y;

  const det = dx1 * dy2 - dx2 * dy1;
  let g = 0;
  let h = 0;
  if (Math.abs(det) > 1e-9) {
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = p1.x - p0.x + g * p1.x;
  const b = p3.x - p0.x + h * p3.x;
  const c = p0.x;
  const d = p1.y - p0.y + g * p1.y;
  const e = p3.y - p0.y + h * p3.y;
  const f = p0.y;
  return new Float64Array([a, b, c, d, e, f, g, h]);
}

/** Map canonical board coordinates (u, v) in [0, 1]^2 to source image pixels using curvature + homography. */
export function boardUvToImage(quad: BoardQuad, u: number, v: number, H?: Float64Array): Pt {
  const hh = H || solveHomography(quad.corners);
  const up = quad.curveX ? u + quad.curveX * 4 * u * (1 - u) * (u - 0.5) : u;
  const bow = quad.bowTop * (1 - v) + quad.bowBot * v;
  const vp = bow ? v + bow * 4 * up * (1 - up) : v;
  const w = hh[6] * up + hh[7] * vp + 1;
  return {
    x: (hh[0] * up + hh[1] * vp + hh[2]) / w,
    y: (hh[3] * up + hh[4] * vp + hh[5]) / w,
  };
}

function isFlatAxisAligned(q: BoardQuad): BoardRect | null {
  if (Math.abs(q.bowTop) > 1e-4 || Math.abs(q.bowBot) > 1e-4 || Math.abs(q.curveX) > 1e-4) return null;
  const [tl, tr, br, bl] = q.corners;
  if (Math.abs(tl.y - tr.y) > 0.5 || Math.abs(bl.y - br.y) > 0.5) return null;
  if (Math.abs(tl.x - bl.x) > 0.5 || Math.abs(tr.x - br.x) > 0.5) return null;
  const w = tr.x - tl.x;
  const h = bl.y - tl.y;
  if (w <= 8 || Math.abs(w - h) > 1.0) return null;
  return { x: tl.x, y: tl.y, s: (w + h) / 16 };
}

// --- 1D Lattice Board Detector (Clean Screenshots & Rotated Photos) ---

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
  maxWeak = 1,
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
        if (v < 1.35) weak++;
      }
      if (weak > maxWeak) continue;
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

// --- Curved-Monitor & Perspective Board Alignment / Unwarping ---

interface GraySampleBuf {
  g: Float32Array;
  w: number;
  h: number;
  scale: number; // scaled / src
}

function makeGrayBuf(src: HTMLCanvasElement, maxDim = 900): GraySampleBuf {
  const scale = Math.min(1, maxDim / Math.max(src.width, src.height));
  const w = Math.max(16, Math.round(src.width * scale));
  const h = Math.max(16, Math.round(src.height * scale));
  return { g: grayOf(src, 0, 0, src.width, src.height, w, h), w, h, scale };
}

function sampleGrayBilinear(buf: GraySampleBuf, xSrc: number, ySrc: number): number {
  const x = xSrc * buf.scale - 0.5;
  const y = ySrc * buf.scale - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  if (x0 < 0 || y0 < 0 || x0 + 1 >= buf.w || y0 + 1 >= buf.h) return 128;
  const fx = x - x0;
  const fy = y - y0;
  const i00 = y0 * buf.w + x0;
  const a = buf.g[i00] * (1 - fx) + buf.g[i00 + 1] * fx;
  const b = buf.g[i00 + buf.w] * (1 - fx) + buf.g[i00 + buf.w + 1] * fx;
  return a * (1 - fy) + b * fy;
}

/**
 * Evaluate how sharply a curved BoardQuad aligns with the 7 internal vertical & 7 internal
 * horizontal alternating-polarity checkerboard boundaries.
 */
function gridLineScore(buf: GraySampleBuf, quad: BoardQuad): number {
  const H = solveHomography(quad.corners);
  const du = 0.012;
  const samples = 40;
  let score = 0;

  // 7 internal vertical lines u = k/8
  for (let k = 1; k <= 7; k++) {
    const u = k / 8;
    let pos = 0;
    let neg = 0;
    for (let j = 0; j < samples; j++) {
      const v = (j + 0.5) / samples;
      // Skip right near horizontal grid intersections where corners sit
      const vf = (v * 8) % 1;
      if (vf < 0.14 || vf > 0.86) continue;
      const pL = boardUvToImage(quad, u - du, v, H);
      const pR = boardUvToImage(quad, u + du, v, H);
      const d = sampleGrayBilinear(buf, pR.x, pR.y) - sampleGrayBilinear(buf, pL.x, pL.y);
      if (d > 0) pos += d;
      else neg -= d;
    }
    score += Math.sqrt(pos * neg);
  }

  // 7 internal horizontal lines v = k/8
  for (let k = 1; k <= 7; k++) {
    const v = k / 8;
    let pos = 0;
    let neg = 0;
    for (let j = 0; j < samples; j++) {
      const u = (j + 0.5) / samples;
      const uf = (u * 8) % 1;
      if (uf < 0.14 || uf > 0.86) continue;
      const pU = boardUvToImage(quad, u, v - du, H);
      const pD = boardUvToImage(quad, u, v + du, H);
      const d = sampleGrayBilinear(buf, pD.x, pD.y) - sampleGrayBilinear(buf, pU.x, pU.y);
      if (d > 0) pos += d;
      else neg -= d;
    }
    score += Math.sqrt(pos * neg);
  }

  return score / 14;
}

/**
 * Automatically detect and straighten curved-monitor bow (top/bottom arch & horizontal foreshortening)
 * on an already-framed 4-corner quad. Leaves flat screenshots strictly untouched (0, 0, 0).
 */
export function refineCurvature(src: HTMLCanvasElement, quad: BoardQuad, bufIn?: GraySampleBuf): BoardQuad {
  const buf = bufIn || makeGrayBuf(src, 900);
  const flat: BoardQuad = {
    corners: quad.corners.map((p) => ({ ...p })) as [Pt, Pt, Pt, Pt],
    bowTop: 0,
    bowBot: 0,
    curveX: 0,
    score: quad.score,
  };
  const baseScore = gridLineScore(buf, flat);
  let best = { ...flat };
  let bestScore = baseScore;

  // Coarse search: coupled bow (typical curved monitor viewed from above/below) + barrel + curveX
  for (const bt of [-0.045, -0.025, -0.012, 0, 0.012, 0.025, 0.045]) {
    for (const bb of [bt, -bt, 0]) {
      const cand: BoardQuad = { ...flat, bowTop: bt, bowBot: bb, curveX: 0 };
      const sc = gridLineScore(buf, cand);
      if (sc > bestScore) {
        bestScore = sc;
        best = cand;
      }
    }
  }

  // Coordinate refinement around best (bowTop, bowBot, curveX)
  for (const step of [0.012, 0.005]) {
    for (const key of ['bowTop', 'bowBot', 'curveX'] as const) {
      const scaleStep = key === 'curveX' ? step * 2.5 : step;
      const lim = key === 'curveX' ? 0.14 : 0.065;
      for (const dir of [-1, 1]) {
        const nextVal = Math.max(-lim, Math.min(lim, best[key] + dir * scaleStep));
        const cand: BoardQuad = { ...best, [key]: nextVal };
        const sc = gridLineScore(buf, cand);
        if (sc > bestScore) {
          bestScore = sc;
          best = cand;
        }
      }
    }
  }

  // Only adopt curvature if it clearly improves alignment over a flat homography (+6%)
  if (bestScore < baseScore * 1.06) {
    return { ...flat, score: baseScore };
  }
  return { ...best, score: bestScore };
}

/** Fine-tune the 4 quad corners locally (captures trapezoid keystone on angled phone photos). */
function refineCorners(buf: GraySampleBuf, quad: BoardQuad): BoardQuad {
  const [tl, tr, br, bl] = quad.corners;
  const span = Math.hypot(tr.x - tl.x, tr.y - tl.y) || 100;
  let best: BoardQuad = {
    ...quad,
    corners: [tl, tr, br, bl].map((p) => ({ ...p })) as [Pt, Pt, Pt, Pt],
  };
  let bestScore = gridLineScore(buf, best);

  for (const frac of [0.025, 0.01]) {
    const step = span * frac;
    for (let ci = 0; ci < 4; ci++) {
      for (const [dx, dy] of [
        [step, 0],
        [-step, 0],
        [0, step],
        [0, -step],
      ]) {
        const corners = best.corners.map((p, i) => (i === ci ? { x: p.x + dx, y: p.y + dy } : { ...p })) as [
          Pt,
          Pt,
          Pt,
          Pt,
        ];
        const cand: BoardQuad = { ...best, corners };
        const sc = gridLineScore(buf, cand);
        if (sc > bestScore) {
          bestScore = sc;
          best = cand;
        }
      }
    }
  }
  return { ...best, score: bestScore };
}

/** Estimate top dominant board tilt angles in [-22, +22] degrees from Sobel gradient histogram. */
function estimateTiltAngles(src: HTMLCanvasElement): number[] {
  const k = Math.min(1, 420 / Math.max(src.width, src.height));
  const W = Math.max(32, Math.round(src.width * k));
  const H = Math.max(32, Math.round(src.height * k));
  const g = grayOf(src, 0, 0, src.width, src.height, W, H);
  // Bin angles modulo 90° into [-45..44]
  const bins = new Float64Array(90);
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const gx = g[y * W + x + 1] - g[y * W + x - 1];
      const gy = g[(y + 1) * W + x] - g[(y - 1) * W + x];
      const mag = Math.hypot(gx, gy);
      if (mag < 18) continue;
      let deg = (Math.atan2(gy, gx) * 180) / Math.PI;
      // Fold to [-45, 45)
      deg = ((((deg + 45) % 90) + 90) % 90) - 45;
      const idx = Math.floor(deg + 45) % 90;
      bins[idx] += mag;
    }
  }
  // Smooth histogram and pick top peaks inside [-22°, +22°]
  const peaks: { deg: number; val: number }[] = [];
  for (let d = -22; d <= 22; d++) {
    const idx = d + 45;
    const val = bins[idx - 1] * 0.25 + bins[idx] * 0.5 + bins[idx + 1] * 0.25;
    peaks.push({ deg: d, val });
  }
  peaks.sort((a, b) => b.val - a.val);
  const chosen: number[] = [0];
  for (const p of peaks) {
    if (chosen.every((c) => Math.abs(c - p.deg) >= 3)) {
      chosen.push(p.deg);
      if (chosen.length >= 4) break;
    }
  }
  return chosen;
}

/** Detect an optionally non-square (foreshortened) lattice on a rotated grayscale canvas. */
function detectRelaxedRect(
  src: HTMLCanvasElement,
  angleDeg: number,
): BoardQuad | null {
  const k = Math.min(1, 560 / Math.max(src.width, src.height));
  const W = Math.max(32, Math.round(src.width * k));
  const H = Math.max(32, Math.round(src.height * k));
  const rad = (angleDeg * Math.PI) / 180;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, W, H);
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-rad);
  ctx.drawImage(src, -W / 2, -H / 2, W, H);

  const g = grayOf(c, 0, 0, W, H, W, H);
  const minStep = Math.max(5, (Math.min(W, H) * 0.14) / 8);
  const maxStep = Math.min(W, H) / 8;

  // Allow non-square step ratio (0.76..1.30) to handle curved-monitor horizontal foreshortening!
  let bx = lattice(profile(g, W, H, 'x', 0, H, true), W, minStep, maxStep, -1, Infinity, 0.5, 1.0, 2);
  if (!bx) return null;
  const by = lattice(
    profile(g, W, H, 'y', Math.floor(bx.start), Math.ceil(bx.start + 8 * bx.step), true),
    H,
    Math.max(minStep, bx.step * 0.76),
    Math.min(maxStep, bx.step * 1.3),
    -1,
    Infinity,
    0.5,
    1.0,
    2,
  );
  if (!by) return null;
  bx =
    lattice(
      profile(g, W, H, 'x', Math.floor(by.start), Math.ceil(by.start + 8 * by.step), true),
      W,
      Math.max(minStep, by.step * 0.76),
      Math.min(maxStep, by.step * 1.3),
      -1,
      Infinity,
      0.5,
      1.0,
      2,
    ) || bx;

  // Map 4 corners from rotated canvas back into original source image pixels
  const ca = Math.cos(rad);
  const sa = Math.sin(rad);
  const unrot = (rx: number, ry: number): Pt => {
    const dx = rx - W / 2;
    const dy = ry - H / 2;
    return {
      x: (dx * ca - dy * sa + W / 2) / k,
      y: (dx * sa + dy * ca + H / 2) / k,
    };
  };
  const x0 = bx.start;
  const y0 = by.start;
  const x1 = x0 + 8 * bx.step;
  const y1 = y0 + 8 * by.step;
  return {
    corners: [unrot(x0, y0), unrot(x1, y0), unrot(x1, y1), unrot(x0, y1)],
    bowTop: 0,
    bowBot: 0,
    curveX: 0,
    score: Math.min(bx.score, by.score),
  };
}

/**
 * Full board detector supporting BOTH pixel-exact screenshots AND tilted/perspective/curved-monitor photos.
 */
export function detectQuad(src: HTMLCanvasElement): BoardQuad | null {
  // Fast path: exact axis-aligned screenshot detection
  const axis = detect(src);
  if (axis) {
    const qAxis = rectToQuad(axis);
    if (isCheckerQuad(src, qAxis)) {
      return qAxis;
    }
  }

  // Fallback path: tilted / foreshortened / curved monitor phone photo
  const buf = makeGrayBuf(src, 900);
  const angles = estimateTiltAngles(src);
  let bestQuad: BoardQuad | null = null;
  let bestMetric = -1;

  for (const deg of angles) {
    const cand = detectRelaxedRect(src, deg);
    if (!cand) continue;
    const refinedCorners = refineCorners(buf, cand);
    const refined = refineCurvature(src, refinedCorners, buf);
    const chk = checkerStats(src, refined);
    if (!chk.ok) continue;
    const metric = chk.agree * 100 + (refined.score || 0);
    if (metric > bestMetric) {
      bestMetric = metric;
      bestQuad = refined;
    }
  }

  return bestQuad;
}

// --- Board Unwarping, Checker Verification & Classification ---

/**
 * Warp a BoardQuad into a canonical square ImageData (size x size).
 * Uses hardware drawImage for flat axis-aligned boards, and 2x2 supersampled bilinear
 * curved-homography unwarping for tilted/curved monitor photos (which also damps LCD moire!).
 */
function warpBoardPixels(src: HTMLCanvasElement, quad: BoardQuad, size: number, supersample = 1): Uint8ClampedArray {
  const flat = isFlatAxisAligned(quad);
  if (flat) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const cx = c.getContext('2d', { willReadFrequently: true })!;
    cx.imageSmoothingEnabled = true;
    cx.imageSmoothingQuality = 'high';
    cx.fillStyle = '#808080';
    cx.fillRect(0, 0, size, size);
    cx.drawImage(src, flat.x, flat.y, 8 * flat.s, 8 * flat.s, 0, 0, size, size);
    return cx.getImageData(0, 0, size, size).data;
  }

  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  const sw = src.width;
  const sh = src.height;
  const sd = sctx.getImageData(0, 0, sw, sh).data;
  const H = solveHomography(quad.corners);
  const out = new Uint8ClampedArray(size * size * 4);
  const ss = Math.max(1, supersample);
  const invN = 1 / (ss * ss);

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      for (let sy = 0; sy < ss; sy++) {
        const v = (py + (sy + 0.5) / ss) / size;
        for (let sx = 0; sx < ss; sx++) {
          const u = (px + (sx + 0.5) / ss) / size;
          const pt = boardUvToImage(quad, u, v, H);
          const x = pt.x - 0.5;
          const y = pt.y - 0.5;
          const x0 = Math.floor(x);
          const y0 = Math.floor(y);
          if (x0 < 0 || y0 < 0 || x0 + 1 >= sw || y0 + 1 >= sh) {
            rAcc += 128;
            gAcc += 128;
            bAcc += 128;
            continue;
          }
          const fx = x - x0;
          const fy = y - y0;
          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;
          const i00 = (y0 * sw + x0) * 4;
          const i10 = i00 + 4;
          const i01 = i00 + sw * 4;
          const i11 = i01 + 4;
          rAcc += sd[i00] * w00 + sd[i10] * w10 + sd[i01] * w01 + sd[i11] * w11;
          gAcc += sd[i00 + 1] * w00 + sd[i10 + 1] * w10 + sd[i01 + 1] * w01 + sd[i11 + 1] * w11;
          bAcc += sd[i00 + 2] * w00 + sd[i10 + 2] * w10 + sd[i01 + 2] * w01 + sd[i11 + 2] * w11;
        }
      }
      const oi = (py * size + px) * 4;
      out[oi] = Math.round(rAcc * invN);
      out[oi + 1] = Math.round(gAcc * invN);
      out[oi + 2] = Math.round(bAcc * invN);
      out[oi + 3] = 255;
    }
  }
  return out;
}

export function classifyQuad(src: HTMLCanvasElement, quad: BoardQuad): Float32Array[] {
  if (!nets) throw new Error('Model not loaded');
  const flat = isFlatAxisAligned(quad);
  if (flat) return classify(src, flat);

  // 2x2 supersampled unwarping to 256x256 (exact 32x32 per square) — clean anti-aliasing & moire suppression
  const boardPx = warpBoardPixels(src, quad, 8 * IN, 2);
  const W = 8 * IN;
  const inp = new Float32Array(3 * IN * IN);
  const out: Float32Array[] = [];

  for (let v = 0; v < 64; v++) {
    const sr = Math.floor(v / 8);
    const sc = v % 8;
    for (let y = 0; y < IN; y++) {
      const rowOff = ((sr * IN + y) * W + sc * IN) * 4;
      for (let x = 0; x < IN; x++) {
        const si = rowOff + x * 4;
        const di = y * IN + x;
        inp[di] = boardPx[si] / 255 - 0.5;
        inp[IN * IN + di] = boardPx[si + 1] / 255 - 0.5;
        inp[2 * IN * IN + di] = boardPx[si + 2] / 255 - 0.5;
      }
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

function checkerStats(src: HTMLCanvasElement, quad: BoardQuad): { ok: boolean; agree: number; dist: number } {
  const C = 16;
  const d = warpBoardPixels(src, quad, 8 * C, 1);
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
  const abDist = dist(A, B);
  return { ok: abDist >= 12 && agree >= 0.72, agree, dist: abDist };
}

export function isCheckerQuad(src: HTMLCanvasElement, quad: BoardQuad): boolean {
  return checkerStats(src, quad).ok;
}

export function isChecker(src: HTMLCanvasElement, rect: BoardRect): boolean {
  return checkerStats(src, rectToQuad(rect)).ok;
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
