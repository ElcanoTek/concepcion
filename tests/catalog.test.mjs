import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { buildQuickStartPrompt } from '../src/kit.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(`${root}/${name}`, 'utf8');
const catalog = JSON.parse(read('src/data/catalog.json'));
const idSet = (list) => new Set(list.map((x) => x.id));
const find = (id) => catalog.tools.find((t) => t.id === id);

const REQUIRED = ['id', 'name', 'maker', 'stage', 'format', 'price', 'license', 'connection', 'difficulty', 'needs', 'blurb', 'keywords', 'url'];
const OPTIONAL = ['starter', 'harnesses', 'mcp', 'install', 'caution', 'note'];

describe('catalog', () => {
  it('has the expected shape', () => {
    assert.equal(catalog.stages.length, 6);
    assert.equal(catalog.fieldKits.length, 4);
    assert.ok(catalog.tools.length >= 14 && catalog.tools.length <= 22);
    assert.match(catalog.lastVerified, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(catalog.trustBoundary.length >= 5);
  });

  it('uses unique, well-formed ids', () => {
    for (const key of ['stages', 'formats', 'connections', 'harnesses', 'tools', 'fieldKits']) {
      assert.equal(idSet(catalog[key]).size, catalog[key].length, key);
      for (const { id } of catalog[key]) assert.match(id, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    assert.equal(new Set(catalog.tools.map((t) => t.url)).size, catalog.tools.length, 'tool URLs are unique');
  });

  it('has valid tools', () => {
    const [stages, formats, harnesses] = [idSet(catalog.stages), idSet(catalog.formats), idSet(catalog.harnesses)];
    for (const tool of catalog.tools) {
      for (const field of REQUIRED) assert.ok(tool[field]?.length, `${tool.id} needs ${field}`);
      for (const field of Object.keys(tool)) assert.ok([...REQUIRED, ...OPTIONAL].includes(field), `${tool.id}: unknown field ${field}`);
      assert.ok(stages.has(tool.stage), `${tool.id} stage`);
      assert.ok(formats.has(tool.format), `${tool.id} format`);
      assert.ok(tool.harnesses.every((h) => harnesses.has(h)), `${tool.id} harnesses`);
      assert.ok(tool.blurb.length <= 180, `${tool.id} blurb is too long`);
      assert.ok(['Free', 'Free to start', 'Pay per sale', 'Paid'].includes(tool.price), `${tool.id} price`);
      assert.ok(['beginner', 'some-setup', 'developer'].includes(tool.difficulty), `${tool.id} difficulty`);
      assert.ok(idSet(catalog.connections).has(tool.connection), `${tool.id} connection`);
      assert.equal(tool.harnesses.length > 0, tool.connection === 'direct', `${tool.id}: only direct tools list agents`);
      for (const word of tool.keywords) assert.match(word, /^[a-z0-9-]+$/, `${tool.id} keyword`);
      if (tool.format === 'mcp') assert.ok(tool.mcp, `${tool.id} needs mcp`);
      if (tool.format === 'skill') assert.ok(tool.install, `${tool.id} needs install`);
      if (tool.mcp) {
        assert.ok(['oauth', 'none'].includes(tool.mcp.auth), `${tool.id} auth`);
        if (tool.mcp.transport === 'http') assert.ok(tool.mcp.url);
        else assert.ok(tool.mcp.transport === 'stdio' && tool.mcp.command && Array.isArray(tool.mcp.args));
      }
    }
  });

  it('never offers a chat app a tool that runs on a computer', () => {
    const chat = catalog.harnesses.filter((h) => h.kind === 'chat').map((h) => h.id);
    assert.deepEqual(chat, ['claude-app', 'chatgpt', 'gemini', 'grok']);
    for (const tool of catalog.tools.filter((t) => t.mcp?.transport === 'stdio')) {
      assert.ok(!tool.harnesses.some((h) => chat.includes(h)), tool.id);
    }
    for (const { id, kind, skillPath } of catalog.harnesses) assert.equal(Boolean(skillPath), kind === 'developer', id);
  });

  it('puts eight agents up front, with every big lab among them, and the rest under More agents in the Launch Kit', () => {
    const names = (primary) => catalog.harnesses.filter((h) => h.primary === primary).map((h) => h.id);
    assert.deepEqual(names(true), ['claude-app', 'chatgpt', 'gemini', 'grok', 'claude-code', 'codex', 'antigravity', 'fleet']);
    assert.deepEqual(names(false), ['hermes', 'grok-cli', 'opencode', 'openclaw', 'crush']);
  });

  it('connects the coding agents that speak standard MCP and Agent Skills to the same tools', () => {
    for (const tool of catalog.tools) {
      for (const id of ['grok-cli', 'opencode']) assert.equal(tool.harnesses.includes(id), tool.harnesses.includes('claude-code'), `${tool.id}: ${id}`);
      assert.ok(!tool.harnesses.includes('gemini'), `${tool.id}: custom servers in Gemini are not open to everyone yet`);
    }
  });

  it('starts with nine picks, three full rows, that a beginner can use, plus one browser tool that says it is for developers', () => {
    const starters = catalog.tools.filter((t) => t.starter);
    assert.deepEqual(new Set(starters.map((t) => t.id)), new Set(['hostile-customer', 'printful', 'cloudflare', 'stripe', 'google-workspace', 'google-business-profile', 'agentmail', 'playwright', 'first-ad']));
    assert.deepEqual(starters.filter((t) => t.difficulty === 'developer').map((t) => t.id), ['playwright'], 'the one deliberate exception');
    for (const tool of starters) assert.notEqual(tool.connection, 'developer', tool.id);
  });

  it('keeps B2B and BSL sponsor tools out while listing only free MIT starter skills from ElcanoTek', () => {
    assert.ok(!catalog.formats.some((f) => f.id === 'elcano'));
    const allowedElcano = new Set(['hostile-customer', 'maker-ops', 'first-ad']);
    const elcanoTools = catalog.tools.filter((t) => /elcano/i.test(JSON.stringify([t.id, t.name, t.maker, t.url, t.mcp, t.install])));
    assert.deepEqual(new Set(elcanoTools.map((t) => t.id)), allowedElcano);
    for (const tool of elcanoTools) {
      assert.equal(tool.license, 'MIT', tool.id);
      assert.equal(tool.price, 'Free', tool.id);
      assert.equal(tool.maker, 'ElcanoTek', tool.id);
    }
    for (const tool of catalog.tools) {
      assert.doesNotMatch(tool.license, /BSL/, tool.id);
    }
    assert.doesNotMatch(JSON.stringify(catalog.fieldKits), /\bfleet\b/i);
    for (const file of ['llms.txt', 'llms-full.txt']) assert.ok(read(file).includes(catalog.sponsor.disclosure), file);
    for (const [file, label] of [['index.html', 'We clearly label our own tools'], ['README.md', 'clearly marked as ours']]) {
      assert.match(read(file), new RegExp(`advertising technology company[\\s\\S]*${label}`), file);
      assert.doesNotMatch(read(file), /Made by Elcano\b|Elcano OSS|profitable B2B|stay out of the directory/, file);
    }
    assert.doesNotMatch(catalog.sponsor.disclosure, /profitable|B2B|left out/i);
    assert.match(read('src/app.js'), /badge-sponsor[\s\S]*t\.bySponsor\(catalog\.sponsor\.name\)/);
  });

  it('carries exactly the 18 tools we chose, stage by stage', () => {
    const byStage = Object.fromEntries(catalog.stages.map(({ id }) => [id, catalog.tools.filter((t) => t.stage === id).map((t) => t.id)]));
    assert.deepEqual(byStage, {
      conceive: ['hostile-customer', 'playwright'],
      make: ['printful', 'lulu', 'thomasnet', 'maker-ops'],
      ship: ['cloudflare', 'shopify', 'etsy', 'github'],
      money: ['stripe'],
      humans: ['google-workspace', 'upwork', 'rentahuman', 'agentmail'],
      grow: ['google-business-profile', 'mailchimp', 'first-ad'],
    });
  });

  it('leaves out what an agent can make, and what an established company already covers', () => {
    const cut = /firecrawl|tally|anthropic skills|figma|canva|\bpolar\b|mercury|shopkeeper|\bresend\b|cal\.com|\bbuffer\b|mailerlite|posthog|marketing skills|\bfaire\b/i;
    for (const file of ['src/data/catalog.json', 'llms.txt', 'llms-full.txt', 'SKILL.md', 'index.html', 'README.md', 'src/kit.js', 'src/i18n.js',
      'src/data/catalog.es.json', 'es/llms.txt', 'es/llms-full.txt', 'es/SKILL.md', 'es/index.html']) {
      assert.equal(read(file).match(cut)?.[0], undefined, file);
    }
    assert.ok(!catalog.tools.some((t) => t.id === 'stripe-managed'), 'Managed Payments lives on the Stripe card');
    assert.match(find('stripe').note, /Managed Payments[\s\S]*6\.4% \+ \$0\.30/);
    assert.match(find('stripe').caution, /digital products only/);
  });

  it('is honest about the young, the merged and the easily misused', () => {
    assert.match(find('rentahuman').caution, /young marketplace/);
    assert.match(find('agentmail').caution, /^Not for customers: use Google Workspace/);
    assert.equal(find('agentmail').url, 'https://agentmail.to');
    assert.match(find('agentmail').blurb, /you and your agent/);
    assert.match(find('printful').note, /FYUL/);
    assert.match(find('thomasnet').maker, /Xometry/);
    assert.equal(find('etsy').url, 'https://www.etsy.com/sell');
  });

  it('keeps Google and Mailchimp safe for beginners', () => {
    const workspace = find('google-workspace');
    assert.equal(workspace.connection, 'assisted');
    assert.equal(workspace.mcp, undefined);
    assert.match(workspace.caution, /keep approval on[\s\S]*Google Cloud project/);
    assert.deepEqual(find('mailchimp').mcp, { transport: 'http', url: 'https://mcp.mailchimp.com/mcp', auth: 'oauth' });
    assert.match(find('mailchimp').caution, /off until you turn them on/);
    const google = find('google-business-profile');
    assert.equal(google.connection, 'assisted');
    assert.match(google.caution, /Online-only shops are not eligible/);
    assert.ok(catalog.fieldKits.find((k) => k.id === 'local-service').optional.includes('google-business-profile'));
  });

  it('keeps tool names plain, since the badge says what kind they are', () => {
    for (const { name } of catalog.tools) assert.doesNotMatch(name, / (MCP|API)$/, name);
  });

  it('has field kits that point at real tools', () => {
    const tools = idSet(catalog.tools);
    for (const kit of catalog.fieldKits) {
      assert.ok(kit.tools.length >= 3 && kit.tools.length <= 5, kit.id);
      assert.equal(new Set(kit.tools).size, kit.tools.length, kit.id);
      for (const id of kit.tools) assert.ok(tools.has(id), `${kit.id}: ${id}`);
      for (const field of ['name', 'pitch', 'note', 'humanJob', 'firstProof', 'saturday', 'cashBeforeFirstSale', 'handsOnTime', 'calendarTime', 'planFor', 'legalNote']) assert.ok(kit[field], `${kit.id} ${field}`);
      assert.ok(kit.steps.length >= 3, kit.id);
      assert.deepEqual(Object.keys(kit.toolRoles).sort(), [...kit.tools].sort(), kit.id);
      assert.ok(kit.optional.every((id) => kit.tools.includes(id)) && kit.optional.length < kit.tools.length, kit.id);
      for (const id of kit.tools) assert.notEqual(catalog.tools.find((t) => t.id === id).difficulty, 'developer', `${kit.id}: ${id}`);
      assert.ok(kit.steps.some((s) => /\b(ad|ads|advertise|market)\b/i.test(s)), `${kit.id} includes a marketing or advertising step`);
    }
    assert.equal(catalog.fieldKits[0].id, 'print-on-demand-brand');
  });
});

describe('agent files', () => {
  it('are in sync with the catalog', () => {
    execFileSync('python3', ['scripts/sync_agent_files.py', '--check'], { cwd: root, stdio: 'pipe' });
  });

  it('cover every tool and field kit', () => {
    const full = read('llms-full.txt');
    for (const tool of catalog.tools) assert.ok(full.includes(`#### ${tool.name}\n`) && full.includes(tool.url), tool.id);
    for (const kit of catalog.fieldKits) assert.ok(full.includes(kit.name), kit.id);
  });

  it('carry the legal boundary, the fallback, and each kit\'s Saturday task', () => {
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) {
      const text = read(file);
      assert.ok(text.includes(catalog.legalBoundary), file);
      assert.match(text, /^## First: what can you do here\?$/m, file);
    }
    assert.match(read('SKILL.md'), /If you cannot open it, say so, do not guess/);
    for (const kit of catalog.fieldKits) assert.ok(read('llms-full.txt').includes(kit.saturday), kit.id);
  });

  it('tell an agent with only the one-line prompt how to begin, right after the safety rules', () => {
    for (const [file, boundary, title, steps] of [
      ['llms-full.txt', 'Agent Safety & Trust Boundary', 'How to help your human start', [/one question at a time/, /as few tools as possible/, /Build before you buy/, /without signing up for anything/]],
      ['es/llms-full.txt', 'Seguridad del agente y límites de confianza', 'Cómo ayudar a tu humano a empezar', [/una sola pregunta cada vez/, /mínimas herramientas/, /Construye antes de comprar/, /sin registrarse en ningún sitio/]],
    ]) {
      const sections = read(file).split(/^## /m).slice(1);
      assert.ok(sections[0].startsWith(`${boundary}\n`) && sections[1].startsWith(`${title}\n`), file);
      assert.equal(sections[1].match(/^\d\. /gm).length, steps.length, file);
      for (const step of steps) assert.match(sections[1], step, file);
    }
  });

  it('tell agents to build it before they recommend buying it', () => {
    const { title, statement, agentRules } = catalog.principle;
    assert.match(statement, /QR code[\s\S]*Do not pay a monthly subscription/);
    assert.match(agentRules[0], /Do not recommend a paid subscription[\s\S]*QR codes[\s\S]*mockups[\s\S]*simple forms[\s\S]*landing pages/);
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) {
      for (const text of [`## ${title}\n`, statement, ...agentRules]) assert.ok(read(file).includes(text), `${file}: ${text}`);
    }
  });

  it('state the openness principle and its standards', () => {
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) {
      const text = read(file);
      assert.match(text, /^## Openness & Interoperability$/m, file);
      for (const { url } of catalog.openness.standards) assert.ok(text.includes(url), `${file}: ${url}`);
    }
    for (const { url } of catalog.openness.standards) assert.ok(read('README.md').includes(url), `README: ${url}`);
  });

  it('gives clear security and browser-use guidance to humans and agents', () => {
    const html = read('index.html');
    assert.match(html, /own computer/i);
    assert.match(html, /dedicated accounts/i);
    assert.match(html, /catch-all/i);
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) {
      const text = read(file);
      assert.match(text, /own computer/i, file);
      assert.match(text, /browser use/i, file);
    }
  });

  it('has valid skill frontmatter', () => {
    const [, front] = read('SKILL.md').match(/^---\n([\s\S]*?)\n---\n/);
    assert.match(front, /^name: concepcion$/m);
    const description = front.match(/^description: (.+)$/m)[1];
    assert.ok(description.length <= 1024);
    assert.ok(!description.includes(': '), 'an unquoted ": " would break the YAML');
  });
});

describe('index.html', () => {
  const html = read('index.html');

  it('has the sections in order, and links to each of them', () => {
    const order = ['field-kits', 'chart', 'manifest', 'safety', 'town-square', 'story', 'openness'].map((id) => html.indexOf(`id="${id}"`));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    assert.ok(order[0] > html.indexOf('id="bench-title"'));
  });

  it('ships the default prompt, so copying works before the catalog loads', () => {
    assert.ok(html.includes(`aria-label="Prompt for your AI">${buildQuickStartPrompt()}</pre>`));
  });

  it('links only to issue forms that exist', () => {
    const links = [...`${html}${read('CONTRIBUTING.md')}${read('src/app.js')}`.matchAll(/issues\/new\?template=([\w-]+\.yml)/g)].map((m) => m[1]);
    assert.equal(new Set(links).size, 4);
    for (const name of links) assert.match(read(`.github/ISSUE_TEMPLATE/${name}`), /^name: /, name);
    assert.match(read('.github/ISSUE_TEMPLATE/config.yml'), /^blank_issues_enabled: true$/m);
  });

  it('matches the catalog where it repeats it', () => {
    for (const stage of catalog.stages) {
      assert.ok(html.includes(`data-stage="${stage.id}"`), stage.id);
      assert.ok(html.includes(`<span class="port-name">${stage.name.replace('&', '&amp;')}</span><span class="port-summary">${stage.summary}</span>`), stage.id);
    }
    assert.ok(html.includes(`<p>${catalog.tools.length} tools worth carrying.`), 'tool count');
    assert.ok(read('README.md').includes(`the catalog is ${catalog.tools.length} tools`), 'README tool count');
    assert.ok(read('CONTRIBUTING.md').includes(`The catalog holds ${catalog.tools.length} tools.`), 'CONTRIBUTING tool count');
    assert.ok(html.includes(catalog.openness.title) && html.includes(catalog.openness.statement) && html.includes(catalog.openness.caveat), 'openness');
    for (const { name, url, summary } of catalog.openness.standards) {
      assert.ok(html.includes(`<a href="${url}" rel="noopener noreferrer">${name}</a><p>${summary}</p>`), name);
    }
  });
});
