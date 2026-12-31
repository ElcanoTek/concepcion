// Pure logic for the workbench, the directory and the Launch Kit.
// No DOM and no network here, so all of it can be tested in Node.
// The words live in i18n.js. A catalog names its own language, and the few
// functions that take no catalog take a language instead.
import { stringsFor } from './i18n.js';

export const ANY = 'any';
export const MAX_IDEA_LENGTH = 400;

/** Return a normalized https:// URL, or null for anything else. */
export function safeUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * Where the language switcher goes: the same query and #section on the other
 * page. An old "lang" is dropped. "?lang=en" comes back only when the choice of
 * English could not be saved, so the page does not send the reader back to Spanish.
 */
export function languageUrl(path, { search = '', hash = '' } = {}, unsavedEnglish = false) {
  const query = search.replace(/^\?/, '').split('&').filter((part) => part && !/^lang(=|$)/.test(part));
  if (unsavedEnglish) query.push('lang=en');
  return `${path}${query.length ? `?${query.join('&')}` : ''}${hash}`;
}

const fold = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const words = (text) => fold(text).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 0 for no match, 1 for the start of a word, 2 for a whole word (plurals count). */
function matchWord(query, candidates, singular) {
  if (candidates.some((word) => singular(word) === singular(query))) return 2;
  return candidates.some((word) => word.startsWith(query)) ? 1 : 0;
}

/**
 * How well a tool answers a search. Every query word must match the start of a
 * word in the name, keywords or labels. Blurbs are left out on purpose: "a spec
 * a printer will take seriously" does not make something a printer.
 */
function searchScore(tool, labels, queryWords, singular) {
  const strong = words([tool.name, ...tool.keywords].join(' '));
  const weak = words([tool.maker, tool.price, ...labels].join(' '));
  let total = 0;
  for (const query of queryWords) {
    const score = matchWord(query, strong, singular) * 3 || matchWord(query, weak, singular);
    if (!score) return 0;
    total += score;
  }
  return total;
}

/**
 * Filter tools by stage, format, harness and free text. "all" or empty means no
 * filter. The harness filter keeps tools that connect to it directly. A search
 * puts the best matches first.
 */
export function filterTools(catalog, { stage = 'all', format = 'all', harness = 'all', query = '' } = {}) {
  const { singular, stopwords } = stringsFor(catalog.language);
  const typed = words(query);
  const meaningful = typed.filter((word) => !stopwords.includes(word));
  const queryWords = meaningful.length ? meaningful : typed;
  const stages = new Map(catalog.stages.map((s) => [s.id, s.name]));
  const formats = new Map(catalog.formats.map((f) => [f.id, `${f.name} ${f.term}`]));
  const found = catalog.tools.filter((tool) => {
    if (stage !== 'all' && tool.stage !== stage) return false;
    // A hiring service with an MCP server still connects to your AI.
    if (format !== 'all' && tool.format !== format && !(format === 'mcp' && tool.mcp)) return false;
    return harness === 'all' || tool.harnesses.includes(harness);
  });
  if (!queryWords.length) return found;
  return found
    .map((tool) => ({ tool, score: searchScore(tool, [stages.get(tool.stage), formats.get(tool.format)], queryWords, singular) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ tool }) => tool);
}

/** The honest connection state of a tool for one agent: direct, assisted or developer. */
export function connectionFor(tool, harness = ANY) {
  if (tool.connection !== 'direct') return tool.connection;
  return harness === ANY || tool.harnesses.includes(harness) ? 'direct' : 'assisted';
}

/**
 * The connection line on a tool card. It names an agent only when the reader
 * chose one in the directory's own filter.
 */
export function describeConnection(catalog, tool, harness = ANY) {
  const state = connectionFor(tool, harness);
  const { name } = catalog.connections.find((c) => c.id === state);
  const agent = catalog.harnesses.find((h) => h.id === harness);
  const text = state === 'direct' && agent ? stringsFor(catalog.language).ui.connectedTo(name, agent.name) : name;
  return { state, text };
}

/**
 * One step of the compass needle: a spring that pulls toward "target" and is
 * damped enough to overshoot once or twice, then settle. Degrees and seconds.
 */
export function swingNeedle({ angle, velocity }, target, seconds) {
  const dt = Math.min(seconds, 1 / 30); // a background tab must not fling the needle
  const next = velocity + ((target - angle) * 40 - velocity * 4.5) * dt;
  const swung = { angle: angle + next * dt, velocity: next };
  const settled = Math.abs(target - swung.angle) < 0.02 && Math.abs(swung.velocity) < 0.02;
  return settled ? { angle: target, velocity: 0, settled } : { ...swung, settled };
}

/** One agent per logo, so the hero does not show the Claude or Grok mark twice. */
export const uniqueLogos = (harnesses) => harnesses.filter((h, i) => harnesses.findIndex((x) => x.icon === h.icon) === i);

