// The 100 rushes of the lecture halls, without anything visible. The other scripts draw them, and the tests check them.
const DONE = 1.12; // The progress of a rush: 0 is an empty hall, and from here on everybody stands still.
const COUNTED = 0.9; // From here on, a rush is counted and its result has a name.
const FIRST = 3600; // Milliseconds of the first rush for a progress of 1. Each following one is shorter.
const QUICK = 300; // Below this length a rush shows only its end, for a fixed time.
const QUICK_TIME = 85;

/** The students over the capacity of the fullest class. They have no seat. */
const withoutSeat = (students, capacity) => Math.max(0, students - capacity);

/** How many of the first rushes had a student without a seat. */
const rushesOver = (rushes, capacity, counted) => rushes.slice(0, counted).filter((students) => withoutSeat(students, capacity)).length;

/** The rush with the most students in one class. The first one, if several have as many. */
const fullestRush = (rushes) => rushes.indexOf(Math.max(...rushes));

/** When every rush starts, and how fast it goes. */
function timetable(count) {
  let start = 0;
  return Array.from({ length: count }, (_, rush) => {
    const slow = FIRST * 0.6 ** rush;
    const part = slow < QUICK ? { start, from: COUNTED, time: QUICK_TIME } : { start, from: 0, time: slow * DONE };
    start += part.time;
    return part;
  });
}

/** What is shown after some time: the rush, its progress, and how many rushes are counted. */
function rushAt(table, elapsed) {
  const rush = table.findLastIndex(({ start }) => start <= elapsed);
  const { start, from, time } = table[rush];
  const progress = Math.min(DONE, from + ((elapsed - start) / time) * (DONE - from));
  const ended = elapsed >= table.at(-1).start + table.at(-1).time;
  return { rush, progress, ended, counted: progress >= COUNTED ? rush + 1 : rush };
}

/** Random numbers that are the same at every visit. */
const dice = (seed) => () => {
  seed = (Math.imul(seed ^ (seed >>> 15), 1 | seed) + 0x6d2b79f5) | 0;
  return ((seed ^ (seed >>> 14)) >>> 0) / 4294967296;
};

/**
 * Who sits where, and when they come. Only the number of students is measured, so this order is an illustration.
 * late: the students who come when every seat is taken. When the visitor joins, it is the visitor alone.
 */
function seating(rush, { students, capacity, perRow, late, joined }) {
  const random = dice(rush * 977 + 13);
  const seats = Array.from({ length: capacity }, (_, seat) => ({ seat, order: random() * 3 - Math.floor(seat / perRow) * 0.5 }));
  return {
    seated: seats.sort((a, b) => a.order - b.order).slice(0, students).map(({ seat }, i) => ({ seat, at: 0.03 + (0.6 * i) / capacity, from: random() * 1.3 - 0.15 })),
    late: joined ? [{ at: 0.6, from: 0.5 }] : Array.from({ length: late }, (_, i) => ({ at: 0.68 + i * 0.045, from: 0.2 + random() * 0.6 })),
  };
}

if (typeof module !== 'undefined') module.exports = { DONE, COUNTED, withoutSeat, rushesOver, fullestRush, timetable, rushAt, seating };
