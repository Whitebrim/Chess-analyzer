#!/usr/bin/env python3
"""Train the PCN2 5-conv piece-recognition CNN ensemble (public/data/pieces.bin, ~1.25 MB float16).

Trains from scratch across ~65+ chess piece sets (Lichess + Chess.com + custom reference sheets)
with a realistic 3x3-neighborhood renderer simulating BOTH clean digital screenshots AND phone
camera photos of flat/curved monitors (perspective/foreshortening, crop drift with real neighbor
squares, LCD/OLED RGB moire, screen glare, white-balance shifts, defocus blur, ISO noise, JPEG).

BatchNorm layers are mathematically folded into Conv/Linear weights on float16 PCN2 export so
in-browser JS inference runs with zero BN overhead.
"""

from __future__ import annotations

import argparse
import io
import math
import random
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
from torch.utils.data import DataLoader, Dataset

try:
    import resvg_py
except ImportError:
    resvg_py = None

ROOT = Path(__file__).resolve().parent.parent

# PCN2 architecture: 32x32 RGB -> 24 -> 48 -> 96 -> 96 -> 128 (2x2=512) -> FC 128 -> 13
# 313,757 params per model -> 627.5 KB float16 -> 2-model ensemble = 1.25 MB!
PCN2_SHAPES = [
    (24, 3, 3, 3),
    (24,),
    (48, 24, 3, 3),
    (48,),
    (96, 48, 3, 3),
    (96,),
    (96, 96, 3, 3),
    (96,),
    (128, 96, 3, 3),
    (128,),
    (128, 512),
    (128,),
    (13, 128),
    (13,),
]

CH = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k']
REF_COL_PIECES = ['K', 'Q', 'R', 'B', 'N', 'P']
PIECE_KEYS = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK']

# Comprehensive Lichess SVG piece sets (excluding disguised/mono/letter/shapes non-standard sets)
LICHESS_TRAIN_SETS = [
    'cburnett', 'merida', 'maestro', 'staunty', 'alpha', 'cardinal', 'california',
    'chessnut', 'mpchess', 'spatial', 'fantasy', 'celtic', 'caliente', 'companion',
    'dubrovny', 'firi', 'fresca', 'gioco', 'governor', 'icpieces', 'kiwen-suwi',
    'kosal', 'leipzig', 'libra', 'minimal-warmth', 'monarchy', 'papercut', 'pixel',
    'reillycraig', 'rhosgfx', 'shahi-ivory-brown', 'tatiana', 'anarcandy', 'totoy',
    'chessboart',
]
LICHESS_HOLDOUT_SETS = ['cooke', 'pirouetti', 'riohacha', 'chess7']

# Comprehensive Chess.com PNG piece sets
CHESSCOM_TRAIN_SETS = [
    'neo', 'classic', 'wood', 'glass', 'bases', 'icy_sea', 'tournament', 'neo_wood',
    'metal', 'gothic', 'club', 'ocean', 'newspaper', 'space', 'cases', 'condal',
    '3d_staunton', '3d_wood', '3d_plastic', 'book', 'dash', 'game_room', 'light',
    'marble', 'maya', 'modern', 'nature', 'neon', 'sky', 'vintage', 'alpha',
]
CHESSCOM_HOLDOUT_SETS = ['bubblegum', '3d_chesskid']

# Popular sets receive extra sampling weight so everyday boards have rock-solid confidence
PRIORITY_SET_NAMES = {
    'custom', 'cc:neo', 'cc:classic', 'cc:wood', 'cc:glass', 'cc:bases', 'cc:icy_sea',
    'cc:tournament', 'cc:neo_wood', 'cc:3d_staunton', 'cc:3d_wood', 'cc:alpha',
    'li:cburnett', 'li:merida', 'li:maestro', 'li:staunty', 'li:alpha', 'li:cardinal',
    'li:california', 'li:chessnut', 'li:mpchess', 'li:spatial', 'li:fantasy', 'li:celtic',
    'li:fresca', 'li:kosal', 'li:tatiana', 'li:caliente', 'li:dubrovny',
}

# Diverse board themes: (light RGB, dark RGB)
BOARD_THEMES = [
    ((235, 236, 208), (115, 149, 82)),   # chess.com green
    ((238, 238, 210), (118, 150, 86)),   # chess.com tournament
    ((240, 217, 181), (181, 136, 99)),   # lichess brown
    ((236, 217, 185), (181, 136, 99)),   # warm wood (user screenshot)
    ((221, 229, 236), (135, 160, 182)),  # blue-grey
    ((222, 227, 230), (140, 162, 173)),  # lichess blue
    ((234, 233, 210), (75, 115, 153)),   # chess.com icy sea
    ((216, 217, 216), (168, 169, 168)),  # chess.com light grey
    ((205, 210, 214), (112, 128, 144)),  # slate blue
    ((232, 235, 239), (125, 135, 150)),  # cool slate
    ((245, 245, 245), (180, 180, 180)),  # monochrome print
    ((255, 255, 255), (130, 130, 130)),  # high-contrast print
    ((212, 200, 176), (145, 118, 92)),   # dark walnut
    ((199, 169, 130), (129, 86, 52)),    # deep mahogany
    ((242, 225, 195), (195, 160, 130)),  # light maple
    ((215, 227, 210), (107, 142, 110)),  # sage green
    ((234, 221, 236), (146, 117, 165)),  # lichess purple
    ((240, 241, 240), (132, 118, 186)),  # chess.com purple
    ((186, 196, 214), (118, 130, 156)),  # dusty blue
    ((105, 115, 128), (64, 73, 84)),     # dark glass theme
    ((130, 142, 155), (78, 90, 102)),    # dark mode board
    ((160, 166, 172), (96, 104, 112)),   # dark slate
    ((245, 224, 210), (209, 139, 71)),   # orange wood
    ((250, 235, 215), (168, 110, 75)),   # classic wood
    ((228, 236, 222), (102, 145, 112)),  # emerald
    ((242, 238, 220), (156, 140, 106)),  # parchment
    ((210, 224, 236), (92, 138, 178)),   # ocean blue
    ((246, 228, 232), (196, 126, 142)),  # bubblegum pink
    ((220, 218, 212), (120, 118, 114)),  # newspaper grey
    ((188, 194, 172), (110, 124, 96)),   # olive drab
]

