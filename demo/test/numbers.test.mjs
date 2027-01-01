// Every number on the pages, at the place where it stands. The expected ones are read from the reports again, not
// through data.mjs. A number that is not listed here also fails, so a new one cannot be forgotten.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { render } from '../build.mjs';

const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const result = (name) => JSON.parse(file(`docs/results/${name}.json`));
const sum = (values) => values.reduce((a, b) => a + b, 0);
const highest = (runs, value) => Math.max(...runs.map(value));
const count = (runs, value) => runs.filter(value).length;
const source = (path, pattern) => Number(file(path).match(pattern)[1].replaceAll(',', ''));

const load = result('phase-7b-load');
const { NAIVE: naive, SAFE: safe } = load.runs;
const { NAIVE: naiveRushes, SAFE: safeRushes } = result('phase-7b-rushes').runsWithoutDoubleClicks;
const three = result('phase-9b-rushes');
const engines = ['NAIVE', 'NAIVE_UNIQUE', 'SAFE'];
const crashes = result('phase-4-crashes').crashes;
const redis = result('phase-5a-queue').kills;
const recording = result('phase-7b-load-replay/naive-1');

const broken = (runs, rule) => sum(runs.map(({ report }) => (rule ? report.violations[rule] : sum(Object.values(report.violations)))));
const crowded = ({ seats }) => seats.studentsOverCapacity > 0;
const latency = (run) => ['med', 'p(95)', 'p(99)', 'max'].map((key) => run.enrollment[key]);

const capacity = recording.sections[0].capacity;
const runs = naive.length;
const violations = broken(naive);
const target = source('docs/results/phase-7b-load.md', /p95 of the enrollment latency below (\d+) ms/);
const lost = sum([...crashes, ...redis].map((crash) => crash.lostEnrollments));
const kills = crashes.length + redis.length;
const p95 = (engine) => highest(engine, (run) => run.enrollment['p(95)']);
const slowest = (engine) => highest(engine, (run) => run.enrollment.max) / 1000;
const before = slowest(result('phase-5b-before').runs.SAFE);
const rushes = naiveRushes.length;
const rushStudents = naiveRushes[0].report.students;
const naiveOver = count(naiveRushes, crowded);
const safeOver = count(safeRushes, crowded);

/** The numbers of every text, in their order. [value, digits] has digits after the point. */
const texts = {
  'pages.overview.title': [capacity],
  'pages.overview.description': [load.settings.students, violations, broken(safe)],
  'pages.deep.description': [runs, kills],
  previewAlt: [naiveOver, rushes, safeOver],
  'hero.title': [capacity],
  'hero.lead': [rushStudents, rushes],
  'replay.title': [load.settings.students],
  'replay.key': [1, source('app/src/main/kotlin/io/github/algibran18/warkrs/run/Scenario.kt', /POPULAR_SECTIONS = (\d+)/)],
  'replay.limit': [capacity],
  'replay.stops': [load.settings.arrivalSeconds],
  'replay.distinct': [count(naive, crowded), runs],
  'replay.note': [[recording.stepMillis / 1000, 2]],
  'script.race.count': [capacity - 1],
  'script.race.recount': [capacity],
  'script.race.naiveClose': [capacity - 1],
  'cause.illustration': [capacity - 1, capacity],
  'why.lead': [capacity, capacity - 1],
  'twice.lead': [broken(naive, 'BR-03'), violations, count(naive, crowded), runs],
  'proof.rows.0.test': [runs, load.settings.students],
  'proof.rows.0.naive': [violations],
  'proof.rows.0.safe': [broken(safe)],
  'proof.rows.1.test': [rushes],
  'proof.rows.1.naive': [naiveOver, rushes],
  'proof.rows.1.safe': [safeOver, rushes],
  'proof.rows.2.test': [kills],
  'proof.rows.2.safe': [lost],
  'proof.rows.3.test': [runs],
  'proof.rows.3.naive': [p95(naive)],
  'proof.rows.3.safe': [p95(safe)],
  'proof.after': [broken(naive, 'BR-03'), violations],
  'proof.text': [runs, violations],
  'proof.rules': [runs],
  'proof.rushes': [rushes],
  'proof.rushesLead': [rushStudents],
  'proof.rushesAlt': [naiveOver, rushes, safeOver],
  'proof.report': [rushes],
  'index.lead': [count(three.runs.NAIVE_UNIQUE, (run) => broken([run]) > 0), three.runs.NAIVE_UNIQUE.length],
  'index.columns.0': [three.runs.NAIVE.length],
  'index.after': ['NAIVE', 'NAIVE_UNIQUE'].map((engine) => broken(three.runsWithoutDoubleClicks[engine], 'BR-01')),
  'latency.dashed': [target],
  'latency.title': { id: [p95(safe), runs], en: [runs, p95(safe)] },
  'latency.lead': [
    95, target, count(safe, (run) => run.enrollment['p(95)'] < target), runs, highest(safe, (run) => run.enrollment.med),
    highest(safe, (run) => run.queueTime.max) / 1000, count(naive, (run, i) => run.enrollment.med < safe[i].enrollment.med), runs,
  ],
  'crash.title': [kills], // "No enrollment" is a word here. The test below checks it.
  'crash.lead': [source('docs/results/phase-4-crashes.md', /Each kill hit a rush of ([\d,]+) simulated/)],
  'found.text.0': [[before, 1]],
  'found.after': [runs],
  'deep.big.0.0': [broken(safe)],
  'deep.big.0.1': [runs, load.settings.students],
  'deep.big.1.0': [lost],
  'deep.big.1.1': [kills],
  'deep.big.2.0': [p95(safe)],
  'deep.big.2.1': [target],
  'about.choices.0.1': [redis.length],
};

