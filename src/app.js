// Wires the page to /catalog.json. Catalog text only ever reaches the page
// through textContent, and links only through safeUrl().
import {
  ANY, DEFAULT_HARNESS, MAX_IDEA_LENGTH, buildAgentPrompt, buildChecklist, buildKitPrompt,
  buildMcpConfig, buildToolRequest, connectionFor, describeMcp, filterTools,
  normalizeSelection, safeUrl, selectedTools,
} from './kit.js';

const $ = (id) => document.getElementById(id);
const KIT_KEY = 'concepcion-kit';
const THEME_KEY = 'concepcion-theme';
const SUGGEST_URL = 'https://github.com/ElcanoTek/concepcion/issues/new?template=suggest-tool.yml';

const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* private mode */ } },
};

/** Build an element. Children are nodes or plain text, never markup. */
function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'onclick') node.addEventListener('click', value);
    else if (name === 'class') node.className = value;
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...children.filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

function externalLink(url, text, attrs = {}) {
  const href = safeUrl(url);
  return href ? el('a', { ...attrs, href, rel: 'noopener noreferrer' }, text) : el('span', {}, text);
}

let toastTimer;
function announce(message, duration = 5000) {
  // An open modal dialog makes the rest of the page inert, so speak from inside it.
  const inDialog = $('kit-dialog').open;
  const target = document.querySelector(inDialog ? '.drawer [data-live]' : '.toast');
  target.textContent = '';
  requestAnimationFrame(() => { target.textContent = message; });
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { target.textContent = ''; }, duration);
}

/** Select the text on the page, and report whether the browser really did it. */
function selectText(source) {
  const selection = getSelection();
  selection.selectAllChildren(source);
  return selection.toString().trim().length > 0;
}

/** Copy the text shown in "source", then say where it goes next. */
async function copyText(source, button, message) {
  try {
    await navigator.clipboard.writeText(source.textContent);
  } catch {
    if (source.id === 'agent-prompt') expandPrompt(true);
    const how = matchMedia('(pointer: coarse)').matches
      ? 'touch and hold the highlighted text, then tap Copy' : 'press Ctrl+C, or ⌘C on a Mac';
    announce(selectText(source)
      ? `Your browser blocked the copy. The text is selected, so ${how}.`
      : 'Your browser blocked the copy. Select the text yourself, then copy it.', 12000);
    return;
  }
  const label = button.dataset.label ?? button.textContent;
  button.dataset.label = label;
  button.textContent = 'Copied';
  setTimeout(() => {
    if (button.dataset.label === label) { button.textContent = label; delete button.dataset.label; }
  }, 1800);
  announce(message);
}

/* Theme */

function setUpTheme() {
  const root = document.documentElement;
  const button = $('theme-toggle');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const current = () => root.dataset.theme ?? (system.matches ? 'dark' : 'light');
  const paint = () => {
    const dark = current() === 'dark';
    button.querySelector('[data-theme-label]').textContent = dark ? 'Light' : 'Dark';
    button.title = dark ? 'Switch to light mode' : 'Switch to dark mode';
    if (root.dataset.theme) {
      for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.content = dark ? '#0A1122' : '#FAF7F1';
    }
  };
  button.addEventListener('click', () => {
    root.dataset.theme = current() === 'dark' ? 'light' : 'dark';
    store.set(THEME_KEY, root.dataset.theme);
    paint();
  });
  system.addEventListener('change', paint);
  button.hidden = false;
  paint();
}

/* Pills: a row of toggle buttons where exactly one is pressed */

function renderPills(container, options, selected, onSelect) {
  container.replaceChildren(...options.map(({ id, name }) => el('button', {
    type: 'button', class: 'pill', 'data-id': id, 'aria-pressed': String(id === selected),
    onclick: () => { pressPill(container, id); onSelect(id); },
  }, name)));
}

function pressPill(container, id) {
  for (const pill of container.children) pill.setAttribute('aria-pressed', String(pill.dataset.id === id));
}