HIGHLIGHTS = [
    (138, 154, 214, 0.55),  # blue-violet
    (120, 135, 195, 0.45),  # soft blue
    (246, 246, 105, 0.52),  # chess.com yellow
    (205, 210, 106, 0.55),  # lichess olive-yellow
    (246, 205, 82, 0.52),   # warm amber
    (106, 176, 76, 0.45),   # green
    (0, 212, 68, 0.72),     # bright neon chess.com puzzle green!
    (235, 97, 80, 0.48),    # red
    (82, 176, 220, 0.46),   # cyan
]

ARROW_COLORS = [
    (63, 154, 75, 205),     # best move green (app & chess.com)
    (74, 168, 84, 215),     # vivid green
    (229, 157, 40, 205),    # orange/amber user arrow
    (217, 65, 59, 205),     # red threat/punishment arrow
    (74, 144, 217, 205),    # blue arrow
    (27, 166, 160, 205),    # teal idea arrow
    (238, 196, 48, 205),    # yellow arrow
]


def draw_chess_arrow_overlay(
    bg: Image.Image,
    pad: int,
    sq: int,
    rng: random.Random,
    is_empty: bool,
) -> Image.Image:
    """Draw realistic chess analysis arrows (head+shaft, through-shaft, origin tail, or L-bend)."""
    ov = Image.new('RGBA', bg.size, (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    r, g, b, a0 = rng.choice(ARROW_COLORS)
    col = (
        int(np.clip(r + rng.randint(-18, 18), 0, 255)),
        int(np.clip(g + rng.randint(-18, 18), 0, 255)),
        int(np.clip(b + rng.randint(-18, 18), 0, 255)),
        rng.randint(155, min(235, a0 + 25)),
    )
    cx = pad + sq * 0.5
    cy = pad + sq * 0.5
    # Pick cardinal or diagonal direction (exact chess move directions!)
    ang = rng.choice([0, 45, 90, 135, 180, 225, 270, 315]) + rng.uniform(-6, 6)
    rad = math.radians(ang)
    ux, uy = math.cos(rad), math.sin(rad)
    px, py = -uy, ux

    shaft_w = max(6, int(round(sq * rng.uniform(0.13, 0.22))))
    mode = rng.choices(
        ['head', 'shaft', 'tail', 'knight'],
        weights=[0.46, 0.30, 0.14, 0.10] if is_empty else [0.35, 0.28, 0.27, 0.10],
    )[0]

    if mode == 'head':
        # Arrowhead terminating inside the center square (most common false-pawn trigger!)
        tip_off = rng.uniform(-0.08, 0.22) * sq
        tip_x = cx + ux * tip_off
        tip_y = cy + uy * tip_off
        head_len = sq * rng.uniform(0.32, 0.44)
        head_hw = sq * rng.uniform(0.22, 0.30)
        base_x = tip_x - ux * head_len
        base_y = tip_y - uy * head_len
        start_x = base_x - ux * sq * 1.4
        start_y = base_y - uy * sq * 1.4
        od.line([(start_x, start_y), (base_x, base_y)], fill=col, width=shaft_w)
        poly = [
            (tip_x, tip_y),
            (base_x + px * head_hw, base_y + py * head_hw),
            (base_x - px * head_hw, base_y - py * head_hw),
        ]
        od.polygon(poly, fill=col)
    elif mode == 'shaft':
        # Continuous shaft passing straight through the square
        off = rng.uniform(-0.18, 0.18) * sq
        p1 = (cx + px * off - ux * sq * 1.4, cy + py * off - uy * sq * 1.4)
        p2 = (cx + px * off + ux * sq * 1.4, cy + py * off + uy * sq * 1.4)
        od.line([p1, p2], fill=col, width=shaft_w)
    elif mode == 'tail':
        # Arrow starting from the center square (e.g. f2 -> f4 starting on f2 pawn)
        p1 = (cx + ux * sq * rng.uniform(-0.05, 0.15), cy + uy * sq * rng.uniform(-0.05, 0.15))
        p2 = (cx + ux * sq * 1.5, cy + uy * sq * 1.5)
        od.line([p1, p2], fill=col, width=shaft_w)
        rr = shaft_w // 2
        od.ellipse([p1[0] - rr, p1[1] - rr, p1[0] + rr, p1[1] + rr], fill=col)
    else:
        # L-shaped knight arrow bend passing through center square
        d1 = rng.choice([(1, 0), (-1, 0), (0, 1), (0, -1)])
        d2 = (0, rng.choice([-1, 1])) if d1[0] != 0 else (rng.choice([-1, 1]), 0)
        p1 = (cx + d1[0] * sq * 1.3, cy + d1[1] * sq * 1.3)
        p2 = (cx + d2[0] * sq * 1.3, cy + d2[1] * sq * 1.3)
        od.line([p1, (cx, cy), p2], fill=col, width=shaft_w, joint='curve')

    return Image.alpha_composite(bg, ov)


class PieceCNN2(nn.Module):
    """5-conv BatchNorm CNN that folds cleanly into bias-only Conv/Linear for PCN2 float16."""

    def __init__(self, dropout: float = 0.25) -> None:
        super().__init__()
        self.c1 = nn.Conv2d(3, 24, 3, padding=1, bias=False)
        self.bn1 = nn.BatchNorm2d(24)
        self.c2 = nn.Conv2d(24, 48, 3, padding=1, bias=False)
        self.bn2 = nn.BatchNorm2d(48)
        self.c3 = nn.Conv2d(48, 96, 3, padding=1, bias=False)
        self.bn3 = nn.BatchNorm2d(96)
        self.c4 = nn.Conv2d(96, 96, 3, padding=1, bias=False)
        self.bn4 = nn.BatchNorm2d(96)
        self.c5 = nn.Conv2d(96, 128, 3, padding=1, bias=False)
        self.bn5 = nn.BatchNorm2d(128)
        self.f1 = nn.Linear(512, 128, bias=False)
        self.bnf1 = nn.BatchNorm1d(128)
        self.drop = nn.Dropout(dropout)
        self.f2 = nn.Linear(128, 13)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = F.max_pool2d(F.relu(self.bn1(self.c1(x))), 2)
        x = F.max_pool2d(F.relu(self.bn2(self.c2(x))), 2)
        x = F.relu(self.bn3(self.c3(x)))
        x = F.max_pool2d(F.relu(self.bn4(self.c4(x))), 2)
        x = F.max_pool2d(F.relu(self.bn5(self.c5(x))), 2)
        x = x.reshape(x.size(0), -1)
        x = self.drop(F.relu(self.bnf1(self.f1(x))))
        return self.f2(x)


class PieceCNN2Fused(nn.Module):
    """Inference-exact PCN2 network matching vision.ts (folded BN, no dropout)."""

    def __init__(self) -> None:
        super().__init__()
        self.c1 = nn.Conv2d(3, 24, 3, padding=1)
        self.c2 = nn.Conv2d(24, 48, 3, padding=1)
        self.c3 = nn.Conv2d(48, 96, 3, padding=1)
        self.c4 = nn.Conv2d(96, 96, 3, padding=1)
        self.c5 = nn.Conv2d(96, 128, 3, padding=1)
        self.f1 = nn.Linear(512, 128)
        self.f2 = nn.Linear(128, 13)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = F.max_pool2d(F.relu(self.c1(x)), 2)
        x = F.max_pool2d(F.relu(self.c2(x)), 2)
        x = F.relu(self.c3(x))
        x = F.max_pool2d(F.relu(self.c4(x)), 2)
        x = F.max_pool2d(F.relu(self.c5(x)), 2)
        x = x.reshape(x.size(0), -1)
        x = F.relu(self.f1(x))
        return self.f2(x)


def fuse_conv_bn(conv: nn.Conv2d, bn: nn.BatchNorm2d) -> tuple[torch.Tensor, torch.Tensor]:
    w = conv.weight.detach().float()
    gamma = bn.weight.detach().float()
    beta = bn.bias.detach().float()
    mean = bn.running_mean.detach().float()
    var = bn.running_var.detach().float()
    scale = gamma / torch.sqrt(var + bn.eps)
    w_fused = w * scale.view(-1, 1, 1, 1)
    b_fused = beta - mean * scale
    return w_fused, b_fused


def fuse_linear_bn(lin: nn.Linear, bn: nn.BatchNorm1d) -> tuple[torch.Tensor, torch.Tensor]:
    w = lin.weight.detach().float()
    gamma = bn.weight.detach().float()
    beta = bn.bias.detach().float()
    mean = bn.running_mean.detach().float()
    var = bn.running_var.detach().float()
    scale = gamma / torch.sqrt(var + bn.eps)
    w_fused = w * scale.view(-1, 1)
    b_fused = beta - mean * scale
    return w_fused, b_fused


def to_fused(m: PieceCNN2) -> PieceCNN2Fused:
    m.eval()
    f = PieceCNN2Fused().eval()
    pairs = [
        (f.c1, *fuse_conv_bn(m.c1, m.bn1)),
        (f.c2, *fuse_conv_bn(m.c2, m.bn2)),
        (f.c3, *fuse_conv_bn(m.c3, m.bn3)),
        (f.c4, *fuse_conv_bn(m.c4, m.bn4)),
        (f.c5, *fuse_conv_bn(m.c5, m.bn5)),
        (f.f1, *fuse_linear_bn(m.f1, m.bnf1)),
    ]
    with torch.no_grad():
        for layer, wf, bf in pairs:
            layer.weight.copy_(wf)
            layer.bias.copy_(bf)
        f.f2.weight.copy_(m.f2.weight.detach().float())
        f.f2.bias.copy_(m.f2.bias.detach().float())
    return f


def save_pcn2(nets: list[PieceCNN2Fused], path: Path) -> None:
    chunks: list[bytes] = []
    for m in nets:
        chunks.append(b'PCN2')
        for p, sh in zip(m.parameters(), PCN2_SHAPES):
            arr = p.detach().cpu().numpy().astype('<f2')
            assert arr.shape == sh, f'Shape mismatch {arr.shape} != {sh}'
            chunks.append(arr.tobytes())
    path.write_bytes(b''.join(chunks))


def load_pcn2(path: Path) -> list[PieceCNN2Fused]:
    raw = path.read_bytes()
    off = 0
    nets: list[PieceCNN2Fused] = []
    while off < len(raw):
        if raw[off : off + 4] != b'PCN2':
            raise ValueError(f'Bad PCN2 header at offset {off}')
        off += 4
        m = PieceCNN2Fused()
        for p, sh in zip(m.parameters(), PCN2_SHAPES):
            n = int(np.prod(sh))
            arr = np.frombuffer(raw[off : off + 2 * n], dtype='<f2').astype(np.float32).reshape(sh)
            off += 2 * n
            with torch.no_grad():
                p.copy_(torch.from_numpy(arr))
        nets.append(m.eval())
    return nets


def extract_sprites_from_sheet(sheet_path: Path, save_dir: Path | None = None) -> dict[str, Image.Image]:
    """Extract exact RGBA sprites from a 4x6 reference sheet via two-background alpha matting."""
    im = Image.open(sheet_path).convert('RGB')
    a = np.asarray(im, dtype=np.float32)
    mask = a.mean(axis=2) > 80

    def find_spans(cov: np.ndarray) -> list[tuple[int, int]]:
        res, active, st = [], False, 0
        for i, v in enumerate(cov):
            if v > 0.25 and not active:
                active, st = True, i
            elif v <= 0.25 and active:
                active = False
                if i - st > 40:
                    res.append((st, i))
        if active and len(cov) - st > 40:
            res.append((st, len(cov)))
        return res

    cols = find_spans(mask.mean(axis=0))
    rows = find_spans(mask.mean(axis=1))
    assert len(cols) == 6 and len(rows) == 4, f'Expected 6x4 grid, got {len(cols)}x{len(rows)}'

    sprites: dict[str, Image.Image] = {}
    for color_idx, color in enumerate(['w', 'b']):
        r_light = rows[color_idx * 2]
        r_dark = rows[color_idx * 2 + 1]
        for ci, piece_ch in enumerate(REF_COL_PIECES):
            c0, c1 = cols[ci]
            h = min(r_light[1] - r_light[0], r_dark[1] - r_dark[0])
            w = c1 - c0
            img_l = a[r_light[0] : r_light[0] + h, c0 : c0 + w] / 255.0
            img_d = a[r_dark[0] : r_dark[0] + h, c0 : c0 + w] / 255.0

            bg_l = np.median(
                np.concatenate([img_l[8:12, 8:14].reshape(-1, 3), img_l[8:12, -14:-8].reshape(-1, 3)]),
                axis=0,
            )
            bg_d = np.median(
                np.concatenate([img_d[8:12, 8:14].reshape(-1, 3), img_d[8:12, -14:-8].reshape(-1, 3)]),
                axis=0,
            )

            diff_bg = bg_l - bg_d
            denom = float(np.dot(diff_bg, diff_bg))
            diff_im = img_l - img_d
            one_minus_alpha = np.sum(diff_im * diff_bg[None, None, :], axis=2) / denom
            alpha = np.clip(1.0 - one_minus_alpha, 0.0, 1.0)
            alpha[:5, :5] = 0.0
            alpha[:5, -5:] = 0.0
            alpha[-5:, :5] = 0.0
            alpha[-5:, -5:] = 0.0
            alpha[alpha < 0.025] = 0.0

            denom_a = np.maximum(alpha[:, :, None], 1e-4)
            fg_l = (img_l - (1.0 - alpha[:, :, None]) * bg_l[None, None, :]) / denom_a
            fg_d = (img_d - (1.0 - alpha[:, :, None]) * bg_d[None, None, :]) / denom_a
            fg = np.clip(0.5 * (fg_l + fg_d), 0.0, 1.0)

            rgba = np.zeros((h, w, 4), dtype=np.uint8)
            rgba[:, :, :3] = np.round(fg * 255.0).astype(np.uint8)
            rgba[:, :, 3] = np.round(alpha * 255.0).astype(np.uint8)
            pil_sprite = Image.fromarray(rgba, mode='RGBA').resize((80, 80), Image.Resampling.LANCZOS)

            fen_ch = piece_ch if color == 'w' else piece_ch.lower()
            sprites[fen_ch] = pil_sprite
            if save_dir is not None:
                save_dir.mkdir(parents=True, exist_ok=True)
                pil_sprite.save(save_dir / f'{color}{piece_ch}.png')

    return sprites


def _download_one_lichess_set(sname: str, cache_dir: Path, size: int = 80) -> tuple[str, dict[str, Image.Image] | None]:
    if resvg_py is None:
        return f'li:{sname}', None
    sdir = cache_dir / 'lichess' / sname
    sdir.mkdir(parents=True, exist_ok=True)
    sprites: dict[str, Image.Image] = {}
    for pk in PIECE_KEYS:
        png_path = sdir / f'{pk}.png'
        if not png_path.is_file():
            url = f'https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/{sname}/{pk}.svg'
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=15) as resp:
                    svg_str = resp.read().decode('utf-8')
                png_bytes = resvg_py.svg_to_bytes(svg_string=svg_str, width=size, height=size)
                png_path.write_bytes(png_bytes)
            except Exception:
                return f'li:{sname}', None
        fen_ch = pk[1] if pk[0] == 'w' else pk[1].lower()
        sprites[fen_ch] = Image.open(png_path).convert('RGBA').resize((size, size), Image.Resampling.LANCZOS)
    return f'li:{sname}', sprites if len(sprites) == 12 else None


def _download_one_chesscom_set(sname: str, cache_dir: Path, size: int = 80) -> tuple[str, dict[str, Image.Image] | None]:
    sdir = cache_dir / 'chesscom' / sname
    sdir.mkdir(parents=True, exist_ok=True)
    sprites: dict[str, Image.Image] = {}
    for pk in PIECE_KEYS:
        png_path = sdir / f'{pk}.png'
        if not png_path.is_file():
            code = pk.lower()
            url = f'https://images.chesscomfiles.com/chess-themes/pieces/{sname}/150/{code}.png'
            try:
                req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
                with urllib.request.urlopen(req, timeout=15) as resp:
                    data = resp.read()
                im = Image.open(io.BytesIO(data)).convert('RGBA').resize((size, size), Image.Resampling.LANCZOS)
                im.save(png_path)
            except Exception:
                return f'cc:{sname}', None
        fen_ch = pk[1] if pk[0] == 'w' else pk[1].lower()
        sprites[fen_ch] = Image.open(png_path).convert('RGBA').resize((size, size), Image.Resampling.LANCZOS)
    return f'cc:{sname}', sprites if len(sprites) == 12 else None


def fetch_all_piece_sets(
    cache_dir: Path,
    lichess_names: list[str],
    chesscom_names: list[str],
    size: int = 80,
) -> dict[str, dict[str, Image.Image]]:
    out: dict[str, dict[str, Image.Image]] = {}
    with ThreadPoolExecutor(max_workers=16) as pool:
        futs = []
        for s in lichess_names:
            futs.append(pool.submit(_download_one_lichess_set, s, cache_dir, size))
        for s in chesscom_names:
            futs.append(pool.submit(_download_one_chesscom_set, s, cache_dir, size))
        for fut in as_completed(futs):
            name, sprites = fut.result()
            if sprites is not None:
                out[name] = sprites
    return out


def find_perspective_coeffs(
    dst_pts: list[tuple[float, float]],
    src_pts: list[tuple[float, float]],
) -> tuple[float, ...]:
    """Compute PIL PERSPECTIVE coefficients mapping output (dst) -> input (src)."""
    matrix = []
    for (x, y), (u, v) in zip(dst_pts, src_pts):
        matrix.append([x, y, 1.0, 0.0, 0.0, 0.0, -u * x, -u * y])
        matrix.append([0.0, 0.0, 0.0, x, y, 1.0, -v * x, -v * y])
    A = np.asarray(matrix, dtype=np.float64)
    B = np.asarray([c for pt in src_pts for c in pt], dtype=np.float64)
    res = np.linalg.solve(A, B)
    return tuple(float(v) for v in res)


def apply_photo_artifacts(arr: np.ndarray, rng: random.Random) -> np.ndarray:
    """Apply curved-monitor phone photo artifacts to HxWx3 float32 array in [0, 255]."""
    H, W, _ = arr.shape
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    xn = xx / max(1, W - 1)
    yn = yy / max(1, H - 1)

    # 1. Uneven screen luminance gradient + curved monitor reflection / glare
    if rng.random() < 0.85:
        gx = rng.uniform(-0.24, 0.24)
        gy = rng.uniform(-0.24, 0.24)
        grad = 1.0 + gx * (xn - 0.5) + gy * (yn - 0.5)
        arr = arr * grad[:, :, None]

    if rng.random() < 0.35:
        cx = rng.uniform(-0.2, 1.2)
        cy = rng.uniform(-0.2, 1.2)
        rad = rng.uniform(0.35, 1.1)
        strength = rng.uniform(12.0, 68.0)
        glare = np.exp(-(((xn - cx) ** 2 + (yn - cy) ** 2) / (2 * rad * rad))) * strength
        arr = arr + glare[:, :, None]

    # 2. LCD / OLED subpixel moire & scanlines
    if rng.random() < 0.65:
        period = rng.uniform(2.3, 8.5)
        angle = rng.uniform(-0.42, 0.42) + (math.pi / 2 if rng.random() < 0.35 else 0.0)
        phase = rng.uniform(0, 2 * math.pi)
        coord = (xx * math.cos(angle) + yy * math.sin(angle)) * (2 * math.pi / period) + phase
        amp = rng.uniform(3.5, 18.0)
        if rng.random() < 0.55:
            # Rainbow RGB subpixel moire (slight phase shift per channel)
            dp = rng.uniform(0.4, 2.2)
            moire = np.stack([
                np.sin(coord),
                np.sin(coord + dp),
                np.sin(coord + 2 * dp),
            ], axis=-1) * amp
        else:
            # Neutral luminance scanline / moire wave
            moire = (np.sin(coord) * amp)[:, :, None]
        arr = arr + moire

    # 3. Phone camera white-balance color cast & gamma/exposure
    r_gain = rng.uniform(0.78, 1.22)
    g_gain = rng.uniform(0.86, 1.14)
    b_gain = rng.uniform(0.78, 1.28)
    arr = arr * np.array([r_gain, g_gain, b_gain], dtype=np.float32)[None, None, :]

    arr = np.clip(arr, 0.0, 255.0)
    if rng.random() < 0.65:
        gamma = rng.uniform(0.70, 1.38)
        arr = 255.0 * np.power(arr / 255.0, gamma)

    # 4. Camera sensor ISO noise (Gaussian)
    if rng.random() < 0.75:
        sigma = rng.uniform(2.0, 13.5)
        noise = np.random.default_rng(rng.randint(0, 2**31 - 1)).normal(0.0, sigma, arr.shape).astype(np.float32)
        arr = arr + noise

    return np.clip(arr, 0.0, 255.0)


def render_tile(
    sset: dict[str, Image.Image],
    cls_idx: int,
    rng: random.Random,
    font: ImageFont.ImageFont,
    photo_prob: float = 0.52,
) -> np.ndarray:
    """Render one 32x32 CHW float32 tile from a 3x3 board neighborhood (real neighbor bleed!)."""
    sq = 64
    pad = 20
    canvas_sz = sq + 2 * pad  # 104x104: center square is [20..84, 20..84]

    if rng.random() < 0.88:
        light_rgb, dark_rgb = rng.choice(BOARD_THEMES)
    else:
        # Random plausible light/dark square colors
        l0 = rng.randint(175, 250)
        d0 = rng.randint(60, 165)
        light_rgb = (
            int(np.clip(l0 + rng.randint(-22, 22), 140, 252)),
            int(np.clip(l0 + rng.randint(-22, 22), 140, 252)),
            int(np.clip(l0 + rng.randint(-22, 22), 140, 252)),
        )
        dark_rgb = (
            int(np.clip(d0 + rng.randint(-28, 28), 35, 195)),
            int(np.clip(d0 + rng.randint(-28, 28), 35, 195)),
            int(np.clip(d0 + rng.randint(-28, 28), 35, 195)),
        )

    def jitter_rgb(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
        return tuple(int(np.clip(c + rng.randint(-12, 12), 10, 252)) for c in rgb)

    if rng.random() < 0.7:
        light_rgb = jitter_rgb(light_rgb)
        dark_rgb = jitter_rgb(dark_rgb)

    center_dark = rng.random() < 0.5
    c_rgb = dark_rgb if center_dark else light_rgb
    n_rgb = light_rgb if center_dark else dark_rgb

    # Build 3x3 checkerboard neighborhood so shifted/warped crops see REAL adjacent squares!
    bg = Image.new('RGBA', (canvas_sz, canvas_sz), (*n_rgb, 255))
    draw = ImageDraw.Draw(bg)
    # Center square
    draw.rectangle([pad, pad, pad + sq - 1, pad + sq - 1], fill=(*c_rgb, 255))
    # 4 diagonal corners share center square color
    draw.rectangle([0, 0, pad - 1, pad - 1], fill=(*c_rgb, 255))
    draw.rectangle([pad + sq, 0, canvas_sz - 1, pad - 1], fill=(*c_rgb, 255))
    draw.rectangle([0, pad + sq, pad - 1, canvas_sz - 1], fill=(*c_rgb, 255))
    draw.rectangle([pad + sq, pad + sq, canvas_sz - 1, canvas_sz - 1], fill=(*c_rgb, 255))

    # Optional board edge border on one side (~14% chance, like rank 1/8 or file a/h)
    if rng.random() < 0.14:
        border_col = (rng.randint(15, 70), rng.randint(15, 70), rng.randint(15, 70), 255)
        side = rng.randint(0, 3)
        if side == 0:
            draw.rectangle([0, 0, canvas_sz - 1, pad - 1], fill=border_col)
        elif side == 1:
            draw.rectangle([0, pad + sq, canvas_sz - 1, canvas_sz - 1], fill=border_col)
        elif side == 2:
            draw.rectangle([0, 0, pad - 1, canvas_sz - 1], fill=border_col)
        else:
            draw.rectangle([pad + sq, 0, canvas_sz - 1, canvas_sz - 1], fill=border_col)

    # Optional surface texture: wood grain OR mottled mossy/marble pattern (~26%)
    tex_roll = rng.random()
    if tex_roll < 0.14:
        grain_arr = np.asarray(bg, dtype=np.float32)
        wave = np.sin(np.linspace(0, rng.uniform(6, 22), canvas_sz))[None, :, None] * rng.uniform(3, 9)
        grain_arr[:, :, :3] = np.clip(grain_arr[:, :, :3] + wave, 0, 255)
        bg = Image.fromarray(grain_arr.astype(np.uint8), mode='RGBA')
        draw = ImageDraw.Draw(bg)
    elif tex_roll < 0.26:
        # Textured stone/moss/marble patches (like Chess.com nature/bases/marble boards)
        tex_arr = np.asarray(bg, dtype=np.float32)
        np_rng = np.random.default_rng(rng.randint(0, 2**31 - 1))
        low = np_rng.uniform(-1.0, 1.0, (12, 12)).astype(np.float32)
        low_im = Image.fromarray(np.clip((low + 1.0) * 127.5, 0, 255).astype(np.uint8), mode='L')
        patch = np.asarray(low_im.resize((canvas_sz, canvas_sz), Image.Resampling.BICUBIC), dtype=np.float32) / 127.5 - 1.0
        amp = rng.uniform(7.0, 20.0)
        tex_arr[:, :, :3] = np.clip(tex_arr[:, :, :3] + patch[:, :, None] * amp, 0, 255)
        bg = Image.fromarray(tex_arr.astype(np.uint8), mode='RGBA')
        draw = ImageDraw.Draw(bg)

    # Optional last-move highlight on center square (~22%)
    if rng.random() < 0.22:
        hr, hg, hb, ha = rng.choice(HIGHLIGHTS)
        a = min(0.85, max(0.15, ha * rng.uniform(0.75, 1.15)))
        ov = Image.new('RGBA', (sq, sq), (hr, hg, hb, int(a * 255)))
        bg.alpha_composite(ov, (pad, pad))
        draw = ImageDraw.Draw(bg)

    # Optional check red radial glow on king square (~18% for K/k, ~2% other)
    is_king = cls_idx in (6, 12)
    if (is_king and rng.random() < 0.20) or rng.random() < 0.02:
        yy, xx = np.mgrid[0:sq, 0:sq].astype(np.float32)
        d = np.hypot((xx - sq / 2) / (sq / 2), (yy - sq / 2) / (sq / 2))
        a = np.clip((1.0 - d / 1.05), 0.0, 1.0) * rng.uniform(0.55, 0.85)
        ov = np.zeros((sq, sq, 4), dtype=np.uint8)
        ov[:, :, 0] = 225
        ov[:, :, 1] = 48
        ov[:, :, 2] = 42
        ov[:, :, 3] = np.round(a * 255).astype(np.uint8)
        bg.alpha_composite(Image.fromarray(ov, mode='RGBA'), (pad, pad))
        draw = ImageDraw.Draw(bg)

    # Optional corner coordinates (~26%)
    if rng.random() < 0.26:
        coord_col = (*[int(np.clip(c + rng.randint(-20, 20), 0, 255)) for c in n_rgb], 235)
        if rng.random() < 0.5:
            lbl = rng.choice('12345678')
            draw.text((pad + rng.randint(1, 4), pad + rng.randint(0, 3)), lbl, fill=coord_col, font=font)
        else:
            lbl = rng.choice('abcdefgh')
            draw.text((pad + sq - rng.randint(9, 13), pad + sq - rng.randint(13, 16)), lbl, fill=coord_col, font=font)

    # Optional neighbor piece peeking slightly into border (~35%)
    if rng.random() < 0.35:
        nb_ch = CH[rng.randint(1, 12)]
        nb_sp = sset[nb_ch].resize((sq, sq), Image.Resampling.BILINEAR)
        side = rng.randint(0, 3)
        offsets = [(pad, pad - sq), (pad, pad + sq), (pad - sq, pad), (pad + sq, pad)]
        bg.alpha_composite(nb_sp, offsets[side])

    # Composite center piece if non-empty
    if cls_idx > 0:
        sp0 = sset[CH[cls_idx]]
        # Slight horizontal/vertical aspect jitter for 3D / diverse rendering
        sx = rng.uniform(0.84, 1.06)
        sy = sx * rng.uniform(0.92, 1.08)
        nw = max(16, int(round(sq * sx)))
        nh = max(16, int(round(sq * sy)))
        sp = sp0.resize((nw, nh), Image.Resampling.LANCZOS)
        ox = pad + (sq - nw) // 2 + rng.randint(-4, 4)
        oy = pad + (sq - nh) // 2 + rng.randint(-4, 4)
        bg.alpha_composite(sp, (ox, oy))

    # Optional UI overlays: legal move dot/ring, realistic chess arrows (with arrowheads!), corner badge
    if cls_idx == 0 and rng.random() < 0.09:
        ov = Image.new('RGBA', (canvas_sz, canvas_sz), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        r_dot = rng.randint(7, 11)
        cx, cy = pad + sq // 2, pad + sq // 2
        od.ellipse([cx - r_dot, cy - r_dot, cx + r_dot, cy + r_dot], fill=(20, 25, 30, rng.randint(55, 110)))
        bg = Image.alpha_composite(bg, ov)
    if rng.random() < (0.18 if cls_idx == 0 else 0.11):
        bg = draw_chess_arrow_overlay(bg, pad, sq, rng, is_empty=(cls_idx == 0))
    if cls_idx > 0 and rng.random() < 0.08:
        ov = Image.new('RGBA', (canvas_sz, canvas_sz), (0, 0, 0, 0))
        od = ImageDraw.Draw(ov)
        r_b = rng.randint(6, 10)
        bc = rng.choice([(103, 159, 56, 240), (207, 56, 50, 240), (27, 166, 160, 240), (227, 128, 36, 240)])
        od.ellipse([pad + sq - 2 * r_b, pad, pad + sq, pad + 2 * r_b], fill=bc)
        bg = Image.alpha_composite(bg, ov)

    rgb = bg.convert('RGB')
    is_photo = rng.random() < photo_prob

    # Geometric warp & crop of the center square [pad..pad+sq, pad..pad+sq]
    if is_photo:
        # Realistic perspective keystone + curved-monitor horizontal foreshortening + tilt + crop drift
        dx = rng.uniform(-9.0, 9.0)
        dy = rng.uniform(-9.0, 9.0)
        # Aspect foreshortening (edge of curved monitor squeezes X)
        scale_x = rng.uniform(0.76, 1.24)
        scale_y = rng.uniform(0.84, 1.18)
        angle = math.radians(rng.uniform(-9.5, 9.5))
        shear_x = rng.uniform(-0.16, 0.16)
        shear_y = rng.uniform(-0.10, 0.10)
        ca, sa = math.cos(angle), math.sin(angle)

        cx0 = pad + sq * 0.5 + dx
        cy0 = pad + sq * 0.5 + dy
        half = sq * 0.5

        base_corners = [(-half, -half), (half, -half), (half, half), (-half, half)]
        src_pts: list[tuple[float, float]] = []
        for bx, by in base_corners:
            # Apply foreshortening + shear + rotation + keystone jitter
            ux = (bx + shear_x * by) / scale_x
            uy = (by + shear_y * bx) / scale_y
            rx = ux * ca - uy * sa + rng.uniform(-4.5, 4.5)
            ry = ux * sa + uy * ca + rng.uniform(-4.5, 4.5)
            src_pts.append((cx0 + rx, cy0 + ry))

        dst_pts = [(0.0, 0.0), (float(sq), 0.0), (float(sq), float(sq)), (0.0, float(sq))]
        coeffs = find_perspective_coeffs(dst_pts, src_pts)
        cropped = rgb.transform((sq, sq), Image.Transform.PERSPECTIVE, coeffs, resample=Image.Resampling.BILINEAR)
    else:
        # Clean screenshot with mild crop shift & slight scale mismatch
        dx = rng.uniform(-4.0, 4.0)
        dy = rng.uniform(-4.0, 4.0)
        sc = rng.uniform(0.93, 1.07)
        half = sq * 0.5 * sc
        cx0 = pad + sq * 0.5 + dx
        cy0 = pad + sq * 0.5 + dy
        cropped = rgb.crop((cx0 - half, cy0 - half, cx0 + half, cy0 + half)).resize(
            (sq, sq), Image.Resampling.BILINEAR
        )

    if is_photo:
        # Apply curved-monitor optical & phone camera artifacts
        arr_f = apply_photo_artifacts(np.asarray(cropped, dtype=np.float32), rng)
        cropped = Image.fromarray(arr_f.astype(np.uint8), mode='RGB')

        if rng.random() < 0.55:
            cropped = ImageEnhance.Color(cropped).enhance(rng.uniform(0.45, 1.35))
        if rng.random() < 0.55:
            cropped = ImageEnhance.Contrast(cropped).enhance(rng.uniform(0.75, 1.32))
        if rng.random() < 0.45:
            cropped = cropped.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.4, 1.55)))
        if rng.random() < 0.72:
            buf = io.BytesIO()
            cropped.save(buf, format='JPEG', quality=rng.randint(28, 88))
            buf.seek(0)
            cropped = Image.open(buf).convert('RGB')
    else:
        if rng.random() < 0.45:
            cropped = ImageEnhance.Brightness(cropped).enhance(rng.uniform(0.88, 1.12))
        if rng.random() < 0.45:
            cropped = ImageEnhance.Contrast(cropped).enhance(rng.uniform(0.88, 1.15))
        if rng.random() < 0.18:
            cropped = cropped.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.3, 0.75)))
        if rng.random() < 0.45:
            buf = io.BytesIO()
            cropped.save(buf, format='JPEG', quality=rng.randint(55, 95))
            buf.seek(0)
            cropped = Image.open(buf).convert('RGB')

    interp = rng.choice([Image.Resampling.BILINEAR, Image.Resampling.BICUBIC, Image.Resampling.LANCZOS])
    small = cropped.resize((32, 32), interp)
    arr = np.asarray(small, dtype=np.float32) / 255.0 - 0.5
    return arr.transpose(2, 0, 1)