/** Keep only ids that exist in the catalog, de-duplicated, in catalog order. */
export function normalizeSelection(catalog, ids) {
  const wanted = new Set(Array.isArray(ids) ? ids : []);
  return catalog.tools.filter((tool) => wanted.has(tool.id)).map((tool) => tool.id);
}

export function selectedTools(catalog, ids) {
  const wanted = new Set(ids);
  return catalog.tools.filter((tool) => wanted.has(tool.id));
}

export const DEFAULT_HARNESS = ANY;
export const KIT_VERSION = 2;

/**
 * The agent saved with a Launch Kit. Before version 2, every visit saved Claude
 * as the default, so an old "claude-app" does not mean that anyone picked it.
 */
export function restoreHarness(catalog, { harness, version } = {}) {
  if (harness === 'claude-app' && version !== KIT_VERSION) return DEFAULT_HARNESS;
  return catalog.harnesses.some((h) => h.id === harness) ? harness : DEFAULT_HARNESS;
}

const hintFor = (hints, harness) => (Object.hasOwn(hints, harness) ? hints[harness] : hints.any);

/** The one line at the top of the page. Both pages ship it as plain HTML. */
export const buildQuickStartPrompt = (lang = 'en') => stringsFor(lang).prompt.quickStart;

/** What a tool card copies: a request to the agent, never a bare address. */
export function buildToolRequest(tool, lang = 'en') {
  const t = stringsFor(lang).prompt;
  if (tool.install) return t.requestInstall(tool.name, tool.url, tool.install);
  if (!tool.mcp) return null;
  const how = tool.mcp.transport === 'http'
    ? t.serverAddress(tool.mcp.url) : t.serverCommand([tool.mcp.command, ...tool.mcp.args].join(' '));
  return t.requestConnect(tool.name, how, tool.url);
}

/** Collapse whitespace, drop control and invisible characters, and cap the length. */
export function cleanIdea(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .trim()
    .slice(0, MAX_IDEA_LENGTH);
}

function toolLines(t, tool, stage, harness, kit) {
  const optional = kit?.optional.includes(tool.id) ? t.toolOptional : '';
  const lines = [`- [${stage.number} ${stage.name}] ${tool.name}${optional}: ${tool.url}`];
  if (kit?.toolRoles[tool.id]) lines.push(`  ${t.job(kit.toolRoles[tool.id])}`);
  const state = connectionFor(tool, harness);
  if (state === 'direct') {
    if (tool.mcp?.url) lines.push(`  ${t.mcpServer(tool.mcp.url)}`);
    else if (tool.mcp) lines.push(`  ${t.mcpCommand([tool.mcp.command, ...tool.mcp.args].join(' '))}`);
    if (tool.install) lines.push(`  ${t.install(tool.install)}`);
  } else {
    lines.push(`  ${state === 'assisted' ? t.assisted : t.developer}`);
  }
  if (tool.caution) lines.push(`  ${t.caution(tool.caution)}`);
  if (tool.note && (state === 'direct' || !tool.mcp)) lines.push(`  ${t.note(tool.note)}`);
  return lines;
}

/** The tailored Launch Kit prompt. */
export function buildKitPrompt(catalog, { ids = [], harness = ANY, idea = '', fieldKitId = null } = {}) {
  const t = stringsFor(catalog.language).prompt;
  const tools = selectedTools(catalog, ids);
  const kit = catalog.fieldKits.find((k) => k.id === fieldKitId);
  const about = cleanIdea(idea);
  const lines = [t.kitIntro, '', about ? t.idea(about) : t.noIdea];

  if (kit) {
    lines.push('', t.blueprint(kit.name, kit.pitch), t.saturday(kit.saturday), t.afterThat);
    kit.steps.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
    lines.push(
      t.myJob(kit.humanJob),
      t.proof(kit.firstProof),
      t.cash(kit.cashBeforeFirstSale),
      t.time(kit.handsOnTime, kit.calendarTime),
      t.checkFirst(kit.legalNote),
    );
  }

  lines.push('', t.myTools);
  if (!tools.length) lines.push(t.noTools);
  for (const stage of catalog.stages) {
    for (const tool of tools.filter((x) => x.stage === stage.id)) lines.push(...toolLines(t, tool, stage, harness, kit));
  }

  lines.push(
    '',
    t.howToWork,
    t.background,
    t.interview(kit ? kit.planFor : t.defaultPlanFor),
    t.makeIt,
    t.oneAtATime,
    `- ${hintFor(t.hints, harness)}`,
    '',
    ...t.rules,
  );
  return lines.join('\n');
}

const json = (value) => JSON.stringify(value, null, 2);

function mapServers(tools, toEntry) {
  return Object.fromEntries(tools.map((tool) => [tool.id, toEntry(tool.mcp)]));
}

const stdio = ({ command, args }) => ({ command, args });

/**
 * Starter MCP config in the chosen harness's own format.
 * Returns { file, text, count, selected, skipped }. "selected" counts every pick
 * that has a server, so the page can tell "none picked" from "none supported".
 * Nothing in it is ever a secret.
 */
