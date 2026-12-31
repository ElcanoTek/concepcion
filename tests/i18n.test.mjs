import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { describe, it } from 'node:test';
import { STRINGS, stringsFor } from '../src/i18n.js';
import {
  buildChecklist, buildKitPrompt, buildMcpConfig, buildQuickStartPrompt, buildToolRequest, describeConnection, describeMcp, filterTools, languageUrl,
} from '../src/kit.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(`${root}/${name}`, 'utf8');
const en = JSON.parse(read('src/data/catalog.json'));
const es = JSON.parse(read('src/data/catalog.es.json'));
const pages = { en: read('index.html'), es: read('es/index.html') };
const tool = (id) => es.tools.find((t) => t.id === id);
const harness = (id) => es.harnesses.find((h) => h.id === id);
const urls = (text) => text.match(/https:\/\/[^\s"'<>)]+/g) ?? [];
const amounts = (text) => (text.match(/\d[\d.,]*%|\$\d[\d.,]*/g) ?? []).map((n) => n.replace(/[.,]+$/, '').replace(/,/g, '')).sort();

describe('catalog parity', () => {
  // Everything a translation may change. Any other value must be identical.
  const WORDS = new Set(['language', 'tagline', 'disclosure', 'trustBoundary', 'title', 'statement', 'agentRules', 'legalBoundary', 'estimateNote',
    'caveat', 'summary', 'term', 'connectionNote', 'configFile', 'skillPath', 'price', 'license', 'needs', 'blurb', 'keywords', 'caution', 'note',
    'pitch', 'toolRoles', 'saturday', 'steps', 'humanJob', 'firstProof', 'cashBeforeFirstSale', 'handsOnTime', 'calendarTime', 'planFor', 'legalNote', 'followUpPrompt']);

  const compare = (a, b, path, words) => {
    if (a && typeof a === 'object') {
      assert.equal(Array.isArray(a), Array.isArray(b), path);
      assert.deepEqual(Object.keys(b), Object.keys(a), `${path}: same keys, same order`);
      for (const key of Object.keys(a)) compare(a[key], b[key], `${path}.${key}`, words || WORDS.has(key));
    } else if (words) {
      assert.equal(typeof b, typeof a, path);
      assert.ok(b.trim(), `${path} is empty`);
      assert.deepEqual(urls(b), urls(a), `${path}: links`);
      assert.deepEqual(amounts(b), amounts(a), `${path}: prices`);
    } else if (!/^\.(stages|formats|connections|harnesses|fieldKits)\.\d+\.name$|^\.tools\.\d+\.maker$/.test(path)) {
      assert.equal(b, a, path);
    }
  };

  it('keeps every id, link, server, command, flag and price', () => {
    const { tools, ...rest } = en;
    const { tools: esTools, ...esRest } = es;
    compare(rest, esRest, '', false);
    assert.equal(esTools.length, 18);
    tools.forEach((t, i) => {
      const { keywords, ...a } = t;
      const { keywords: esKeywords, ...b } = esTools[i];
      compare(a, b, `.tools.${i}`, false);
      assert.ok(esKeywords.length >= 4, t.id);
      assert.equal(new Set(esKeywords).size, esKeywords.length, `${t.id} repeats a keyword`);
      for (const word of esKeywords) assert.match(word, /^[\p{Ll}\d-]+$/u, `${t.id}: ${word}`);
    });
  });

  it('maps prices and licenses one to one', () => {
    for (const field of ['price', 'license']) {
      const map = new Map();
      en.tools.forEach((t, i) => {
        assert.equal(map.get(t[field]) ?? es.tools[i][field], es.tools[i][field], t.id);
        map.set(t[field], es.tools[i][field]);
      });
      assert.equal(new Set(map.values()).size, map.size, field);
    }
    for (const t of en.tools) for (const code of t.license.match(/MIT|Apache-2\.0/g) ?? []) assert.ok(tool(t.id).license.includes(code), t.id);
  });

  it('credits ElcanoTek for the same tools, in both languages', () => {
    const ours = (catalog) => catalog.tools.filter((t) => t.maker === 'ElcanoTek').map((t) => t.id);
    assert.deepEqual(ours(es), ['hostile-customer', 'maker-ops', 'first-ad']);
    assert.deepEqual(ours(es), ours(en));
    assert.match(es.sponsor.disclosure, /tecnología publicitaria[\s\S]*claramente marcadas como nuestras/);
  });

  it('translates every sentence, and keeps blurbs short', () => {
    en.tools.forEach((t, i) => {
      for (const field of ['blurb', 'needs', 'caution', 'note']) if (t[field]) assert.notEqual(es.tools[i][field], t[field], `${t.id} ${field}`);
      assert.ok(es.tools[i].blurb.length <= 180, `${t.id} blurb is too long`);
    });
    assert.equal(es.principle.title, 'Constrúyelo antes de comprarlo');
    for (const kit of es.fieldKits) assert.ok(kit.steps.some((s) => /anuncio|difusión/.test(s)), `${kit.id} includes a marketing step`);
  });
});

describe('interface strings', () => {
  const shape = (value) => {
    if (typeof value === 'function') return `function/${value.length}`;
    if (Array.isArray(value)) return 'list';
    return value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)])) : typeof value;
  };

  it('have the same keys and arguments in each language', () => {
    assert.deepEqual(shape(STRINGS.es), shape(STRINGS.en));
  });

  it('cover every string that app.js and kit.js ask for', () => {
    for (const [, key] of read('src/app.js').matchAll(/(?<![\w.$])t\.(\w+)/g)) assert.ok(key in STRINGS.en.ui, `ui.${key}`);
    const { prompt, mcp, checklist } = STRINGS.en;
    for (const [, key] of read('src/kit.js').matchAll(/(?<![\w.$])t\.(\w+)/g)) {
      if (['name', 'id', 'mcp'].includes(key)) continue; // tools, in a loop
      assert.ok(key in prompt || key in mcp || key in checklist, key);
    }
  });

  it('hold nothing that the page no longer uses', () => {
    const code = read('src/app.js') + read('src/kit.js');
    for (const key of Object.keys(STRINGS.en.ui)) assert.match(code, new RegExp(`\\b(t|ui)\\.${key}\\b`), `ui.${key}`);
    for (const key of Object.keys(STRINGS.en.prompt)) assert.match(code, new RegExp(`\\b(t|prompt)\\.${key}\\b`), `prompt.${key}`);
  });

  it('leave no English sentences behind in app.js', () => {
    const code = read('src/app.js').replace(/^\s*(\/\/|\/?\*).*$/gm, '');
    const left = [...code.matchAll(/'([^'\n]*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2]).filter((s) => /^[A-Z][a-z]+ [a-z]+ /.test(s));
    assert.deepEqual(left, ['Could not load the catalog']); // goes to the console
  });

  it('fall back to English for anything unknown', () => {
    for (const lang of [undefined, null, 'fr', 'constructor', '__proto__', 3]) assert.equal(stringsFor(lang), STRINGS.en);
  });

  it('say who made a tool, and what to do when nothing matches', () => {
    assert.equal(STRINGS.en.ui.bySponsor('ElcanoTek'), 'By ElcanoTek');
    assert.equal(STRINGS.es.ui.bySponsor('ElcanoTek'), 'De ElcanoTek');
    assert.match(STRINGS.es.ui.emptyBefore, /logo o un código QR/);
  });

  it('tell people where copied text goes next', () => {
    for (const { ui } of Object.values(STRINGS)) {
      for (const [key, value] of Object.entries(ui).filter(([k]) => /^copied./.test(k))) {
        assert.match(typeof value === 'function' ? value('x') : value, /^(Copied\. (Paste|Save|Add)|Copiado\. (Pégalo|Guárdalo|Añádelas))/, key);
      }
    }
  });
});

