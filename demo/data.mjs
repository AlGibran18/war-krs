// Every number of the page comes from the saved reports. Nothing here is typed by hand.
import { readFileSync } from 'node:fs';

const results = new URL('../docs/results/', import.meta.url);
const text = (name) => readFileSync(new URL(name, results), 'utf8');
const json = (name) => JSON.parse(text(name));

const sum = (values) => values.reduce((a, b) => a + b, 0);
const only = (values, what) => {
  const different = [...new Set(values)];
  if (different.length !== 1) throw new Error(`${what} should have one value, but has ${different}`);
  return different[0];
};
const find = (report, pattern) => {
  const match = text(report).match(pattern);
  if (!match) throw new Error(`${report} has no ${pattern}`);
  return Number(match[1].replaceAll(',', ''));
};

export function readData() {
  const load = json('phase-5b-load.json');
  const { NAIVE: naive, SAFE: safe } = load.runs;
  // Measured again later with the same settings. Some of these runs were slower, so the page says so.
  const repeated = json('phase-6a-curve.json').runs.SAFE;
  const violations = (runs, rule) => sum(runs.map((run) => run.report.violations[rule]));

  const files = naive.map((_, run) => ({
    naive: json(`phase-5b-load-replay/naive-${run + 1}.json`),
    safe: json(`phase-5b-load-replay/safe-${run + 1}.json`),
  }));
  const sections = files.flatMap((file) => [...file.naive.sections, ...file.safe.sections]);
  const capacity = only(sections.map((section) => section.capacity), 'capacity');
  only(files.flatMap((file) => [file.naive.stepMillis, file.safe.stepMillis]), 'stepMillis');

  const rushes = json('phase-3b-engines.json');
  const crashes = json('phase-4-crashes.json').crashes;
  const redis = json('phase-5a-queue.json').kills;
  const kills = [
    ['Application', crashes.filter((crash) => crash.component === 'Application')],
    ['PostgreSQL', crashes.filter((crash) => crash.component === 'PostgreSQL')],
    ['Redis', redis],
  ].map(([component, runs]) => ({ component, kills: runs.length, lost: sum(runs.map((run) => run.lostEnrollments)) }));

  return {
    students: load.settings.students,
    capacity,
    seats: capacity * files[0].naive.sections.length,
    runs: naive.length,
    recordings: files.map((file) => ({
      naive: file.naive.sections.map((section) => section.enrolled),
      safe: file.safe.sections.map((section) => section.enrolled),
    })),
    violations: {
      naive: sum(naive.map((run) => sum(Object.values(run.report.violations)))),
      safe: sum(safe.map((run) => sum(Object.values(run.report.violations)))),
      rules: ['BR-03', 'BR-04', 'BR-01', 'BR-05', 'BR-06'].map((rule) => ({ rule, count: violations(naive, rule) })),
    },
    rushes: {
      count: only([rushes.runs.NAIVE.length, rushes.runs.SAFE.length], 'number of rushes'),
      students: only([...rushes.runs.NAIVE, ...rushes.runs.SAFE].map((run) => run.report.students), 'students of a rush'),
      naiveOver: rushes.runs.NAIVE.map((run) => run.report.seatsOverCapacity),
      safeOver: rushes.runs.SAFE.map((run) => run.report.seatsOverCapacity),
      fullest: Math.max(...rushes.runs.NAIVE.map((run) => run.report.fullestOversoldSection)),
    },
    latency: [...safe.map((run, i) => ['safe', i, run]), ...naive.map((run, i) => ['naive', i, run])].map(([engine, i, run]) => ({
      engine,
      run: i + 1,
      p50: run.enrollment.med,
      p95: run.enrollment['p(95)'],
      p99: run.enrollment['p(99)'],
      max: run.enrollment.max,
    })),
    repeated: { runs: repeated.length, p95: Math.max(...repeated.map((run) => run.enrollment['p(95)'])) },
    latencyTarget: find('phase-5b-load.md', /p95 of the enrollment latency below (\d+) ms/),
    crashStudents: only(
      ['phase-4-crashes.md', 'phase-5a-queue.md'].map((report) => find(report, /Each kill hit a rush of ([\d,]+) simulated/)),
      'students of a crash test',
    ),
    kills,
    slowest: {
      before: Math.max(...json('phase-5b-before.json').runs.SAFE.map((run) => run.enrollment.max)),
      after: Math.max(...[...safe, ...repeated].map((run) => run.enrollment.max)),
      runsAfter: safe.length + repeated.length,
    },
    curve: readCurve(),
  };
}

/** Why the naive curve rises faster: the same comparison with and without the courses that a student has twice. */
function readCurve() {
  const runs = json('phase-6a-curve.json').runs.NAIVE.length;
  return Array.from({ length: runs }, (_, i) => {
    const [naive, safe] = ['naive', 'safe'].map((engine) => json(`phase-6a-curve-replay/${engine}-${i + 1}.json`));
    const all = (file) => file.withoutRepeatedCourses.map((_, step) => sum(file.sections.map((section) => section.enrolled[step])));
    const [naiveAll, safeAll] = [all(naive), all(safe)];
    // Later the free seats run out, and the slower engine catches up. So compare when half of them are gone.
    const half = safeAll.findIndex((seats) => seats >= safeAll.at(-1) / 2);
    return {
      naive: naiveAll[half],
      naiveOnce: naive.withoutRepeatedCourses[half],
      safe: safeAll[half],
      // The lead that is left is as small as the difference between two runs.
      explained: Math.abs(naive.withoutRepeatedCourses[half] / safeAll[half] - 1) < 0.05,
    };
  });
}