class ChessTileDataset(Dataset):
    """On-the-fly infinite-variation chess tile dataset."""

    def __init__(
        self,
        piece_sets: list[tuple[str, dict[str, Image.Image], float]],
        length: int,
        base_seed: int,
        photo_prob: float = 0.52,
    ) -> None:
        self.sets = [s for _, s, _ in piece_sets]
        weights = np.array([w for _, _, w in piece_sets], dtype=np.float64)
        self.cdf = np.cumsum(weights / weights.sum())
        self.length = length
        self.base_seed = base_seed
        self.photo_prob = photo_prob
        self.epoch = 0
        try:
            self.font = ImageFont.truetype('arial.ttf', 11)
        except Exception:
            self.font = ImageFont.load_default()

    def set_epoch(self, ep: int) -> None:
        self.epoch = ep

    def __len__(self) -> int:
        return self.length

    def __getitem__(self, idx: int) -> tuple[torch.Tensor, int]:
        rng = random.Random(self.base_seed + self.epoch * 1_000_003 + idx)
        # Balanced classes with 2x weight on empty squares (since ~50% of real board is empty)
        slot = idx % 14
        cls_idx = 0 if slot in (0, 13) else slot
        u = rng.random()
        si = int(np.searchsorted(self.cdf, u))
        if si >= len(self.sets):
            si = len(self.sets) - 1
        arr = render_tile(self.sets[si], cls_idx, rng, self.font, photo_prob=self.photo_prob)
        return torch.from_numpy(arr), cls_idx


