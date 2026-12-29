// The recording and the illustration of the last seat, without anything visible. The other scripts draw them, and the tests check them.
const ENGINES = ['naive', 'safe'];

/** The number of steps of a recording. The faster engine keeps its last value until the other one ends. */
const lastStep = (recording) => Math.max(...ENGINES.map((engine) => recording[engine][0].length));

/**
 * The enrollments of every class at the end of a step, exactly as recorded. Step 0 is the moment before the first one.
 * sections: one list per class with its enrollments after every step.
 */
const countsAt = (sections, step) => sections.map((enrolled) => (step ? enrolled[Math.min(step, enrolled.length) - 1] : 0));

/** The enrollments of all classes, and how many of them are over the capacity. */
function totals(counts, capacity) {
  const add = (values) => values.reduce((a, b) => a + b, 0);
  return { enrolled: add(counts), tooMany: add(counts.map((count) => Math.max(0, count - capacity))) };
}

/** The steps in which more enrollments of an engine went over the capacity. */
function overSteps(sections, capacity, last) {
  const tooMany = Array.from({ length: last + 1 }, (_, step) => totals(countsAt(sections, step), capacity).tooMany);
  return tooMany.flatMap((count, step) => (count > (tooMany[step - 1] ?? 0) ? [step] : []));
}

/** The classes that got more enrollments over the capacity in this step. */
const sectionsOver = (sections, capacity, step) =>
  sections.flatMap((_, section) => (overSteps([sections[section]], capacity, step).includes(step) ? [section] : []));

/** The next step with more enrollments over the capacity. After the last one comes the first one again. */
const nextOver = (steps, step) => steps.find((over) => over > step) ?? steps[0];

/**
 * The moment of a link such as ?run=1&step=37&class=23. A value that is missing or wrong becomes the one the page opens with:
 * the first run, its final result, and the first class that went over the capacity.
 */
function readMoment(search, recordings, capacity) {
  const values = new URLSearchParams(search);
  const number = (name, least, most) => {
    const text = values.get(name) ?? '';
    return /^\d{1,4}$/.test(text) && Number(text) >= least && Number(text) <= most ? Number(text) : undefined;
  };
  const run = (number('run', 1, recordings.length) ?? 1) - 1;
  const { naive } = recordings[run];
  const last = lastStep(recordings[run]);
  const [first] = overSteps(naive, capacity, last);
  const section = (number('class', 1, naive.length) ?? (sectionsOver(naive, capacity, first)[0] ?? 0) + 1) - 1;
  return { run, step: number('step', 0, last) ?? last, section };
}

/** The other way around: the address of a moment, without anything else that stood in the old address. */
const momentLink = (page, { run, step, section }) => `${page.split(/[?#]/)[0]}?run=${run + 1}&step=${step}&class=${section + 1}#replay`;

/**
 * The illustration of two students and one last seat. Times are percent of the track, not real times.
 * gap: how much later the second student presses the button.
 */
function raceForLastSeat(gap) {
  const [look, save] = [28, 18];
  const work = look + save;
  const late = gap >= work;
  const part = (kind, from, length) => ({ kind, from, length });
  const answered = Math.max(gap, work);
  return {
    naive: {
      late,
      end: gap + work,
      savedAt: late ? [work] : [work, gap + work],
      students: [
        [part('count', 0, look), part('save', look, save)],
        late ? [part('recount', gap, look), part('full', gap + look, save)] : [part('count', gap, look), part('over', gap + look, save)],
      ],
    },
    safe: {
      late,
      end: answered + save,
      savedAt: [work],
      students: [[part('take', 0, work)], [...(late ? [] : [part('wait', gap, work - gap)]), part('full', answered, save)]],
    },
  };
}

if (typeof module !== 'undefined') module.exports = { ENGINES, lastStep, countsAt, totals, overSteps, sectionsOver, nextOver, readMoment, momentLink, raceForLastSeat };
