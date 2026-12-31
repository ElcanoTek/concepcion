#!/usr/bin/env python3
"""Stage the public site into a directory and fingerprint its assets.

Usage:
    python3 scripts/stage_site.py [output_dir]    # default: _site

CI, the deploy workflow and the smoke test all call this, so the list of
public files lives in one place. The output directory must be missing, empty,
or a previous stage. Anything else is refused rather than deleted.
"""

from __future__ import annotations

import shutil
import sys
from pathlib import Path

from fingerprint_assets import fingerprint_site

ROOT = Path(__file__).resolve().parent.parent
FILES = (
    "index.html", "404.html", "robots.txt", "sitemap.xml", "site.webmanifest", "_headers",
    "catalog.json", "llms.txt", "llms-full.txt", "SKILL.md",
    "es/index.html", "es/catalog.json", "es/llms.txt", "es/llms-full.txt", "es/SKILL.md", "es/og-image.png",
    "favicon.svg", "favicon.ico", "favicon-32x32.png", "apple-touch-icon.png",
    "icon-192.png", "icon-512.png", "og-image.png",
    "src/styles.css", "src/app.js", "src/kit.js", "src/i18n.js", "src/agent-logos.svg",
    "fonts/fonts.css", "fonts/OFL-NOTICES.txt",
)


def stage(out: Path) -> dict[str, int]:
    if out.exists() and any(out.iterdir()):
        if not (out / "_headers").is_file() or (out / ".git").exists():
            raise SystemExit(f"Refusing to replace {out}: it does not look like a staged site.")
        shutil.rmtree(out)
    files = [ROOT / name for name in FILES] + sorted((ROOT / "fonts").glob("*.woff2"))
    for source in files:
        target = out / source.relative_to(ROOT)
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(source, target)  # raises if a public file is missing
    return fingerprint_site(out)


if __name__ == "__main__":
    out_dir = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "_site").resolve()
    print(f"Staged {out_dir}: {stage(out_dir)}")
