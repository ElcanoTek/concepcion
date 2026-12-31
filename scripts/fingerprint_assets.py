#!/usr/bin/env python3
"""Stamp staged static web assets with deterministic SHA-256 content hashes.

Usage:
    python3 scripts/fingerprint_assets.py <staged_dir>

Rewrites local asset URLs inside a staged Cloudflare Pages output directory
(e.g. ``_site`` or ``dist``) to include ``?v=<8-char sha256>`` based on each
referenced file's actual contents:

1. Relative JS imports in ``src/*.js`` are stamped in a fixed-point pass so
   changing a leaf module also updates the content hash of every importer up to
   the entrypoint. Quoted ``/….svg`` paths in the same files, such as the logo
   sprite, are stamped too. Font URLs inside ``*.css`` are stamped the same way.
2. Web app manifests (``*.webmanifest``) have their ``icons`` and
   ``screenshots`` ``src`` entries stamped before HTML is processed so
   ``<link rel="manifest">`` automatically reflects icon changes.
3. HTML files (``*.html``) have local ``<link href>``, ``<script src>``, and
   ``og:image`` / ``og:image:secure_url`` / ``twitter:image`` ``content`` URLs
   stamped when the target resolves to a file inside ``<staged_dir>``.

External URLs whose paths do not exist locally are left untouched. So are the
machine-readable endpoints in ``STABLE_PATHS``: agents bookmark those, and
``_headers`` makes caches revalidate them.

Adapted from the script of the same name in shrew-train.
"""

from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

HASH_LEN = 8
MAX_JS_PASSES = 6
AGENT_FILES = ("catalog.json", "llms.txt", "llms-full.txt", "SKILL.md")
STABLE_PATHS = frozenset(f"{folder}{name}" for folder in ("", "es/") for name in AGENT_FILES)

FINGERPRINTED_LINK_RELS = frozenset(
    {
        "icon",
        "shortcut icon",
        "apple-touch-icon",
        "mask-icon",
        "manifest",
        "stylesheet",
        "preload",
    }
)
FINGERPRINTED_META_KEYS = frozenset(
    {
        "og:image",
        "og:image:secure_url",
        "twitter:image",
    }
)

TAG_RE = re.compile(r"<(link|script|meta)\b([^>]*?)(/?)>", re.IGNORECASE | re.DOTALL)
ATTR_RE = re.compile(
    r"""([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)')""",
    re.DOTALL,
)
JS_REF_RE = re.compile(
    r"""(['"])(\.\.?/[^'"\s]+?\.js)(?:\?v=[a-zA-Z0-9_-]+)?\1"""
)
# A quoted, root-relative SVG such as the logo sprite. Code adds the #symbol later.
JS_SVG_RE = re.compile(r"""(['"])(/[^'"\s?#]+\.svg)(?:\?v=[a-zA-Z0-9_-]+)?\1""")
CSS_URL_RE = re.compile(r"""url\(\s*(['"]?)([^'")\s]+)\1\s*\)""")


def file_hash(path: Path) -> str:
    """Return the first ``HASH_LEN`` hex chars of ``path``'s SHA-256 digest."""
    return hashlib.sha256(path.read_bytes()).hexdigest()[:HASH_LEN]


def resolve_local_file(
    site_root: Path,
    base_dir: Path,
    raw_url: str,
    *,
    allow_absolute_http: bool = False,
) -> Path | None:
    """Resolve a local asset URL to a file inside ``site_root``, or ``None``."""
    parsed = urlsplit(raw_url)
    if parsed.scheme in {"data", "blob", "mailto", "javascript"}:
        return None
    if parsed.scheme in {"http", "https"}:
        if not allow_absolute_http or not parsed.path or parsed.path.endswith("/"):
            return None
        candidate = (site_root / parsed.path.lstrip("/")).resolve()
    elif parsed.scheme:
        return None
    else:
        if not parsed.path or parsed.path.endswith("/"):
            return None
        if parsed.path.startswith("/"):
            candidate = (site_root / parsed.path.lstrip("/")).resolve()
        else:
            candidate = (base_dir / parsed.path).resolve()

    try:
        relative = candidate.relative_to(site_root)
    except ValueError:
        return None
    if relative.as_posix() in STABLE_PATHS:
        return None
    return candidate if candidate.is_file() else None


def with_version_query(raw_url: str, version: str) -> str:
    """Return ``raw_url`` with ``v=<version>`` set (replacing any prior ``v``)."""
    parsed = urlsplit(raw_url)
    params = [(k, v) for k, v in parse_qsl(parsed.query, keep_blank_values=True) if k != "v"]
    params.append(("v", version))
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode(params), parsed.fragment))


def stamp_js_graph(site_root: Path) -> int:
    """Stamp relative JS imports and local SVGs in ``src/*.js`` until fixed point."""
    js_files = sorted((site_root / "src").rglob("*.js"))
    total_updates = 0
    for _ in range(MAX_JS_PASSES):
        changed = False
        for js_path in js_files:
            original = js_path.read_text(encoding="utf-8")

            def _replace(match: re.Match[str], base: Path = js_path.parent) -> str:
                quote, rel_path = match.group(1), match.group(2)
                target = resolve_local_file(site_root, base, rel_path)
                if target is None:
                    return match.group(0)
                return f"{quote}{rel_path}?v={file_hash(target)}{quote}"

            updated = JS_SVG_RE.sub(_replace, JS_REF_RE.sub(_replace, original))
            if updated != original:
                js_path.write_text(updated, encoding="utf-8")
                changed = True
                total_updates += 1
        if not changed:
            break
    return total_updates