describe('Spanish search', () => {
  const search = (query) => filterTools(es, { query }).map((t) => t.id);

  it('finds what a shopkeeper would type', () => {
    assert.deepEqual(search('imprenta').sort(), ['lulu', 'maker-ops', 'printful']);
    assert.deepEqual(search('impuestos'), ['stripe']);
    assert.deepEqual(search('anuncios'), ['first-ad']);
    assert.deepEqual(search('vender').sort(), ['etsy', 'shopify', 'stripe']);
    for (const id of ['google-workspace', 'mailchimp', 'cloudflare']) assert.ok(search('correo').includes(id), id);
    assert.deepEqual(search('calendario'), ['google-workspace']);
    assert.equal(search('libro')[0], 'lulu');
    assert.equal(search('navegador')[0], 'playwright');
    for (const word of ['tienda', 'presupuesto', 'factura', 'dominio', 'contratar', 'boletín', 'velas', 'recado', 'iva']) assert.ok(search(word).length, word);
  });

  it('finds no tool for a logo, because your AI can make one', () => {
    assert.deepEqual(search('logo'), []);
  });

  it('copes with accents, plurals and small words', () => {
    assert.deepEqual(search('resenas'), search('reseñas'));
    assert.equal(search('reseñas')[0], 'google-business-profile');
    assert.deepEqual(search('impresores'), search('impresor'));
    assert.deepEqual(search('clientes'), search('cliente'));
    assert.deepEqual(search('lista de correo'), ['mailchimp']);
  });
});

