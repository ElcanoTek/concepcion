# Contributing

## Help & Support

Help and support live on [GitHub Issues](https://github.com/ElcanoTek/concepcion/issues), where everything is tracked in public. You only need a free GitHub account and no code.

- [I made a thing](https://github.com/ElcanoTek/concepcion/issues/new?template=show-and-tell.yml): show it, finished or not
- [I am stuck](https://github.com/ElcanoTek/concepcion/issues/new?template=help-question.yml): ask a question
- [Suggest a tool or Starter Kit](https://github.com/ElcanoTek/concepcion/issues/new?template=suggest-tool.yml)
- [Report a problem](https://github.com/ElcanoTek/concepcion/issues/new?template=bug-report.yml)

Everything there is public. Never post customer details, API keys or private addresses. Be kind to beginners, because most of us are one at something. If you are promoting your own work, say so.

If you would rather change the site yourself, open a pull request.

## What belongs here

**Do not suggest a tool for something an AI can make from scratch.** QR codes, logos, mockups, simple forms, landing pages and copy are all out. For everything else, prefer long-established companies over exciting ones, unless a new tool truly pulls its weight. If a young company makes the list, its card says so.

The catalog holds 18 tools. A new one should usually replace an old one.

A tool should help someone with a small budget get closer to a paying customer. It should also be:

- real and maintained, with an official page
- usable through an agent, or worth pausing the agent for
- clear about what it costs

Makers may suggest their own tools. Say so in the pull request. Listings cannot be bought. ElcanoTek’s own business tools stay out too, for the reason given in the README.

## Both languages, every time

Every pull request that touches copy, tools, stages or Starter Kits must update both English and Spanish:

- `index.html` and `es/index.html`
- `src/data/catalog.json` and `src/data/catalog.es.json`
- both halves of `src/i18n.js`, for buttons, messages and prompts
- both halves of `scripts/agent_text.py`, for the words around the data in the agent files

Then run `python3 scripts/sync_agent_files.py`. If you do not write Spanish, draft it with your AI and say so in the pull request, so someone can check it.

## Adding a tool

1. Add an entry to `src/data/catalog.json`, next to others in the same stage.
2. Check the link, endpoint and install command against the vendor's own docs. Avoid deprecated packages.
3. Set `connection` honestly: `direct` if an agent has an open-standard or documented route, `assisted` if the person clicks through a website, `developer` if it takes code or a server. List `harnesses` only for `direct` tools. A tool that runs a local command cannot list a chat app.
4. Keep the blurb under 180 characters. Say what it does for a shopkeeper, in plain words.
5. Give it a plain `price` (Free, Free to start, Pay per sale or Paid), a `license`, a `difficulty`, what it `needs`, and the `keywords` a shopper would search for.
6. Use `caution` for anything that could cost money, leak data or surprise someone, because it always shows on the card. Use `note` for setup details.
7. Add the same entry to `src/data/catalog.es.json`, in Spanish. Ids, links and commands stay identical, and a test checks.
8. If the number of tools changed, update the count in `index.html`, `es/index.html`, `README.md` and this file.
9. Run:

```sh
python3 scripts/sync_agent_files.py
python3 scripts/check_prompt_injection.py
node --test tests/*.test.mjs
```

Update `lastVerified` only when you have rechecked every link.

## Changing a Starter Kit

Keep it to five tools, each with a job in `toolRoles`. The AI makes the pages, artwork and words, so no tool is there for that. Include one step on marketing or ads, and mark the ones a beginner can skip in `optional`. `saturday` must be one two-hour task that needs no new accounts. Times and costs are rough estimates, so say where yours come from in the pull request. Make the same change in `src/data/catalog.es.json`.

## House rules

- No third-party scripts, fonts, images, embeds or trackers.
- Catalog text reaches the page through `textContent` only.
- No secrets in examples. Prefer OAuth endpoints.
- No social links, chat servers or signup forms. GitHub Issues is enough.
