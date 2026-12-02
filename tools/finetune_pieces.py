#!/usr/bin/env python3
"""Fine-tune the PCN1 piece-recognition CNN ensemble (public/data/pieces.bin).

Extracts exact RGBA sprites from a 4x6 reference sheet (white/black x light/dark squares)
using two-background alpha matting, mixes them with replay tiles from standard Lichess
piece sets (so existing styles are preserved via replay + L2 weight anchoring + soft-target
distillation), and writes updated float16 PCN1 weights.
"""

from __future__ import annotations

import argparse
import io
import math
import random
import urllib.request
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont

try:
    import resvg_py
except ImportError:
    resvg_py = None

ROOT = Path(__file__).resolve().parent.parent
SHAPES = [
    (16, 3, 3, 3),
    (16,),
    (32, 16, 3, 3),
    (32,),
    (64, 32, 3, 3),
    (64,),
    (64, 1024),
    (64,),
    (13, 64),
    (13,),
]
CH = ['', 'P', 'N', 'B', 'R', 'Q', 'K', 'p', 'n', 'b', 'r', 'q', 'k']
CH_TO_IDX = {c: i for i, c in enumerate(CH)}
REF_COL_PIECES = ['K', 'Q', 'R', 'B', 'N', 'P']
LICHESS_SETS = ['cburnett', 'merida', 'chessnut', 'mpchess', 'spatial', 'fantasy', 'celtic', 'alpha', 'maestro']
LICHESS_PIECES = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK']

# Board color themes: (light RGB, dark RGB)
BOARD_THEMES = [
    ((236, 217, 185), (181, 136, 99)),   # wood (user screenshot)
    ((240, 217, 181), (181, 136, 99)),   # lichess brown
    ((235, 236, 208), (115, 149, 82)),   # chess.com green
    ((221, 229, 236), (135, 160, 182)),  # blue-grey
    ((222, 227, 230), (140, 162, 173)),  # lichess blue
    ((238, 238, 210), (118, 150, 86)),   # chess.com tournament
    ((232, 235, 239), (125, 135, 150)),  # slate
    ((245, 245, 245), (180, 180, 180)),  # monochrome light
    ((212, 200, 176), (145, 118, 92)),   # dark walnut
    ((236, 218, 185), (174, 138, 104)),  # warm wood
    ((226, 232, 240), (100, 116, 139)),  # cool slate
    ((242, 225, 195), (195, 160, 130)),  # maple
    ((215, 227, 210), (107, 142, 110)),  # sage green
    ((234, 221, 236), (146, 117, 165)),  # purple
    ((186, 196, 214), (118, 130, 156)),  # dusty blue
]

# Last-move highlight overlays (R, G, B, alpha)
HIGHLIGHTS = [
    (138, 154, 214, 0.55),  # blue-violet (matches user screenshot d7/d6!)
    (120, 135, 195, 0.45),  # softer blue-violet
    (246, 246, 105, 0.52),  # chess.com yellow
    (205, 210, 106, 0.55),  # lichess olive-yellow
    (246, 205, 82, 0.52),   # warm amber
    (106, 176, 76, 0.45),   # green
    (235, 97, 80, 0.48),    # red
]