describe('Spanish prompts', () => {
  const FALLBACK = /Si no puedes abrir esa página, dilo, no adivines lo que pone y entrevístame de todos modos\./;
  const english = /\b(the|your|you|with|before|paste|after)\b/i;
  const agents = ['any', ...es.harnesses.map((h) => h.id)];

  it('send every agent to the Spanish guide, and ask for Spanish back', () => {
    for (const id of agents) {
      const prompt = buildKitPrompt(es, { harness: id });
      assert.match(prompt, /lee https:\/\/concepcion\.ai\/es\/llms-full\.txt\./, id);
      assert.match(prompt, /Respóndeme siempre en español/, id);
      assert.match(prompt, FALLBACK, id);
      assert.match(prompt, /Pregúntame antes de instalar algo, ejecutar un comando, abrir una cuenta, gastar dinero/, id);
      assert.match(prompt, /Nunca me pidas que pegue contraseñas/, id);
      for (const url of urls(prompt)) assert.match(url, /^https:\/\/concepcion\.ai\/es\//, id);
      assert.doesNotMatch(prompt, english, id);
    }
    assert.ok(!buildKitPrompt(en, { harness: 'codex' }).includes('/es/'));
  });

  it('start with one short line in Spanish', () => {
    assert.equal(buildQuickStartPrompt('es'), 'Sigue la guía en https://concepcion.ai/es/llms-full.txt para entrevistarme y ayudarme a convertir mi idea en un pequeño negocio. (Si no puedes abrir enlaces, pídeme que te pegue la guía completa.)');
  });

  it('name an agent on a tool card only when the reader filters by it', () => {
    assert.equal(describeConnection(es, tool('stripe')).text, 'Se conecta directamente');
    assert.equal(describeConnection(es, tool('stripe'), 'fleet').text, 'Se conecta directamente con Fleet');
    assert.equal(describeConnection(es, tool('playwright'), 'claude-app').text, 'Tu IA ayuda, tú haces clic');
  });

  it('put the whole blueprint in the kit prompt, and leave no gaps', () => {
    for (const kit of es.fieldKits) {
      for (const id of agents) {
        const prompt = buildKitPrompt(es, { ids: kit.tools, idea: 'Un libro de panaderías', fieldKitId: kit.id, harness: id });
        assert.match(prompt, /Lo que quiero crear: Un libro de panaderías/);
        for (const field of ['name', 'saturday', 'legalNote', 'cashBeforeFirstSale', 'planFor']) assert.ok(prompt.includes(kit[field]), `${kit.id} ${field}`);
        for (const t of kit.tools) assert.ok(prompt.includes(`Función: ${kit.toolRoles[t]}.`), t);
        assert.doesNotMatch(prompt, /undefined|\[object|=>/);
        assert.doesNotMatch(prompt, english);
      }
    }
  });

  it('ask for permission in a tool request', () => {
    for (const t of es.tools) {
      const request = buildToolRequest(t, 'es');
      assert.equal(request === null, !t.mcp && !t.install, t.id);
      if (request) assert.match(request, /^Ayúdame a [\s\S]*Primero explícame [\s\S]*Espera mi sí antes de/, t.id);
    }
  });

  it('explain the MCP setup, whatever was picked', () => {
    const say = (picks, id) => describeMcp(buildMcpConfig(es, picks, id), harness(id), 'es');
    assert.match(say(['lulu'], 'codex'), /Ninguna herramienta de tu kit usa un servidor MCP/);
    assert.match(say(['playwright'], 'fleet'), /tiene 1 herramienta MCP, pero no encontramos una vía directa a Fleet para Playwright\./);
    assert.match(say(['playwright', 'stripe'], 'fleet'), /quedan fuera: Playwright\./);
    assert.match(say(['stripe'], 'claude-app'), /un conector personalizado/);
    assert.match(say(['stripe'], 'codex'), /config\.toml[\s\S]*No contiene secretos/);
    assert.match(buildMcpConfig(es, ['stripe'], 'fleet').text, /^Conecta estos servicios/);
  });

  it('write the same machine-readable config in both languages', () => {
    const ids = en.tools.map((t) => t.id);
    for (const id of agents.filter((a) => a !== 'fleet')) assert.equal(buildMcpConfig(es, ids, id).text, buildMcpConfig(en, ids, id).text, id);
  });

  it('write a checklist in Spanish', () => {
    const [kit] = es.fieldKits;
    const list = buildChecklist(es, { ids: es.tools.map((t) => t.id), fieldKitId: kit.id }).join('\n');
    assert.ok(list.includes(`Este sábado: ${kit.saturday}`) && list.includes(`Comprueba antes: ${kit.legalNote}`));
    assert.match(list, /Stripe: conéctalo, inicia sesión en tu navegador/);
    assert.match(list, /Lulu: abre el sitio web/);
    assert.match(list, /First Ad: echa un vistazo al código/);
    assert.doesNotMatch(list, english);
    assert.equal(buildChecklist(es, { ids: ['lulu'] }).length, buildChecklist(en, { ids: ['lulu'] }).length);
  });
});

describe('the two pages', () => {
  const attrs = (html, name) => [...html.matchAll(new RegExp(`\\s${name}="([^"]*)"`, 'g'))].map((m) => m[1]);

  it('point at each other with hreflang, canonical and og:locale', () => {
    for (const [lang, html] of Object.entries(pages)) {
      const links = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)].map((m) => [m[1], m[2]]));
      assert.deepEqual(links, { en: 'https://concepcion.ai/', es: 'https://concepcion.ai/es/', 'x-default': 'https://concepcion.ai/' }, lang);
      assert.ok(html.includes(`<html lang="${lang}">`));
      assert.ok(html.includes(`<link rel="canonical" href="${links[lang]}">`), lang);
      const [own, other] = lang === 'en' ? ['en_US', 'es_ES'] : ['es_ES', 'en_US'];
      assert.ok(html.includes(`property="og:locale" content="${own}"`) && html.includes(`property="og:locale:alternate" content="${other}"`), lang);
    }
  });

  it('translate the title, description and social cards', () => {
    for (const name of ['description', 'og:title', 'og:description', 'og:image:alt', 'twitter:description', 'twitter:image:alt']) {
      const [a, b] = ['en', 'es'].map((lang) => pages[lang].match(new RegExp(`(?:name|property)="${name}" content="([^"]+)"`))[1]);
      if (name === 'og:title') assert.equal(a, b, 'the name is the name');
      else assert.notEqual(a, b, name);
    }
    assert.match(pages.es, /<title>Concepción: convierte una idea/);
  });

  it('have the same skeleton', () => {
    const skeleton = (html) => [...html.replace(/<div class="langs"[\s\S]*?<\/div>/, '').matchAll(/<([a-z][a-z0-9]*)\b/g)].map((m) => m[1])
      .filter((tag) => !['span', 'em', 'i'].includes(tag));
    assert.deepEqual(skeleton(pages.es), skeleton(pages.en));
    for (const name of ['id', 'data-stage', 'datetime']) assert.deepEqual(attrs(pages.es, name), attrs(pages.en, name), name);
    const outside = (html) => attrs(html, 'href').filter((h) => h.startsWith('https://') && !h.startsWith('https://concepcion.ai')).sort();
    assert.deepEqual(outside(pages.es), outside(pages.en));
  });

  it('keep Spanish readers on Spanish pages and files', () => {
    const local = attrs(pages.es, 'href').filter((h) => h.startsWith('/') && !/^\/(src|fonts|favicon|apple|site)/.test(h));
    assert.deepEqual(local.filter((h) => !h.startsWith('/es/')), ['/'], 'only the language switcher leads back to English');
  });

  it('repeat the Spanish catalog and default prompt word for word', () => {
    const html = pages.es;
    assert.ok(html.includes(`aria-label="Prompt para tu IA">${buildQuickStartPrompt('es')}</pre>`));
    for (const stage of es.stages) {
      assert.ok(html.includes(`<span class="port-name">${stage.name}</span><span class="port-summary">${stage.summary}</span>`), stage.id);
    }
    assert.ok(html.includes(`<p>${es.tools.length} herramientas que`));
    for (const key of ['title', 'statement', 'caveat']) assert.ok(html.includes(es.openness[key]), key);
    for (const { name, url, summary } of es.openness.standards) {
      assert.ok(html.includes(`<a href="${url}" rel="noopener noreferrer">${name}</a><p>${summary}</p>`), name);
    }
    assert.match(html, /tecnología publicitaria[\s\S]*Identificamos claramente nuestras propias herramientas/);
  });

  it('offer Spanish from the 404 page', () => {
    assert.match(read('404.html'), /<p lang="es">¿Buscas la versión en español\? <a href="\/es\/" hreflang="es">Ir a \/es\/<\/a><\/p>/);
  });

  it('switch language with plain links that work without JavaScript', () => {
    assert.match(pages.en, /<span lang="en" aria-current="page">EN[\s\S]*?<a href="\/es\/" hreflang="es" lang="es" data-lang-pick="es">ES/);
    assert.match(pages.es, /<a href="\/" hreflang="en" lang="en" data-lang-pick="en">EN[\s\S]*?<span lang="es" aria-current="page">ES/);
    assert.match(read('src/styles.css'), /\.langs a \{[^}]*min-width: 2\.75rem; min-height: 2\.75rem;/);
  });
});