def stamp_css_files(site_root: Path) -> int:
    """Stamp local ``url(...)`` references, such as fonts, in every CSS file."""
    count = 0
    for css_path in sorted(site_root.rglob("*.css")):
        original = css_path.read_text(encoding="utf-8")

        def _replace(match: re.Match[str], base: Path = css_path.parent) -> str:
            nonlocal count
            quote, raw_url = match.group(1), match.group(2)
            target = resolve_local_file(site_root, base, raw_url)
            if target is None:
                return match.group(0)
            count += 1
            return f"url({quote}{with_version_query(raw_url, file_hash(target))}{quote})"

        updated = CSS_URL_RE.sub(_replace, original)
        if updated != original:
            css_path.write_text(updated, encoding="utf-8")
    return count


def stamp_manifests(site_root: Path) -> int:
    """Stamp icon and screenshot ``src`` entries in all ``*.webmanifest`` files."""
    count = 0
    for manifest_path in sorted(site_root.glob("*.webmanifest")):
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
        modified = False
        for section in ("icons", "screenshots"):
            entries = data.get(section)
            if not isinstance(entries, list):
                continue
            for entry in entries:
                src = entry.get("src") if isinstance(entry, dict) else None
                if not isinstance(src, str):
                    continue
                target = resolve_local_file(site_root, manifest_path.parent, src)
                if target is None:
                    continue
                stamped = with_version_query(src, file_hash(target))
                if stamped != src:
                    entry["src"] = stamped
                    modified = True
                    count += 1
        if modified:
            manifest_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return count


def _parse_attrs(attr_text: str) -> dict[str, str]:
    attrs: dict[str, str] = {}
    for m in ATTR_RE.finditer(attr_text):
        key = m.group(1).lower()
        val = m.group(2) if m.group(2) is not None else (m.group(3) or "")
        attrs[key] = val
    return attrs


def _replace_attr_value(tag_text: str, attr_name: str, new_value: str) -> str:
    pattern = re.compile(
        rf"""(\b{re.escape(attr_name)}\s*=\s*)(["'])([^"']*)\2""",
        re.IGNORECASE,
    )
    return pattern.sub(lambda m: f"{m.group(1)}{m.group(2)}{new_value}{m.group(2)}", tag_text, count=1)


def stamp_html_files(site_root: Path) -> int:
    """Stamp local asset URLs in every ``*.html`` file, in any language folder."""
    count = 0
    for html_path in sorted(site_root.rglob("*.html")):
        original = html_path.read_text(encoding="utf-8")

        def _replace_tag(match: re.Match[str], base: Path = html_path.parent) -> str:
            nonlocal count
            tag = match.group(1).lower()
            attrs = _parse_attrs(match.group(2))
            full_tag = match.group(0)

            attr_to_stamp: str | None = None
            allow_http = False

            if tag == "link":
                rel = " ".join(attrs.get("rel", "").lower().split())
                if rel in FINGERPRINTED_LINK_RELS and "href" in attrs:
                    attr_to_stamp = "href"
            elif tag == "script":
                if "src" in attrs:
                    attr_to_stamp = "src"
            elif tag == "meta":
                key = (attrs.get("property") or attrs.get("name") or "").lower()
                if key in FINGERPRINTED_META_KEYS and "content" in attrs:
                    attr_to_stamp = "content"
                    allow_http = True

            if attr_to_stamp is None:
                return full_tag

            raw_url = attrs[attr_to_stamp]
            target = resolve_local_file(site_root, base, raw_url, allow_absolute_http=allow_http)
            if target is None:
                return full_tag

            stamped = with_version_query(raw_url, file_hash(target))
            if stamped == raw_url:
                return full_tag
            count += 1
            return _replace_attr_value(full_tag, attr_to_stamp, stamped)

        updated = TAG_RE.sub(_replace_tag, original)
        if updated != original:
            html_path.write_text(updated, encoding="utf-8")
    return count


def fingerprint_site(site_dir: Path) -> dict[str, int]:
    """Run all fingerprinting passes on a staged site directory."""
    site_root = site_dir.resolve()
    if not site_root.is_dir():
        raise FileNotFoundError(f"Staged directory not found: {site_root}")
    js_updates = stamp_js_graph(site_root)
    css_updates = stamp_css_files(site_root)
    manifest_updates = stamp_manifests(site_root)
    html_updates = stamp_html_files(site_root)
    return {
        "js_files_updated": js_updates,
        "css_urls_stamped": css_updates,
        "manifest_urls_stamped": manifest_updates,
        "html_urls_stamped": html_updates,
    }


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print(f"Usage: {argv[0]} <staged_dir>", file=sys.stderr)
        return 2
    summary = fingerprint_site(Path(argv[1]))
    print(
        f"Fingerprinted {argv[1]}: "
        f"{summary['html_urls_stamped']} HTML URLs, "
        f"{summary['manifest_urls_stamped']} manifest URLs, "
        f"{summary['css_urls_stamped']} CSS URLs, "
        f"{summary['js_files_updated']} JS module passes"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
