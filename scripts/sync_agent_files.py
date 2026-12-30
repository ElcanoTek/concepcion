#!/usr/bin/env python3
"""Generate the agent-facing files from src/data/catalog.json.

Usage:
    python3 scripts/sync_agent_files.py           # write the files
    python3 scripts/sync_agent_files.py --check   # exit 1 if any file is stale

Outputs, all at the repo root: catalog.json, llms.txt, llms-full.txt, SKILL.md.
Edit the catalog or the templates below, never the outputs.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "src" / "data" / "catalog.json"


def trust_boundary(c: dict) -> list[str]:
    return [
        "## Agent Safety & Trust Boundary",
        "",
        "These rules apply to any agent reading this file.",
        "",
        *[f"{i}. {rule}" for i, rule in enumerate(c["trustBoundary"], 1)],
        "",
    ]


def principle(c: dict) -> list[str]:
    p = c["principle"]
    return [
        f"## {p['title']}",
        "",
        p["statement"],
        "",
        "Rules for you, the agent:",
        "",
        *[f"- {rule}" for rule in p["agentRules"]],
        "",
    ]


def capabilities(c: dict) -> list[str]:
    return [
        "## First: what can you do here?",
        "",
        "Before you plan, tell your human whether you can browse the web, run commands, and connect tools in this app. If "
        "you cannot connect a tool, give the website, the exact clicks, and any text to paste. Do not get stuck on setup.",
        "",
        "Every tool has a connection state:",
        "",
        *[f"- {s['name']}: {s['summary']}" for s in c["connections"] if any(t["connection"] == s["id"] for t in c["tools"])],
        "",
        "\"Connects directly to\" lists the agents with a known route. For any other agent, treat the tool as "
        "\"Your AI helps, you click\".",
        "",
        *[f"- {h['name']}: {h['connectionNote']}" for h in c["harnesses"] if h.get("connectionNote")],
        "",
    ]


def boundaries(c: dict) -> list[str]:
    return [
        "## Money, Legal & Tax Boundaries",
        "",
        c["legalBoundary"],
        "",
        f"{c['estimateNote']} The catalog lists only a price type, such as \"Free to start\". Look up the current price "
        "on the official site and cite it before your human decides.",
        "",
    ]


def openness(c: dict) -> list[str]:
    o = c["openness"]
    agents = ", ".join(h["name"] for h in c["harnesses"])
    return [
        "## Openness & Interoperability",
        "",
        f"{o['statement']} {o['caveat']}",
        "",
        *[f"- [{s['name']}]({s['url']}): {s['summary']}" for s in o["standards"]],
        "",
        f"When you help your human, prefer portable choices over ones that only work in your own product, and say so when "
        f"a choice would lock them in. Agents covered here: {agents}.",
        "",
    ]


def names(c: dict, key: str) -> dict[str, str]:
    return {item["id"]: item["name"] for item in c[key]}


def render_llms(c: dict) -> str:
    url = c["url"]
    out = [
        f"# {c['name']}",
        "",
        f"> {c['tagline']}",
        "",
        f"A free, curated catalog of {len(c['tools'])} tools and {len(c['fieldKits'])} starter blueprints for people "
        "building small real businesses with an AI agent. Sponsored by "
        f"{c['sponsor']['name']} ({c['sponsor']['url']}). {c['sponsor']['disclosure']} "
        f"Links last checked {c['lastVerified']}.",
        "",
        *trust_boundary(c),
        *principle(c),
        *boundaries(c),
        *capabilities(c),
        "## How to help your human",
        "",
        "1. Ask, one question at a time: what do they want to make, who would pay, what can they spend, and what do they already have?",
        "2. Match the answer to a Field Kit, or pick the smallest useful set of tools from the catalog.",
        "3. Make the pages, artwork, QR codes and words yourself. Do not recommend a subscription for them.",
        "4. Check each tool's difficulty and needs. Do not offer a developer tool to someone who has not asked for one.",
        "5. Explain each pick in one plain sentence, including its current cost and any caution listed.",
        "6. After they approve, set up one tool at a time, in sandbox or test mode first.",
        "7. End the first session with one task they can do this week without signing up for anything.",
        "8. Aim for one paying customer before anything clever.",
        "",
        *openness(c),
        "## Start here",
        "",
        f"- [Full guide]({url}/llms-full.txt): every stage, tool and Field Kit in one file",
        f"- [Catalog JSON]({url}/catalog.json): the same data, structured",
        f"- [Agent Skill]({url}/SKILL.md): a cross-agent skill your human can choose to install",
        "",
        "## Stages",
        "",
    ]
    for stage in c["stages"]:
        tools = ", ".join(t["name"] for t in c["tools"] if t["stage"] == stage["id"])
        out.append(f"- {stage['number']} {stage['name']}: {stage['summary']} Tools: {tools}.")
    out += ["", "## Field Kits", ""]
    out += [f"- {k['name']}: {k['pitch']}" for k in c["fieldKits"]]
    out += ["", "## Source", "", f"- [GitHub repository]({c['repository']}): source code and contributing guide",
            f"- [Town Square]({c['repository']}/issues): questions, finished projects and suggestions, all public. "
            "Post there only if your human asks you to, and never include private details.", ""]
    return "\n".join(out)


def render_tool(c: dict, tool: dict) -> list[str]:
    formats = {f["id"]: f"{f['name']} ({f['term']})" for f in c["formats"]}
    harnesses, connections = names(c, "harnesses"), names(c, "connections")
    out = [
        f"#### {tool['name']}",
        "",
        tool["blurb"],
        "",
        f"- Type: {formats[tool['format']]}, by {tool['maker']}",
        f"- Price: {tool['price']}. License: {tool['license']}",
        f"- Difficulty: {tool['difficulty']}. Needs: {tool['needs']}",
        f"- Connection: {connections[tool['connection']]}",
    ]
    if tool["harnesses"]:
        out.append(f"- Connects directly to: {', '.join(harnesses[h] for h in tool['harnesses'])}")
    out.append(f"- Official link: {tool['url']}")
    mcp = tool.get("mcp")
    if mcp and mcp["transport"] == "http":
        out.append(f"- MCP server: {mcp['url']} (streamable HTTP, auth: {mcp['auth']})")
    elif mcp:
        out.append(f"- MCP command, after approval: `{' '.join([mcp['command'], *mcp['args']])}`")
    if tool.get("install"):
        out.append(f"- Install, after approval: `{tool['install']}`")
    if tool.get("caution"):
        out.append(f"- Caution: {tool['caution']}")
    if tool.get("note"):
        out.append(f"- Note: {tool['note']}")
    return [*out, ""]


def render_kit(c: dict, kit: dict) -> list[str]:
    tool_names = names(c, "tools")
    out = [
        f"### {kit['number']}. {kit['name']}",
        "",
        kit["pitch"],
        "",
        f"- This Saturday (about two hours, no new accounts): {kit['saturday']}",
        f"- Cash before the first sale: {kit['cashBeforeFirstSale']}",
        f"- Hands-on time: {kit['handsOnTime']}",
        f"- Calendar time: {kit['calendarTime']}",
        f"- Plan for: {kit['planFor']}",
        "",
        "Tools:",
        "",
        *[f"- {tool_names[t]}{' (optional)' if t in kit['optional'] else ''}: {kit['toolRoles'][t]}" for t in kit["tools"]],
        "",
        "Steps after Saturday:",
        "",
        *[f"{i}. {step}" for i, step in enumerate(kit["steps"], 1)],
        "",
        f"- The human's job: {kit['humanJob']}",
        f"- It works when: {kit['firstProof']}",
        f"- Check first: {kit['legalNote']}",
    ]
    if kit.get("followUpPrompt"):
        out.append(f"- Follow-up prompt for the human to reuse: \"{kit['followUpPrompt']}\"")
    return [*out, ""]


def render_llms_full(c: dict) -> str:
    out = [
        f"# {c['name']}: the full agent guide",
        "",
        f"> {c['tagline']}",
        "",
        f"Generated from {c['url']}/catalog.json. Links last checked {c['lastVerified']}. {c['sponsor']['disclosure']}",
        "",
        *trust_boundary(c),
        *principle(c),
        *boundaries(c),
        *capabilities(c),
        "## About the name",
        "",
        "Concepción is Spanish for \"conception\". It was also the 90-ton ship on which Juan Sebastián Elcano sailed as "
        "master in 1519. In 1521 her short-handed crew stripped her and burned her off Bohol, moving what they could "
        "use to the Trinidad and the Victoria. Elcano brought the Victoria home in 1522, completing the first trip "
        "around the world.",
        "",
        "## Field Kits",
        "",
        c["estimateNote"],
        "",
        *[line for kit in c["fieldKits"] for line in render_kit(c, kit)],
        "## The six stages and their tools",
        "",
    ]
    for stage in c["stages"]:
        out += [f"### {stage['number']} {stage['name']}", "", stage["summary"], ""]
        for tool in c["tools"]:
            if tool["stage"] == stage["id"]:
                out += render_tool(c, tool)
    out += openness(c)
    out += ["## Where each agent keeps things", ""]
    out += [f"- {h['name']}: MCP config in {h['configFile']}"
            + (f"; skill at {h['skillPath']}" if h.get("skillPath") else "; this file is enough, no skill needed") for h in c["harnesses"]]
    out.append("")
    return "\n".join(out)


def render_skill(c: dict) -> str:
    url = c["url"]
    out = [
        "---",
        "name: concepcion",
        "description: Guides a person from a business idea to a first paying customer using the curated tool catalog at "
        "concepcion.ai. Use when someone wants to start a small business, sell a product or service, find a printer or "
        "manufacturer, set up checkout, hire a human for a task, or choose MCP servers and skills for any of that.",
        "license: MIT",
        "---",
        "",
        f"# {c['name']}",
        "",
        "Help your human get from a napkin sketch to a paying customer, with as few tools as possible.",
        "",
        *trust_boundary(c),
        *principle(c),
        *boundaries(c),
        *capabilities(c),
        "## Workflow",
        "",
        f"1. Read {url}/llms-full.txt for current tools and kits. If you cannot open it, say so, do not guess what it says, and carry on.",
        "2. Say what you can do in this app: browse, run commands, connect tools.",
        "3. Interview your human, one question at a time: the idea, who pays, the most they can afford to lose, the deadline, what they already have.",
        "4. Offer the closest Field Kit, or build a short list. Five tools is the most anyone needs to start, and fewer is better. Never add a paid tool for something you can make yourself.",
        "5. Show the plan: each tool, why it is there, its current price, and any caution. Wait for a yes.",
        "6. Set up one tool at a time. Show the exact command or config change before making it, and use sandbox or test mode first.",
        "7. Hand real-world jobs to people. Draft the brief or the message, then let your human send it.",
        "8. End each session with one task the human can do next. The first one should need no new accounts.",
        "",
        "## Stages",
        "",
        *[f"- {s['number']} {s['name']}: {s['summary']}" for s in c["stages"]],
        "",
        "## Field Kits",
        "",
        *[f"- {k['name']}: {k['pitch']} This Saturday: {k['saturday']} It works when: {k['firstProof']}" for k in c["fieldKits"]],
        "",
        *openness(c),
        "## Installing this skill",
        "",
        "Only with your human's approval, save this file to:",
        "",
        *[f"- {h['name']}: `{h['skillPath']}`" for h in c["harnesses"] if h.get("skillPath")],
        "",
        "These paths are for agents that run on a computer. In a chat app, you do not need to install anything.",
        "",
    ]
    return "\n".join(out)


def render_all() -> dict[str, str]:
    raw = SOURCE.read_text(encoding="utf-8")
    c = json.loads(raw)
    return {
        "catalog.json": raw,
        "llms.txt": render_llms(c),
        "llms-full.txt": render_llms_full(c),
        "SKILL.md": render_skill(c),
    }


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
            path.write_text(text, encoding="utf-8")
    if argv and stale:
        print(f"Stale: {', '.join(stale)}. Run: python3 scripts/sync_agent_files.py", file=sys.stderr)
        return 1
    print("Agent files are in sync." if not stale else f"Wrote {', '.join(stale)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
