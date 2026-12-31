import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { uniqueLogos } from '../src/kit.js';

const read = (name) => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const sprite = read('src/agent-logos.svg');
const symbols = [...sprite.matchAll(/<symbol id="([a-z]+)" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/g)];
const ids = symbols.map((m) => m[1]);

describe('agent logos', () => {
  it('has one symbol for every agent in both catalogs, plus Any Agent, and no spares', () => {
    assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
    for (const file of ['src/data/catalog.json', 'src/data/catalog.es.json']) {
      const icons = JSON.parse(read(file)).harnesses.map((h) => { assert.ok(h.icon, `${file}: ${h.id}`); return h.icon; });
      assert.deepEqual([...new Set([...icons, 'any'])].sort(), [...ids].sort(), file);
    }
    assert.match(read('src/app.js'), /id: ANY, name: t\.anyAgent, icon: 'any'/);
  });

  it('tells ChatGPT and Codex apart', () => {
    const { harnesses } = JSON.parse(read('src/data/catalog.json'));
    const icon = (id) => harnesses.find((h) => h.id === id).icon;
    const body = (id) => symbols.find((m) => m[1] === icon(id))[3];
    assert.deepEqual([icon('chatgpt'), icon('codex')], ['chatgpt', 'codex']);
    assert.notEqual(body('chatgpt'), body('codex'));
  });

  it('draws in the text color only, inside a square box', () => {
    for (const [, id, viewBox, body] of symbols) {
      const [, , width, height] = viewBox.split(' ').map(Number);
      assert.equal(width, height, id);
      for (const [, name, value] of body.matchAll(/\s(fill|stroke)="([^"]+)"/g)) assert.ok(['currentColor', 'none'].includes(value), `${id}: ${name}=${value}`);
      for (const [shape] of body.matchAll(/<(?:path|circle)\b[^>]*>/g)) assert.match(shape, /currentColor/, `${id}: ${shape.slice(0, 60)}`);
    }
  });

  it('has nothing the CSP or the injection guard would stop', () => {
    assert.doesNotMatch(sprite, /<!--|<!DOCTYPE|<script|<style|<image|<foreignObject|<a\b|\sstyle=|\son[a-z]+=|href|url\(/i);
    assert.deepEqual(sprite.match(/https?:\/\/[^"\s]+/g), ['http://www.w3.org/2000/svg'], 'only the SVG namespace');
  });

  it('keeps the MIT notices that come with the Hermes portrait and the ChatGPT knot', () => {
    assert.match(sprite, /Copyright \(c\) 2025 Nous Research, MIT License/);
    assert.match(read('docs/LICENSES.md'), /Copyright \(c\) 2025 Nous Research[\s\S]*Permission is hereby granted[\s\S]*WITHOUT WARRANTY OF ANY KIND/);
    assert.match(sprite, /Copyright \(c\) 2023 LobeHub, MIT License/);
    assert.match(read('docs/LICENSES.md'), /Copyright \(c\) 2023 LobeHub/);
    assert.ok(read('README.md').includes('docs/LICENSES.md'));
  });

  it('sits in the hero list and the Launch Kit picker of both pages', () => {
    for (const page of ['index.html', 'es/index.html']) {
      const html = read(page);
      assert.match(html, /<ul class="agent-list" id="agent-list" aria-labelledby="works-with-label"><\/ul>/, page);
      for (const id of ['kit-harness-pills', 'kit-harness-more']) assert.ok(html.includes(`class="pills" id="${id}"`), `${page}: ${id}`);
    }
  });

  it('shows each logo once in the hero, as a label and not a button', () => {
    const body = read('src/app.js').match(/function showAgents\(harnesses\) \{[\s\S]*?\n\}/)[0];
    assert.match(body, /uniqueLogos\(harnesses\)\.map\([\s\S]*el\('li', \{\}, logo\(icon\), name\)/);
    assert.doesNotMatch(body, /button|onclick|filter\(/);
    assert.match(read('src/app.js'), /showAgents\(catalog\.harnesses\)/);
    for (const file of ['src/data/catalog.json', 'src/data/catalog.es.json']) {
      assert.deepEqual(uniqueLogos(JSON.parse(read(file)).harnesses).map((h) => h.name),
        ['Claude', 'ChatGPT', 'Gemini', 'Grok', 'Codex', 'Antigravity', 'Fleet', 'Hermes', 'OpenCode', 'OpenClaw', 'Crush'], file);
    }
  });
});
