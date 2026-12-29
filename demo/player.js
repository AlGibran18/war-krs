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

if (typeof module !== 'undefined') module.exports = { ENGINES, lastStep, countsAt, totals, overSteps, raceForLastSeat };