/** The numbers that the templates write themselves, in the order of the page. */
const race = [capacity + 1, capacity, capacity, capacity];
const direct = {
  overview: [naiveOver, safeOver, ...race, broken(safe)],
  deep: [
    broken(safe), lost, p95(safe), // The large numbers
    1, 2, 3, 4, 5, // The steps of one enrollment
    ...race,
    0, 1, 2, 0, 1, 1, // Saved clicks of the illustration
    1, 2, 3, 4, 5, 6, 1, 2, // The choice of the run and the speed. One speed is a fraction
    ...naive.flatMap((run, i) => [i + 1, run.seats.enrollments, run.seats.enrollmentsOverCapacity, safe[i].seats.enrollments, safe[i].seats.enrollmentsOverCapacity]),
    ...[safe, naive].flatMap((engine) => engine.map((_, i) => i + 1)), // The rows of the chart and its axis
    1, 10, 100, 1, 10,
    ...[safe, naive].flatMap((engine) => engine.flatMap((run, i) => [i + 1, ...latency(run)])),
    [before, 1], [slowest(safe), 1],
    ...['Application', 'PostgreSQL'].map((name) => sum(crashes.filter(({ component }) => component === name).map((crash) => crash.lostEnrollments))),
    sum(redis.map((kill) => kill.lostEnrollments)),
    ...['BR-03', 'BR-04', 'BR-01', 'BR-05', 'BR-06'].map((rule) => broken(naive, rule)),
    naiveOver, rushes, safeOver, rushes, highest(naiveRushes, ({ seats }) => seats.mostStudentsInSection), capacity,
    // The three engines, with and without double clicks
    ...[three.runs, three.runsWithoutDoubleClicks].flatMap((kind) => [
      ...['BR-03', 'BR-01', 'BR-04', 'BR-05'].flatMap((rule) => engines.map((engine) => broken(kind[engine], rule))),
      ...engines.map((engine) => count(kind[engine], (run) => broken([run]) > 0)),
    ]),
  ],
};

/** The numbers in a text. Names such as p95, k6, and the ones of the reports are not numbers, and the SQL has its own test. */
const numbersIn = (text) => text.replace(/<pre[\s\S]*?<\/pre>|<[^>]+>|https?:\S*|\b(p50|p95|p99|k6)\b|phase-\d\w?-[\w.]+/g, ' ').match(/\d+(?:[.,]\d+)*/g) ?? [];
const written = (values, format) => values.map((value) => (Array.isArray(value) ? format(...value) : format(value)));

