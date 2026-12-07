"""
Cut the object letters of the name out of AI-made letter sheets.

Each sheet is a photo of eight object letters on white, in a 4 x 2 grid that spells
A R Y N / D L V I. This finds the eight objects, removes the white background (keeping
the holes inside letters like A and D see-through), trims each letter, and writes:

  public/letters/<letter>-<n>.webp   one cut-out per letter per sheet, 280 px tall
  src/data/letters.json              the list the name component reads

Usage: python tools/cut-letters.py sheet1.png sheet2.png ...   (needs numpy, scipy, Pillow)
The sheets themselves stay out of the repo; they are kept in the project's files.
"""
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage as ndi

ORDER = "arynDLVI".lower()  # reading order of every sheet
HEIGHT = 280  # px tall, about 2.5x the largest size the name shows at
ROOT = Path(__file__).resolve().parent.parent
OUT = Path(os.environ.get("LETTERS_OUT", ROOT / "public" / "letters"))
DATA = Path(os.environ.get("LETTERS_DATA", ROOT / "src" / "data" / "letters.json"))

BG_T = 20  # how far (0-255, largest channel) a pixel may be from the paper and still count as paper
SHADOW_MAX = 0.4  # a shadow darkens the paper by at most this much
SHADOW_TINT = 0.12  # ... adds at most this much colour (as a fraction of the paper's channels)
SHADOW_GRAD = 3.0  # ... and fades by at most this many levels a pixel
CLOSE = 0.012  # outline sealing radius, as a fraction of the crop height
EDGE = 6.0  # a change of this many levels a pixel is an object's edge, which background never crosses
HOLE_R = 0.03  # an enclosed paper patch at least this wide (half-width, fraction of crop height) is a real hole
HOLE_MEAN = 14  # ... and it must be this close to the paper on average
PEEL = 0.012  # how far (fraction of crop height) to peel pale grey shadow off the outline
# A few letters need their own settings: (sheet file, letter) -> keyword arguments for cut().
OVERRIDES = {
    ("sheet-3.png", "v"): {"close": 0.035},  # candy cane: white stripes run to the edge
    ("sheet-2.png", "y"): {"soft": True},  # neon tube: keep the glow, fading
}