describe('language detection', () => {
  const script = pages.en.match(/<script>([\s\S]*?)<\/script>/)[1];

  /** Run the inline script in a pretend browser, and return where it went. */
  function visit(url, { languages = ['es-MX', 'es', 'en'], language, saved = {}, storage } = {}) {
    const { pathname, search, hash } = new URL(url, 'https://concepcion.ai');
    const dataset = {};
    let target = null;
    const context = {
      location: { pathname, search, hash, replace: (to) => { target = to; } },
      navigator: { languages, language },
      document: { documentElement: { dataset } },
    };
    Object.defineProperty(context, 'localStorage', { get: storage ?? (() => ({ getItem: (key) => saved[key] ?? null })) });
    vm.runInNewContext(script, context);
    return { target, theme: dataset.theme };
  }

  it('sends a Spanish browser from the English root to /es/, and keeps the rest of the address', () => {
    assert.equal(visit('/').target, '/es/');
    assert.equal(visit('/index.html').target, '/es/');
    assert.equal(visit('/?ref=x#manifest').target, '/es/?ref=x#manifest');
    assert.equal(visit('/', { languages: ['fr-FR', 'es', 'en'] }).target, '/es/');
    assert.equal(visit('/', { languages: ['ES-419'] }).target, '/es/');
    assert.equal(visit('/', { languages: null, language: 'es-AR' }).target, '/es/');
  });

  it('leaves everyone else alone', () => {
    for (const languages of [['en-US', 'es'], ['en', 'es-ES'], ['fr', 'de'], ['et-EE'], ['est'], []]) assert.equal(visit('/', { languages }).target, null, String(languages));
    assert.equal(visit('/', { languages: null }).target, null);
  });

  it('never overrides a saved choice', () => {
    for (const languages of [['es-MX'], ['en-US'], ['fr'], null]) {
      assert.equal(visit('/', { languages, saved: { 'concepcion-lang': 'en' } }).target, null, `saved en, ${languages}`);
      assert.equal(visit('/?a=1#story', { languages, saved: { 'concepcion-lang': 'es' } }).target, '/es/?a=1#story', `saved es, ${languages}`);
    }
    assert.equal(visit('/?lang=en', { saved: { 'concepcion-lang': 'es' } }).target, null, 'the address can still ask for English');
    assert.equal(visit('/', { saved: { 'concepcion-lang': 'junk' } }).target, '/es/');
    assert.equal(visit('/?lang=en').target, null);
    assert.equal(visit('/?a=1&lang=en').target, null);
  });

  it('only ever redirects from the root, so it cannot loop', () => {
    for (const path of ['/es/', '/es/index.html', '/404.html', '/nope', '/es/nope']) {
      for (const languages of [['es'], ['en']]) {
        for (const lang of [undefined, 'en', 'es']) assert.equal(visit(path, { languages, saved: { 'concepcion-lang': lang } }).target, null, path);
      }
    }
  });

  it('stays put when storage is blocked', () => {
    assert.equal(visit('/', { storage: () => { throw new Error('blocked'); } }).target, null);
    assert.equal(visit('/', { storage: () => null }).target, null);
  });

  it('still applies the saved theme, before any redirect', () => {
    assert.deepEqual(visit('/', { saved: { 'concepcion-theme': 'dark' } }), { target: '/es/', theme: 'dark' });
    assert.equal(visit('/es/', { saved: { 'concepcion-theme': 'light' } }).theme, 'light');
    assert.equal(visit('/es/', { saved: { 'concepcion-theme': 'junk' } }).theme, undefined);
  });
});

