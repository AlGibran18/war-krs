// node demo/build.mjs writes the finished page to demo/dist. It needs no packages.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readData } from './data.mjs';
import { page } from './page.mjs';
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
    arrival: format(data.arrivalSeconds),
    p95: format(Math.max(...safe.map((run) => run.p95))),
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

/** The colors of the page: every --name:#value of style.css. */
export const color = Object.fromEntries([...read('style.css').matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map(([, name, value]) => [name, value]));

export function render(lang, data = readData()) {
  const language = languages[lang];
  const format = (value, digits = 0) =>
    value.toLocaleString(language.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const text = language.write(numbers(data, format));
  const scripts = `${['player.js', 'page.js', 'explain.js'].map(read).join('\n')}`;
  return { html: page({ lang, language, text, data, format, color, style: read('style.css'), scripts }), text, data, format };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = new URL('dist/', here);
  mkdirSync(new URL('en/', dist), { recursive: true });
  const data = readData();
  writeFileSync(new URL('index.html', dist), render('id', data).html);
  writeFileSync(new URL('en/index.html', dist), render('en', data).html);
  for (const file of ['archivo.woff2', 'archivo-OFL.txt', 'icon.svg']) copyFileSync(new URL(file, here), new URL(file, dist));
  console.log(`The page is in ${fileURLToPath(dist)}`);
}