const fillSelect = (select, options) => select.replaceChildren(
  ...options.map(({ id, name }) => el('option', { value: id }, name)),
);

/* Workbench. The page ships with a working prompt, so copying needs no catalog. */

function expandPrompt(open) {
  $('agent-prompt').classList.toggle('expanded', open);
  $('expand-prompt').setAttribute('aria-expanded', String(open));
  $('expand-prompt').textContent = open ? 'Show less' : 'Read full prompt';
}

function setUpWorkbench() {
  $('copy-prompt').addEventListener('click', (event) => {
    copyText($('agent-prompt'), event.currentTarget, 'Copied. Paste it into a new chat with your AI.');
  });
  $('expand-prompt').addEventListener('click', () => expandPrompt(!$('agent-prompt').classList.contains('expanded')));
  $('copy-prompt').hidden = false;
  $('expand-prompt').hidden = false;
}

function setUpAgents(harnesses, selected, onHarness) {
  const groups = [[$('harness-pills'), harnesses.filter((h) => h.primary)], [$('harness-more'), harnesses.filter((h) => !h.primary)]];
  const show = (id) => {
    for (const [container] of groups) pressPill(container, id);
    $('agent-prompt').textContent = buildAgentPrompt(id);
  };
  for (const [container, options] of groups) renderPills(container, options, selected, (id) => { show(id); onHarness(id); });
  show(selected);
  $('more-agents').open = harnesses.some((h) => h.id === selected && !h.primary);
  $('agents').hidden = false;
  return show;
}