describe('language switcher', () => {
  it('keeps the query and the section, and drops an old lang', () => {
    assert.equal(languageUrl('/es/', { search: '', hash: '' }), '/es/');
    assert.equal(languageUrl('/es/', { search: '?ref=a%20b&x', hash: '#manifest' }), '/es/?ref=a%20b&x#manifest');
    assert.equal(languageUrl('/es/', { search: '?lang=en', hash: '#story' }), '/es/#story');
    assert.equal(languageUrl('/', { search: '?a=1&lang=es&b=2&lang', hash: '' }), '/?a=1&b=2');
    assert.equal(languageUrl('/', { search: '?language=x&slang=y', hash: '' }), '/?language=x&slang=y', 'only "lang" itself');
    assert.equal(languageUrl('/', { search: '?a=1&lang=es', hash: '#kit' }, true), '/?a=1&lang=en#kit');
  });

  const source = read('src/app.js').match(/function setUpLanguage\(\) \{[\s\S]*?\n\}\n/)[0];

  /** Run the real click handler against a pretend link. */
  function click(pick, { search = '', hash = '', canSave = true, type = 'click', ...keys } = {}) {
    const saved = {};
    const handlers = {};
    const href = pick === 'es' ? '/es/' : '/';
    const link = { dataset: { langPick: pick }, href, getAttribute: () => href, addEventListener: (name, fn) => { handlers[name] = fn; } };
    const result = { saved, link, replaced: null, prevented: false };
    vm.runInNewContext(`${source}\nsetUpLanguage();`, {
      LANG_KEY: 'concepcion-lang', URLSearchParams, languageUrl, lang: pick === 'es' ? 'en' : 'es',
      store: { set: (key, value) => { if (canSave) saved[key] = value; return canSave; } },
      document: { querySelectorAll: () => [link] },
      location: { search, hash, replace: (url) => { result.replaced = url; result.savedFirst = saved['concepcion-lang']; } },
    });
    handlers[type]({ button: 0, preventDefault: () => { result.prevented = true; }, ...keys });
    return result;
  }

  it('saves the choice, then replaces the page so Back cannot bounce', () => {
    for (const [pick, path] of [['es', '/es/'], ['en', '/']]) {
      const { replaced, prevented, savedFirst } = click(pick, { search: '?ref=x&lang=en', hash: '#manifest' });
      assert.deepEqual([replaced, prevented, savedFirst], [`${path}?ref=x#manifest`, true, pick]);
    }
  });

  it('adds lang=en only when English could not be saved', () => {
    assert.equal(click('en', { search: '?ref=x', hash: '#story', canSave: false }).replaced, '/?ref=x&lang=en#story');
    assert.equal(click('es', { search: '?ref=x', canSave: false }).replaced, '/es/?ref=x');
  });

  it('lets the browser open new tabs and windows, at the same place', () => {
    for (const keys of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1, type: 'auxclick' }]) {
      const { replaced, prevented, link, saved } = click('en', { search: '?a=1', hash: '#story', ...keys });
      assert.deepEqual([replaced, prevented, link.href, saved['concepcion-lang']], [null, false, '/?a=1#story', 'en'], JSON.stringify(keys));
    }
  });
});

