# Working on Concepción

A static site with no build dependencies. Read `README.md` for the layout and `CONTRIBUTING.md` for catalog rules.

## Commands

```sh
python3 scripts/sync_agent_files.py          # after any catalog or template change
python3 scripts/sync_agent_files.py --check
python3 scripts/check_prompt_injection.py    # hidden text, hijacks, unsafe commands
node --test tests/*.test.mjs
python3 scripts/stage_site.py                # builds _site/
```

## Rules

- Edit `src/data/catalog.json` and `src/data/catalog.es.json` together, never the generated `catalog.json`, `llms.txt`, `llms-full.txt` or `SKILL.md` at the root or in `es/`.
- **Every PR that touches copy, tools, stages or Starter Kits must update both English and Spanish.** No exceptions, and no "Spanish later". Change each pair that applies, then run `python3 scripts/sync_agent_files.py`:
  - `index.html` and `es/index.html`
  - `src/data/catalog.json` and `src/data/catalog.es.json`
  - both halves of `src/i18n.js`, and both halves of `scripts/agent_text.py`
- Never pass data to `innerHTML` or anything like it. Use `el()` and `externalLink()` in `src/app.js`.
- Never add a remote asset, tracker, embed or social link.
- Keep the CSP free of `unsafe-inline`. If you edit the inline theme and language script, change it in all three HTML files and update the hash in `_headers`. The security test prints the new one.
- In `_headers`, a path may match only one `Cache-Control` rule, because Cloudflare Pages joins duplicates.
- New public files go in the list in `scripts/stage_site.py` and need a `Cache-Control` rule.
- Public and agent files may not contain HTML comments, invisible characters, or text that reads like an attack on an agent. If you change a safety rule on purpose, change it in `scripts/check_prompt_injection.py` too.
- Verify every tool fact against the vendor's docs. Do not add one from memory.
- Colors come from the variables at the top of `src/styles.css`. Use the `-ink` variants for text. Check both themes and a 360px viewport.

- `connection`, `price` and `license` must be honest. Only MIT, Apache and similar tools may be called open source.
- Every message after a copy must say where that text goes next.
- `index.html` and `es/index.html` ship the default prompt from `src/i18n.js`. A test keeps them the same.

## Voice

Plain, warm and a little dry. Write for a curious person who does not code. Always spell it Concepción, with the accent, except in URLs and file names.

Spanish is neutral, international and uses «tú». Write it, do not translate it word by word.
