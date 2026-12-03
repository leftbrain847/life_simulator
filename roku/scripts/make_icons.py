#!/usr/bin/env python3
"""Channel art for the manifest (icon_hd 290x218, icon_sd 246x140, splash_hd 1280x720), cut from a clean frame of
the real renderer (scripts/shots.mjs writes clean.png) with the title set in DejaVu Sans Bold (build machine only;
the app itself uses the Roku system font).

    python3 scripts/make_icons.py ../../shots/roku/clean.png      (run from roku/)
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
INK = (45, 52, 64)
CREAM = (251, 246, 238)


def card(img, box, radius, fill):
    d = ImageDraw.Draw(img)
    d.rounded_rectangle(box, radius=radius, fill=fill)


def titled(src, size, crop, title_px, sub=None):
    w, h = size
    im = src.crop(crop).resize(size, Image.LANCZOS).convert("RGBA")
    shade = Image.new("RGBA", size, (0, 0, 0, 0))
    font = ImageFont.truetype(FONT, title_px)
    words = "Neighborhood"
    tw = ImageDraw.Draw(shade).textlength(words, font=font)
    pad = int(title_px * 0.45)
    bh = int(title_px * (2.15 if sub else 1.5))
    x0 = int((w - tw) / 2 - pad)
    y0 = h - bh - int(h * 0.06)
    card(shade, (x0, y0, int(x0 + tw + 2 * pad), y0 + bh), int(bh / 2.4), CREAM + (242,))
    im = Image.alpha_composite(im, shade)
    d = ImageDraw.Draw(im)
    d.text((w / 2, y0 + (bh * 0.4 if sub else bh / 2)), words, font=font, fill=INK, anchor="mm")
    if sub:  # inside the card, under the title
        f2 = ImageFont.truetype(FONT, int(title_px * 0.4))
        d.text((w / 2, y0 + bh * 0.78), sub, font=f2, fill=INK, anchor="mm")
    return im.convert("RGB")


def main():
    src = Image.open(sys.argv[1]).convert("RGB")
    out = ROOT / "images"
    out.mkdir(exist_ok=True)
    titled(src, (290, 218), (250, 40, 1050, 642), 34).save(out / "icon_hd.png", optimize=True)
    titled(src, (246, 140), (230, 60, 1090, 550), 26).save(out / "icon_sd.png", optimize=True)
    sp = titled(src, (1280, 720), (0, 0, 1280, 720), 86, "Lite  for Roku")
    sp.save(out / "splash_hd.png", optimize=True)
    print("icons written")


if __name__ == "__main__":
    main()
