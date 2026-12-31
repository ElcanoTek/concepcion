// Wires the page to its catalog. Catalog text only ever reaches the page
// through textContent, and links only through safeUrl(). The words are in i18n.js.
import {
  ANY, KIT_VERSION, MAX_IDEA_LENGTH, buildChecklist, buildKitPrompt,
  buildMcpConfig, buildToolRequest, describeConnection, describeMcp, filterTools,
  languageUrl, normalizeSelection, restoreHarness, safeUrl, selectedTools, swingNeedle, uniqueLogos,
} from './kit.js';
import { stringsFor } from './i18n.js';

const $ = (id) => document.getElementById(id);
const KIT_KEY = 'concepcion-kit';
const THEME_KEY = 'concepcion-theme';
const LANG_KEY = 'concepcion-lang';
const SUGGEST_URL = 'https://github.com/ElcanoTek/concepcion/issues/new?template=suggest-tool.yml';
// One same-origin sprite. scripts/fingerprint_assets.py adds its ?v= hash.
const LOGOS = '/src/agent-logos.svg';
const SVG = 'http://www.w3.org/2000/svg';
const lang = document.documentElement.lang === 'es' ? 'es' : 'en';
const t = stringsFor(lang).ui;

const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  /** Report whether it was really saved. Private modes and full disks can refuse. */
  set(key, value) { try { localStorage.setItem(key, value); return true; } catch { return false; } },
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

