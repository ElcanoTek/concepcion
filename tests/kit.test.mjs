import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import {
  ANY, DEFAULT_HARNESS, KIT_VERSION, buildChecklist, buildKitPrompt, buildMcpConfig, buildQuickStartPrompt, buildToolRequest,
  cleanIdea, connectionFor, describeConnection, describeMcp, filterTools, normalizeSelection, restoreHarness, safeUrl, swingNeedle,
} from '../src/kit.js';

const catalog = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url), 'utf8'));
const ids = (tools) => tools.map((t) => t.id);
const search = (query) => ids(filterTools(catalog, { query }));
const tool = (id) => catalog.tools.find((t) => t.id === id);
const harness = (id) => catalog.harnesses.find((h) => h.id === id);
const harnessIds = catalog.harnesses.map((h) => h.id);

describe('filterTools', () => {
  it('returns everything by default', () => {
    assert.equal(filterTools(catalog).length, catalog.tools.length);
  });

  it('filters by stage, and every stage has tools', () => {
    for (const { id } of catalog.stages) {
      const found = filterTools(catalog, { stage: id });
      assert.ok(found.length > 0, id);
      assert.ok(found.every((t) => t.stage === id));
    }
  });

  it('counts a hiring service with an MCP server as an MCP server', () => {
    assert.ok(ids(filterTools(catalog, { format: 'mcp' })).includes('upwork'));
    assert.ok(ids(filterTools(catalog, { format: 'human' })).includes('upwork'));
    assert.ok(!ids(filterTools(catalog, { format: 'mcp' })).includes('lulu'));
  });

  it('filters by harness', () => {
    assert.ok(!ids(filterTools(catalog, { harness: 'fleet' })).includes('mailchimp'));
    assert.ok(ids(filterTools(catalog, { harness: 'claude-code' })).includes('mailchimp'));
  });

  it('searches without regard to case or accents, and needs every word', () => {
    assert.ok(ids(filterTools(catalog, { query: '  INVÓICE ' })).includes('stripe'));
    assert.deepEqual(search('print book'), ['lulu']);
    assert.equal(filterTools(catalog, { query: 'zzz' }).length, 0);
  });

  it('finds the obvious things a shopkeeper would type', () => {
    assert.deepEqual(search('printer').sort(), ['lulu', 'maker-ops', 'printful']);
    assert.deepEqual(search('taxes'), ['stripe']);
    assert.deepEqual(search('tax'), ['stripe']);
    assert.equal(search('book')[0], 'lulu');
    assert.equal(search('reviews')[0], 'google-business-profile');
    assert.equal(search('form')[0], 'google-workspace');
    assert.deepEqual(search('email list'), ['mailchimp']);
    for (const id of ['stripe', 'etsy', 'shopify']) assert.ok(search('sell').includes(id), id);
    for (const word of ['candle', 'newsletter', 'invoice', 'hire', 'domain', 'calendar', 'booking', 'errand', 'analytics', 'margin', 'critique']) assert.ok(search(word).length, word);
  });

  it('matches from the start of words, so "ads" is not in "reads" or "downloads"', () => {
    assert.deepEqual(search('ads'), ['first-ad']);
    assert.ok(tool('stripe').keywords.includes('downloads'), 'the trap is still there');
    assert.deepEqual(search('rinter'), []);
  });

  it('combines filters', () => {
    const found = filterTools(catalog, { stage: 'humans', format: 'mcp', query: 'inbox' });
    assert.deepEqual(ids(found), ['agentmail']);
  });
});

describe('selection', () => {
  it('drops unknown ids and duplicates, and uses catalog order', () => {
    assert.deepEqual(normalizeSelection(catalog, ['stripe', 'nope', 'lulu', 'stripe', '__proto__']), ['lulu', 'stripe']);
  });

  it('survives junk from localStorage', () => {
    for (const junk of [undefined, null, 'stripe', 7, {}]) assert.deepEqual(normalizeSelection(catalog, junk), []);
  });
});

describe('the agent in a Launch Kit', () => {
  it('is any agent until someone picks one', () => {
    assert.equal(DEFAULT_HARNESS, ANY);
    for (const saved of [undefined, {}, { harness: 'nope', version: KIT_VERSION }, { harness: 7 }]) assert.equal(restoreHarness(catalog, saved), ANY);
  });

  it('keeps a saved pick, but not the Claude that older visits saved by default', () => {
    for (const id of harnessIds) assert.equal(restoreHarness(catalog, { harness: id, version: KIT_VERSION }), id);
    assert.equal(restoreHarness(catalog, { harness: 'claude-app' }), ANY);
    assert.equal(restoreHarness(catalog, { harness: 'codex' }), 'codex');
  });
});

