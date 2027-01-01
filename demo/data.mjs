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

/** The number of popular classes in the plan of the rush. */
function popularSections() {
  const scenario = readFileSync(new URL('../app/src/main/kotlin/io/github/algibran18/warkrs/run/Scenario.kt', import.meta.url), 'utf8');
  const match = scenario.match(/const val POPULAR_SECTIONS = (\d+)/);
  if (!match) throw new Error('Scenario.kt has no POPULAR_SECTIONS');
  return Number(match[1]);
}

export function readData() {
  const load = json('phase-7b-load.json');
  const { NAIVE: naive, SAFE: safe } = load.runs;
  const violations = (runs, rule) => sum(runs.map((run) => run.report.violations[rule]));

  const files = naive.map((_, run) => ({
    naive: json(`phase-7b-load-replay/naive-${run + 1}.json`),
    safe: json(`phase-7b-load-replay/safe-${run + 1}.json`),
  }));
  const sections = files.flatMap((file) => [...file.naive.sections, ...file.safe.sections]);
  const capacity = only(sections.map((section) => section.capacity), 'capacity');
  const stepMillis = only(files.flatMap((file) => [file.naive.stepMillis, file.safe.stepMillis]), 'stepMillis');

  // Without double clicks, every student too many is a different one.
  const rushes = json('phase-7b-rushes.json').runsWithoutDoubleClicks;
  const three = json('phase-9b-rushes.json');
  const engines = ['NAIVE', 'NAIVE_UNIQUE', 'SAFE'];
  const compared = (runs) => ({
    rules: ['BR-03', 'BR-01', 'BR-04', 'BR-05'].map((rule) => ({ rule, counts: engines.map((engine) => violations(runs[engine], rule)) })),
    broken: engines.map((engine) => runs[engine].filter((run) => sum(Object.values(run.report.violations)) > 0).length),
  });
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
    sections: only(files.flatMap((file) => [file.naive.sections.length, file.safe.sections.length]), 'number of classes'),
    popular: popularSections(),
    stepSeconds: stepMillis / 1000,
    runs: naive.length,
    arrivalSeconds: load.settings.arrivalSeconds,
    recordings: files.map((file) => ({
      naive: file.naive.sections.map((section) => section.enrolled),
      safe: file.safe.sections.map((section) => section.enrolled),
      // The naive engine again, but a student counts only once per course. Recorded as a total, not per class.
      naiveOnce: file.naive.withoutRepeatedCourses,
    })),
    // The enrollments of the report, not of the recording. A test proves that both agree.
    finals: naive.map((_, i) => Object.fromEntries(Object.entries({ naive, safe }).map(([engine, runs]) => [
      engine,
      { enrolled: runs[i].seats.enrollments, tooMany: runs[i].seats.enrollmentsOverCapacity },
    ]))),
    // Runs in which a class had more different students than seats, and runs in which the naive engine had the lower median.
    crowdedRuns: naive.filter((run) => run.seats.sectionsWithTooManyStudents > 0).length,
    fasterRuns: naive.filter((run, i) => run.enrollment.med < safe[i].enrollment.med).length,
    violations: {
      naive: sum(naive.map((run) => sum(Object.values(run.report.violations)))),
      safe: sum(safe.map((run) => sum(Object.values(run.report.violations)))),
      rules: ['BR-03', 'BR-04', 'BR-01', 'BR-05', 'BR-06'].map((rule) => ({ rule, count: violations(naive, rule) })),
    },
    rushes: {
      count: only([rushes.NAIVE.length, rushes.SAFE.length], 'number of rushes'),
      students: only([...rushes.NAIVE, ...rushes.SAFE].map((run) => run.report.students), 'students of a rush'),
      naiveOver: rushes.NAIVE.map((run) => run.seats.studentsOverCapacity),
      safeOver: rushes.SAFE.map((run) => run.seats.studentsOverCapacity),
      // Different students in the fullest class of every rush. The lecture halls show them.
      naiveFullest: rushes.NAIVE.map((run) => run.seats.mostStudentsInSection),
      safeFullest: rushes.SAFE.map((run) => run.seats.mostStudentsInSection),
    },
    // The naive engine, the same one with a unique index, and the safe engine, in a later measurement.
    index: {
      count: only(engines.flatMap((engine) => [three.runs[engine].length, three.runsWithoutDoubleClicks[engine].length]), 'number of rushes with three engines'),
      doubled: compared(three.runs),
      single: compared(three.runsWithoutDoubleClicks),
    },
    latency: ['safe', 'naive'].flatMap((engine) => load.runs[engine.toUpperCase()].map((run, i) => ({
      engine,
      run: i + 1,
      p50: run.enrollment.med,
      p95: run.enrollment['p(95)'],
      p99: run.enrollment['p(99)'],
      max: run.enrollment.max,
    }))),
    longestQueueTime: Math.max(...safe.map((run) => run.queueTime.max)),
    latencyTarget: find('phase-7b-load.md', /p95 of the enrollment latency below (\d+) ms/),
    crashStudents: only(
      ['phase-4-crashes.md', 'phase-5a-queue.md'].map((report) => find(report, /Each kill hit a rush of ([\d,]+) simulated/)),
      'students of a crash test',
    ),
    kills,
    slowest: {
      before: Math.max(...json('phase-5b-before.json').runs.SAFE.map((run) => run.enrollment.max)),
      after: Math.max(...safe.map((run) => run.enrollment.max)),
    },
  };
}
