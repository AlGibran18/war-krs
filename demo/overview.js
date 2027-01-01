// The two lecture halls. The numbers come from the report, and the movement is an illustration.
const { naive, safe } = DATA.rushes;
const RUSHES = { naive, safe };
const PER_ROW = DATA.capacity / ROWS;
const TIMES = timetable(naive.length);
const WHOLE = TIMES.at(-1).start + TIMES.at(-1).time;
const FULLEST = fullestRush(naive);
const JOIN_TIME = 4600; // Milliseconds of the rush that the visitor joins, for a progress of 1.
const DIM_TIME = 1100;
const SWAY_TIME = 4; // Seconds. The movement after the end stops by itself.

// kind: all rushes in a row, one that the visitor chose, or the one that the visitor joins.
// elapsed counts only while all rushes play, so joining cannot change what has been counted.
const state = { kind: 'all', elapsed: 0, rush: 0, progress: 0, moving: false, light: 0, sway: 0, seen: false, asked: false };
const halls = Object.fromEntries(ENGINES.map((engine) => [engine, $(`#${engine}-hall`)]));
const ticks = [...document.querySelectorAll('.pick i')];
const write = (element, text) => {
  if (element.textContent !== text) element.textContent = text;
};

const joined = () => state.kind === 'join';
const position = () => rushAt(TIMES, state.elapsed);
const settled = () => state.progress >= DONE;
const moves = () => state.moving || (!calm && settled() && (state.light < 1 || state.sway < SWAY_TIME));

/** The plan belongs to the rush. The same late students come to both halls. */
let plan = { key: '' };
function plans() {
  const key = `${state.kind === 'join'} ${state.rush}`;
  if (plan.key === key) return plan;
  const late = Math.max(1, withoutSeat(naive[state.rush], DATA.capacity));
  plan = { key };
  for (const engine of ENGINES) {
    plan[engine] = seating(state.rush, { students: joined() ? DATA.capacity : Math.min(DATA.capacity, RUSHES[engine][state.rush]), capacity: DATA.capacity, perRow: PER_ROW, late, joined: joined() });
  }
  return plan;
}

/** The result of a hall in words, and whether somebody has no seat. */
function result(engine) {
  if (joined()) {
    if (state.progress < 0.82) return ['', T.joining];
    return engine === 'naive' ? ['over', T.joinedNaive] : ['', T.joinedSafe];
  }
  if (state.progress < COUNTED) return ['', T.open];
  const students = RUSHES[engine][state.rush];
  const over = withoutSeat(students, DATA.capacity);
  return [over ? 'over' : '', `${format(students)} ${T.accepted}, ${over ? `${format(over)} ${T.without}` : T.seated}`];
}

function show() {
  const { counted } = position();
  const shown = plans();
  for (const engine of ENGINES) {
    drawHall(halls[engine], engine, {
      plan: shown[engine],
      progress: state.progress,
      accepted: joined() ? engine === 'naive' : withoutSeat(RUSHES[engine][state.rush], DATA.capacity) > 0,
      perRow: PER_ROW,
      light: state.light,
      sway: calm ? 0 : state.sway,
      words: joined() ? T.you : undefined,
    });
    const count = rushesOver(RUSHES[engine], DATA.capacity, counted);
    write($(`#${engine}-count`), format(count));
    $(`#${engine}-count`).parentElement.parentElement.classList.toggle('bad', count > 0);
    const [kind, text] = result(engine);
    write($(`#${engine}-now`), text);
    $(`#${engine}-now`).parentElement.classList.toggle('over', kind === 'over');
    halls[engine].setAttribute('aria-label', `${T.halls[engine]} ${text}.`);
  }
  ticks.forEach((tick, rush) => {
    const kind = rush < counted ? (withoutSeat(naive[rush], DATA.capacity) ? 'over' : 'kept') : '';
    const name = `${kind}${!joined() && rush === state.rush ? ' here' : ''}`;
    if (tick.className !== name) tick.className = name;
  });
  const place = `${T.rush} ${format(state.rush + 1)} ${T.of} ${format(naive.length)}`;
  write($('#rush-at'), joined() ? T.joinedAt : place);
  const worst = !joined() && settled() && position().ended && state.rush === FULLEST;
  $('#worst').hidden = !worst;
  // These numbers count all rushes. Next to the one that the visitor joined, they would look like its result.
  $('.rooms').classList.toggle('joined', joined());
  $('#rush').value = state.rush + 1;
  $('#rush').setAttribute('aria-valuetext', `${place}. ${worst ? `${$('#worst').textContent}. ` : ''}${sentences()}`);
  write($('#rush-play'), state.moving ? T.pause : position().ended ? T.again : T.play);
  $('#join-why').hidden = !(joined() && settled());
}

