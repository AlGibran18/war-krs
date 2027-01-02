// node demo/build.mjs writes the finished pages to demo/dist. It needs no packages.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readData } from './data.mjs';
import { deep } from './deep.mjs';
import { deepLink, overview } from './overview.mjs';
import { folders, page } from './page.mjs';
import { statements } from './sql.mjs';
import { languages } from './text.mjs';

const here = new URL('./', import.meta.url);
const read = (name) => readFileSync(new URL(name, here), 'utf8');
const last = (sections) => sections.reduce((all, section) => all + section.at(-1), 0);

/** The numbers in the sentences, written the way the language writes them. */
export function numbers(data, format) {
  const safe = data.latency.filter((run) => run.engine === 'safe');
  return {
    students: format(data.students),
    seats: format(data.seats),
    capacity: format(data.capacity),
    first: format(1),
    sections: format(data.sections),
    popular: format(data.popular),
    step: format(data.stepSeconds, 2),
    capacityLess: format(data.capacity - 1),
    capacityMore: format(data.capacity + 1),
    runs: format(data.runs),
    naive: data.recordings.map((recording) => format(last(recording.naive))),
    safe: data.recordings.map((recording) => format(last(recording.safe))),
    violations: format(data.violations.naive),
    safeViolations: format(data.violations.safe),
    repeated: format(data.violations.rules.find((rule) => rule.rule === 'BR-03').count),
    rushes: format(data.rushes.count),
    rushStudents: format(data.rushes.students),
    naiveOver: format(data.rushes.naiveOver.filter((value) => value > 0).length),
    safeOver: format(data.rushes.safeOver.filter((value) => value > 0).length),
    indexRushes: format(data.index.count),
    indexBroken: format(data.index.doubled.broken[1]),
    indexOver: data.index.single.rules.find((rule) => rule.rule === 'BR-01').counts.map((value) => format(value)),
    arrival: format(data.arrivalSeconds),
    p95: format(Math.max(...safe.map((run) => run.p95))),
    naiveP95: format(Math.max(...data.latency.filter((run) => run.engine === 'naive').map((run) => run.p95))),
    median: format(Math.max(...safe.map((run) => run.p50))),
    queue: format(data.longestQueueTime / 1000),
    safeRuns: format(safe.length),
    crowdedRuns: format(data.crowdedRuns),
    fasterRuns: format(data.fasterRuns),
    target: format(data.latencyTarget),
    reached: format(safe.filter((run) => run.p95 < data.latencyTarget).length),
    kills: format(data.kills.reduce((all, kill) => all + kill.kills, 0)),
    redisKills: format(data.kills.find((kill) => kill.component === 'Redis').kills),
    lost: format(data.kills.reduce((all, kill) => all + kill.lost, 0)),
    crashStudents: format(data.crashStudents),
    slowBefore: format(data.slowest.before / 1000, 1),
  };
}

/** The colors of a block of style.css: every --name:#value. */
const tokens = (selector) => Object.fromEntries([...read('style.css').match(new RegExp(`^${selector}\\{[\\s\\S]*?\\}`, 'm'))[0].matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map(([, name, value]) => [name, value]));
/** The page is dark. A light part changes some of the colors and keeps the others. */
export const color = tokens(':root');
export const lightColor = { ...color, ...tokens('\\.light') };

export function render(lang, data = readData()) {
  const language = languages[lang];
  const format = (value, digits = 0) =>
    value.toLocaleString(language.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const text = language.write(numbers(data, format), statements());
  const content = { lang, text, data, format };
  const shared = { lang, languages, text, color, style: read('style.css') };
  const { race, parts, steps, halls, ...replay } = text.script;
  const { play, pause, again, of, engines } = replay;
  const { naiveFullest: naive, safeFullest: safe } = data.rushes;
  const code = (...names) => names.map(read).join('\n');
  const pages = {
    overview: page({
      ...shared,
      kind: 'overview',
      main: overview(content),
      data: { rushes: { naive, safe }, capacity: data.capacity, deep: deepLink(lang), locale: language.locale, text: { play, pause, again, of, engines, ...halls } },
      scripts: code('forward.js', 'common.js', 'player.js', 'rushes.js', 'hall.js', 'overview.js'),
    }),
    deep: page({
      ...shared,
      kind: 'deep',
      main: deep(content),
      data: { recordings: data.recordings, capacity: data.capacity, seats: data.seats, locale: language.locale, text: { ...replay, race, parts, steps, contents: text.deep.contents } },
      scripts: code('common.js', 'player.js', 'explain.js', 'grid.js', 'replay.js', 'contents.js'),
    }),
  };
  return { pages, text, data, format };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = new URL('dist/', here);
  const data = readData();
  for (const [lang, names] of Object.entries(folders)) {
    const { pages } = render(lang, data);
    for (const [name, folder] of Object.entries(names)) {
      mkdirSync(new URL(folder, dist), { recursive: true });
      writeFileSync(new URL(`${folder}index.html`, dist), pages[name]);
    }
  }
  for (const file of ['archivo.woff2', 'archivo-OFL.txt', 'logo.svg']) copyFileSync(new URL(file, here), new URL(file, dist));
  console.log(`The pages are in ${fileURLToPath(dist)}`);
}
