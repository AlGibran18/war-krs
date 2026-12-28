// The recording, without anything visible. page.js draws it, and the tests check it.
const STEP = 0.25;
const ENGINES = ['naive', 'safe'];

/**
 * recording: { naive, safe }, each a list of sections, each a list of enrolled students per step of 250 ms.
 * Returns the moment of every enrollment. The enrollments of one step are spread over it, only to look smooth.
 */
function readRecording(recording) {
  const steps = Math.max(...ENGINES.map((engine) => recording[engine][0].length));
  const moments = ENGINES.map((engine) =>
    recording[engine].map((enrolled) => {
      const times = [];
      let before = 0;
      enrolled.forEach((now, step) => {
        for (let i = before; i < now; i++) times.push((step + (i - before + 1) / (now - before)) * STEP);
        before = now;
      });
      return times;
    }),
  );
  return { end: steps * STEP, steps, moments };
}

const countUntil = (times, moment) => times.filter((time) => time <= moment + 1e-6).length;

/** The enrolled students of one engine at one moment, and how many of them have no seat. */
function totals(sections, capacity, moment) {
  let enrolled = 0;
  let withoutSeat = 0;
  for (const times of sections) {
    const taken = countUntil(times, moment);
    enrolled += taken;
    withoutSeat += Math.max(0, taken - capacity);
  }
  return { enrolled, withoutSeat };
}

if (typeof module !== 'undefined') module.exports = { STEP, readRecording, countUntil, totals };
