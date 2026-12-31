import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';

const PAGES = ['index.html', 'es/index.html', '404.html'];
const AGENT_FILES = ['', 'es/'].flatMap((folder) => ['catalog.json', 'llms.txt', 'llms-full.txt', 'SKILL.md'].map((name) => folder + name));

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (name) => readFileSync(join(root, name), 'utf8');
const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 8);

describe('page references', () => {
  it('resolve to real files and ids', () => {
    for (const page of PAGES) {
      const html = read(page);
      const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
      assert.equal(new Set(ids).size, ids.length, `${page} has duplicate ids`);
      for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
        if (url.startsWith('https://') || url === '/') continue;
        if (url.startsWith('#')) assert.ok(ids.includes(url.slice(1)), `${page}: ${url}`);
        else assert.ok(existsSync(join(root, url)), `${page}: ${url}`);
      }
      for (const [, list] of html.matchAll(/\saria-(?:labelledby|controls|describedby)="([^"]+)"/g)) {
        for (const id of list.split(' ')) assert.ok(ids.includes(id), `${page}: ${id}`);
      }
    }
  });

  it('use only real ARIA attributes, so a misspelled one cannot pass unnoticed', () => {
    const real = new Set(['label', 'labelledby', 'describedby', 'controls', 'hidden', 'pressed', 'selected', 'live', 'expanded', 'current', 'modal']);
    for (const file of [...PAGES, 'src/app.js']) {
      for (const [, name] of read(file).matchAll(/\baria-([a-z]+)/g)) assert.ok(real.has(name), `${file}: aria-${name}`);
    }
    for (const page of ['index.html', 'es/index.html']) {
      for (const tag of read(page).match(/<(section|dialog)\b[^>]*>/g)) assert.match(tag, /aria-labelledby="/, `${page}: ${tag}`);
    }
  });

  it('every id that app.js looks up exists', () => {
    for (const page of ['index.html', 'es/index.html']) {
      const html = read(page);
      for (const [, id] of read('src/app.js').matchAll(/\$\('([^']+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `${page}: ${id}`);
    }
  });
});