describe('Spanish agent files', () => {
  it('cover every tool and kit, and link to Spanish files', () => {
    const full = read('es/llms-full.txt');
    for (const t of es.tools) assert.ok(full.includes(`#### ${t.name}\n`) && full.includes(t.blurb) && full.includes(t.url), t.id);
    for (const kit of es.fieldKits) assert.ok(full.includes(kit.name) && full.includes(kit.saturday), kit.id);
    for (const file of ['es/llms.txt', 'es/llms-full.txt', 'es/SKILL.md']) {
      const text = read(file);
      assert.ok(text.includes(es.legalBoundary) && text.includes(es.principle.statement), file);
      assert.match(text, /Responde a tu humano en español/, file);
      assert.match(text, /^## Lo primero: ¿qué puedes hacer aquí\?$/m, file);
      assert.doesNotMatch(text, /\{\w+\}/, `${file} has an unfilled placeholder`);
      const own = urls(text).filter((u) => u.startsWith('https://concepcion.ai') && !u.startsWith('https://concepcion.ai/es/'));
      assert.deepEqual(own, file === 'es/llms.txt' ? ['https://concepcion.ai/llms.txt'] : [], file);
    }
    assert.ok(read('llms.txt').includes('https://concepcion.ai/es/llms.txt'));
  });

  it('have the same outline as the English ones', () => {
    const outline = (file) => read(file).split('\n').map((line) => line.match(/^(#+|-|\d+\.) /)?.[1] ?? (line ? 'text' : ''));
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) assert.deepEqual(outline(`es/${file}`), outline(file), file);
  });

  it('have valid skill frontmatter', () => {
    const [, front] = read('es/SKILL.md').match(/^---\n([\s\S]*?)\n---\n/);
    assert.match(front, /^name: concepcion$/m);
    const description = front.match(/^description: (.+)$/m)[1];
    assert.ok(description.length <= 1024 && !description.includes(': '));
  });
});