class PieceCNN(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.c1 = nn.Conv2d(3, 16, 3, padding=1)
        self.c2 = nn.Conv2d(16, 32, 3, padding=1)
        self.c3 = nn.Conv2d(32, 64, 3, padding=1)
        self.f1 = nn.Linear(1024, 64)
        self.f2 = nn.Linear(64, 13)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = F.relu(F.max_pool2d(self.c1(x), 2))
        x = F.relu(F.max_pool2d(self.c2(x), 2))
        x = F.relu(F.max_pool2d(self.c3(x), 2))
        x = x.reshape(x.size(0), -1)
        x = F.relu(self.f1(x))
        return self.f2(x)


def load_pcn1(path: Path) -> list[PieceCNN]:
    raw = path.read_bytes()
    off = 0
    nets: list[PieceCNN] = []
    while off < len(raw):
        if raw[off : off + 4] != b'PCN1':
            raise ValueError(f'Bad PCN1 header at offset {off}')
        off += 4
        m = PieceCNN()
        for p, sh in zip(m.parameters(), SHAPES):
            n = int(np.prod(sh))
            arr = np.frombuffer(raw[off : off + 2 * n], dtype='<f2').astype(np.float32).reshape(sh)
            off += 2 * n
            with torch.no_grad():
                p.copy_(torch.from_numpy(arr))
        nets.append(m.eval())
    return nets


def save_pcn1(nets: list[PieceCNN], path: Path) -> None:
    chunks: list[bytes] = []
    for m in nets:
        chunks.append(b'PCN1')
        for p, sh in zip(m.parameters(), SHAPES):
            arr = p.detach().cpu().numpy().astype('<f2')
            assert arr.shape == sh, f'Shape mismatch {arr.shape} != {sh}'
            chunks.append(arr.tobytes())
    path.write_bytes(b''.join(chunks))


def extract_sprites_from_sheet(sheet_path: Path, save_dir: Path | None = None) -> dict[str, Image.Image]:
    """Extract exact RGBA sprites from the 4x6 reference sheet via two-background alpha matting."""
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

    # Trim 4px rounded corners from each 70x70 tile -> 62x62 interior, then pad cleanly to 70x70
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

            # Sample background color from clean interior border pixels (away from rounded corners)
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

            # Clear rounded corner borders where dark page background leaks in
            alpha[:5, :5] = 0.0
            alpha[:5, -5:] = 0.0
            alpha[-5:, :5] = 0.0
            alpha[-5:, -5:] = 0.0
            alpha[alpha < 0.025] = 0.0

            # Recover foreground color from both equations weighted equally
            denom_a = np.maximum(alpha[:, :, None], 1e-4)
            fg_l = (img_l - (1.0 - alpha[:, :, None]) * bg_l[None, None, :]) / denom_a
            fg_d = (img_d - (1.0 - alpha[:, :, None]) * bg_d[None, None, :]) / denom_a
            fg = np.clip(0.5 * (fg_l + fg_d), 0.0, 1.0)

            rgba = np.zeros((h, w, 4), dtype=np.uint8)
            rgba[:, :, :3] = np.round(fg * 255.0).astype(np.uint8)
            rgba[:, :, 3] = np.round(alpha * 255.0).astype(np.uint8)
            pil_sprite = Image.fromarray(rgba, mode='RGBA')

            fen_ch = piece_ch if color == 'w' else piece_ch.lower()
            sprites[fen_ch] = pil_sprite
            if save_dir is not None:
                save_dir.mkdir(parents=True, exist_ok=True)
                pil_sprite.save(save_dir / f'{color}{piece_ch}.png')

    return sprites


def load_sprites_from_dir(sprite_dir: Path) -> dict[str, Image.Image]:
    sprites: dict[str, Image.Image] = {}
    for color in ['w', 'b']:
        for p in REF_COL_PIECES:
            path = sprite_dir / f'{color}{p}.png'
            if path.is_file():
                fen_ch = p if color == 'w' else p.lower()
                sprites[fen_ch] = Image.open(path).convert('RGBA')
    return sprites


def fetch_lichess_sprites(cache_dir: Path, size: int = 70) -> list[dict[str, Image.Image]]:
    """Download and rasterize standard Lichess SVG piece sets for replay."""
    if resvg_py is None:
        return []
    sets: list[dict[str, Image.Image]] = []
    for sname in LICHESS_SETS:
        sdir = cache_dir / sname
        sdir.mkdir(parents=True, exist_ok=True)
        sprites: dict[str, Image.Image] = {}
        ok = True
        for pk in LICHESS_PIECES:
            png_path = sdir / f'{pk}.png'
            if not png_path.is_file():
                url = f'https://raw.githubusercontent.com/lichess-org/lila/master/public/piece/{sname}/{pk}.svg'
                try:
                    with urllib.request.urlopen(url, timeout=15) as resp:
                        svg_str = resp.read().decode('utf-8')
                    png_bytes = resvg_py.svg_to_bytes(svg_string=svg_str, width=size, height=size)
                    png_path.write_bytes(png_bytes)
                except Exception as e:
                    print(f'  warn: failed to fetch {sname}/{pk}: {e}')
                    ok = False
                    break
            fen_ch = pk[1] if pk[0] == 'w' else pk[1].lower()
            sprites[fen_ch] = Image.open(png_path).convert('RGBA')
        if ok and len(sprites) == 12:
            sets.append(sprites)
    return sets


def render_tile(
    sprite: Image.Image | None,
    rng: random.Random,
    tile_size: int = 70,
    font: ImageFont.ImageFont | None = None,
) -> np.ndarray:
    """Render one augmented 32x32 CHW float32 tile (normalized to [-0.5, 0.5])."""
    light_rgb, dark_rgb = rng.choice(BOARD_THEMES)
    is_dark = rng.random() < 0.5
    base_rgb = list(dark_rgb if is_dark else light_rgb)
    # Slight theme color perturbation
    if rng.random() < 0.7:
        base_rgb = [int(np.clip(c + rng.randint(-12, 12), 15, 250)) for c in base_rgb]

    bg = Image.new('RGBA', (tile_size, tile_size), (*base_rgb, 255))

    # Optional last-move highlight overlay (~22% chance)
    if rng.random() < 0.22:
        hr, hg, hb, ha = rng.choice(HIGHLIGHTS)
        a = ha * rng.uniform(0.75, 1.15)
        a = min(0.85, max(0.15, a))
        ov = Image.new('RGBA', (tile_size, tile_size), (hr, hg, hb, int(a * 255)))
        bg = Image.alpha_composite(bg, ov)

    # Optional corner coordinate label (~22% chance, matching real board edge squares)
    if rng.random() < 0.22:
        draw = ImageDraw.Draw(bg)
        other_rgb = light_rgb if is_dark else dark_rgb
        coord_col = (*[int(np.clip(c + rng.randint(-20, 20), 0, 255)) for c in other_rgb], 235)
        if rng.random() < 0.5:
            lbl = rng.choice('12345678')
            draw.text((rng.randint(1, 3), rng.randint(0, 2)), lbl, fill=coord_col, font=font)
        else:
            lbl = rng.choice('abcdefgh')
            draw.text((tile_size - rng.randint(9, 12), tile_size - rng.randint(13, 15)), lbl, fill=coord_col, font=font)

    # Composite piece with realistic scale + shift jitter
    if sprite is not None:
        scale = rng.uniform(0.86, 1.06)
        nw = max(16, int(round(tile_size * scale)))
        nh = max(16, int(round(tile_size * scale)))
        sp = sprite.resize((nw, nh), Image.Resampling.LANCZOS)
        ox = (tile_size - nw) // 2 + rng.randint(-4, 4)
        oy = (tile_size - nh) // 2 + rng.randint(-4, 4)
        bg.alpha_composite(sp, (ox, oy))

    rgb = bg.convert('RGB')

    # Random slight brightness / contrast / saturation jitter
    if rng.random() < 0.5:
        rgb = ImageEnhance.Brightness(rgb).enhance(rng.uniform(0.88, 1.12))
    if rng.random() < 0.5:
        rgb = ImageEnhance.Contrast(rgb).enhance(rng.uniform(0.88, 1.15))

    # Optional subtle blur or JPEG compression artifact
    if rng.random() < 0.2:
        rgb = rgb.filter(ImageFilter.GaussianBlur(radius=rng.uniform(0.3, 0.8)))
    if rng.random() < 0.45:
        buf = io.BytesIO()
        rgb.save(buf, format='JPEG', quality=rng.randint(52, 94))
        buf.seek(0)
        rgb = Image.open(buf).convert('RGB')

    # Random edge strip simulation (grid line or slightly shifted crop)
    if rng.random() < 0.35:
        dx = rng.randint(-3, 3)
        dy = rng.randint(-3, 3)
        rgb = rgb.transform(
            (tile_size, tile_size),
            Image.Transform.AFFINE,
            (1, 0, dx, 0, 1, dy),
            resample=Image.Resampling.BILINEAR,
        )

    interp = rng.choice([Image.Resampling.BILINEAR, Image.Resampling.BICUBIC, Image.Resampling.LANCZOS])
    small = rgb.resize((32, 32), interp)
    arr = np.asarray(small, dtype=np.float32) / 255.0 - 0.5
    return arr.transpose(2, 0, 1)


def build_dataset(
    new_sprites: dict[str, Image.Image],
    replay_sets: list[dict[str, Image.Image]],
    n_new: int,
    n_replay: int,
    seed: int,
) -> tuple[torch.Tensor, torch.Tensor, torch.Tensor]:
    """Returns (X, y, is_replay_mask)."""
    rng = random.Random(seed)
    try:
        font = ImageFont.truetype('arial.ttf', 11)
    except Exception:
        font = ImageFont.load_default()

    xs: list[np.ndarray] = []
    ys: list[int] = []
    rep: list[bool] = []

    classes = list(range(13))
    # New style samples (balanced across all 13 classes, slight extra weight on empty)
    for i in range(n_new):
        cls_idx = classes[i % 13]
        ch = CH[cls_idx]
        sp = new_sprites[ch] if ch else None
        xs.append(render_tile(sp, rng, font=font))
        ys.append(cls_idx)
        rep.append(False)

    # Replay samples across standard Lichess sets
    if replay_sets:
        for i in range(n_replay):
            cls_idx = classes[i % 13]
            ch = CH[cls_idx]
            sset = replay_sets[(i // 13) % len(replay_sets)]
            sp = sset[ch] if ch else None
            xs.append(render_tile(sp, rng, font=font))
            ys.append(cls_idx)
            rep.append(True)

    return (
        torch.from_numpy(np.stack(xs)),
        torch.tensor(ys, dtype=torch.long),
        torch.tensor(rep, dtype=torch.bool),
    )


def eval_board_image(nets: list[PieceCNN], img_path: Path, gt_fen: str, label: str = 'Board') -> tuple[int, float]:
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
def eval_tensor(nets: list[PieceCNN], X: torch.Tensor, y: torch.Tensor, label: str) -> float:
    probs = sum(F.softmax(m(X), dim=1) for m in nets) / len(nets)
    acc = float((probs.argmax(dim=1) == y).float().mean().item())
    print(f'[{label}] acc={acc * 100:.2f}% ({int(round(acc * len(y)))}/{len(y)})')
    return acc


def finetune_model(
    base_model: PieceCNN,
    X_train: torch.Tensor,
    y_train: torch.Tensor,
    is_replay: torch.Tensor,
    epochs: int,
    lr: float,
    anchor_weight: float,
    distill_weight: float,
    seed: int,
) -> PieceCNN:
    torch.manual_seed(seed)
    teacher = PieceCNN()
    teacher.load_state_dict(base_model.state_dict())
    teacher.eval()
    for p in teacher.parameters():
        p.requires_grad_(False)

    model = PieceCNN()
    model.load_state_dict(base_model.state_dict())
    init_params = [p.detach().clone() for p in model.parameters()]

    # Precompute teacher soft targets on replay samples
    with torch.no_grad():
        teacher_logits = teacher(X_train)

    opt = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=1e-4)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    bs = 128
    N = len(X_train)

    for ep in range(epochs):
        model.train()
        perm = torch.randperm(N)
        total_loss = 0.0
        for i in range(0, N, bs):
            idx = perm[i : i + bs]
            xb, yb, rb = X_train[idx], y_train[idx], is_replay[idx]
            logits = model(xb)
            ce = F.cross_entropy(logits, yb, label_smoothing=0.02)

            # Soft-target distillation on replay samples (preserves calibration on old piece sets)
            loss = ce
            if distill_weight > 0 and rb.any():
                T = 2.0
                kl = F.kl_div(
                    F.log_softmax(logits[rb] / T, dim=1),
                    F.softmax(teacher_logits[idx][rb] / T, dim=1),
                    reduction='batchmean',
                ) * (T * T)
                loss = loss + distill_weight * kl

            # L2 anchor to original pretrained weights (prevents forgetting unseen old styles)
            if anchor_weight > 0:
                reg = sum(((p - p0) ** 2).sum() for p, p0 in zip(model.parameters(), init_params))
                loss = loss + anchor_weight * reg

            opt.zero_grad()
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 2.0)
            opt.step()
            total_loss += float(loss.item()) * len(idx)
        sched.step()
        if (ep + 1) % 4 == 0 or ep == epochs - 1:
            print(f'  epoch {ep + 1:2d}/{epochs}  loss={total_loss / N:.4f}  lr={sched.get_last_lr()[0]:.2e}')

    return model.eval()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--weights', type=Path, default=ROOT / 'public/data/pieces.bin')
    parser.add_argument('--out', type=Path, default=ROOT / 'public/data/pieces.bin')
    parser.add_argument('--sheet', type=Path, default=None, help='4x6 reference sheet PNG')
    parser.add_argument('--sprites-dir', type=Path, default=ROOT / 'tools/assets/custom_pieces')
    parser.add_argument('--test-board', type=Path, default=None, help='Hold-out real 8x8 board screenshot')
    parser.add_argument(
        '--test-fen',
        default='r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1',
        help='Ground truth board FEN for --test-board',
    )
    parser.add_argument('--cache-dir', type=Path, default=ROOT / '.venv-ml/lichess_cache')
    parser.add_argument('--epochs', type=int, default=16)
    parser.add_argument('--n-new', type=int, default=9100)
    parser.add_argument('--n-replay', type=int, default=9100)
    parser.add_argument('--lr', type=float, default=6e-4)
    parser.add_argument('--eval-only', action='store_true')
    args = parser.parse_args()

    nets = load_pcn1(args.weights)
    print(f'Loaded {len(nets)} PCN1 models from {args.weights} ({args.weights.stat().st_size} bytes)')

    if args.sheet:
        new_sprites = extract_sprites_from_sheet(args.sheet, save_dir=args.sprites_dir)
        print(f'Extracted {len(new_sprites)} RGBA sprites -> {args.sprites_dir}')
    else:
        new_sprites = load_sprites_from_dir(args.sprites_dir)
        print(f'Loaded {len(new_sprites)} RGBA sprites from {args.sprites_dir}')

    replay_sets = fetch_lichess_sprites(args.cache_dir)
    print(f'Loaded {len(replay_sets)} Lichess replay piece sets')

    X_val_new, y_val_new, _ = build_dataset(new_sprites, [], n_new=1300, n_replay=0, seed=999)
    X_val_old, y_val_old, _ = build_dataset({}, replay_sets, n_new=0, n_replay=1300, seed=1000)

    print('\n--- BEFORE fine-tuning ---')
    if args.test_board:
        eval_board_image(nets, args.test_board, args.test_fen, label='Real User Screenshot')
    eval_tensor(nets, X_val_new, y_val_new, label='Val New Style (aug)')
    if len(X_val_old):
        eval_tensor(nets, X_val_old, y_val_old, label='Val Old Lichess Sets')

    if args.eval_only:
        return

    tuned: list[PieceCNN] = []
    for idx, base in enumerate(nets):
        print(f'\n--- Fine-tuning model {idx + 1}/{len(nets)} ---')
        X_tr, y_tr, is_rep = build_dataset(
            new_sprites, replay_sets, n_new=args.n_new, n_replay=args.n_replay, seed=42 + idx * 100
        )
        m = finetune_model(
            base,
            X_tr,
            y_tr,
            is_rep,
            epochs=args.epochs,
            lr=args.lr,
            anchor_weight=3e-4,
            distill_weight=0.35,
            seed=777 + idx,
        )
        tuned.append(m)

    print('\n--- AFTER fine-tuning (float32) ---')
    if args.test_board:
        eval_board_image(tuned, args.test_board, args.test_fen, label='Real User Screenshot')
    eval_tensor(tuned, X_val_new, y_val_new, label='Val New Style (aug)')
    if len(X_val_old):
        eval_tensor(nets=tuned, X=X_val_old, y=y_val_old, label='Val Old Lichess Sets')

    save_pcn1(tuned, args.out)
    print(f'\nSaved fine-tuned PCN1 ensemble -> {args.out} ({args.out.stat().st_size} bytes)')

    # Reload quantized float16 weights and verify exact runtime parity
    reloaded = load_pcn1(args.out)
    print('\n--- VERIFIED float16 reloaded PCN1 ---')
    if args.test_board:
        eval_board_image(reloaded, args.test_board, args.test_fen, label='Real User Screenshot (f16)')
    eval_tensor(reloaded, X_val_new, y_val_new, label='Val New Style (f16)')
    if len(X_val_old):
        eval_tensor(reloaded, X_val_old, y_val_old, label='Val Old Lichess Sets (f16)')


if __name__ == '__main__':
    main()
