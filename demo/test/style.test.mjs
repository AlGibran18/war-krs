// The design system of docs/SHOWCASE.md: one list of colors, enough contrast, and red only for broken rules.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { color } from '../build.mjs';

const folder = new URL('../', import.meta.url);
const css = readFileSync(new URL('style.css', folder), 'utf8');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((rule) => rule.split('{').map((part) => part.trim())).filter((rule) => rule.length > 1);
const selectors = (pattern) => rules.filter((rule) => pattern.test(rule.at(-1))).map((rule) => rule.at(-2)).sort();

/** The contrast of WCAG 2.2 between two colors. */
function contrast(a, b) {
  const light = (name) => {
    const [r, g, blue] = [1, 3, 5].map((i) => parseInt(color[name].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y);
  return (bright + 0.05) / (dark + 0.05);
}

test('every color is a token, and the tokens are the ones of the specification', () => {
  assert.doesNotMatch(css.replace(/:root\{[\s\S]*?\}/, ''), /#[0-9a-f]{3,8}\b(?=[;} ,)])|rgba?\(|[: ](white|black)\b(?!-)/i);
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /['"]#[0-9a-f]{3,8}['"]/i, name);
  }
  const specification = readFileSync(new URL('../docs/SHOWCASE.md', folder), 'utf8');
  const table = Object.fromEntries([...specification.matchAll(/^\| [\w ]+ \| `(#[0-9a-f]{6})` \| ?([\d.]*) ?\|/gm)].map(([, value, ratio]) => [value, ratio]));
  for (const [name, value] of Object.entries(color)) {
    assert.ok(value in table, `--${name} ${value} is not in SHOWCASE.md`);
    if (table[value]) assert.equal(contrast(name, 'paper').toFixed(1), table[value], name);
  }
  const icon = readFileSync(new URL('icon.svg', folder), 'utf8');
  for (const [value] of icon.matchAll(/#[0-9a-f]{6}/g)) assert.ok(Object.values(color).includes(value), `icon.svg has ${value}`);
});

test('text has a contrast of 4.5 to 1, and shapes that carry a meaning have 3 to 1', () => {
  const text = [
    ...['paper', 'surface', 'field'].flatMap((back) => ['ink', 'soft', 'primary'].map((front) => [front, back])),
    ...['paper', 'surface'].map((back) => ['hot', back]),
    ...['ink', 'soft', 'primary', 'pressed', 'safe', 'hot'].map((back) => ['surface', back]),
    ['ink', 'free'], ['ink', 'rule'], ['on-navy', 'navy'], ['on-navy-soft', 'navy'],
  ];
  for (const [front, back] of text) assert.ok(contrast(front, back) >= 4.5, `${front} on ${back}: ${contrast(front, back).toFixed(2)}`);
  for (const shape of ['naive', 'safe', 'hot', 'soft', 'primary']) assert.ok(contrast(shape, 'paper') >= 3, shape);
});

test('red marks the violations of a rule, and nothing else', () => {
  assert.deepEqual(selectors(/var\(--hot\)/), ['#hub-over', '.facts .bad dd', '.halls .count strong', '.legend .over', '.results .bad b', '.rules i', '.seq .n.over', '.sticks i', '.track .over', '.why .bad header b']);
});

test('the gray of the naive engine is never the color of a text, and light gray is never a border of a control', () => {
  assert.deepEqual(selectors(/(^|;)(color|fill):var\(--(naive|free|quiet|rule)\)/), []);
  assert.deepEqual(rules.filter(([selector, body]) => /btn|\.seg|#steps/.test(selector) && /border[\w-]*:[^;]*--(rule|naive|free|quiet)/.test(body)), []);
});
