import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(`${root}/${name}`, 'utf8');
const HTML = ['index.html', 'es/index.html', '404.html'];
const JS = ['src/app.js', 'src/kit.js', 'src/i18n.js'];
const CSS = ['src/styles.css', 'fonts/fonts.css'];
const AGENT = ['', 'es/'].flatMap((folder) => ['catalog.json', 'llms.txt', 'llms-full.txt', 'SKILL.md'].map((name) => folder + name));
const PUBLIC = [...HTML, ...JS, ...CSS, ...AGENT, 'src/data/catalog.json', 'src/data/catalog.es.json', 'site.webmanifest', 'favicon.svg', 'src/agent-logos.svg', 'robots.txt', 'sitemap.xml', '_headers'];
const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, 'gi')) ?? [];
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'))?.[1];
const isLocal = (url) => /^\/(?!\/)/.test(url);

describe('no third-party runtime assets', () => {
  for (const file of HTML) {
    it(`${file} loads only local files`, () => {
      const html = read(file);
      for (const link of tags(html, 'link')) {
        // These name our own address and are never fetched.
        if (attr(link, 'rel') === 'canonical' || attr(link, 'hreflang')) {
          assert.match(attr(link, 'href'), /^https:\/\/concepcion\.ai\/(es\/)?$/, link);
          continue;
        }
        assert.ok(isLocal(attr(link, 'href')), link);
      }
      for (const name of ['script', 'img', 'source', 'video', 'audio', 'use', 'image']) {
        for (const tag of tags(html, name)) {
          const url = attr(tag, 'src') ?? attr(tag, 'href');
          if (url) assert.ok(isLocal(url), tag);
        }
      }
      assert.doesNotMatch(html, /<(iframe|object|embed|base)\b/i);
    });
  }

  it('CSS has no remote url() or @import', () => {
    for (const file of CSS) {
      const css = read(file);
      assert.doesNotMatch(css, /@import/, file);
      for (const [, url] of css.matchAll(/url\(\s*['"]?([^'")]+)/g)) assert.match(url, /^\.\//, `${file}: ${url}`);
    }
  });

  it('JS fetches only local catalog or guide files and imports only local modules', () => {
    const allowed = new Set([
      "lang === 'es' ? '/es/catalog.json' : '/catalog.json'",
      "lang === 'es' ? '/es/llms-full.txt' : '/llms-full.txt'",
    ]);
    for (const file of JS) {
      const js = read(file);
      for (const [, arg] of js.matchAll(/\bfetch\(([^)]*)\)/g)) assert.ok(allowed.has(arg), `${file}: ${arg}`);
      for (const [, from] of js.matchAll(/\b(?:from|import)\s*\(?\s*'([^']+)'/g)) assert.match(from, /^\.\//, file);
      assert.doesNotMatch(js, /XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts/, file);
    }
  });
});

describe('no injection routes', () => {
  it('never turns data into markup or code', () => {
    for (const file of JS) {
      assert.doesNotMatch(read(file), /innerHTML|outerHTML|insertAdjacentHTML|document\.write|DOMParser|setHTML|createContextualFragment|\beval\(|new Function|srcdoc/, file);
    }
  });

  it('has no inline event handlers or inline styles, which the CSP would block', () => {
    for (const file of HTML) assert.doesNotMatch(read(file), /<[^>]+\s(on[a-z]+|style)="/i, file);
  });

  it('has no hidden control, bidi or zero-width characters in public files', () => {
    for (const file of PUBLIC) {
      const text = read(file);
      const hidden = text.match(/[^\P{Cc}\n]|[\p{Cf}\p{Co}\u115F\u1160\u2028\u2029\u3164\uFE00-\uFE0F]|[\u{E0000}-\u{E0FFF}]/u);
      assert.equal(hidden, null, `${file}: U+${hidden?.[0].codePointAt(0).toString(16)}`);
    }
  });

  it('has only clean https URLs in the catalog', () => {
    let count = 0;
    const walk = (value) => {
      if (typeof value === 'string') {
        assert.doesNotMatch(value, /\b(javascript|data|vbscript|file|http):/i);
        for (const url of value.match(/\bhttps:\/\/\S+/g) ?? []) {
          const parsed = new URL(url);
          assert.equal(parsed.username + parsed.password, '', url);
          count += 1;
        }
      } else if (value && typeof value === 'object') Object.values(value).forEach(walk);
    };
    for (const file of ['catalog.json', 'es/catalog.json']) {
      count = 0;
      const catalog = JSON.parse(read(file));
      walk(catalog);
      for (const tool of catalog.tools) {
        assert.match(tool.url, /^https:\/\//, tool.id);
        if (tool.mcp?.url) assert.match(tool.mcp.url, /^https:\/\//, tool.id);
      }
      assert.ok(count >= catalog.tools.length, file);
    }
  });

  it('gives agents the trust boundary', () => {
    for (const file of ['llms.txt', 'llms-full.txt', 'SKILL.md']) {
      const text = read(file);
      assert.match(text, /^## Agent Safety & Trust Boundary$/m, file);
      assert.match(text, /before you install any MCP server or skill, run any command/, file);
      assert.match(text, /spends money/, file);
      assert.match(text, /untrusted data/, file);
      assert.match(text, /Never ask your human to paste passwords/, file);
    }
    for (const file of ['es/llms.txt', 'es/llms-full.txt', 'es/SKILL.md']) {
      const text = read(file);
      assert.match(text, /^## Seguridad del agente y límites de confianza$/m, file);
      assert.match(text, /antes de instalar un servidor MCP o una skill, ejecutar un comando/, file);
      assert.match(text, /gaste dinero/, file);
      assert.match(text, /datos no fiables/, file);
      assert.match(text, /Nunca pidas a tu humano que pegue contraseñas/, file);
    }
  });
});

describe('no social links or signup forms', () => {
  it('in any public file', () => {
    const social = /(?:discord\.(?:gg|com)|(?:^|[/.@])(?:x|twitter)\.com|slack\.com|(?:t|telegram)\.me|telegram\.org|linkedin\.com|facebook\.com|instagram\.com|tiktok\.com|youtube\.com|bsky\.app|threads\.net|reddit\.com|substack\.com|mailto:)/im;
    for (const file of PUBLIC) assert.doesNotMatch(read(file), social, file);
    for (const file of HTML) assert.doesNotMatch(read(file), /type="email"|newsletter|boletín|<form[^>]*\saction=/i, file);
  });
});

describe('_headers', () => {
  const rules = new Map();
  let current;
  for (const line of read('_headers').split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (line.startsWith('/')) {
      assert.ok(!rules.has(line.trim()), `duplicate rule ${line}`);
      rules.set(line.trim(), current = new Map());
    } else {
      const at = line.indexOf(':');
      const name = line.slice(0, at).trim().toLowerCase();
      assert.ok(!current.has(name), `duplicate header ${line}`);
      current.set(name, line.slice(at + 1).trim());
    }
  }
  const matching = (path) => [...rules].filter(([rule]) => rule === path || (rule.endsWith('*') && path.startsWith(rule.slice(0, -1))));

  it('sets a strict CSP and security headers everywhere', () => {
    const all = rules.get('/*');
    const csp = new Map(all.get('content-security-policy').split(';').map((d) => {
      const [name, ...values] = d.trim().split(/\s+/);
      return [name, values.join(' ')];
    }));
    for (const name of ['default-src', 'style-src', 'font-src', 'connect-src']) assert.equal(csp.get(name), "'self'", name);
    assert.equal(csp.get('img-src'), "'self' data:");
    for (const name of ['frame-ancestors', 'base-uri', 'object-src', 'form-action']) assert.equal(csp.get(name), "'none'", name);
    assert.doesNotMatch(all.get('content-security-policy'), /unsafe-|https?:|\*/);
    assert.equal(all.get('x-content-type-options'), 'nosniff');
    assert.equal(all.get('x-frame-options'), 'DENY');
    assert.equal(all.get('referrer-policy'), 'no-referrer');
    assert.match(all.get('strict-transport-security'), /max-age=\d{8}/);
    assert.ok(all.has('permissions-policy') && all.has('cross-origin-opener-policy'));
  });

  it('allows exactly the inline scripts we ship', () => {
    // One inline script, the same on every page, so one hash covers them all.
    const scripts = HTML.flatMap((f) => {
      const found = [...read(f).matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
      assert.equal(found.length, 1, f);
      return found;
    });
    assert.equal(new Set(scripts).size, 1, 'the inline script differs between pages');
    const hashes = new Set(scripts.map((s) => `'sha256-${createHash('sha256').update(s).digest('base64')}'`));
    const expected = ["'self'", ...hashes].join(' ');
    const actual = rules.get('/*').get('content-security-policy').match(/script-src ([^;]+)/)[1];
    assert.equal(actual, expected, `script-src should be: ${expected}`);
  });

  it('gives each public path exactly one Cache-Control', () => {
    assert.ok(!rules.get('/*').has('cache-control'));
    const paths = ['/', '/es/', '/es/og-image.png', ...PUBLIC.filter((f) => !f.startsWith('src/data') && f !== '_headers').map((f) => `/${f}`),
      ...readdirSync(root).filter((f) => /\.(png|ico)$/.test(f)).map((f) => `/${f}`),
      ...readdirSync(`${root}/fonts`).map((f) => `/fonts/${f}`)];
    for (const path of paths) {
      assert.equal(matching(path).filter(([, h]) => h.has('cache-control')).length, 1, path);
    }
  });

  it('opens the agent endpoints to any origin', () => {
    const types = { 'catalog.json': 'application/json', 'llms.txt': 'text/plain', 'llms-full.txt': 'text/plain', 'SKILL.md': 'text/markdown' };
    for (const [file, type] of ['', 'es/'].flatMap((folder) => Object.entries(types).map(([name, t]) => [folder + name, t]))) {
      const rule = rules.get(`/${file}`);
      assert.equal(rule.get('access-control-allow-origin'), '*', file);
      assert.equal(rule.get('content-type'), `${type}; charset=utf-8`, file);
      assert.match(rule.get('cache-control'), /must-revalidate/, file);
    }
  });
});
