# Concepción

Turn an idea into a small business, with the AI you already use. At [concepcion.ai](https://concepcion.ai).

Concepción is a hand-picked catalog of tools and starter kits for making a thing, selling it and getting paid. It works with Claude, ChatGPT and other AI agents. People browse it as a website. Agents read the same data as plain files.

The name is Spanish for "conception". It was also the ship Juan Sebastián Elcano sailed on as master in 1519, stripped and burned off Bohol two years later so the rest of the fleet could carry on.

## Build it before you buy it

Your AI can make the page, the artwork, the QR code and the words from scratch. Do not pay a monthly subscription for what an agent can build in ten seconds.

So the catalog is 18 tools, not hundreds. It carries the real-world rails an agent cannot fake: payments, printing, domains, email, listings and people. We favor boring, long-established companies built to last, plus a few specialist tools that genuinely pull their weight.

## Open by principle

We do not want one giant platform, with its own private plugins, to rule the agent economy. Concepción favors open, portable standards: [MCP](https://modelcontextprotocol.io), [Agent Skills](https://agentskills.io), [Agent Plugins](https://agent-plugins.org) and [llms.txt](https://llmstxt.org). The same kit exports to Claude, ChatGPT, Codex, Antigravity, Crush, Hermes, OpenClaw and Fleet, so you can switch agents without starting over.

## For agents

| URL | What it is |
| --- | --- |
| [/llms.txt](https://concepcion.ai/llms.txt) | Short guide and index |
| [/llms-full.txt](https://concepcion.ai/llms-full.txt) | Every stage, tool and Field Kit |
| [/catalog.json](https://concepcion.ai/catalog.json) | The same data, structured |
| [/SKILL.md](https://concepcion.ai/SKILL.md) | A cross-agent skill |

## Run it locally

You need Node 22 or later and Python 3.10 or later. There is nothing to install.

```sh
python3 scripts/stage_site.py          # builds _site/
python3 -m http.server -d _site 8000   # open http://localhost:8000
node --test tests/*.test.mjs
```

## How it fits together

- `src/data/catalog.json` is the single source of truth (see [docs/TOOL-SELECTION.md](docs/TOOL-SELECTION.md) for the sourced rationale behind every kept and cut tool).
- `scripts/sync_agent_files.py` generates `catalog.json`, `llms.txt`, `llms-full.txt` and `SKILL.md` from it. Do not edit those four by hand.
- `src/kit.js` holds the filtering, prompt and config logic. `src/app.js` puts it on the page.
- `scripts/stage_site.py` copies the public files to `_site/` and fingerprints them.
- `scripts/generate_assets.py` redraws the icons and social card. It needs `rsvg-convert` and Pillow.
- `_headers` sets the security and caching headers on Cloudflare Pages.

The site has no dependencies, trackers, or third-party requests. The tests keep it that way.

## Deploying

Every push to `main` deploys to the Cloudflare Pages project `concepcion`. The `production` environment needs two secrets, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. In the branch ruleset, require the `CI gate` check.

## Contributing

The [issues page](https://github.com/ElcanoTek/concepcion/issues) is our town square. Show what you made, ask where you are stuck, or suggest a tool. To change the site itself, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License and sponsor

The code is [MIT](LICENSE). The bundled fonts use the [SIL Open Font License](fonts/OFL-NOTICES.txt).

Concepción is sponsored by [ElcanoTek](https://elcanotek.com), a profitable B2B adtech company. Our business and source-available tools stay out of the directory. To fill gaps we kept hitting, we built three free MIT starter skills listed here ([Hostile Customer](https://github.com/ElcanoTek/hostile-customer-skill), [Maker Ops](https://github.com/ElcanoTek/maker-ops-skill), and [First Ad](https://github.com/ElcanoTek/first-ad-skill)), clearly labeled as ours. One day we may also offer hosted or paid ad tools alongside the free ones. Until then, what we get out of this is goodwill. Nobody pays to be listed.