def find_objects(rgb: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Bounding boxes (y0, y1, x0, x1) of the eight objects, in reading order."""
    paper = np.median(rgb[:8].reshape(-1, 3), axis=0)
    diff = np.abs(rgb - paper).max(axis=2)
    ink = diff > 30
    ink = ndi.binary_dilation(ink, iterations=max(4, rgb.shape[1] // 160))
    labels, n = ndi.label(ink)
    sizes = ndi.sum(ink, labels, range(1, n + 1))
    keep = np.argsort(sizes)[::-1][:8] + 1
    boxes = []
    for lab in keep:
        ys, xs = np.where(labels == lab)
        boxes.append((ys.min(), ys.max() + 1, xs.min(), xs.max() + 1))
    if len(boxes) != 8:
        raise SystemExit(f"expected 8 objects, found {len(boxes)}")
    boxes.sort(key=lambda b: (b[0] + b[1]) / 2)
    rows = [sorted(boxes[:4], key=lambda b: b[2]), sorted(boxes[4:], key=lambda b: b[2])]
    return rows[0] + rows[1]


def cut(rgb: np.ndarray, box: tuple[int, int, int, int], close: float = CLOSE, soft: bool = False) -> Image.Image:
    h, w = rgb.shape[:2]
    pad = max(12, w // 60)
    y0, y1, x0, x1 = box
    y0, y1, x0, x1 = max(0, y0 - pad), min(h, y1 + pad), max(0, x0 - pad), min(w, x1 + pad)
    crop = rgb[y0:y1, x0:x1]
    ch, cw = crop.shape[:2]
    ring = np.concatenate([crop[:4].reshape(-1, 3), crop[-4:].reshape(-1, 3), crop[:, :4].reshape(-1, 3), crop[:, -4:].reshape(-1, 3)])
    paper = np.median(ring, axis=0)
    diff = np.abs(crop - paper).max(axis=2)

    # Shadows: the paper, only darker, with no colour of its own, and changing slowly.
    ratio = crop / np.maximum(paper, 1)
    dark = 1 - ratio.mean(axis=2)
    tint = ratio.max(axis=2) - ratio.min(axis=2)
    lum = ndi.gaussian_filter(crop.mean(axis=2), 1.5)
    grad = np.hypot(ndi.sobel(lum, 0), ndi.sobel(lum, 1)) / 8
    shadow = (dark > 0) & (dark < SHADOW_MAX) & (tint < SHADOW_TINT) & (grad < SHADOW_GRAD)
    paperish = ((diff < BG_T) | shadow) & (grad < EDGE)

    # 1. Everything joined to the edge of the crop through paper or shadow is background.
    labels, _ = ndi.label(paperish)
    border = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    bg = np.isin(labels, border[border > 0])
    # 2. Seal the outline (pale stripes or highlights that touch the edge are part of the object),
    #    then fill it in solid.
    r = max(3, round(ch * close))
    disk = np.hypot(*np.mgrid[-r:r + 1, -r:r + 1]) <= r
    solid = ndi.binary_fill_holes(ndi.binary_closing(~bg, structure=disk, border_value=0))
    # 3. Cut the letter's real holes (inside A, D, R) back out: big round-ish paper patches,
    #    told apart from thin pale stripes by how wide they are.
    holes, n = ndi.label(paperish & solid)
    if n:
        dist = ndi.distance_transform_edt(paperish & solid)
        widest = ndi.maximum(dist, holes, range(1, n + 1))
        mean = ndi.mean(diff, holes, range(1, n + 1))
        median = ndi.median(diff, holes, range(1, n + 1))
        tints = ndi.mean(tint, holes, range(1, n + 1))
        keep = [
            i + 1
            for i in range(n)
            if widest[i] > HOLE_R * ch and (mean[i] < HOLE_MEAN or (median[i] < 6 and tints[i] < 0.03))
        ]
        solid &= ~np.isin(holes, keep)
    fg = ndi.binary_opening(solid, iterations=2)
    # Peel off the thin band of contact shadow still hugging the outline.
    peelable = (dark > -0.02) & (dark < 0.25) & (tint < 0.05) & (diff < 45)
    for _ in range(round(ch * PEEL)):
        rim = fg & ~ndi.binary_erosion(fg)
        fg &= ~(rim & peelable)
    labels, n = ndi.label(fg)
    if n > 1:
        sizes = ndi.sum(fg, labels, range(1, n + 1))
        fg = np.isin(labels, [i + 1 for i, s in enumerate(sizes) if s >= 0.04 * sizes.max()])

    alpha = Image.fromarray((fg * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    a = np.asarray(alpha).astype(np.float32) / 255
    if soft:  # a glow: let it fade out with the light instead of ending in a hard edge
        a = np.minimum(a, np.clip((diff - 4) / 60, 0, 1))
    # Take the paper's white out of the soft edge so it does not leave a pale rim.
    safe = np.clip(a, 0.15, 1)[..., None]
    colour = np.clip((crop - (1 - safe) * paper) / safe, 0, 255)
    colour = np.where(a[..., None] > 0.98, crop, colour)
    rgba = np.dstack([colour, a * 255]).astype(np.uint8)

    ys, xs = np.where(a > 0.02)
    rgba = rgba[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    img = Image.fromarray(rgba, "RGBA")
    width = round(img.width * HEIGHT / img.height)
    return img.resize((width, HEIGHT), Image.LANCZOS)


def main(paths: list[str]) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    data = json.loads(DATA.read_text()) if DATA.exists() else {"height": HEIGHT, "letters": {}}
    letters: dict[str, list] = data.setdefault("letters", {})
    for sheet in paths:
        rgb = np.asarray(Image.open(sheet).convert("RGB")).astype(np.float32)
        for letter, box in zip(ORDER, find_objects(rgb)):
            variants = letters.setdefault(letter, [])
            n = len(variants) + 1
            img = cut(rgb, box, **OVERRIDES.get((Path(sheet).name, letter), {}))
            name = f"{letter}-{n}.webp"
            img.save(OUT / name, "WEBP", quality=82, method=6)
            variants.append({"src": f"/letters/{name}", "w": img.width, "h": img.height})
            print(f"{sheet}: {name} {img.width}x{img.height}")
    data["height"] = HEIGHT
    DATA.write_text(json.dumps(data, indent=2) + "\n")


if __name__ == "__main__":
    main(sys.argv[1:])