def eval_board_image(nets: list[nn.Module], img_path: Path, gt_fen: str, label: str = 'Board') -> tuple[int, float]:
    gt: list[str] = []
    for row in gt_fen.split('/'):
        for ch in row:
            if ch.isdigit():
                gt.extend([''] * int(ch))
            else:
                gt.append(ch)
    assert len(gt) == 64

    im = Image.open(img_path).convert('RGB')
    sq = im.width / 8.0
    xs = []
    for r in range(8):
        for c in range(8):
            tile = im.crop((c * sq, r * sq, (c + 1) * sq, (r + 1) * sq)).resize(
                (32, 32), Image.Resampling.BILINEAR
            )
            arr = np.asarray(tile, dtype=np.float32) / 255.0 - 0.5
            xs.append(arr.transpose(2, 0, 1))
    X = torch.from_numpy(np.stack(xs))
    with torch.no_grad():
        probs = sum(F.softmax(m(X), dim=1) for m in nets) / len(nets)
    preds = [CH[i] for i in probs.argmax(dim=1).tolist()]
    confs = probs.max(dim=1).values.tolist()
    ok = sum(p == g for p, g in zip(preds, gt))
    min_conf = min(confs)
    print(f'[{label}] {ok}/64 ({ok / 64 * 100:.1f}%), min_conf={min_conf:.3f}')
    for i, (p, g, cf) in enumerate(zip(preds, gt, confs)):
        if p != g or cf < 0.75:
            sq_name = 'abcdefgh'[i % 8] + str(8 - i // 8)
            print(f'  {sq_name}: true={g or ".":>1} pred={p or ".":>1} conf={cf:.3f}')
    return ok, min_conf


@torch.no_grad()
def eval_loader(nets: list[nn.Module], loader: DataLoader, device: torch.device, label: str) -> float:
    correct = 0
    total = 0
    for xb, yb in loader:
        xb = xb.to(device, non_blocking=True)
        yb = yb.to(device, non_blocking=True)
        probs = sum(F.softmax(m(xb), dim=1) for m in nets) / len(nets)
        correct += int((probs.argmax(dim=1) == yb).sum().item())
        total += len(yb)
    acc = correct / max(1, total)
    print(f'[{label}] acc={acc * 100:.2f}% ({correct}/{total})')
    return acc


def train_one_model(
    train_sets: list[tuple[str, dict[str, Image.Image], float]],
    val_clean_loader: DataLoader,
    val_photo_loader: DataLoader,
    device: torch.device,
    epochs: int,
    samples_per_epoch: int,
    batch_size: int,
    lr: float,
    num_workers: int,
    seed: int,
) -> PieceCNN2Fused:
    torch.manual_seed(seed)
    np.random.seed(seed)
    random.seed(seed)

    model = PieceCNN2(dropout=0.25).to(device)
    ds = ChessTileDataset(train_sets, length=samples_per_epoch, base_seed=seed * 10000, photo_prob=0.52)
    loader = DataLoader(
        ds,
        batch_size=batch_size,
        shuffle=True,
        num_workers=num_workers,
        pin_memory=(device.type == 'cuda'),
        persistent_workers=(num_workers > 0),
    )

    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=2e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs, eta_min=1e-5)

    t0 = time.time()
    for ep in range(epochs):
        ds.set_epoch(ep)
        model.train()
        loss_sum = 0.0
        n_seen = 0
        for xb, yb in loader:
            xb = xb.to(device, non_blocking=True)
            yb = yb.to(device, non_blocking=True)
            logits = model(xb)
            loss = F.cross_entropy(logits, yb, label_smoothing=0.025)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.5)
            opt.step()
            loss_sum += float(loss.item()) * len(yb)
            n_seen += len(yb)
        sched.step()
        if (ep + 1) % 5 == 0 or ep == epochs - 1:
            model.eval()
            elapsed = time.time() - t0
            print(
                f'  ep {ep + 1:2d}/{epochs}  loss={loss_sum / n_seen:.4f}  '
                f'lr={sched.get_last_lr()[0]:.2e}  ({elapsed:.1f}s)'
            )
            if (ep + 1) % 10 == 0 or ep == epochs - 1:
                eval_loader([model], val_clean_loader, device, '  val-clean')
                eval_loader([model], val_photo_loader, device, '  val-curved-photo')

    return to_fused(model.cpu())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=ROOT / 'public/data/pieces.bin')
    parser.add_argument('--sheet', type=Path, default=None, help='Optional 4x6 custom reference sheet PNG')
    parser.add_argument('--test-board', type=Path, default=None, help='Hold-out real 8x8 board screenshot')
    parser.add_argument(
        '--test-fen',
        default='r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1',
    )
    parser.add_argument('--cache-dir', type=Path, default=ROOT / '.venv-ml/piece_cache')
    parser.add_argument('--models', type=int, default=2, help='Ensemble size (2 => 1.25 MB float16)')
    parser.add_argument('--epochs', type=int, default=32)
    parser.add_argument('--samples-per-epoch', type=int, default=22400)
    parser.add_argument('--batch-size', type=int, default=256)
    parser.add_argument('--lr', type=float, default=1.6e-3)
    parser.add_argument('--workers', type=int, default=8)
    args = parser.parse_args()

    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    print(f'Device: {device}' + (f' ({torch.cuda.get_device_name(0)})' if device.type == 'cuda' else ''))

    print('Fetching Lichess & Chess.com piece sets...')
    t_dl = time.time()
    train_dict = fetch_all_piece_sets(args.cache_dir, LICHESS_TRAIN_SETS, CHESSCOM_TRAIN_SETS)
    holdout_dict = fetch_all_piece_sets(args.cache_dir, LICHESS_HOLDOUT_SETS, CHESSCOM_HOLDOUT_SETS)
    if args.sheet and args.sheet.is_file():
        train_dict['custom'] = extract_sprites_from_sheet(args.sheet)
        print(f'Extracted custom piece sheet: {args.sheet.name}')
    print(f'Loaded {len(train_dict)} train sets + {len(holdout_dict)} unseen holdout sets in {time.time() - t_dl:.1f}s')

    train_sets: list[tuple[str, dict[str, Image.Image], float]] = []
    for name, sprites in sorted(train_dict.items()):
        if name == 'custom':
            w = 3.5
        elif name in ('cc:neo', 'li:cburnett', 'li:merida', 'cc:classic'):
            w = 2.8
        elif name in PRIORITY_SET_NAMES:
            w = 1.8
        else:
            w = 1.0
        train_sets.append((name, sprites, w))

    holdout_sets = [(name, sprites, 1.0) for name, sprites in sorted(holdout_dict.items())]

    # Fixed validation loaders (clean screenshots, curved-monitor photos, unseen piece sets)
    val_clean_ds = ChessTileDataset(train_sets, length=2800, base_seed=900_001, photo_prob=0.0)
    val_photo_ds = ChessTileDataset(train_sets, length=2800, base_seed=910_001, photo_prob=1.0)
    val_unseen_ds = ChessTileDataset(holdout_sets, length=2800, base_seed=920_001, photo_prob=0.5)

    val_clean_loader = DataLoader(val_clean_ds, batch_size=256, num_workers=4)
    val_photo_loader = DataLoader(val_photo_ds, batch_size=256, num_workers=4)
    val_unseen_loader = DataLoader(val_unseen_ds, batch_size=256, num_workers=4)

    ensemble: list[PieceCNN2Fused] = []
    for mi in range(args.models):
        print(f'\n=== Training PCN2 model {mi + 1}/{args.models} ===')
        m = train_one_model(
            train_sets=train_sets,
            val_clean_loader=val_clean_loader,
            val_photo_loader=val_photo_loader,
            device=device,
            epochs=args.epochs,
            samples_per_epoch=args.samples_per_epoch,
            batch_size=args.batch_size,
            lr=args.lr,
            num_workers=args.workers,
            seed=101 + mi * 73,
        )
        ensemble.append(m)

    save_pcn2(ensemble, args.out)
    sz = args.out.stat().st_size
    print(f'\nSaved PCN2 ensemble ({len(ensemble)} models) -> {args.out} ({sz:,} bytes = {sz / 1024 / 1024:.2f} MiB)')

    # Reload quantized float16 weights and verify runtime parity
    reloaded = load_pcn2(args.out)
    reloaded_gpu = [m.to(device) for m in load_pcn2(args.out)]
    print('\n=== VERIFIED float16 PCN2 ENSEMBLE ===')
    eval_loader(reloaded_gpu, val_clean_loader, device, 'Val Clean Screenshots (f16)')
    eval_loader(reloaded_gpu, val_photo_loader, device, 'Val Curved-Monitor Photos (f16)')
    eval_loader(reloaded_gpu, val_unseen_loader, device, 'Val UNSEEN Piece Sets (f16)')
    if args.test_board and args.test_board.is_file():
        eval_board_image(reloaded, args.test_board, args.test_fen, label='Real User Screenshot (f16)')


if __name__ == '__main__':
    main()