describe('page layout', () => {
  const { harnesses } = JSON.parse(read('src/data/catalog.json'));
  for (const page of ['index.html', 'es/index.html']) {
    const html = read(page);
    const part = (pattern) => html.match(pattern)[0];

    it(`${page} keeps the Launch Kit button with the tools, not in the header`, () => {
      assert.doesNotMatch(part(/<header[\s\S]*?<\/header>/), /open-kit|data-kit-count/);
      assert.match(part(/<section class="manifest"[\s\S]*?<\/section>/), /<div class="manifest-bar">[\s\S]*id="result-count"[\s\S]*id="open-kit"[\s\S]*data-kit-count[\s\S]*<ul class="tools"/);
    });

    it(`${page} has nothing to press in the hero but Copy and Copy full guide`, () => {
      const bench = part(/<section class="bench"[\s\S]*?<\/section>/);
      assert.deepEqual([...bench.matchAll(/<(?:button|details|select)\b[^>]*id="([^"]+)"/g)].map((m) => m[1]), ['copy-prompt', 'copy-guide']);
      assert.ok(!bench.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)[1].includes('\n'), 'one line');
    });

    it(`${page} names every agent under the tagline`, () => {
      const line = part(/<p class="subtag">[\s\S]*?<\/p>/);
      const listed = line.match(/(?:Works with|Funciona con) (.+)\.<\/p>/)[1].split(/, | and | y /);
      assert.deepEqual(listed, harnesses.map((h) => h.name));
      const description = html.match(/<meta name="description" content="([^"]+)"/)[1];
      assert.ok(description.includes('Fleet') && description.length <= 160, String(description.length));
    });
  }

  it('swings the compass without inline styles, and leaves it still for reduced motion', () => {
    const body = read('src/app.js').match(/function setUpCompass\(\) \{[\s\S]*?\n\}\n/)[0];
    assert.match(body, /prefers-reduced-motion: reduce\)'\)\.matches\) return;/);
    assert.match(body, /setAttribute\('transform', `rotate\(/);
    assert.match(body, /needle\.settled \? 0 : requestAnimationFrame/);
    assert.match(body, /passive: true/);
    assert.doesNotMatch(body, /\.style\b|'style'/);
    assert.match(read('src/styles.css'), /\.rose\.js-compass \.points \{ animation: none; \}/);
  });

  it('starts every Field Kit collapsed', () => {
    assert.match(read('src/app.js'), /el\('details', \{ class: 'more' \},\s+el\('summary', \{\}, t\.seeInside/);
  });

  it('sets tool card connections from the directory filter alone', () => {
    const app = read('src/app.js');
    const body = (name) => app.match(new RegExp(`  function ${name}\\(\\) \\{[\\s\\S]*?\\n  \\}\\n`))[0];
    assert.match(body('applyFilters'), /filters\.harness === 'all' \? ANY : filters\.harness[\s\S]*describeConnection/);
    assert.doesNotMatch(body('applyFilters'), /kit\.harness/);
    assert.doesNotMatch(body('renderKit'), /connection/i);
  });
});

describe('sitemap', () => {
  it('lists both pages and every agent file', () => {
    for (const path of ['', 'es/', ...AGENT_FILES]) assert.ok(read('sitemap.xml').includes(`<loc>https://concepcion.ai/${path}</loc>`), path);
  });
});

describe('layout safeguards', () => {
  const css = read('src/styles.css');
  it('never stops the 404 page from scrolling', () => {
    assert.match(css, /\.lost \{ overflow-x: clip;/);
    assert.doesNotMatch(css, /\.lost \{[^}]*overflow: hidden/);
  });
  it('keeps focus clear of the Launch Kit bar', () => {
    assert.match(css, /:has\(body\.has-kit\) \{ scroll-padding-bottom:/);
  });
});

describe('metadata', () => {
  for (const { page, url, locale, image, file } of [
    { page: 'index.html', url: 'https://concepcion.ai/', locale: 'en_US', image: 'https://concepcion.ai/og-image.png', file: 'og-image.png' },
    { page: 'es/index.html', url: 'https://concepcion.ai/es/', locale: 'es_ES', image: 'https://concepcion.ai/es/og-image.png', file: 'es/og-image.png' },
  ]) describe(page, () => {
    const html = read(page);
    const metas = [...html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]*)"/g)];
    const meta = (name) => {
      const found = metas.filter((m) => m[1] === name);
      assert.equal(found.length, 1, `${name} should appear once`);
      assert.ok(found[0][2].trim(), `${name} is empty`);
      return found[0][2];
    };

    it('has a complete Open Graph card', () => {
      assert.equal(meta('og:type'), 'website');
      assert.equal(meta('og:site_name'), 'Concepción');
      assert.equal(meta('og:locale'), locale);
      assert.equal(meta('og:url'), url);
      assert.equal(meta('og:image'), image);
      assert.equal(meta('og:image:secure_url'), image);
      assert.equal(meta('og:image:type'), 'image/png');
      for (const name of ['og:title', 'og:description', 'og:image:alt']) meta(name);
      const png = readFileSync(join(root, file));
      assert.equal(png.subarray(1, 4).toString(), 'PNG');
      assert.equal(meta('og:image:width'), String(png.readUInt32BE(16)));
      assert.equal(meta('og:image:height'), String(png.readUInt32BE(20)));
    });

    it('has a complete Twitter card that agrees with Open Graph', () => {
      assert.equal(meta('twitter:card'), 'summary_large_image');
      assert.equal(meta('twitter:image'), image);
      for (const name of ['title', 'description', 'image:alt']) assert.equal(meta(`twitter:${name}`), meta(`og:${name}`), name);
    });

    it('has search, app and canonical tags', () => {
      assert.equal(meta('robots'), 'index, follow, max-image-preview:large');
      assert.equal(meta('color-scheme'), 'light dark');
      assert.equal(meta('apple-mobile-web-app-capable'), 'yes');
      assert.equal(meta('apple-mobile-web-app-title'), 'Concepción');
      assert.equal(meta('application-name'), 'Concepción');
      assert.equal(meta('format-detection'), 'telephone=no');
      assert.ok(meta('description').length <= 170);
      assert.ok(html.includes(`<link rel="canonical" href="${url}">`));
      assert.match(read('404.html'), /<meta name="robots" content="noindex">/);
    });
  });

  it('fills the screen but never blocks pinch-zoom', () => {
    for (const page of PAGES) {
      const viewport = read(page).match(/<meta name="viewport" content="([^"]+)"/)[1];
      assert.match(viewport, /viewport-fit=cover/);
      assert.doesNotMatch(viewport, /user-scalable|maximum-scale/);
    }
  });

  it('uses the same theme colors in the CSS, meta tags, manifest and script', () => {
    const [, light, dark] = read('src/styles.css').match(/--paper: light-dark\((#\w{6}), (#\w{6})\)/);
    for (const page of PAGES) {
      assert.ok(read(page).includes(`content="${light}" media="(prefers-color-scheme: light)"`), page);
      assert.ok(read(page).includes(`content="${dark}" media="(prefers-color-scheme: dark)"`), page);
    }
    assert.ok(read('src/app.js').includes(`dark ? '${dark}' : '${light}'`));
    const manifest = JSON.parse(read('site.webmanifest'));
    assert.equal(manifest.theme_color, light);
    assert.equal(manifest.background_color, light);
  });
});

describe('color contrast', () => {
  const vars = new Map([...read('src/styles.css').matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\)/g)].map((m) => [m[1], [m[2], m[3]]]));
  const solid = (name) => read('src/styles.css').match(new RegExp(`--${name}: (#\\w{6});`))[1];
  const luminance = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  const check = (fg, bg, min) => [0, 1].forEach((mode) => {
    const value = ratio(vars.get(fg)[mode], vars.get(bg)[mode]);
    assert.ok(value >= min, `${fg} on ${bg}, ${mode ? 'dark' : 'light'}: ${value.toFixed(2)}`);
  });

  it('meets WCAG AA for text in both themes', () => {
    for (const fg of ['ink', 'muted', 'marian-ink', 'gilt-ink', 'sea']) {
      for (const bg of ['paper', 'card', 'sunk', 'wash']) check(fg, bg, 4.5);
    }
    check('on-accent', 'marian', 4.5);
    check('on-accent', 'marian-deep', 4.5);
    for (const name of ['on-panel', 'panel-gilt']) {
      const value = ratio(solid(name), solid('panel'));
      assert.ok(value >= 4.5, `${name} on panel: ${value.toFixed(2)}`);
    }
  });

  it('meets 3:1 for control borders and display accents', () => {
    for (const bg of ['paper', 'card', 'sunk']) check('edge', bg, 3);
    for (const fg of ['marian', 'gilt']) check(fg, 'paper', 3);
  });
});

describe('staged site', () => {
  let dir;
  let site;
  before(() => {
    dir = mkdtempSync(join(tmpdir(), 'concepcion-'));
    site = join(dir, '_site');
    execFileSync('python3', ['scripts/stage_site.py', site], { cwd: root, stdio: 'pipe' });
  });
  after(() => rmSync(dir, { recursive: true, force: true }));
  const staged = (name) => readFileSync(join(site, name), 'utf8');

  it('fingerprints CSS, JS, fonts, icons, manifest and the social card', () => {
    for (const [page, card] of [['index.html', 'og-image.png'], ['es/index.html', 'es/og-image.png']]) {
      const html = staged(page);
      for (const file of ['src/styles.css', 'src/app.js', 'fonts/fonts.css', 'fonts/fraunces-latin-2.woff2', 'site.webmanifest',
        'favicon.svg', 'favicon.ico', 'favicon-32x32.png', 'apple-touch-icon.png', card]) {
        assert.ok(html.includes(`/${file}?v=${hash(join(site, file))}"`), `${page}: ${file}`);
      }
    }
    for (const [file, module] of [['app.js', 'kit.js'], ['app.js', 'i18n.js'], ['kit.js', 'i18n.js']]) {
      assert.ok(staged(`src/${file}`).includes(`'./${module}?v=${hash(join(site, 'src', module))}'`), `${file} imports ${module}`);
    }
    assert.ok(staged('src/app.js').includes(`'/src/agent-logos.svg?v=${hash(join(site, 'src/agent-logos.svg'))}'`), 'logo sprite');
    assert.equal(staged('src/agent-logos.svg'), read('src/agent-logos.svg'));
    assert.ok(staged('site.webmanifest').includes(`/icon-512.png?v=${hash(join(site, 'icon-512.png'))}`));
    const fonts = [...staged('fonts/fonts.css').matchAll(/url\(\.\/([^?)]+)\?v=(\w{8})\)/g)];
    assert.equal(fonts.length, read('fonts/fonts.css').match(/url\(/g).length);
    for (const [, file, version] of fonts) assert.equal(version, hash(join(site, 'fonts', file)), file);
  });

  it('keeps the agent endpoints unhashed and byte-identical', () => {
    for (const file of AGENT_FILES) {
      assert.equal(staged(file), read(file), file);
      for (const page of ['index.html', 'es/index.html', 'src/app.js', 'src/i18n.js']) assert.ok(!staged(page).includes(`${file}?v=`), `${file} in ${page}`);
    }
    assert.ok(staged('src/app.js').includes("fetch(lang === 'es' ? '/es/catalog.json' : '/catalog.json')"));
  });

  it('publishes no project files', () => {
    for (const name of ['tests', 'scripts', 'README.md', 'AGENTS.md', '.github', 'src/data']) assert.ok(!existsSync(join(site, name)), name);
  });

  it('refuses to overwrite a folder it did not create', () => {
    const file = join(dir, 'precious.txt');
    writeFileSync(file, 'keep me');
    assert.notEqual(spawnSync('python3', ['scripts/stage_site.py', dir], { cwd: root }).status, 0);
    assert.ok(existsSync(file));
  });
});
