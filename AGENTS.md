# Working on Concepción

A static site with no build dependencies. Read `README.md` for the layout and `CONTRIBUTING.md` for catalog rules.

## Commands

```sh
python3 scripts/sync_agent_files.py          # after any catalog or template change
python3 scripts/sync_agent_files.py --check
node --test tests/*.test.mjs
python3 scripts/stage_site.py                # builds _site/
```

## Rules

- Edit `src/data/catalog.json`, never the generated `catalog.json`, `llms.txt`, `llms-full.txt` or `SKILL.md`.
- Never pass data to `innerHTML` or anything like it. Use `el()` and `externalLink()` in `src/app.js`.
- Never add a remote asset, tracker, embed or social link.
- Keep the CSP free of `unsafe-inline`. If you edit the inline theme script, change it in both HTML files and update the hash in `_headers`. The security test prints the new one.
- In `_headers`, a path may match only one `Cache-Control` rule, because Cloudflare Pages joins duplicates.
- New public files go in the list in `scripts/stage_site.py` and need a `Cache-Control` rule.
- Verify every tool fact against the vendor's docs. Do not add one from memory.
- Colors come from the variables at the top of `src/styles.css`. Use the `-ink` variants for text. Check both themes and a 360px viewport.

- `connection`, `price` and `license` must be honest. Only MIT, Apache and similar tools may be called open source.
- Every message after a copy must say where that text goes next.
- `index.html` ships the default prompt from `src/kit.js`. A test keeps them the same.

## Voice

Plain, warm and a little dry. Write for a curious person who does not code. Always spell it Concepción, with the accent, except in URLs and file names.