/** An agent's logo from the sprite. Decorative, because its name is always beside it. */
function logo(icon) {
  const svg = document.createElementNS(SVG, 'svg');
  const use = document.createElementNS(SVG, 'use');
  svg.setAttribute('class', 'logo');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  use.setAttribute('href', `${LOGOS}#${icon}`);
  svg.append(use);
  return svg;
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

function flashCopied(button, message) {
  const label = button.dataset.label ?? button.textContent;
  button.dataset.label = label;
  button.textContent = t.copied;
  setTimeout(() => {
    if (button.dataset.label === label) { button.textContent = label; delete button.dataset.label; }
  }, 1800);
  announce(message);
}

/** Copy the text shown in "source", then say where it goes next. */
async function copyText(source, button, message) {
  try {
    await navigator.clipboard.writeText(source.textContent);
  } catch {
    const how = matchMedia('(pointer: coarse)').matches
      ? t.copyByTouch : t.copyByKeyboard;
    announce(selectText(source) ? t.copyBlockedSelected(how) : t.copyBlocked, 12000);
    return;
  }
  flashCopied(button, message);
}

/* Theme */

function setUpTheme() {
  const root = document.documentElement;
  const button = $('theme-toggle');
  const system = matchMedia('(prefers-color-scheme: dark)');
  const current = () => root.dataset.theme ?? (system.matches ? 'dark' : 'light');
  const paint = () => {
    const dark = current() === 'dark';
    button.querySelector('[data-theme-label]').textContent = dark ? t.themeLight : t.themeDark;
    button.title = dark ? t.toLight : t.toDark;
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

/* Compass. It settles on load, turns as you scroll, and swings when you flick. */

function setUpCompass() {
  const points = document.querySelector('.rose .points');
  if (!points || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  points.closest('.rose').classList.add('js-compass');
  let needle = { angle: -34, velocity: 0 };
  let lastY = window.scrollY;
  let target = lastY * 0.08;
  let lastTime = null;
  let raf = 0;
  // The transform attribute, not a style, so the CSP has nothing to object to.
  const draw = () => points.setAttribute('transform', `rotate(${needle.angle.toFixed(2)})`);
  const tick = (time) => {
    needle = swingNeedle(needle, target, lastTime === null ? 1 / 60 : (time - lastTime) / 1000);
    lastTime = time;
    draw();
    raf = needle.settled ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => {
    if (raf) return;
    lastTime = null;
    raf = requestAnimationFrame(tick);
  };
  const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
  addEventListener('scroll', () => {
    const push = clamp((window.scrollY - lastY) * 0.4, 40);
    lastY = window.scrollY;
    target = lastY * 0.08;
    needle.velocity = clamp(needle.velocity + push, 220);
    wake();
  }, { passive: true });
  draw();
  wake();
}

/* Language. The switcher is two plain links. This remembers the choice, and keeps your place. */

function setUpLanguage() {
  // "/?lang=en" is the way past the Spanish redirect when nothing can be saved.
  if (lang === 'en' && new URLSearchParams(location.search).get('lang') === 'en') store.set(LANG_KEY, 'en');
  for (const link of document.querySelectorAll('[data-lang-pick]')) {
    const path = link.getAttribute('href');
    const pick = (event) => {
      const choice = link.dataset.langPick;
      const saved = store.set(LANG_KEY, choice);
      const target = languageUrl(path, location, choice === 'en' && !saved);
      link.href = target;
      // A new tab or window opens the link itself.
      const { button, ctrlKey, metaKey, shiftKey, altKey } = event;
      if (button !== 0 || ctrlKey || metaKey || shiftKey || altKey) return;
      event.preventDefault();
      location.replace(target); // so Back never lands on a page that redirects
    };
    link.addEventListener('click', pick);
    link.addEventListener('auxclick', pick);
  }
}

/* Pills: a row of toggle buttons where exactly one is pressed */

function renderPills(container, options, selected, onSelect) {
  container.replaceChildren(...options.map(({ id, name, icon }) => el('button', {
    type: 'button', class: 'pill', 'data-id': id, 'aria-pressed': String(id === selected),
    onclick: () => { pressPill(container, id); onSelect(id); },
  }, icon && logo(icon), name)));
}

function pressPill(container, id) {
  for (const pill of container.children) pill.setAttribute('aria-pressed', String(pill.dataset.id === id));
}

const fillSelect = (select, options) => select.replaceChildren(
  ...options.map(({ id, name }) => el('option', { value: id }, name)),
);

/* Workbench. The page ships with a working prompt, so copying needs no catalog. */

function setUpWorkbench() {
  $('copy-prompt').addEventListener('click', (event) => {
    copyText($('agent-prompt'), event.currentTarget, t.copiedPrompt);
  });
  $('copy-prompt').hidden = false;

  let cachedGuide = null;
  const loadGuide = async () => {
    if (cachedGuide !== null) return cachedGuide;
    const res = await fetch(lang === 'es' ? '/es/llms-full.txt' : '/llms-full.txt');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    cachedGuide = `${t.guidePrefix}${await res.text()}`;
    return cachedGuide;
  };
  loadGuide().catch(() => {});

  $('copy-guide').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    try {
      const text = cachedGuide ?? await loadGuide();
      await navigator.clipboard.writeText(text);
      flashCopied(button, t.copiedGuide);
    } catch {
      announce(t.guideLoadFailed, 12000);
    }
  });
  $('copy-guide').hidden = false;
  $('guide-sep').hidden = false;
}

/** The agents we support, one per logo, to look at rather than press. */
function showAgents(harnesses) {
  $('agent-list').replaceChildren(...uniqueLogos(harnesses).map(({ name, icon }) => el('li', {}, logo(icon), name)));
  $('works-with').hidden = false;
}

/** The agent picker in the Launch Kit. It changes the kit and nothing else. */
function setUpAgentPicker(harnesses, selected, onHarness) {
  const groups = [[$('kit-harness-pills'), harnesses.filter((h) => h.primary)], [$('kit-harness-more'), harnesses.filter((h) => !h.primary)]];
  for (const [container, options] of groups) {
    renderPills(container, options, selected, (id) => {
      for (const [other] of groups) pressPill(other, id);
      onHarness(id);
    });
  }
  $('kit-more-agents').open = harnesses.some((h) => h.id === selected && !h.primary);
}

function start(catalog) {
  const anyAgent = { id: ANY, name: t.anyAgent, icon: 'any', primary: true };
  const stageOf = new Map(catalog.stages.map((s) => [s.id, s]));
  const formatOf = new Map(catalog.formats.map((f) => [f.id, f]));
  const harnessOf = new Map(catalog.harnesses.map((h) => [h.id, h]));
  const toolOf = new Map(catalog.tools.map((tool) => [tool.id, tool]));

  const filters = { stage: 'all', format: 'all', harness: 'all', query: '' };
  const kit = loadKit();
  let tab = 'prompt';
  let previous = null;
  let showAll = false;

  function loadKit() {
    let saved = {};
    try { saved = JSON.parse(store.get(KIT_KEY)) ?? {}; } catch { /* start fresh */ }
    return {
      version: KIT_VERSION,
      ids: normalizeSelection(catalog, saved.ids),
      harness: restoreHarness(catalog, saved),
      idea: typeof saved.idea === 'string' ? saved.idea.slice(0, MAX_IDEA_LENGTH) : '',
      fieldKitId: catalog.fieldKits.some((k) => k.id === saved.fieldKitId) ? saved.fieldKitId : null,
    };
  }

  /* Directory */

  const fact = (term, detail) => detail && el('div', {}, el('dt', {}, term), el('dd', {}, detail));

  function toolCard(tool) {
    const stage = stageOf.get(tool.stage);
    const format = formatOf.get(tool.format);
    const request = buildToolRequest(tool, lang);
    const text = request && el('pre', { class: 'prompt', tabindex: '0', 'aria-label': t.requestLabel(tool.name) }, request);

    const bySponsor = tool.maker === catalog.sponsor.name;

    return el('li', { class: 'tool', 'data-tool': tool.id },
      el('p', { class: 'tool-stage' }, el('span', { class: 'tool-number' }, stage.number), ` ${stage.name}`),
      el('h3', { tabindex: '-1' }, tool.name),
      el('p', { class: 'badges' },
        el('span', { class: `badge format-${tool.format}` }, format.name),
        el('span', { class: 'badge' }, tool.price),
        bySponsor && el('span', { class: 'badge badge-sponsor' }, t.bySponsor(catalog.sponsor.name))),
      el('p', { class: 'blurb' }, tool.blurb),
      tool.caution && el('p', { class: 'caution' }, tool.caution),
      el('p', { class: 'connection' }),
      el('details', { class: 'more' },
        el('summary', {}, t.setupDetails, el('span', { class: 'sr' }, t.setupDetailsFor(tool.name))),
        el('dl', { class: 'facts' },
          fact(t.youNeed, `${tool.needs}.`),
          fact(t.type, t.typeBy(format.term, tool.maker)),
          fact(t.license, tool.license),
          tool.harnesses.length > 0 && fact(t.connectsTo, tool.harnesses.map((h) => harnessOf.get(h).name).join(', ')),
          fact(t.goodToKnow, tool.note)),
        text,
        text && el('button', {
          type: 'button', class: 'link', 'aria-label': t.copyRequestFor(tool.name),
          onclick: (event) => copyText(text, event.currentTarget, t.copiedRequest),
        }, t.copyRequest)),
      el('div', { class: 'tool-actions' },
        el('button', {
          type: 'button', class: 'button add', 'aria-pressed': 'false', onclick: () => toggleTool(tool.id),
        }),
        externalLink(tool.url, t.officialPage, { 'aria-label': t.officialPageFor(tool.name) })));
  }

  const cards = new Map(catalog.tools.map((tool) => [tool.id, toolCard(tool)]));
  const starters = catalog.tools.filter((tool) => tool.starter);
  const empty = el('li', { class: 'empty', hidden: true }, t.emptyBefore,
    externalLink(SUGGEST_URL, t.emptyLink), '.');

  function applyFilters() {
    const total = catalog.tools.length;
    const filtering = Object.values(filters).some((v) => v !== 'all' && v.trim() !== '');
    const found = filtering || showAll ? filterTools(catalog, filters) : starters;
    const visible = new Set(found.map((tool) => tool.id));
    // Best match first in a search, catalog order otherwise.
    const order = [...found, ...catalog.tools.filter((tool) => !visible.has(tool.id))].map((tool) => cards.get(tool.id));
    if (order.some((card, i) => $('tools').children[i] !== card)) $('tools').replaceChildren(...order, empty);
    // Cards follow this filter, never the agent picked in the Launch Kit.
    const agent = filters.harness === 'all' ? ANY : filters.harness;
    for (const [id, card] of cards) {
      card.hidden = !visible.has(id);
      const { state, text } = describeConnection(catalog, toolOf.get(id), agent);
      const line = card.querySelector('.connection');
      line.dataset.state = state;
      line.textContent = text;
    }
    empty.hidden = visible.size > 0;
    if (filtering) $('result-count').textContent = t.showing(visible.size, total);
    else $('result-count').textContent = showAll ? t.showingAll(total) : t.showingStarters(visible.size, total);
    $('show-all').hidden = filtering;
    $('show-all').textContent = showAll ? t.onlyStarters(starters.length) : t.showAll(total);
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
    fillSelect($('stage'), [all(t.allStages), ...catalog.stages.map((s) => ({ id: s.id, name: `${s.number} ${s.name}` }))]);
    fillSelect($('harness'), [all(t.allAgents), ...catalog.harnesses]);
    renderPills($('format-pills'), [all(t.all), ...catalog.formats], 'all', (id) => { filters.format = id; applyFilters(); });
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
      const next = showAll ? cards.get(catalog.tools.find((tool) => !tool.starter).id).querySelector('h3') : $('manifest-title');
      next.focus();
    });
    $('filters').hidden = false;
    applyFilters();
  }

  /* Field Kits */

  function kitCard(fieldKit, index) {
    const parts = fieldKit.tools.map((id) => {
      const tool = toolOf.get(id);
      return el('li', {},
        el('strong', {}, tool.name),
        tool.maker === catalog.sponsor.name && ' ',
        tool.maker === catalog.sponsor.name && el('span', { class: 'badge badge-sponsor' }, t.bySponsor(catalog.sponsor.name)),
        fieldKit.optional.includes(id) && t.optional,
        `: ${fieldKit.toolRoles[id]}.`);
    });
    const followUp = fieldKit.followUpPrompt && el('pre', { class: 'prompt', tabindex: '0', 'aria-label': t.followUpLabel }, fieldKit.followUpPrompt);
    return el('article', { class: index === 0 ? 'kit featured' : 'kit', 'data-kit': fieldKit.id },
      el('div', { class: 'kit-lid' },
        el('p', { class: 'kit-number' }, t.kitNumber(fieldKit.number)),
        el('h3', {}, fieldKit.name),
        el('p', { class: 'kit-pitch' }, fieldKit.pitch),
        el('p', { class: 'kit-note' }, fieldKit.note)),
      el('div', { class: 'kit-body' },
        el('h4', {}, t.thisSaturday),
        el('p', { class: 'saturday' }, fieldKit.saturday, el('small', {}, t.saturdayNote)),
        el('dl', { class: 'facts' },
          fact(t.cash, fieldKit.cashBeforeFirstSale),
          fact(t.handsOn, fieldKit.handsOnTime),
          fact(t.calendar, fieldKit.calendarTime)),
        el('button', {
          type: 'button', class: 'button primary', 'aria-label': t.startKitNamed(fieldKit.name),
          onclick: () => { openKit(); loadFieldKit(fieldKit.id); },
        }, t.startKit),
        el('details', { class: 'more' },
          el('summary', {}, t.seeInside, el('span', { class: 'sr' }, ` ${fieldKit.name}`)),
          el('h4', {}, t.inTheBox),
          el('ul', { class: 'parts' }, ...parts),
          el('h4', {}, t.assembly),
          el('ol', { class: 'steps' }, ...fieldKit.steps.map((step) => el('li', {}, step))),
          followUp && el('h4', {}, t.followUpTitle),
          followUp,
          followUp && el('button', {
            type: 'button', class: 'link',
            onclick: (event) => copyText(followUp, event.currentTarget, t.copiedFollowUp),
          }, t.copyFollowUp),
          el('dl', { class: 'facts' },
            fact(t.yourJob, fieldKit.humanJob),
            fact(t.worksWhen, fieldKit.firstProof),
            fact(t.checkFirst, fieldKit.legalNote)))));
  }

  /* Launch Kit */

  function toggleTool(id) {
    const removing = kit.ids.includes(id);
    kit.ids = normalizeSelection(catalog, removing ? kit.ids.filter((x) => x !== id) : [...kit.ids, id]);
    if (!kit.ids.length) kit.fieldKitId = null;
    previous = null;
    renderKit();
    announce((removing ? t.removed : t.added)(toolOf.get(id).name, t.toolCount(kit.ids.length)));
  }

  function loadFieldKit(id) {
    const fieldKit = catalog.fieldKits.find((k) => k.id === id);
    previous = kit.ids.length ? { ids: kit.ids, fieldKitId: kit.fieldKitId } : null;
    kit.ids = fieldKit ? normalizeSelection(catalog, fieldKit.tools) : kit.ids;
    kit.fieldKitId = fieldKit?.id ?? null;
    tab = 'prompt';
    renderKit();
    if (fieldKit) announce(t.kitLoaded(fieldKit.name, t.toolCount(kit.ids.length)));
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
      const label = on ? t.inKit : t.addToKit;
      button.textContent = label;
      button.setAttribute('aria-label', `${label}: ${toolOf.get(id).name}`);
    }

    document.querySelector('[data-kit-count]').textContent = n;
    document.querySelector('[data-kit-summary]').textContent = t.selected(n);
    document.querySelector('[data-kit-names]').textContent = tools.map((tool) => tool.name).join(', ');
    $('kitbar').hidden = n === 0;
    document.body.classList.toggle('has-kit', n > 0);

    $('kit-preset').value = kit.fieldKitId ?? '';
    if ($('idea').value !== kit.idea) $('idea').value = kit.idea;
    $('empty-kit').hidden = n === 0;
    const loaded = catalog.fieldKits.find((k) => k.id === kit.fieldKitId);
    $('kit-loaded').hidden = !(previous && loaded);
    if (loaded) $('kit-loaded').firstElementChild.textContent = t.kitReplaced(loaded.name);

    $('picked').replaceChildren(...(n
      ? tools.map((tool, i) => el('li', {}, tool.name, el('button', {
        type: 'button', 'aria-label': t.remove(tool.name),
        onclick: () => {
          toggleTool(tool.id);
          const left = $('picked').querySelectorAll('button');
          (left[i] ?? left[i - 1] ?? $('close-kit')).focus();
        },
      }, '×')))
      : [el('li', { class: 'none' }, t.kitEmpty)]));
    renderOutput();
  }

  function output() {
    const known = harnessOf.get(kit.harness);
    if (tab === 'config') {
      const config = buildMcpConfig(catalog, kit.ids, kit.harness);
      const chat = known?.kind === 'chat';
      return {
        label: chat ? t.copyAddresses : t.copyConfig,
        note: describeMcp(config, known, lang),
        text: config.text,
        copied: chat || kit.harness === 'fleet'
          ? t.copiedAddresses : t.copiedConfig(config.file),
      };
    }
    if (tab === 'checklist') {
      return {
        label: t.copyChecklist,
        note: t.checklistNote,
        text: buildChecklist(catalog, kit).map((item) => `[ ] ${item}`).join('\n'),
        copied: t.copiedChecklist,
      };
    }
    return {
      label: t.copySetup,
      note: t.setupNote,
      text: buildKitPrompt(catalog, kit),
      copied: t.copiedPrompt,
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

  function setUpKit() {
    fillSelect($('kit-preset'), [{ id: '', name: t.none }, ...catalog.fieldKits]);
    $('open-kit').addEventListener('click', openKit);
    $('kitbar-open').addEventListener('click', openKit);
    $('close-kit').addEventListener('click', () => $('kit-dialog').close());
    $('kit-dialog').addEventListener('click', (event) => { if (event.target === $('kit-dialog')) $('kit-dialog').close(); });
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
      announce(t.picksBack);
      $('kit-preset').focus();
    });
    $('empty-kit').addEventListener('click', () => {
      Object.assign(kit, { ids: [], fieldKitId: null });
      previous = null;
      renderKit();
      announce(t.kitEmptied);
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
  }

  showAgents(catalog.harnesses);
  setUpAgentPicker([anyAgent, ...catalog.harnesses], kit.harness, (id) => { kit.harness = id; renderKit(); });
  setUpDirectory();
  $('kit-grid').replaceChildren(...catalog.fieldKits.map(kitCard));
  setUpKit();
  renderKit();
}

setUpTheme();
setUpCompass();
setUpLanguage();
setUpWorkbench();
try {
  const response = await fetch(lang === 'es' ? '/es/catalog.json' : '/catalog.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  start(await response.json());
} catch (error) {
  console.error('Could not load the catalog', error);
  const plainText = () => el('a', { href: lang === 'es' ? '/es/llms-full.txt' : '/llms-full.txt' }, t.plainText);
  for (const port of document.querySelectorAll('.port')) port.disabled = true;
  $('tools').replaceChildren(el('li', { class: 'empty' }, t.loadFailedTools, plainText(), '.'));
  $('kit-grid').replaceChildren(el('p', { class: 'notice' }, t.loadFailedKits, plainText(), '.'));
  announce(t.loadFailed, 12000);
}
// The directory changes the page height, so honor a #section link once it is in place.
if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();
