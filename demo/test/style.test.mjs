// The design system of docs/SHOWCASE.md: one list of colors, enough contrast, and orange only for broken rules.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { color, lightColor } from '../build.mjs';

const folder = new URL('../', import.meta.url);
const css = readFileSync(new URL('style.css', folder), 'utf8');
const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map((rule) => rule.split('{').map((part) => part.trim())).filter((rule) => rule.length > 1);
const selectors = (pattern) => rules.filter((rule) => pattern.test(rule.at(-1))).map((rule) => rule.at(-2)).sort();

const themes = { dark: color, light: lightColor };

/** The contrast of WCAG 2.2 between two colors of a theme. */
function contrast(a, b, theme = color) {
  const light = (name) => {
    const [r, g, blue] = [1, 3, 5].map((i) => parseInt(theme[name].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * blue;
  };
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y);
  return (bright + 0.05) / (dark + 0.05);
}

test('every color is a token, and the tokens are the ones of the specification', () => {
  assert.doesNotMatch(css.replace(/^(:root|\.light)\{[\s\S]*?\}/gm, ''), /#[0-9a-f]{3,8}\b(?=[;} ,)])|rgba?\(|[: ](white|black)\b(?!-)/i);
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(name, folder), 'utf8'), /['"]#[0-9a-f]{3,8}['"]/i, name);
  }
  const specification = readFileSync(new URL('../docs/SHOWCASE.md', folder), 'utf8');
  for (const [title, theme] of [['Dark parts', color], ['Light parts', lightColor]]) {
    const [part] = specification.split(`#### ${title}\n`)[1].split(/^#/m);
    const table = Object.fromEntries([...part.matchAll(/^\| `([\w-]+)` \| `(#[0-9a-f]{6})` \| ?([\d.]*) ?\|/gm)].map(([, name, value, ratio]) => [name, { value, ratio }]));
    // The light parts change some colors and keep the others.
    const own = Object.keys(theme).filter((name) => theme === color || theme[name] !== color[name]);
    assert.deepEqual(Object.keys(table).sort(), own.sort(), title);
    for (const [name, { value, ratio }] of Object.entries(table)) {
      assert.equal(value, theme[name], `${title}: ${name}`);
      if (ratio) assert.equal(contrast(name, 'paper', theme).toFixed(1), ratio, `${title}: ${name}`);
    }
  }
  const logo = readFileSync(new URL('logo.svg', folder), 'utf8');
  for (const [, value] of logo.matchAll(/fill="(#[0-9a-f]{6})"/g)) assert.ok(Object.values(color).includes(value), `logo.svg has ${value}`);
});

test('text has a contrast of 4.5 to 1, and shapes that carry a meaning have 3 to 1', () => {
  const text = [
    ...['paper', 'surface', 'field'].flatMap((back) => ['ink', 'soft', 'primary'].map((front) => [front, back])),
    ...['paper', 'surface'].map((back) => ['hot', back]),
    ...['ink', 'soft', 'primary', 'pressed', 'safe', 'hot'].map((back) => ['surface', back]),
    ['ink', 'free'], ['ink', 'rule'], ['on-navy', 'navy'], ['on-navy-soft', 'navy'],
    // The main button, text on a bright bar, the save bar, and marked code
    ['paper', 'ink'], ['paper', 'soft'], ['on-bright', 'hot'], ['on-bright', 'safe'], ['on-mark', 'quiet'], ['on-mark', 'mark'],
  ];
  // Only on the dark page: the parts with another background, and the labels of the lecture halls.
  const dark = [...['ink', 'soft', 'primary', 'hot'].map((front) => [front, 'alt']), ['ink', 'blue'], ['on-blue', 'blue'], ['blue-ink', 'ink'], ['on-hot', 'hot']];
  for (const [name, theme] of Object.entries(themes)) {
    for (const [front, back] of [...text, ...(theme === color ? dark : [])]) assert.ok(contrast(front, back, theme) >= 4.5, `${name}: ${front} on ${back}: ${contrast(front, back, theme).toFixed(2)}`);
    for (const back of theme === color ? ['paper', 'alt'] : ['paper']) {
      for (const shape of ['naive', 'safe', 'hot', 'soft', 'primary']) assert.ok(contrast(shape, back, theme) >= 3, `${name}: ${shape} on ${back}`);
    }
  }
  // A person in a lecture hall stands out from the chair and from every row, and somebody without a seat from the floor.
  for (const back of ['chair', 'tier-a', 'tier-b', 'tier-c', 'tier-d']) {
    for (const person of ['naive', 'safe']) assert.ok(contrast(person, back) >= 3, `${person} on ${back}`);
  }
  assert.ok(contrast('hot', 'tier-a') >= 3 && contrast('hot', 'night') >= 3);
});

test('orange marks the violations of a rule, and nothing else', () => {
  assert.deepEqual(selectors(/var\(--hot\)/), ['.facts .bad dd', '.halls .count strong', '.legend .over', '.now.over', '.pick .over', '.results .bad b', '.rooms .bad b', '.rules i', '.seq .n.over', '.sticks i', '.track .over', '.why .bad header b']);
});

test('the color of the naive engine is never the color of a text, and a pale color is never a border of a control', () => {
  assert.deepEqual(selectors(/(^|;)(color|fill):var\(--(naive|free|quiet|rule)\)/), []);
  assert.deepEqual(rules.filter(([selector, body]) => /btn|\.seg|#steps/.test(selector) && /border[\w-]*:[^;]*--(rule|naive|free|quiet)/.test(body)), []);
});
