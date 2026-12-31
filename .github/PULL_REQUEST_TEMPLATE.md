## What changed

## Why

## Checks

- [ ] `node --test tests/*.test.mjs` passes
- [ ] `python3 scripts/check_prompt_injection.py` passes
- [ ] If I changed the page, I looked at it in both themes and at phone width

If this touches copy, tools, stages or Starter Kits, both languages are required:

- [ ] `index.html` and `es/index.html`
- [ ] `src/data/catalog.json` and `src/data/catalog.es.json`
- [ ] `src/i18n.js`, in both English and Spanish
- [ ] `scripts/agent_text.py`, in both English and Spanish
- [ ] Then I ran `python3 scripts/sync_agent_files.py`

For a new tool:

- [ ] I opened the official link and checked any endpoint or install command against the vendor's docs
- [ ] I say below if I work for, or am paid by, the vendor
