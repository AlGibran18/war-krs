// The results in both README files must match the saved reports.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const file = (path) => readFileSync(new URL(path, root), 'utf8');
const result = (name) => JSON.parse(file(`docs/results/${name}.json`));
const sum = (values) => values.reduce((a, b) => a + b, 0);
const total = (violations) => sum(Object.values(violations));
const readmes = { 'README.md': 'en-US', 'README.id.md': 'id-ID' };

const load = result('phase-5b-load');
const safeRuns = [...load.runs.SAFE, ...result('phase-6a-curve').runs.SAFE];
const rushes = result('phase-3b-engines').runs;
const crashes = result('phase-4-crashes').crashes;
const redis = result('phase-5a-queue').kills;
const kills = ['Application', 'PostgreSQL'].map((name) => crashes.filter((crash) => crash.component === name));

const each = (runs, value) => runs.map((run) => Math.round(value(run))).join(', ');
const both = (value) => [each(load.runs.NAIVE, value), each(load.runs.SAFE, value)];
const p95 = safeRuns.map((run) => Math.round(run.enrollment['p(95)']));

/** The values of each table row, in the order of the README. The labels differ between the languages. */
function tables(format) {
  const rush = (value) => [rushes.NAIVE, rushes.SAFE].map(value);
  const crash = (before, after) => [...kills.map((runs) => sum(runs.map(before))), sum(redis.map(after))];
  const all = `${safeRuns.length}/${safeRuns.length}`;
  return [
    [
      both((run) => total(run.report.violations)),
      both((run) => run.report.seatsOverCapacity),
      [load.runs.NAIVE, load.runs.SAFE].map((runs) => sum(runs.map((run) => run.lostEnrollments))),
      both((run) => run.enrollment['p(95)']),
      both((run) => run.queueTime.max / 1000),
    ],
    [
      [sum(safeRuns.map((run) => run.violations)), all],
      [`${Math.min(...p95)}/${Math.max(...p95)}`, all],
      [sum(safeRuns.map((run) => run.enrollmentErrors + run.queueErrors)), all],
    ],
    [
      rush((runs) => `${runs.filter((run) => run.report.seatsOverCapacity > 0).length}/${runs.length}`),
      rush((runs) => runs.filter((run) => total(run.report.violations) > 0).length),
      rush((runs) => format(sum(runs.map((run) => run.changedRepeats)))),
      rush((runs) => sum(runs.map((run) => run.answers.BUSY ?? 0))),
    ],
    [
      crash((run) => run.lostEnrollments + run.lostAtEnd, (run) => run.lostEnrollments),
      crash((run) => total(run.violationsAfterCrash) + total(run.violationsAtEnd), (run) => total(run.violations)),
      [...kills.map((runs) => sum(runs.map((run) => run.committedWithoutAnswer))), '–'],
    ],
  ].map((rows) => rows.map((row) => row.map(String)));
}

/** The text between a heading and the next one of the same level. */
const section = (text, number) => text.split(/^## /m)[number];

for (const [name, locale] of Object.entries(readmes)) {
  const text = file(name);
  const format = (value, digits = 0) => value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const results = section(text, 1);

  test(`${name}: every result in the tables is the result of the reports`, () => {
    const found = results
      .split(/\n\n/)
      .filter((block) => block.startsWith('|'))
      .map((block) =>
        block.split('\n').slice(2).map((line) =>
          line.split('|').slice(2, -1).map((cell) =>
            cell.replace(/\*\*/g, '').replace(/ (of|dari|to|sampai) /g, '/').replace(/[a-zA-Z]+|^ | $/g, '').replace(/^[ ,]+| +$/g, ''),
          ),
        ),
      );
    assert.deepEqual(found, tables(format));
    // The targets are in the first column, so they are compared with the report on their own.
    const [, latency, errors] = file('docs/results/phase-5b-load.md').match(/latency below (\d+) ms[\s\S]*?Less than ([\d.]+)% server errors/);
    assert.match(results, new RegExp(`p95 .*\\b${latency} ms`));
    assert.ok(results.includes(` ${format(Number(errors), 1)}%`));
  });

  test(`${name}: the numbers in the sentences are those of the reports`, () => {
    const fullest = Math.max(...rushes.NAIVE.map((run) => run.report.fullestOversoldSection));
    const slowest = Math.max(...safeRuns.map((run) => run.enrollment.max)) / 1000;
    const before = Math.max(...result('phase-5b-before').runs.SAFE.map((run) => run.enrollment.max)) / 1000;
    const sentences = results.split(/\n\n/).filter((block) => !block.startsWith('|')).join(' ').replace(/\]\([^)]*\)/g, ']').replace(/phase-\w+/g, '');
    // 4 attempts and 200 places are settings, 95 belongs to p95, and 40 is the capacity of a section.
    const known = [
      load.settings.students, load.settings.arrivalSeconds, 4, 95, safeRuns.length,
      rushes.SAFE.length, rushes.SAFE[0].report.students, 200, fullest, 40,
      crashes.length + redis.length, kills[0].length, Math.round(redis[0].secondsWithoutRedis), Math.floor(before),
    ].map((value) => format(value));
    known.push(format(slowest, 1));
    for (const number of sentences.match(/\d[\d.,]*\d|\d/g)) {
      assert.ok(known.includes(number), `${number} is not in the reports`);
    }
    for (const number of [format(slowest, 1), ...[fullest, crashes.length + redis.length, load.settings.students, Math.floor(before)].map((value) => format(value))]) {
      assert.ok(sentences.includes(number), `${number} is missing`);
    }
  });

  test(`${name}: every link to a file or heading works`, () => {
    for (const [, path] of text.matchAll(/\]\((?!https?:)([^)]+)\)/g)) {
      const [target, heading] = path.split('#');
      assert.ok(existsSync(new URL(target, root)), path);
      if (heading) assert.ok(file(target).match(/^#+ .*$/gm).some((line) => line.replace(/^#+ /, '').toLowerCase().replaceAll(' ', '-') === heading), path);
    }
  });
}

test('both README files have the same tables and commands', () => {
  const [english, indonesian] = Object.keys(readmes).map(file);
  const commands = (text) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map(([, code]) => code);
  const translated = commands(indonesian);
  assert.ok(translated.length > 5);
  for (const code of translated) assert.ok(commands(english).includes(code), code);
  assert.equal(section(english, 1).match(/^\|/gm).length, section(indonesian, 1).match(/^\|/gm).length);
  // The Weaknesses are the third section in both.
  assert.equal(section(english, 3).match(/^- /gm).length, section(indonesian, 3).match(/^- /gm).length);
});