const sentences = () => ENGINES.map((engine) => `${T.engines[engine]}: ${result(engine)[1]}.`).join(' ');
const say = (text) => write($('#rush-said'), text);

/** Changes what is shown, and starts at the beginning of a movement. */
function set(change) {
  Object.assign(state, { light: calm ? 1 : 0, sway: 0 }, change);
  wake();
}

/** After the last rush, the fullest one stays. */
function finish() {
  set({ kind: 'all', elapsed: WHOLE, rush: FULLEST, progress: DONE, moving: false });
  if (state.asked) say(`${ENGINES.map((engine) => `${T.engines[engine]}: ${$(`#${engine}-count`).textContent} ${T.counted}.`).join(' ')} ${$('#rush-at').textContent}: ${$('#worst').textContent}.`);
}

function advance(passed) {
  if (!state.moving) {
    state.light = Math.min(1, state.light + passed / DIM_TIME);
    state.sway += passed / 1000;
    return;
  }
  if (joined()) {
    state.progress = Math.min(DONE, state.progress + passed / JOIN_TIME);
    if (!settled()) return;
    state.moving = false;
    say(sentences());
    return;
  }
  state.elapsed += passed;
  const { rush, progress, ended } = position();
  // Without movement, every rush shows only its result.
  Object.assign(state, { rush, progress: calm ? DONE : progress });
  if (ended) finish();
}

let frame;
let last;
/** Draws now, and goes on only while something moves and somebody can see it. */
function wake() {
  show();
  if (frame || !moves() || !state.seen) return;
  last = undefined;
  frame = requestAnimationFrame(function next(now) {
    frame = undefined;
    if (!state.seen) return;
    // A slow frame may not skip a part of the movement.
    advance(Math.min(60, now - (last ?? now)));
    last = now;
    show();
    if (moves()) frame ??= requestAnimationFrame(next);
  });
}

$('#rush-play').onclick = () => {
  if (state.moving) return set({ moving: false });
  state.asked = true;
  say('');
  if (joined() && !settled()) return set({ moving: true });
  const elapsed = position().ended ? 0 : state.elapsed;
  const { rush, progress } = rushAt(TIMES, elapsed);
  set({ kind: 'all', elapsed, rush, progress: calm ? DONE : progress, moving: true });
};
$('#join').onclick = () => {
  say('');
  set({ kind: 'join', progress: calm ? DONE : 0, moving: !calm });
  if (calm) say(sentences());
  $('.rooms').scrollIntoView({ block: 'nearest' });
};
// Choosing a rush looks back at the finished result, so all rushes are counted.
const choose = (rush) => set({ kind: 'one', elapsed: WHOLE, rush: Math.max(0, Math.min(naive.length - 1, rush)), progress: DONE, moving: false });
$('#rush').oninput = (event) => choose(Number(event.target.value) - 1);
for (const [id, way] of [['#rush-back', -1], ['#rush-next', 1]]) {
  $(id).onclick = () => {
    choose(state.rush + way);
    say(`${$('#rush-at').textContent}. ${sentences()}`);
  };
}

new IntersectionObserver(([entry]) => {
  state.seen = entry.isIntersecting;
  if (state.seen) wake();
}).observe($('.rooms'));
new ResizeObserver(show).observe($('.rooms'));
document.fonts.ready.then(show);

if (calm) finish();
else set({ moving: true });