function* strings(value, path = '') {
  if (typeof value === 'string') yield [path, value];
  else if (value && typeof value === 'object') for (const [key, part] of Object.entries(value)) yield* strings(part, path ? `${path}.${key}` : key);
}

const visible = (html) => html.replace(/[\s\S]*<main/, '<main').replace(/<(script|pre|noscript)[\s\S]*?<\/\1>/g, '');
const pieces = (html) => html.split(/<[^>]+>/).map((piece) => piece.trim()).filter(Boolean);

for (const lang of ['id', 'en']) {
  const { text, pages, format } = render(lang);

  test(`every text with a number has the ones of the reports, ${lang}`, () => {
    const found = [...strings(text)].filter(([path, value]) => !path.endsWith('.code') && numbersIn(value).length);
    assert.deepEqual(found.map(([path]) => path).sort(), Object.keys(texts).sort());
    for (const [path, value] of found) assert.deepEqual(numbersIn(value), written(texts[path][lang] ?? texts[path], format), `${path}: ${value}`);
    assert.equal(lost, 0);
    assert.match(text.crash.title, lang === 'id' ? /tidak ada pendaftaran yang hilang$/ : /no enrollments lost$/);
  });

  test(`every number outside of the texts is the one of the reports, ${lang}`, () => {
    // The large numbers are texts of their own, and the result table is only on the overview. Nothing else may hide behind them.
    const elsewhere = { overview: /^deep\./, deep: /^deep\.big\.\d\.0$|^proof\.rows\./ };
    for (const [kind, expected] of Object.entries(direct)) {
      const known = new Set([...strings(text)].filter(([path]) => !elsewhere[kind].test(path)).flatMap(([, value]) => pieces(value)));
      const own = pieces(visible(pages[kind])).filter((piece) => !known.has(piece)).map((piece) => [...known].reduce((rest, part) => (part.length > 12 ? rest.replace(part, '') : rest), piece));
      assert.deepEqual(own.flatMap(numbersIn), written(expected, format), kind);
    }
  });

  test(`the charts have the size of the numbers in the reports, ${lang}`, () => {
    const { deep } = pages;
    const all = (part, pattern) => [...deep.match(part)[0].matchAll(pattern)].map(([, value]) => Number(value));
    const close = (shown, expected) => {
      assert.equal(shown.length, expected.length);
      shown.forEach((value, i) => assert.ok(Math.abs(value - expected[i]) < 0.06, `${i}: ${value}, not ${expected[i]}`));
    };
    const most = highest(naiveRushes, ({ seats }) => seats.studentsOverCapacity);
    close(all(/<div class="rushes"[\s\S]*?<p/, /height:([\d.]+)%/g), [...naiveRushes, ...safeRushes].map(({ seats }) => (seats.studentsOverCapacity / most) * 100));
    const place = (ms) => (Math.log10(ms) / 4) * 100;
    for (const [key, name] of [['med', 'p50'], ['p(95)', 'p95'], ['p(99)', 'p99'], ['max', 'max']]) {
      close(all(/<div class="times"[\s\S]*?<div class="axis"/, new RegExp(`class="${name}" style="left:([\\d.]+)%`, 'g')), [...safe, ...naive].map((run) => place(run.enrollment[key])));
    }
    const rules = ['BR-03', 'BR-04', 'BR-01', 'BR-05'].map((rule) => broken(naive, rule));
    close(all(/<div class="rules">[\s\S]*?<p/, /width:([\d.]+)%/g), rules.map((value) => (value / rules[0]) * 84));
    close(all(/<div class="bars">[\s\S]*?<p/, /width:([\d.]+)%/g), [100, (slowest(safe) / before) * 100]);
    const dots = [...deep.match(/<div class="kills">[\s\S]*?<p class="src"/)[0].matchAll(/<div class="dots"[^>]*aria-label="(\d+) [^>]*>((?:<i><\/i>)*)</g)].map(([, name, marks]) => [Number(name), marks.length / '<i></i>'.length]);
    assert.deepEqual(dots, [20, 20, 20].map((number) => [number, number]));
    assert.equal(sum(dots.map(([number]) => number)), kills);
  });
}
