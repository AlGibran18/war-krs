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
    p95: format(Math.max(...data.latency.filter((run) => run.engine === 'safe').map((run) => run.p95))),
    repeatedRuns: format(data.repeated.runs),
    repeatedP95: format(data.repeated.p95),
    runsAfter: format(data.slowest.runsAfter),
    target: format(data.latencyTarget),
    reached: format(data.latency.filter((run) => run.engine === 'safe' && run.p95 < data.latencyTarget).length),
    kills: format(data.kills.reduce((all, kill) => all + kill.kills, 0)),
    lost: format(data.kills.reduce((all, kill) => all + kill.lost, 0)),
    crashStudents: format(data.crashStudents),
    slowBefore: format(data.slowest.before / 1000, 1),
    curveRuns: format(data.curve.length),
    curveExplained: format(data.curve.filter((run) => run.explained).length),
    curveOpen: format(data.curve.filter((run) => !run.explained).length),
  };
}

export function render(lang, data = readData()) {
  const language = languages[lang];
  const format = (value, digits = 0) =>
    value.toLocaleString(language.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const text = language.write(numbers(data, format));
  const scripts = `${read('player.js')}\n${read('page.js')}`;
  return { html: page({ lang, language, text, data, format, style: read('style.css'), scripts }), text, data, format };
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
