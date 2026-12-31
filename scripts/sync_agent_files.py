#!/usr/bin/env python3
"""Generate the agent-facing files from the English and Spanish catalogs.

Usage:
    python3 scripts/sync_agent_files.py           # write the files
    python3 scripts/sync_agent_files.py --check   # exit 1 if any file is stale

Outputs: catalog.json, llms.txt, llms-full.txt and SKILL.md, at the repo root in
English and under es/ in Spanish. Edit the catalogs in src/data/ or the words in
agent_text.py, never the outputs.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from agent_text import TEXT, check_parity

ROOT = Path(__file__).resolve().parent.parent
# Language, source catalog, and the folder its files are served from.
EDITIONS = (("en", "catalog.json", ""), ("es", "catalog.es.json", "es/"))


def bullets(items: list[str]) -> list[str]:
    return [f"- {item}" for item in items]


def numbered(items: list[str]) -> list[str]:
    return [f"{i}. {item}" for i, item in enumerate(items, 1)]


def section(title: str, *lines: str) -> list[str]:
    return [f"## {title}", "", *lines, ""]


def trust_boundary(c: dict, t: dict) -> list[str]:
    return section(t["trust_title"], t["trust_intro"], "", *numbered(c["trustBoundary"]))


def principle(c: dict, t: dict) -> list[str]:
    p = c["principle"]
    return section(p["title"], p["statement"], "", t["principle_rules"], "", *bullets(p["agentRules"]))


def capabilities(c: dict, t: dict) -> list[str]:
    used = {tool["connection"] for tool in c["tools"]}
    return section(
        t["capabilities_title"],
        t["capabilities_intro"], "",
        t["connection_intro"], "",
        *[f"- {s['name']}: {s['summary']}" for s in c["connections"] if s["id"] in used], "",
        t["connection_note"], "",
        *[f"- {h['name']}: {h['connectionNote']}" for h in c["harnesses"] if h.get("connectionNote")],
    )


def boundaries(c: dict, t: dict) -> list[str]:
    return section(t["boundaries_title"], c["legalBoundary"], "", f"{c['estimateNote']} {t['price_note']}")


def openness(c: dict, t: dict) -> list[str]:
    o = c["openness"]
    return section(
        t["openness_title"],
        f"{o['statement']} {o['caveat']}", "",
        *[f"- [{s['name']}]({s['url']}): {s['summary']}" for s in o["standards"]], "",
        t["openness_note"].format(agents=", ".join(h["name"] for h in c["harnesses"])),
    )


def start_help(t: dict) -> list[str]:
    """What to do first, for an agent that was handed only the link to llms-full.txt."""
    return section(t["start_help_title"], t["start_help_intro"], "", *numbered(t["start_help_steps"]))


def working_rules(c: dict, t: dict) -> list[str]:
    return [*principle(c, t), *boundaries(c, t), *capabilities(c, t)]


def shared_rules(c: dict, t: dict) -> list[str]:
    return [*trust_boundary(c, t), *working_rules(c, t)]


def names(c: dict, key: str) -> dict[str, str]:
    return {item["id"]: item["name"] for item in c[key]}


def render_llms(c: dict, t: dict, base: str, other: str) -> str:
    stages = [
        t["stage_line"].format(**{**stage, "tools": ", ".join(x["name"] for x in c["tools"] if x["stage"] == stage["id"])})
        for stage in c["stages"]
    ]
    return "\n".join([
        f"# {c['name']}",
        "",
        f"> {c['tagline']}",
        "",
        t["llms_intro"].format(
            tools=len(c["tools"]), kits=len(c["fieldKits"]), sponsor=c["sponsor"]["name"], sponsor_url=c["sponsor"]["url"],
            disclosure=c["sponsor"]["disclosure"], checked=c["lastVerified"],
        ),
        "",
        *shared_rules(c, t),
        *section(t["help_title"], *numbered(t["help_steps"])),
        *openness(c, t),
        *section(t["start_title"], *bullets([link.format(base=base, other=other) for link in t["start_links"]])),
        *section(t["stages_title"], *bullets(stages)),
        *section(t["kits_title"], *bullets([f"{k['name']}: {k['pitch']}" for k in c["fieldKits"]])),
        *section(t["source_title"], *bullets([link.format(repository=c["repository"]) for link in t["source_links"]])),
    ])


def render_tool(c: dict, t: dict, tool: dict) -> list[str]:
    formats = {f["id"]: f"{f['name']} ({f['term']})" for f in c["formats"]}
    harnesses, connections = names(c, "harnesses"), names(c, "connections")
    facts = [
        t["tool_type"].format(type=formats[tool["format"]], maker=tool["maker"]),
        t["tool_price"].format(price=tool["price"], license=tool["license"]),
        t["tool_difficulty"].format(difficulty=t["difficulty"][tool["difficulty"]], needs=tool["needs"]),
        t["tool_connection"].format(connection=connections[tool["connection"]]),
    ]
    if tool["harnesses"]:
        facts.append(t["tool_direct"].format(agents=", ".join(harnesses[h] for h in tool["harnesses"])))
    facts.append(t["tool_link"].format(url=tool["url"]))
    mcp = tool.get("mcp")
    if mcp and mcp["transport"] == "http":
        facts.append(t["tool_server"].format(url=mcp["url"], auth=t["auth"][mcp["auth"]]))
    elif mcp:
        facts.append(t["tool_command"].format(command=" ".join([mcp["command"], *mcp["args"]])))
    if tool.get("install"):
        facts.append(t["tool_install"].format(command=tool["install"]))
    if tool.get("caution"):
        facts.append(t["tool_caution"].format(text=tool["caution"]))
    if tool.get("note"):
        facts.append(t["tool_note"].format(text=tool["note"]))
    return [f"#### {tool['name']}", "", tool["blurb"], "", *bullets(facts), ""]


def render_kit(c: dict, t: dict, kit: dict) -> list[str]:
    tool_names = names(c, "tools")
    tools = [f"{tool_names[i]}{t['optional'] if i in kit['optional'] else ''}: {kit['toolRoles'][i]}" for i in kit["tools"]]
    end = [line.format(**kit) for line in t["kit_end"]]
    if kit.get("followUpPrompt"):
        end.append(t["kit_follow_up"].format(prompt=kit["followUpPrompt"]))
    return [
        f"### {kit['number']}. {kit['name']}", "",
        kit["pitch"], "",
        *bullets([line.format(**kit) for line in t["kit_facts"]]), "",
        t["kit_tools"], "", *bullets(tools), "",
        t["kit_steps"], "", *numbered(kit["steps"]), "",
        *bullets(end), "",
    ]


def render_llms_full(c: dict, t: dict, base: str) -> str:
    out = [
        f"# {c['name']}: {t['full_title']}",
        "",
        f"> {c['tagline']}",
        "",
        t["full_intro"].format(base=base, checked=c["lastVerified"], disclosure=c["sponsor"]["disclosure"]),
        "",
        *trust_boundary(c, t),
        *start_help(t),
        *working_rules(c, t),
        *section(t["name_title"], t["name_story"]),
        *section(t["kits_title"], c["estimateNote"]),
        *[line for kit in c["fieldKits"] for line in render_kit(c, t, kit)],
        f"## {t['stages_full_title']}",
        "",
    ]
    for stage in c["stages"]:
        out += [f"### {stage['number']} {stage['name']}", "", stage["summary"], ""]
        for tool in c["tools"]:
            if tool["stage"] == stage["id"]:
                out += render_tool(c, t, tool)
    places = [
        t["place_config"].format(name=h["name"], file=h["configFile"])
        + (t["place_skill"].format(path=h["skillPath"]) if h.get("skillPath") else t["place_no_skill"])
        for h in c["harnesses"]
    ]
    return "\n".join([*out, *openness(c, t), *section(t["places_title"], *bullets(places))])


def render_skill(c: dict, t: dict, base: str) -> str:
    return "\n".join([
        "---",
        "name: concepcion",
        f"description: {t['skill_description']}",
        "license: MIT",
        "---",
        "",
        f"# {c['name']}",
        "",
        t["skill_intro"],
        "",
        *shared_rules(c, t),
        *section(t["workflow_title"], *numbered([step.format(base=base) for step in t["workflow_steps"]])),
        *section(t["stages_title"], *[f"- {s['number']} {s['name']}: {s['summary']}" for s in c["stages"]]),
        *section(t["kits_title"], *bullets([t["skill_kit"].format(**k) for k in c["fieldKits"]])),
        *openness(c, t),
        *section(
            t["install_title"],
            t["install_intro"], "",
            *[f"- {h['name']}: `{h['skillPath']}`" for h in c["harnesses"] if h.get("skillPath")], "",
            t["install_note"],
        ),
    ])


def render_all() -> dict[str, str]:
    check_parity()
    files = {}
    for lang, source, folder in EDITIONS:
        raw = (ROOT / "src" / "data" / source).read_text(encoding="utf-8")
        c, t = json.loads(raw), TEXT[lang]
        if c["language"] != lang:
            raise SystemExit(f"src/data/{source} should say \"language\": \"{lang}\".")
        base = f"{c['url']}/{folder}".rstrip("/")
        other = next(f"{c['url']}/{f}".rstrip("/") for name, _, f in EDITIONS if name != lang)
        files[f"{folder}catalog.json"] = raw
        files[f"{folder}llms.txt"] = render_llms(c, t, base, other)
        files[f"{folder}llms-full.txt"] = render_llms_full(c, t, base)
        files[f"{folder}SKILL.md"] = render_skill(c, t, base)
    return files


def main(argv: list[str]) -> int:
    if argv not in ([], ["--check"]):
        print(__doc__, file=sys.stderr)
        return 2
    stale = []
    for name, text in render_all().items():
        path = ROOT / name
        if path.is_file() and path.read_text(encoding="utf-8") == text:
            continue
        stale.append(name)
        if not argv:
            path.parent.mkdir(exist_ok=True)
            path.write_text(text, encoding="utf-8")
    if argv and stale:
        print(f"Stale: {', '.join(stale)}. Run: python3 scripts/sync_agent_files.py", file=sys.stderr)
        return 1
    print("Agent files are in sync." if not stale else f"Wrote {', '.join(stale)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