function start(catalog) {
  const anyAgent = { id: ANY, name: 'Any Agent' };
  const stageOf = new Map(catalog.stages.map((s) => [s.id, s]));
  const formatOf = new Map(catalog.formats.map((f) => [f.id, f]));
  const connectionOf = new Map(catalog.connections.map((c) => [c.id, c]));
  const harnessOf = new Map(catalog.harnesses.map((h) => [h.id, h]));
  const toolOf = new Map(catalog.tools.map((t) => [t.id, t]));

  const filters = { stage: 'all', format: 'all', harness: 'all', query: '' };
  const kit = loadKit();
  let tab = 'prompt';
  let previous = null;
  let showAll = false;

  function loadKit() {
    let saved = {};
    try { saved = JSON.parse(store.get(KIT_KEY)) ?? {}; } catch { /* start fresh */ }
    return {
      ids: normalizeSelection(catalog, saved.ids),
      harness: saved.harness === ANY || harnessOf.has(saved.harness) ? saved.harness : DEFAULT_HARNESS,
      idea: typeof saved.idea === 'string' ? saved.idea.slice(0, MAX_IDEA_LENGTH) : '',
      fieldKitId: catalog.fieldKits.some((k) => k.id === saved.fieldKitId) ? saved.fieldKitId : null,
    };
  }

  const count = (n) => `${n} tool${n === 1 ? '' : 's'}`;

  /* Directory */

  const fact = (term, detail) => detail && el('div', {}, el('dt', {}, term), el('dd', {}, detail));

  function toolCard(tool) {
    const stage = stageOf.get(tool.stage);
    const format = formatOf.get(tool.format);
    const request = buildToolRequest(tool);
    const text = request && el('pre', { class: 'prompt', tabindex: '0', 'aria-label': `Setup request for ${tool.name}` }, request);

    const bySponsor = tool.maker === catalog.sponsor.name;

    return el('li', { class: 'tool', 'data-tool': tool.id },
      el('p', { class: 'tool-stage' }, el('span', { class: 'tool-number' }, stage.number), ` ${stage.name}`),
      el('h3', { tabindex: '-1' }, tool.name),
      el('p', { class: 'badges' },
        el('span', { class: `badge format-${tool.format}` }, format.name),
        el('span', { class: 'badge' }, tool.price),
        bySponsor && el('span', { class: 'badge badge-sponsor' }, `By ${catalog.sponsor.name}`)),
      el('p', { class: 'blurb' }, tool.blurb),
      tool.caution && el('p', { class: 'caution' }, tool.caution),
      el('p', { class: 'connection' }),
      el('details', { class: 'more' },
        el('summary', {}, 'Setup details', el('span', { class: 'sr' }, ` for ${tool.name}`)),
        el('dl', { class: 'facts' },
          fact('You need', `${tool.needs}.`),
          fact('Type', `${format.term}, by ${tool.maker}`),
          fact('License', tool.license),
          tool.harnesses.length > 0 && fact('Connects directly to', tool.harnesses.map((h) => harnessOf.get(h).name).join(', ')),
          fact('Good to know', tool.note)),
        text,
        text && el('button', {
          type: 'button', class: 'link', 'aria-label': `Copy setup request for ${tool.name}`,
          onclick: (event) => copyText(text, event.currentTarget, 'Copied. Paste it into your AI, and it should explain the permissions before you connect.'),
        }, 'Copy setup request')),
      el('div', { class: 'tool-actions' },
        el('button', {
          type: 'button', class: 'button add', 'aria-pressed': 'false', onclick: () => toggleTool(tool.id),
        }),
        externalLink(tool.url, 'Official page', { 'aria-label': `Official page for ${tool.name}` })));
  }

  const cards = new Map(catalog.tools.map((tool) => [tool.id, toolCard(tool)]));
  const starters = catalog.tools.filter((tool) => tool.starter);
  const empty = el('li', { class: 'empty', hidden: true }, 'Nothing aboard matches that. If it is something your AI can make, like a logo or a QR code, just ask it. Otherwise try fewer words, or ',
    externalLink(SUGGEST_URL, 'suggest a tool we should carry'), '.');

  function applyFilters() {
    const total = catalog.tools.length;
    const filtering = Object.values(filters).some((v) => v !== 'all' && v.trim() !== '');
    const found = filtering || showAll ? filterTools(catalog, filters) : starters;
    const visible = new Set(found.map((t) => t.id));
    // Best match first in a search, catalog order otherwise.
    const order = [...found, ...catalog.tools.filter((t) => !visible.has(t.id))].map((t) => cards.get(t.id));
    if (order.some((card, i) => $('tools').children[i] !== card)) $('tools').replaceChildren(...order, empty);
    for (const [id, card] of cards) card.hidden = !visible.has(id);
    empty.hidden = visible.size > 0;
    if (filtering) $('result-count').textContent = `Showing ${visible.size} of ${total} tools.`;
    else $('result-count').textContent = showAll ? `Showing all ${total} tools.` : `${visible.size} good places to start, out of ${total} tools.`;
    $('show-all').hidden = filtering;
    $('show-all').textContent = showAll ? `Show only the ${starters.length} starter picks` : `Show all ${total} tools`;
    $('clear-filters').hidden = !filtering;
    $('stage').value = filters.stage;
    $('harness').value = filters.harness;
    pressPill($('format-pills'), filters.format);
    for (const port of document.querySelectorAll('.port')) {
      port.setAttribute('aria-pressed', String(port.dataset.stage === filters.stage));
    }
    $('chart').dataset.at = filters.stage === 'all' ? '' : stageOf.get(filters.stage).number;
  }

  function setUpDirectory() {
    const all = (name) => ({ id: 'all', name });
    fillSelect($('stage'), [all('All stages'), ...catalog.stages.map((s) => ({ id: s.id, name: `${s.number} ${s.name}` }))]);
    fillSelect($('harness'), [all('All agents'), ...catalog.harnesses]);
    renderPills($('format-pills'), [all('All'), ...catalog.formats], 'all', (id) => { filters.format = id; applyFilters(); });
    $('q').addEventListener('input', () => { filters.query = $('q').value; applyFilters(); });
    $('stage').addEventListener('change', () => { filters.stage = $('stage').value; applyFilters(); });
    $('harness').addEventListener('change', () => { filters.harness = $('harness').value; applyFilters(); });
    $('filters').addEventListener('submit', (event) => event.preventDefault());
    $('clear-filters').addEventListener('click', () => {
      Object.assign(filters, { stage: 'all', format: 'all', harness: 'all', query: '' });
      $('q').value = '';
      applyFilters();
      $('q').focus();
    });
    for (const port of document.querySelectorAll('.port')) {
      port.addEventListener('click', () => {
        const same = filters.stage === port.dataset.stage;
        filters.stage = same ? 'all' : port.dataset.stage;
        applyFilters();
        if (same) return;
        $('manifest-title').focus({ preventScroll: true });
        $('manifest').scrollIntoView();
      });
    }
    $('show-all').addEventListener('click', () => {
      showAll = !showAll;
      applyFilters();
      // Move to the first newly shown card, or back to the top when the list shrinks.
      const next = showAll ? cards.get(catalog.tools.find((t) => !t.starter).id).querySelector('h3') : $('manifest-title');
      next.focus();
    });
    $('filters').hidden = false;
    applyFilters();
  }

  /* Field Kits */

  const wide = matchMedia('(min-width: 62.01rem)').matches;

  function kitCard(fieldKit, index) {
    const parts = fieldKit.tools.map((id) => {
      const t = toolOf.get(id);
      return el('li', {},
        el('strong', {}, t.name),
        t.maker === catalog.sponsor.name && ' ',
        t.maker === catalog.sponsor.name && el('span', { class: 'badge badge-sponsor' }, `By ${catalog.sponsor.name}`),
        fieldKit.optional.includes(id) && ' (optional)',
        `: ${fieldKit.toolRoles[id]}.`);
    });
    const followUp = fieldKit.followUpPrompt && el('pre', { class: 'prompt', tabindex: '0', 'aria-label': 'Weekly follow-up prompt' }, fieldKit.followUpPrompt);
    return el('article', { class: index === 0 ? 'kit featured' : 'kit', 'data-kit': fieldKit.id },
      el('div', { class: 'kit-lid' },
        el('p', { class: 'kit-number' }, `Kit ${fieldKit.number}`),
        el('h3', {}, fieldKit.name),
        el('p', { class: 'kit-pitch' }, fieldKit.pitch),
        el('p', { class: 'kit-note' }, fieldKit.note)),
      el('div', { class: 'kit-body' },
        el('h4', {}, 'This Saturday'),
        el('p', { class: 'saturday' }, fieldKit.saturday, el('small', {}, 'About two hours. No new accounts.')),
        el('dl', { class: 'facts' },
          fact('Cash before the first sale', fieldKit.cashBeforeFirstSale),
          fact('Hands-on time', fieldKit.handsOnTime),
          fact('Calendar time', fieldKit.calendarTime)),
        el('button', {
          type: 'button', class: 'button primary', 'aria-label': `Start this kit: ${fieldKit.name}`,
          onclick: () => { openKit(); loadFieldKit(fieldKit.id); },
        }, 'Start this kit'),
        el('details', { class: 'more', open: wide && index === 0 },
          el('summary', {}, 'See what is inside', el('span', { class: 'sr' }, ` ${fieldKit.name}`)),
          el('h4', {}, 'In the box'),
          el('ul', { class: 'parts' }, ...parts),
          el('h4', {}, 'Assembly, after Saturday'),
          el('ol', { class: 'steps' }, ...fieldKit.steps.map((step) => el('li', {}, step))),
          followUp && el('h4', {}, 'Your weekly follow-up prompt'),
          followUp,
          followUp && el('button', {
            type: 'button', class: 'link',
            onclick: (event) => copyText(followUp, event.currentTarget, 'Copied. Save it with your Friday reminder, and paste it into your AI each week.'),
          }, 'Copy follow-up prompt'),
          el('dl', { class: 'facts' },
            fact('Your job', fieldKit.humanJob),
            fact('It works when', fieldKit.firstProof),
            fact('Check first', fieldKit.legalNote)))));
  }

  /* Launch Kit */

  function toggleTool(id) {
    const removing = kit.ids.includes(id);
    kit.ids = normalizeSelection(catalog, removing ? kit.ids.filter((x) => x !== id) : [...kit.ids, id]);
    if (!kit.ids.length) kit.fieldKitId = null;
    previous = null;
    renderKit();
    announce(`${toolOf.get(id).name} ${removing ? 'removed' : 'added'}. ${count(kit.ids.length)} in your kit.`);
  }

  function loadFieldKit(id) {
    const fieldKit = catalog.fieldKits.find((k) => k.id === id);
    previous = kit.ids.length ? { ids: kit.ids, fieldKitId: kit.fieldKitId } : null;
    kit.ids = fieldKit ? normalizeSelection(catalog, fieldKit.tools) : kit.ids;
    kit.fieldKitId = fieldKit?.id ?? null;
    tab = 'prompt';
    renderKit();
    if (fieldKit) announce(`${fieldKit.name} loaded with ${count(kit.ids.length)}.`);
  }

  function renderKit() {
    store.set(KIT_KEY, JSON.stringify(kit));
    const tools = selectedTools(catalog, kit.ids);
    const n = tools.length;

    for (const [id, card] of cards) {
      const on = kit.ids.includes(id);
      const button = card.querySelector('.add');
      card.classList.toggle('chosen', on);
      button.setAttribute('aria-pressed', String(on));
      const label = on ? 'In your kit' : 'Add to kit';
      button.textContent = label;
      button.setAttribute('aria-label', `${label}: ${toolOf.get(id).name}`);
      const state = connectionFor(toolOf.get(id), kit.harness);
      const line = card.querySelector('.connection');
      line.dataset.state = state;
      line.textContent = state === 'direct' && kit.harness !== ANY
        ? `${connectionOf.get(state).name} to ${harnessOf.get(kit.harness).name}` : connectionOf.get(state).name;
    }

    document.querySelector('[data-kit-count]').textContent = n;
    document.querySelector('[data-kit-summary]').textContent = `${count(n)} selected`;
    document.querySelector('[data-kit-names]').textContent = tools.map((t) => t.name).join(', ');
    $('kitbar').hidden = n === 0;
    document.body.classList.toggle('has-kit', n > 0);

    $('kit-harness').value = kit.harness;
    $('kit-preset').value = kit.fieldKitId ?? '';
    if ($('idea').value !== kit.idea) $('idea').value = kit.idea;
    $('empty-kit').hidden = n === 0;
    const loaded = catalog.fieldKits.find((k) => k.id === kit.fieldKitId);
    $('kit-loaded').hidden = !(previous && loaded);
    if (loaded) $('kit-loaded').firstElementChild.textContent = `${loaded.name} replaced the tools you had picked.`;

    $('picked').replaceChildren(...(n
      ? tools.map((tool, i) => el('li', {}, tool.name, el('button', {
        type: 'button', 'aria-label': `Remove ${tool.name}`,
        onclick: () => {
          toggleTool(tool.id);
          const left = $('picked').querySelectorAll('button');
          (left[i] ?? left[i - 1] ?? $('close-kit')).focus();
        },
      }, '×')))
      : [el('li', { class: 'none' }, 'Empty so far. Add tools from the directory, or start from a Field Kit above.')]));
    renderOutput();
  }

  function output() {
    const known = harnessOf.get(kit.harness);
    if (tab === 'config') {
      const config = buildMcpConfig(catalog, kit.ids, kit.harness);
      const chat = known?.kind === 'chat';
      return {
        label: chat ? 'Copy server addresses' : 'Copy MCP config',
        note: describeMcp(config, known),
        text: config.text,
        copied: chat || kit.harness === 'fleet'
          ? 'Copied. Add these one at a time, and read what each one asks for.'
          : `Copied. Paste it into your agent’s MCP config file, ${config.file}.`,
      };
    }
    if (tab === 'checklist') {
      return {
        label: 'Copy checklist',
        note: 'This one is for you, rather than your AI.',
        text: buildChecklist(catalog, kit).map((item) => `[ ] ${item}`).join('\n'),
        copied: 'Copied. Save it in your notes.',
      };
    }
    return {
      label: 'Copy setup prompt',
      note: 'Paste this into a new chat with your AI. It tells the AI to ask before it installs or spends anything.',
      text: buildKitPrompt(catalog, kit),
      copied: 'Copied. Paste it into a new chat with your AI.',
    };
  }

  function renderOutput() {
    const { label, note, text } = output();
    for (const name of ['prompt', 'config', 'checklist']) {
      const button = $(`tab-${name}`);
      button.setAttribute('aria-selected', String(name === tab));
      button.tabIndex = name === tab ? 0 : -1;
    }
    $('kit-output').setAttribute('aria-labelledby', `tab-${tab}`);
    $('output-note').textContent = note;
    $('output-text').textContent = text;
    $('output-text').hidden = !text;
    const copy = $('copy-kit');
    delete copy.dataset.label;
    copy.textContent = label;
    copy.disabled = !text;
  }

  function openKit() {
    if (!$('kit-dialog').open) $('kit-dialog').showModal();
  }

  function setUpKit(harnesses) {
    fillSelect($('kit-harness'), harnesses);
    fillSelect($('kit-preset'), [{ id: '', name: 'None' }, ...catalog.fieldKits]);
    $('open-kit').addEventListener('click', openKit);
    $('kitbar-open').addEventListener('click', openKit);
    $('close-kit').addEventListener('click', () => $('kit-dialog').close());
    $('kit-dialog').addEventListener('click', (event) => { if (event.target === $('kit-dialog')) $('kit-dialog').close(); });
    $('kit-harness').addEventListener('change', () => { kit.harness = $('kit-harness').value; showAgent(kit.harness); renderKit(); });
    $('kit-preset').addEventListener('change', () => loadFieldKit($('kit-preset').value));
    $('idea').addEventListener('input', () => {
      kit.idea = $('idea').value;
      store.set(KIT_KEY, JSON.stringify(kit));
      renderOutput();
    });
    $('undo-load').addEventListener('click', () => {
      Object.assign(kit, previous);
      previous = null;
      renderKit();
      announce('Your earlier picks are back.');
      $('kit-preset').focus();
    });
    $('empty-kit').addEventListener('click', () => {
      Object.assign(kit, { ids: [], fieldKitId: null });
      previous = null;
      renderKit();
      announce('Kit emptied.');
      $('kit-preset').focus();
    });
    $('copy-kit').addEventListener('click', (event) => copyText($('output-text'), event.currentTarget, output().copied));

    const tabs = ['prompt', 'config', 'checklist'];
    for (const name of tabs) {
      $(`tab-${name}`).addEventListener('click', () => { tab = name; renderOutput(); });
      $(`tab-${name}`).addEventListener('keydown', (event) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
        if (!step) return;
        event.preventDefault();
        tab = tabs[(tabs.indexOf(name) + step + tabs.length) % tabs.length];
        renderOutput();
        $(`tab-${tab}`).focus();
      });
    }
    $('open-kit').hidden = false;
  }

  const harnesses = [...catalog.harnesses, anyAgent];
  const showAgent = setUpAgents(harnesses, kit.harness, (id) => { kit.harness = id; renderKit(); });
  setUpDirectory();
  $('kit-grid').replaceChildren(...catalog.fieldKits.map(kitCard));
  setUpKit(harnesses);
  renderKit();
}

setUpTheme();
setUpWorkbench();
try {
  const response = await fetch('/catalog.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  start(await response.json());
} catch (error) {
  console.error('Could not load the catalog', error);
  const plainText = () => el('a', { href: '/llms-full.txt' }, 'the plain-text version');
  for (const port of document.querySelectorAll('.port')) port.disabled = true;
  $('tools').replaceChildren(el('li', { class: 'empty' }, 'The directory did not load. Refresh to try again, or read ', plainText(), '.'));
  $('kit-grid').replaceChildren(el('p', { class: 'notice' }, 'The Field Kits did not load. Refresh to try again, or read ', plainText(), '.'));
  announce('The directory and Field Kits did not load. Refresh the page to try again.', 12000);
}
// The directory changes the page height, so honor a #section link once it is in place.
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
