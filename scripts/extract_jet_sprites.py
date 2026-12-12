"""Extract gold private-jet sprites from the labeled black sheet."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SRC = Path(
    r"C:\Users\schit\.cursor\projects\c-Users-schit-OneDrive-Arizona-State-University-Desktop-pubg-pixel-world\assets\Gold_Private_Jet_Pixel_Art_Sprite_Sheet-e5d6258b-effe-401e-9b7a-4c41cd6337d2.png"
)
OUT = (
    Path(__file__).resolve().parents[1]
    / "public"
    / "assets"
    / "props"
    / "vehicles"
    / "gold_private_jet"
)
ASSET_VERSION = 1
LABEL_CUT_X = 112

# name, count, y0, y1  (fly→drive, particles→ice to match VehicleFrameSet)
ROWS = [
    ("approach", 4, 24, 112),
    ("drive", 8, 142, 198),
    ("exit", 4, 218, 308),
    ("trail", 4, 310, 378),
    ("smoke", 4, 380, 452),
    ("ice", 4, 454, 530),
]


def content_mask(arr: np.ndarray) -> np.ndarray:
    """Black sheet: keep bright-enough opaque pixels; drop near-black."""
    rgb = arr[:, :, :3].astype(np.int16)
    lum = rgb.max(axis=2)
    return (arr[:, :, 3] > 20) & (lum >= 22)


def contiguous(mask_1d: np.ndarray, min_len: int = 4) -> list[tuple[int, int]]:
    ranges: list[tuple[int, int]] = []
    inb = False
    start = 0
    for i, v in enumerate(mask_1d):
        if v and not inb:
            inb = True
            start = i
        elif not v and inb:
            inb = False
            if i - start >= min_len:
                ranges.append((start, i - 1))
    if inb and len(mask_1d) - start >= min_len:
        ranges.append((start, len(mask_1d) - 1))
    return ranges


def split_wide(density: np.ndarray, x0: int, x1: int, parts: int) -> list[tuple[int, int]]:
    if parts <= 1:
        return [(x0, x1)]
    w = x1 - x0 + 1
    if w < parts * 10:
        step = w / parts
        return [(x0 + int(i * step), x0 + int((i + 1) * step) - 1) for i in range(parts)]
    seg = density[x0 : x1 + 1].astype(np.float64)
    k = np.ones(5) / 5.0
    smooth = np.convolve(np.pad(seg, 2, mode="edge"), k, mode="valid")
    mins: list[tuple[float, int]] = []
    for i in range(3, len(smooth) - 3):
        if smooth[i] <= smooth[i - 1] and smooth[i] <= smooth[i + 1]:
            mins.append((float(smooth[i]), x0 + i))
    mins.sort(key=lambda t: t[0])
    min_gap = max(10, w // (parts * 2))
    cuts: list[int] = []
    for _, xpos in mins:
        if len(cuts) >= parts - 1:
            break
        if xpos - x0 < 6 or x1 - xpos < 6:
            continue
        if all(abs(xpos - c) >= min_gap for c in cuts):
            cuts.append(xpos)
    if len(cuts) < parts - 1:
        step = w / parts
        return [(x0 + int(i * step), x0 + int((i + 1) * step) - 1) for i in range(parts)]
    cuts.sort()
    edges = [x0] + cuts + [x1 + 1]
    return [(edges[i], edges[i + 1] - 1) for i in range(parts)]


def segment_row(row: np.ndarray, count: int) -> list[tuple[int, int]]:
    mask = content_mask(row)
    # Drop left label gutter relative to this row crop (full-sheet x already cut in main)
    density = mask.sum(axis=0)
    ranges = contiguous(mask.any(axis=0), min_len=5)
    ranges = [(a, b) for a, b in ranges if density[a : b + 1].max() >= 3]
    # Drop tiny leftover label stubs
    ranges = [(a, b) for a, b in ranges if (b - a + 1) >= 14]
    if not ranges:
        return []

    while len(ranges) < count:
        widths = sorted(((b - a + 1, i, a, b) for i, (a, b) in enumerate(ranges)), reverse=True)
        _, idx, a, b = widths[0]
        need = min(2, count - len(ranges) + 1)
        parts = split_wide(density, a, b, need)
        if parts == [(a, b)]:
            break
        ranges = ranges[:idx] + parts + ranges[idx + 1 :]
        ranges.sort(key=lambda t: t[0])

    if len(ranges) > count:
        scored = sorted(((int(density[a : b + 1].sum()), a, b) for a, b in ranges), reverse=True)
        ranges = sorted([(a, b) for _, a, b in scored[:count]], key=lambda t: t[0])
    return ranges[:count]


def crop_frame(row: np.ndarray, mask: np.ndarray, x0: int, x1: int) -> Image.Image | None:
    x0 = max(0, x0)
    x1 = min(row.shape[1] - 1, x1)
    sub = mask[:, x0 : x1 + 1]
    if not sub.any():
        return None
    ys = np.where(sub.any(axis=1))[0]
    xs = np.where(sub.any(axis=0))[0]
    yy0 = max(0, int(ys.min()) - 1)
    yy1 = min(row.shape[0] - 1, int(ys.max()) + 1)
    xx0 = max(0, x0 + int(xs.min()) - 1)
    xx1 = min(row.shape[1] - 1, x0 + int(xs.max()) + 1)

    crop = row[yy0 : yy1 + 1, xx0 : xx1 + 1].copy()
    cm = mask[yy0 : yy1 + 1, xx0 : xx1 + 1]
    # Force true transparency on background
    crop[~cm, :] = 0

    alpha = crop[:, :, 3] > 15
    if not alpha.any():
        return None
    ys2, xs2 = np.where(alpha)
    crop = crop[int(ys2.min()) : int(ys2.max()) + 1, int(xs2.min()) : int(xs2.max()) + 1]
    return Image.fromarray(crop, "RGBA")


def normalize_vehicle(img: Image.Image, canvas_w: int, canvas_h: int) -> Image.Image:
    """Keep native pixel size (no upscale); center on shared canvas for perspective rows."""
    tw, th = img.size
    nw, nh = tw, th
    if nw > canvas_w - 2 or nh > canvas_h - 2:
        s = min((canvas_w - 2) / max(1, nw), (canvas_h - 2) / max(1, nh))
        nw = max(1, int(round(nw * s)))
        nh = max(1, int(round(nh * s)))
        img = img.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    ox = (canvas_w - nw) // 2
    oy = max(0, (canvas_h - nh) // 2)
    canvas.paste(img, (ox, oy), img)
    return canvas


def normalize_fx(img: Image.Image, canvas_w: int, canvas_h: int) -> Image.Image:
    tw, th = img.size
    scale = min((canvas_w - 4) / max(1, tw), (canvas_h - 4) / max(1, th))
    nw = max(1, int(round(tw * scale)))
    nh = max(1, int(round(th * scale)))
    resized = img.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", (canvas_w, canvas_h), (0, 0, 0, 0))
    canvas.paste(resized, ((canvas_w - nw) // 2, (canvas_h - nh) // 2), resized)
    return canvas


def main() -> None:
    im = Image.open(SRC).convert("RGBA")
    arr = np.array(im)
    print("sheet", im.size, "bright ratio", float(content_mask(arr).mean()))

    OUT.mkdir(parents=True, exist_ok=True)
    bg = Image.new("RGBA", im.size, (20, 20, 28, 255))
    dbg = Image.alpha_composite(bg, im)
    draw = ImageDraw.Draw(dbg)

    extracted: dict[str, list[Image.Image]] = {}
    for name, count, y0, y1 in ROWS:
        # Zero label gutter so segmentation never sees text
        row = arr[y0 : y1 + 1].copy()
        row[:, :LABEL_CUT_X] = 0
        mask_row = content_mask(row)
        ranges = segment_row(row, count)
        print(f"{name}: y={y0}-{y1} ranges={ranges}")
        frames: list[Image.Image] = []
        for i, (x0, x1) in enumerate(ranges):
            draw.rectangle([x0, y0, x1, y1], outline=(0, 255, 100))
            img = crop_frame(row, mask_row, x0, x1)
            if img is None:
                print(f"  WARN empty {name}_{i}")
                continue
            frames.append(img)
            print(f"  {name}_{i:02d}: {img.size}")
        extracted[name] = frames

    dbg.save(OUT / "_debug_blobs.png")

    drive = extracted.get("drive", [])
    approach = extracted.get("approach", [])
    exit_f = extracted.get("exit", [])
    vehicle_frames = drive + approach + exit_f
    if len(drive) < 4:
        raise SystemExit(f"drive frames insufficient: {len(drive)}")

    # Fit the largest vehicle sprite (exit/approach are bigger than fly)
    target_h = max(f.size[1] for f in vehicle_frames)
    canvas_w = max(f.size[0] for f in vehicle_frames) + 16
    canvas_h = target_h + 16
    print(f"canvas {canvas_w}x{canvas_h} target_h={target_h}")

    for p in OUT.glob("*.png"):
        if not p.name.startswith("_"):
            p.unlink()

    contact: list[tuple[str, Image.Image]] = []
    for name, frames in extracted.items():
        if name in ("approach", "drive", "exit"):
            for i, fr in enumerate(frames):
                out = normalize_vehicle(fr, canvas_w, canvas_h)
                out.save(OUT / f"{name}_{i:02d}.png")
                contact.append((f"{name}_{i:02d}", out))
                print("wrote", f"{name}_{i:02d}", "from", fr.size)
        else:
            if not frames:
                continue
            ew = max(f.size[0] for f in frames) + 12
            eh = max(f.size[1] for f in frames) + 12
            for i, fr in enumerate(frames):
                out = normalize_fx(fr, ew, eh)
                out.save(OUT / f"{name}_{i:02d}.png")
                contact.append((f"{name}_{i:02d}", out))

    if contact:
        cw = max(im.size[0] for _, im in contact)
        ch = max(im.size[1] for _, im in contact) + 14
        cols = 8
        rows_n = (len(contact) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cw, rows_n * ch), (36, 36, 44, 255))
        for yy in range(0, sheet.height, 8):
            for xx in range(0, sheet.width, 8):
                if ((xx // 8) + (yy // 8)) % 2 == 0:
                    for dy in range(min(8, sheet.height - yy)):
                        for dx in range(min(8, sheet.width - xx)):
                            sheet.putpixel((xx + dx, yy + dy), (50, 50, 58, 255))
        d = ImageDraw.Draw(sheet)
        for i, (label, fr) in enumerate(contact):
            r, c = divmod(i, cols)
            ox, oy = c * cw, r * ch
            d.rectangle([ox, oy, ox + cw - 1, oy + ch - 1], outline=(70, 70, 80))
            sheet.paste(fr, (ox + (cw - fr.size[0]) // 2, oy + 12), fr)
            d.text((ox + 3, oy + 1), label, fill=(210, 210, 220))
        sheet.save(OUT / "_contact.png")

    dest_src = OUT / "source_sheet.png"
    im.save(dest_src)

    meta = {
        "id": "gold_private_jet",
        "displayName": "Private Jet",
        "canvas": {"w": canvas_w, "h": canvas_h},
        "targetHeight": target_h,
        "frames": {k: len(v) for k, v in extracted.items()},
        "assetVersion": ASSET_VERSION,
        "source": "source_sheet.png",
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print("done", meta)


if __name__ == "__main__":
    main()
