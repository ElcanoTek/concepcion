#!/usr/bin/env python3
"""Generate the PNG/ICO icons and the social cards.

Usage:
    python3 scripts/generate_assets.py

Needs rsvg-convert (librsvg) and Pillow built with FreeType + Brotli, so it can
read the bundled woff2 fonts. The outputs are committed, so CI does not run it.
"""

from __future__ import annotations

import io
import math
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
FONTS = ROOT / "fonts"
PAPER, INK, MUTED = "#FAF7F1", "#10192A", "#4B5668"
MARIAN, GILT, SEA = "#1B3F94", "#B68120", "#1D5C6E"
LAPIS_LINE, GILT_LINE = "#CBD5EA", "#D9BE8A"


def rasterize(svg: bytes, width: int, height: int) -> Image.Image:
    png = subprocess.run(
        ["rsvg-convert", "-w", str(width), "-h", str(height), "-f", "png"],
        input=svg, stdout=subprocess.PIPE, check=True,
    ).stdout
    return Image.open(io.BytesIO(png)).convert("RGBA")


def icons() -> None:
    svg = (ROOT / "favicon.svg").read_bytes()
    square = svg.replace(b'rx="14" ', b"")  # platforms round these corners themselves
    rasterize(svg, 32, 32).save(ROOT / "favicon-32x32.png", optimize=True)
    rasterize(square, 180, 180).convert("RGB").save(ROOT / "apple-touch-icon.png", optimize=True)
    for size in (192, 512):
        rasterize(square, size, size).convert("RGB").save(ROOT / f"icon-{size}.png", optimize=True)
    layers = [rasterize(svg, s, s) for s in (16, 32, 48)]
    layers[-1].save(ROOT / "favicon.ico", sizes=[(s, s) for s in (16, 32, 48)], append_images=layers[:-1])


def compass_svg() -> bytes:
    """A wind rose with rhumb lines running off the card, as on a portolan chart."""
    cx, cy = 930, 300
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><rect width="1200" height="630" fill="{PAPER}"/>']
    for i in range(32):
        a = math.radians(i * 11.25)
        parts.append(
            f'<line x1="{cx}" y1="{cy}" x2="{cx + 1400 * math.sin(a):.1f}" y2="{cy - 1400 * math.cos(a):.1f}" '
            f'stroke="{LAPIS_LINE if i % 4 else GILT_LINE}" stroke-width="1.4"/>'
        )
    # Fade the chart lines out behind the words.
    parts.append(
        f'<linearGradient id="fade"><stop offset=".55" stop-color="{PAPER}" stop-opacity=".88"/>'
        f'<stop offset="1" stop-color="{PAPER}" stop-opacity="0"/></linearGradient>'
        '<rect width="700" height="630" fill="url(#fade)"/>'
    )
    for r, w in ((214, 2), (204, 7), (150, 1.5)):
        parts.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{GILT}" stroke-width="{w}"'
                     + (' stroke-dasharray="1.6 8.41"' if w == 7 else "") + "/>")
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="149" fill="{PAPER}"/>')
    for step, length, half, fill in ((22.5, 112, 11, SEA), (45, 142, 17, GILT), (90, 192, 24, MARIAN)):
        start = {22.5: 22.5, 45: 45, 90: 0}[step]
        count = {22.5: 8, 45: 4, 90: 4}[step]
        for i in range(count):
            angle = start + i * (45 if step == 22.5 else 90)
            parts.append(
                f'<g transform="translate({cx} {cy}) rotate({angle})">'
                f'<path d="M0 0L{-half} {-half}L0 {-length}Z" fill="{fill}"/>'
                f'<path d="M0 0L{half} {-half}L0 {-length}Z" fill="{PAPER}" stroke="{fill}" stroke-width="1.6"/></g>'
            )
    parts.append(f'<circle cx="{cx}" cy="{cy}" r="9" fill="{PAPER}" stroke="{MARIAN}" stroke-width="3"/></svg>')
    return "".join(parts).encode()


def font(name: str, size: int, **axes: int) -> ImageFont.FreeTypeFont:
    face = ImageFont.truetype(str(FONTS / name), size)
    if axes:
        available = [a["name"].decode() for a in face.get_variation_axes()]
        defaults = {"Optical Size": 144, "Weight": 500}
        face.set_variation_by_axes([axes.get(n.split()[0].lower(), defaults.get(n, 0)) for n in available])
    return face


def og_image(lines: tuple[str, ...], target: str) -> None:
    card = rasterize(compass_svg(), 1200, 630)
    draw = ImageDraw.Draw(card)
    title = font("fraunces-latin-2.woff2", 124, optical=144, weight=500)
    x, baseline = 68, 270
    for part, color in (("Concepci", MARIAN), ("ó", GILT), ("n", MARIAN)):
        draw.text((x, baseline), part, font=title, fill=color, anchor="ls")
        x += draw.textlength(part, font=title)
    lead = font("fraunces-latin-4.woff2", 43, optical=48, weight=400)
    for i, line in enumerate(lines):
        draw.text((72, 352 + i * 54), line, font=lead, fill=INK, anchor="ls")
    draw.text((72, 560), "concepcion.ai", font=font("jetbrains-latin-4.woff2", 26), fill=MUTED, anchor="ls")
    card.convert("RGB").save(ROOT / target, optimize=True)


if __name__ == "__main__":
    icons()
    og_image(("From napkin spark to", "paying customer, with the", "agent you already run."), "og-image.png")
    og_image(("De la chispa al cliente", "que paga, con el agente", "de IA que ya usas."), "es/og-image.png")
    print("Wrote icons, og-image.png and es/og-image.png")
