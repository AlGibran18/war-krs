// What a visitor can read on a page: sentences, words that scripts write, descriptions, links, and anchors.
// node demo/test/content.mjs <built page> <built page> writes content-1.0.0.json. It was run once, with the page of that version.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const leaves = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(leaves) : []);
const entities = { '&lt;': '<', '&gt;': '>', '&amp;': '&', '&quot;': '"' };

/** Every sentence of a piece of HTML. A row of a table is one line, so that a number stays with its name. */
export const sentences = (html) =>
  html
    .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/g, '\n')
    .replace(/<\/?(p|div|h\d|li|tr|section|article|header|footer|main|nav|ul|ol|dl|details|summary|legend|fieldset|figure|figcaption|pre|button|title|label|table)\b[^>]*>/g, '\n')
    .replace(/<\/?(span|small|td|th|dt|dd|br|a|strong|b|i|em|code)\b[^>]*>/g, (tag) => (/^<\/?(strong|b|i|em|code|a)\b/.test(tag) ? '\u0001' : ' '))
    .replace(/<[^>]+>/g, ' ')
    .replace(/(?<=[\p{L}\d])\u0001+(?=[\p{L}\d])/gu, ' ')
    .replaceAll('\u0001', '')
    .replace(/&\w+;/g, (entity) => entities[entity] ?? entity)
    .split('\n')
    .flatMap((line) => line.replace(/\s+/g, ' ').trim().split(/(?<=[.?!:])\s+/))
    .filter((line) => /[\p{L}\d]/u.test(line));

export function content(html) {
  const unique = (values) => [...new Set(values)];
  const all = (pattern) => unique([...html.matchAll(pattern)].map((match) => match[1]));
  const data = html.match(/const DATA=(\{.*\});\n/);
  return {
    sentences: unique(sentences(html)),
    script: data ? unique(leaves(JSON.parse(data[1]).text).flatMap(sentences)) : [],
    descriptions: all(/\b(?:aria-label|alt|content)="([^"]*)"/g).filter((text) => /\p{L}{3}.* /u.test(text) && !/width=|https?:/.test(text)),
    links: all(/<a\b[^>]*\bhref="([^"]+)"/g),
    anchors: all(/<(?:section|div|tr|main)\b[^>]*\bid="([^"]+)"/g),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [id, en] = process.argv.slice(2).map((path) => content(readFileSync(path, 'utf8')));
  writeFileSync(new URL('content-1.0.0.json', import.meta.url), `${JSON.stringify({ commit: '338ffc7067406aa26c02480153f075b16b5625fc', id, en }, null, 1)}\n`);
}