export function buildMcpConfig(catalog, ids, harness = ANY) {
  const withMcp = selectedTools(catalog, ids).filter((tool) => tool.mcp);
  const tools = withMcp.filter((tool) => harness === ANY || tool.harnesses.includes(harness));
  const skipped = withMcp.filter((tool) => !tools.includes(tool)).map((tool) => tool.name);
  const known = catalog.harnesses.find((h) => h.id === harness);
  const file = known?.configFile ?? 'mcp.json';
  const base = { file, count: tools.length, selected: withMcp.length, skipped };
  if (!tools.length) return { ...base, text: '' };

  switch (harness) {
    case 'claude-app':
    case 'chatgpt':
    case 'grok':
    case 'gemini':
      return { ...base, text: tools.map((t) => `${t.name}: ${t.mcp.url}`).join('\n') };
    case 'codex':
    case 'grok-cli':
      return { ...base, text: tools.map(({ id, mcp }) => (mcp.transport === 'stdio'
        ? `[mcp_servers.${id}]\ncommand = ${JSON.stringify(mcp.command)}\nargs = ${JSON.stringify(mcp.args)}`
        : `[mcp_servers.${id}]\nurl = ${JSON.stringify(mcp.url)}`)).join('\n\n') };
    case 'opencode':
      return { ...base, text: json({
        mcp: { servers: mapServers(tools, (m) => (m.transport === 'stdio'
          ? { type: 'local', command: [m.command, ...m.args] }
          : { type: 'remote', url: m.url })) },
      }) };
    case 'antigravity':
      return { ...base, text: json({
        mcpServers: mapServers(tools, (m) => (m.transport === 'stdio' ? stdio(m) : { serverUrl: m.url })),
      }) };
    case 'crush':
      return { ...base, text: json({
        mcp: mapServers(tools, (m) => (m.transport === 'stdio'
          ? { type: 'stdio', ...stdio(m) }
          : { type: 'http', url: m.url })),
      }) };
    case 'hermes':
      return { ...base, text: ['mcp_servers:', ...tools.flatMap(({ id, mcp }) => (mcp.transport === 'stdio'
        ? [`  ${id}:`, `    command: ${JSON.stringify(mcp.command)}`, `    args: ${JSON.stringify(mcp.args)}`]
        : [`  ${id}:`, `    url: ${JSON.stringify(mcp.url)}`, ...(mcp.auth === 'oauth' ? ['    auth: oauth'] : [])]))].join('\n') };
    case 'openclaw':
      return { ...base, text: json({
        mcp: { servers: mapServers(tools, (m) => (m.transport === 'stdio'
          ? stdio(m)
          : { url: m.url, transport: 'streamable-http', ...(m.auth === 'oauth' ? { auth: 'oauth' } : {}) })) },
      }) };
    case 'fleet':
      return { ...base, text: [stringsFor(catalog.language).mcp.fleetHeading, ...tools.map((t) => `- ${t.name}: ${t.mcp.url}`)].join('\n') };
    default:
      return { ...base, text: json({
        mcpServers: mapServers(tools, (m) => (m.transport === 'stdio' ? stdio(m) : { type: 'http', url: m.url })),
      }) };
  }
}

/** Explain the config in one or two sentences, including why it might be empty. */
export function describeMcp({ file, count, selected, skipped }, harness = null, lang = 'en') {
  const t = stringsFor(lang).mcp;
  if (!selected) return t.noServers;
  const agent = harness?.name ?? t.yourAgent;
  const names = skipped.join(', ');
  if (!count) return `${t.noRoute(selected, agent, names)}${harness?.kind === 'chat' ? ` ${harness.connectionNote}` : ''}`;
  const left = skipped.length ? t.leftOut(agent, names) : '';
  if (harness?.kind === 'chat') return `${t.chat(file, harness.connectionNote)}${left}`;
  return `${harness?.id === 'fleet' ? t.fleet(file) : t.file(file)}${left}`;
}

/** A short, human-readable setup checklist. */
export function buildChecklist(catalog, { ids = [], harness = ANY, fieldKitId = null } = {}) {
  const t = stringsFor(catalog.language).checklist;
  const tools = selectedTools(catalog, ids);
  if (!tools.length) return [];
  const kit = catalog.fieldKits.find((k) => k.id === fieldKitId);
  const items = [t.limit, kit ? t.saturday(kit.saturday) : t.writeItDown];
  for (const stage of catalog.stages) {
    for (const tool of tools.filter((x) => x.stage === stage.id)) {
      const state = connectionFor(tool, harness);
      if (state !== 'direct') items.push(t[state](tool.name));
      else if (tool.mcp) items.push((tool.mcp.auth === 'oauth' ? t.connectOauth : t.connect)(tool.name));
      else items.push(t.skill(tool.name));
    }
  }
  if (kit) items.push(t.checkFirst(kit.legalNote));
  items.push(...t.last);
  return items;
}