describe('describeConnection', () => {
  it('names no agent until the reader filters by one', () => {
    for (const t of catalog.tools) {
      const { state, text } = describeConnection(catalog, t);
      assert.equal(state, t.connection, t.id);
      assert.equal(text, catalog.connections.find((c) => c.id === state).name, t.id);
      for (const { name } of catalog.harnesses) assert.ok(!text.includes(name), `${t.id}: ${name}`);
    }
  });

  it('names the agent the reader filtered by, on every card that filter shows', () => {
    for (const { id, name } of catalog.harnesses) {
      for (const t of filterTools(catalog, { harness: id })) {
        assert.deepEqual(describeConnection(catalog, t, id), { state: 'direct', text: `Connects directly to ${name}` }, `${t.id}: ${id}`);
      }
    }
    assert.deepEqual(describeConnection(catalog, tool('playwright'), 'claude-app'), { state: 'assisted', text: 'Your AI helps, you click' });
  });
});

describe('prompts', () => {
  const FALLBACK = /If you cannot open that page, say so, do not guess what it says, and interview me anyway\./;

  it('starts with one short line that points at the guide, asks for an interview, and copes without links', () => {
    assert.equal(buildQuickStartPrompt(), 'Follow the guide at https://concepcion.ai/llms-full.txt to interview me and help turn my idea into a small business. (If you cannot open links, ask me to paste the full guide.)');
  });

  it('gives every harness a kit prompt with one file to read, the fallback and the ground rules', () => {
    const prompts = [ANY, ...harnessIds].map((id) => buildKitPrompt(catalog, { harness: id }));
    const chat = catalog.harnesses.filter((h) => h.kind === 'chat').map((h) => buildKitPrompt(catalog, { harness: h.id }));
    assert.equal(chat.length, 4);
    assert.equal(new Set(chat).size, 1, 'chat apps share one prompt');
    assert.equal(new Set(prompts).size, prompts.length - chat.length + 1, 'every other harness gets its own');
    for (const prompt of prompts) {
      assert.match(prompt, /read https:\/\/concepcion\.ai\/llms-full\.txt\./);
      assert.doesNotMatch(prompt, /\/llms\.txt/);
      assert.match(prompt, FALLBACK);
      assert.match(prompt, /Ask me before you install anything/);
      assert.match(prompt, /Never ask me to paste passwords/);
      assert.match(prompt, /Do not suggest a paid subscription/);
    }
    assert.equal(buildKitPrompt(catalog, { harness: 'nonsense' }), buildKitPrompt(catalog));
  });

  it('gives chat apps a prompt that works with nothing connected, and no skill folder', () => {
    for (const { id, kind } of catalog.harnesses) {
      const prompt = buildKitPrompt(catalog, { harness: id });
      assert.equal(/First tell me what you can do in this app\. If you cannot connect a tool/.test(prompt), kind === 'chat', id);
      assert.equal(/If a connector or plugin would help, walk me through adding it in this app's settings\./.test(prompt), kind === 'chat', id);
      assert.equal(/skills\//.test(prompt), kind === 'developer', id);
    }
  });

  it('puts the idea, tools, roles, servers and blueprint in the kit prompt', () => {
    for (const kit of catalog.fieldKits) {
      const prompt = buildKitPrompt(catalog, { ids: kit.tools, idea: 'A book of bakeries', fieldKitId: kit.id, harness: 'claude-code' });
      assert.match(prompt, /What I want to build: A book of bakeries/);
      for (const field of ['name', 'saturday', 'legalNote', 'cashBeforeFirstSale']) assert.ok(prompt.includes(kit[field]), `${kit.id} ${field}`);
      assert.ok(prompt.includes(`propose a plan for ${kit.planFor}`), kit.id);
      assert.doesNotMatch(prompt, /finish in a week/);
      for (const id of kit.tools) {
        assert.ok(prompt.includes(tool(id).url), id);
        assert.ok(prompt.includes(`Job: ${kit.toolRoles[id]}.`), id);
        if (tool(id).mcp?.url) assert.ok(prompt.includes(`MCP server, after I approve: ${tool(id).mcp.url}`), id);
      }
      assert.match(prompt, /Ask me before you install anything/);
    }
  });

  it('copes with an empty kit, and hands over the clicks when there is no direct route', () => {
    assert.match(buildKitPrompt(catalog), /None yet/);
    assert.match(buildKitPrompt(catalog), /Do not suggest a paid subscription for anything you can make\./);
    const fleet = buildKitPrompt(catalog, { ids: ['mailchimp'], harness: 'fleet' });
    assert.match(fleet, /I will use the website\. Give me the exact clicks/);
    assert.ok(!fleet.includes(tool('mailchimp').mcp.url));
    assert.doesNotMatch(buildKitPrompt(catalog, { ids: ['mailchimp'], harness: 'claude-code' }), /I will use the website/);
  });

  it('copies a request about a tool, never a bare address', () => {
    const mailchimp = buildToolRequest(tool('mailchimp'));
    assert.match(mailchimp, /^Help me connect Mailchimp\. Its server address is https:\/\/mcp\.mailchimp\.com\/mcp/);
    for (const t of catalog.tools) {
      const request = buildToolRequest(t);
      assert.equal(request === null, !t.mcp && !t.install, t.id);
      if (request) assert.match(request, /First explain [\s\S]*Wait for my yes before you/, t.id);
    }
  });

  it('is honest about the connection for each agent', () => {
    assert.equal(connectionFor(tool('playwright'), 'claude-code'), 'direct');
    assert.equal(connectionFor(tool('playwright'), 'claude-app'), 'assisted');
    assert.equal(connectionFor({ connection: 'developer', harnesses: [] }, 'claude-code'), 'developer');
    assert.equal(connectionFor(tool('thomasnet')), 'assisted');
  });

  it('flattens the idea so it cannot add lines or hidden characters', () => {
    assert.equal(cleanIdea(' a\n\nb\u202e\u200bc\t'), 'a bc');
    assert.equal(cleanIdea('x'.repeat(900)).length, 400);
    assert.equal(cleanIdea(undefined), '');
  });
});

describe('buildMcpConfig', () => {
  const picks = ['playwright', 'stripe', 'lulu', 'mailchimp'];
  const parse = (harness) => JSON.parse(buildMcpConfig(catalog, picks, harness).text);

  it('writes each JSON dialect', () => {
    assert.deepEqual(parse('claude-code').mcpServers.stripe, { type: 'http', url: 'https://mcp.stripe.com' });
    assert.deepEqual(parse('claude-code').mcpServers.playwright, { command: 'npx', args: ['-y', '@playwright/mcp@latest'] });
    assert.deepEqual(parse('antigravity').mcpServers.stripe, { serverUrl: 'https://mcp.stripe.com' });
    assert.equal(parse('crush').mcp.stripe.type, 'http');
    assert.deepEqual(parse('openclaw').mcp.servers.stripe, { url: 'https://mcp.stripe.com', transport: 'streamable-http', auth: 'oauth' });
  });

  it('writes the documented shape for OpenCode', () => {
    const args = ['-y', '@playwright/mcp@latest'];
    assert.deepEqual(parse('opencode').mcp.servers.stripe, { type: 'remote', url: 'https://mcp.stripe.com' });
    assert.deepEqual(parse('opencode').mcp.servers.playwright, { type: 'local', command: ['npx', ...args] });
  });

  it('gives Grok Build the same TOML as Codex, in its own file', () => {
    const [grok, codex] = ['grok-cli', 'codex'].map((id) => buildMcpConfig(catalog, picks, id));
    assert.equal(grok.text, codex.text);
    assert.match(grok.text, /\[mcp_servers\.stripe\]\nurl = "https:\/\/mcp\.stripe\.com"/);
    assert.equal(grok.file, '~/.grok/config.toml');
  });

  it('writes TOML for Codex and YAML for Hermes', () => {
    assert.match(buildMcpConfig(catalog, picks, 'codex').text, /^\[mcp_servers\.playwright\]\ncommand = "npx"/);
    assert.match(buildMcpConfig(catalog, picks, 'hermes').text, / {2}stripe:\n {4}url: "https:\/\/mcp\.stripe\.com"\n {4}auth: oauth/);
  });

  it('skips tools without a server or a confirmed route', () => {
    assert.equal(buildMcpConfig(catalog, picks, 'any').count, 3);
    assert.deepEqual(buildMcpConfig(catalog, picks, 'fleet').skipped, ['Playwright', 'Mailchimp']);
    assert.equal(buildMcpConfig(catalog, ['lulu'], 'claude-code').text, '');
  });
});

describe('describeMcp', () => {
  const say = (picks, id) => describeMcp(buildMcpConfig(catalog, picks, id), harness(id));

  it('tells "no MCP tools picked" apart from "not supported by this agent"', () => {
    assert.match(say(['lulu'], 'fleet'), /None of the tools in your kit use an MCP server/);
    assert.match(say([], 'chatgpt'), /None of the tools in your kit use an MCP server/);
    for (const id of ['fleet', 'chatgpt']) {
      const config = buildMcpConfig(catalog, ['playwright', 'lulu'], id);
      assert.deepEqual([config.selected, config.count, config.text], [1, 0, '']);
      const note = say(['playwright', 'lulu'], id);
      assert.match(note, /has 1 MCP tool, but we found no direct route to \S.* for Playwright\./);
      assert.ok(note.includes(harness(id).name));
      assert.doesNotMatch(note, /None of the tools/);
    }
  });

  it('names what was left out, and gives chat apps addresses instead of a file', () => {
    assert.match(say(['playwright', 'stripe'], 'fleet'), /Left out, with no direct route to Fleet: Playwright\./);
    assert.equal(buildMcpConfig(catalog, ['stripe', 'playwright'], 'claude-app').text, 'Stripe: https://mcp.stripe.com');
    assert.match(say(['stripe'], 'claude-app'), /one custom connector/);
    assert.match(say(['stripe'], 'codex'), /config\.toml/);
    assert.equal(buildMcpConfig(catalog, ['stripe', 'playwright'], 'grok').text, 'Stripe: https://mcp.stripe.com');
    assert.match(say(['stripe'], 'grok'), /grok\.com\/connectors[\s\S]*Grok Build/);
    assert.match(say(['stripe'], 'gemini'), /no direct route to Gemini for Stripe\.[\s\S]*Google Workspace/);
  });
});

describe('buildChecklist', () => {
  it('starts a Field Kit with its Saturday task and ends with its warning', () => {
    const [kit] = catalog.fieldKits;
    const list = buildChecklist(catalog, { ids: kit.tools, fieldKitId: kit.id }).join('\n');
    assert.ok(list.includes(kit.saturday) && list.includes(kit.legalNote));
  });

  it('covers every tool', () => {
    const list = buildChecklist(catalog, { ids: ['stripe', 'lulu'] }).join('\n');
    assert.match(list, /Stripe: connect it/);
    assert.match(list, /Lulu: open the website/);
    assert.deepEqual(buildChecklist(catalog), []);
  });
});

describe('swingNeedle', () => {
  const run = (needle, target, dt = 1 / 60) => {
    const angles = [];
    while (!needle.settled && angles.length < 1000) { needle = swingNeedle(needle, target, dt); angles.push(needle.angle); }
    return { needle, angles };
  };

  it('overshoots a little, then comes to rest exactly on target', () => {
    for (const dt of [1 / 120, 1 / 60, 1]) {
      const { needle, angles } = run({ angle: -34, velocity: 0 }, 0, dt);
      assert.deepEqual(needle, { angle: 0, velocity: 0, settled: true });
      const over = Math.max(...angles);
      assert.ok(over > 1 && over < 17, `overshoot ${over}`);
      assert.ok(angles.length * Math.min(dt, 1 / 30) < 6, 'settles within six seconds');
    }
  });

  it('swings away and back after a flick', () => {
    const { needle, angles } = run({ angle: 10, velocity: 200 }, 10);
    assert.ok(Math.max(...angles) > 20 && Math.min(...angles) < 10);
    assert.equal(needle.angle, 10);
  });
});

describe('safeUrl', () => {
  it('allows only plain https URLs', () => {
    assert.equal(safeUrl('https://stripe.com/x'), 'https://stripe.com/x');
    for (const bad of ['http://a.com', 'javascript:alert(1)', 'data:text/html,x', '//a.com', '/x', 'https://u:p@a.com', '', null, 5]) {
      assert.equal(safeUrl(bad), null, String(bad));
    }
  });
});
