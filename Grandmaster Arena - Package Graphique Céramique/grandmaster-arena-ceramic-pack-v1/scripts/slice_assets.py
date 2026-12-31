#!/usr/bin/env python3
"""
Découpe automatiquement les 9 images générées placées dans public/assets/sheets/
en 35 fichiers WebP individuels ultra-légers dans :
  - public/assets/avatars/ (256x256 px, ~12 Ko pièce)
  - public/assets/ui/      (256x256 px avec fond transparent)

Usage :
  pip install pillow numpy
  python scripts/slice_assets.py
"""

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

SHEETS_DIR = Path("public/assets/sheets")
AVATARS_OUT = Path("public/assets/avatars")
UI_OUT = Path("public/assets/ui")
AVATAR_SIZE = 256
UI_SIZE = 256


def apply_circle_mask(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA").resize((AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)
    mask = Image.new("L", (AVATAR_SIZE, AVATAR_SIZE), 0)
    draw = ImageDraw.Draw(mask)
    draw.ellipse((0, 0, AVATAR_SIZE - 1, AVATAR_SIZE - 1), fill=255)
    rgba.putalpha(mask)
    return rgba


def crop_by_cells(sheet_path: Path, cols: int, rows: int, mapping: list[tuple[int, int, str]], pad_ratio: float = 0.06):
    if not sheet_path.exists():
        print(f"[SKIP] Fichier manquant : {sheet_path}")
        return
    im = Image.open(sheet_path).convert("RGBA")
    arr = np.array(im)
    w, h = im.size

    # Détection du fond charbon (#262421) pour recadrer exactement chaque cercle
    bg_rgb = np.median(arr[:20, :20, :3].reshape(-1, 3), axis=0)
    cell_w = w / cols
    cell_h = h / rows

    for col, row, out_name in mapping:
        x0 = int(col * cell_w)
        y0 = int(row * cell_h)
        x1 = int((col + 1) * cell_w)
        y1 = int((row + 1) * cell_h)
        sub = arr[y0:y1, x0:x1, :3].astype(np.float32)
        dist = np.linalg.norm(sub - bg_rgb, axis=2)
        ys, xs = np.where(dist > 28)
        if len(xs) > 100:
            bx0, bx1 = int(xs.min()), int(xs.max())
            by0, by1 = int(ys.min()), int(ys.max())
            # Force un carré centré légèrement rogné vers l'intérieur pour supprimer tout liseré noir
            bw, bh = bx1 - bx0, by1 - by0
            side = int(min(bw, bh) * (1.0 - pad_ratio))
            cx, cy = (bx0 + bx1) // 2, (by0 + by1) // 2
            crop_box = (
                max(0, x0 + cx - side // 2),
                max(0, y0 + cy - side // 2),
                min(w, x0 + cx + side // 2),
                min(h, y0 + cy + side // 2),
            )
        else:
            crop_box = (x0, y0, x1, y1)

        cropped = im.crop(crop_box)
        out_img = apply_circle_mask(cropped)
        out_path = AVATARS_OUT / f"{out_name}.webp"
        out_img.save(out_path, "WEBP", quality=88, method=6)
        print(f"  [OK] {out_path}")


def slice_standalone_avatar(sheet_name: str, out_name: str):
    src = SHEETS_DIR / sheet_name
    if not src.exists():
        print(f"[SKIP] Fichier manquant : {src}")
        return
    im = Image.open(src).convert("RGBA")
    w, h = im.size
    # Légère marge haute/basse pour retirer un éventuel filigrane en coin inférieur droit
    margin = int(min(w, h) * 0.04)
    cropped = im.crop((margin, margin, w - margin, h - margin))
    out_img = apply_circle_mask(cropped)
    out_path = AVATARS_OUT / f"{out_name}.webp"
    out_img.save(out_path, "WEBP", quality=90, method=6)
    print(f"  [OK] {out_path}")


def slice_ui_medals(sheet_path: Path):
    if not sheet_path.exists():
        print(f"[SKIP] Fichier manquant : {sheet_path}")
        return
    im = Image.open(sheet_path).convert("RGBA")
    arr = np.array(im)
    w, h = im.size
    bg_rgb = np.median(arr[:20, :20, :3].reshape(-1, 3), axis=0)

    top_items = [
        "div-novice", "div-apprenti", "div-bronze", "div-argent",
        "div-or", "div-platine", "div-diamant", "div-maitre"
    ]
    bottom_items = [
        "crown-1", "crown-2", "crown-3", "streak-flame", "puzzle-bolt", "trophy"
    ]

    def extract_row(names: list[str], y_start: float, y_end: float, x_pad: float):
        y0, y1 = int(h * y_start), int(h * y_end)
        usable_w = w * (1 - 2 * x_pad)
        step = usable_w / len(names)
        for i, name in enumerate(names):
            x0 = int(w * x_pad + i * step)
            x1 = int(x0 + step)
            sub = arr[y0:y1, x0:x1].copy()
            dist = np.linalg.norm(sub[:, :, :3].astype(np.float32) - bg_rgb, axis=2)
            ys, xs = np.where(dist > 22)
            if len(xs) > 50:
                bx0, bx1 = max(0, int(xs.min()) - 6), min(sub.shape[1], int(xs.max()) + 6)
                by0, by1 = max(0, int(ys.min()) - 6), min(sub.shape[0], int(ys.max()) + 6)
                patch = sub[by0:by1, bx0:bx1]
                # Fond charbon rendu transparent avec transition douce
                pdist = np.linalg.norm(patch[:, :, :3].astype(np.float32) - bg_rgb, axis=2)
                alpha = np.clip((pdist - 12.0) / 18.0, 0.0, 1.0) * 255.0
                patch[:, :, 3] = alpha.astype(np.uint8)
                icon_im = Image.fromarray(patch, "RGBA")
                icon_im.thumbnail((UI_SIZE, UI_SIZE), Image.Resampling.LANCZOS)
                canvas = Image.new("RGBA", (UI_SIZE, UI_SIZE), (0, 0, 0, 0))
                canvas.paste(icon_im, ((UI_SIZE - icon_im.width) // 2, (UI_SIZE - icon_im.height) // 2), icon_im)
                out_path = UI_OUT / f"{name}.webp"
                canvas.save(out_path, "WEBP", quality=90, method=6)
                print(f"  [OK] {out_path}")

    extract_row(top_items, 0.18, 0.50, 0.03)
    extract_row(bottom_items, 0.50, 0.86, 0.05)


def main():
    AVATARS_OUT.mkdir(parents=True, exist_ok=True)
    UI_OUT.mkdir(parents=True, exist_ok=True)

    print("1/3 Avatars individuels (Coach 3 humeurs + Ordinateur)...")
    slice_standalone_avatar("coach-neutral.png", "coach-neutral")
    slice_standalone_avatar("coach-happy.png", "coach-happy")
    slice_standalone_avatar("coach-alert.png", "coach-alert")
    slice_standalone_avatar("engine-stockfish.png", "engine-stockfish")

    print("2/3 Planches des 18 Bots + Joueur par défaut...")
    crop_by_cells(SHEETS_DIR / "bots-neophyte.png", 2, 2, [
        (0, 0, "bot-01-leo"),
        (1, 0, "bot-02-chloe"),
        (0, 1, "bot-03-lucas"),
        (1, 1, "bot-04-claire"),
    ])
    crop_by_cells(SHEETS_DIR / "bots-amateur.png", 3, 2, [
        (0, 0, "bot-05-sam"),
        (1, 0, "bot-06-enzo"),
        (2, 0, "bot-07-ines"),
        (0, 1, "bot-08-maya"),
        (1, 1, "bot-09-noah"),
    ])
    crop_by_cells(SHEETS_DIR / "bots-club.png", 2, 2, [
        (0, 0, "bot-10-karim"),
        (1, 0, "bot-11-amir"),
        (0, 1, "bot-12-sophie"),
        (1, 1, "bot-13-hugo"),
    ])
    crop_by_cells(SHEETS_DIR / "bots-master.png", 3, 2, [
        (0, 0, "bot-14-nadia"),
        (1, 0, "bot-15-thomas"),
        (2, 0, "bot-16-elena"),
        (0, 1, "bot-17-viktor"),
        (1, 1, "bot-18-kronos"),
        (2, 1, "player-default"),
    ])

    print("3/3 Médaillons de divisions & Icônes gamification...")
    slice_ui_medals(SHEETS_DIR / "ui-medals.png")
    print("\nTerminé ! Tous les assets optimisés sont prêts dans public/assets/avatars/ et public/assets/ui/.")


if __name__ == "__main__":
    main()
