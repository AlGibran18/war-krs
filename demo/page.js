// The replay. It has one state, and show() draws the wheel, the seats, and the numbers from the same counts of the same step.
const SECONDS = 0.25; // The recording has one value per class every 250 ms, and nothing in between is ever shown.
const replay = { run: 0, step: 0, section: 0, speed: 1, timer: 0 };

const current = () => DATA.recordings[replay.run];
const end = () => lastStep(current());
const countsOf = (step) => Object.fromEntries(ENGINES.map((engine) => [engine, countsAt(current()[engine], step)]));
/** All enrollments of the naive engine at a step, when a student counts only once per course. */
const onceAt = (step) => countsAt([current().naiveOnce], step)[0];
const put = (selector, text) => {
  for (const element of document.querySelectorAll(selector)) element.textContent = text;
};

function show() {
  const { run, step, section, timer } = replay;
  const last = end();
  const counts = countsOf(step);
  const final = countsOf(last);
  const time = `${format(step * SECONDS, 2)} ${T.seconds}`;
  const said = [];

  drawWheel($('#wheel canvas'), counts, section, DATA.capacity, { naive: T.naive, safe: T.safe, capacity: `${DATA.capacity} ${T.seats}` });
  drawSmallWheel($('#small-wheel canvas'), counts, DATA.capacity);
  for (const engine of ENGINES) {
    const { enrolled, tooMany } = totals(counts[engine], DATA.capacity);
    const over = tooMany ? `+${format(tooMany)} ${T.tooMany}` : T.none;
    drawGrid($(`#${engine}-seats`), engine, counts[engine], section, DATA.capacity);
    put(`#${engine}-total, #hub-${engine}`, format(enrolled));
    put(`#${engine}-over`, over);
    $(`#${engine}-over`).classList.toggle('none', !tooMany);
    put(`#${engine}-final`, `${T.final} ${run + 1}: ${format(totals(final[engine], DATA.capacity).enrolled)}`);
    const sentence = `${T.engines[engine]}: ${format(enrolled)} ${T.enrollments}, ${over}.`;
    $(`#${engine}-seats`).setAttribute('aria-label', sentence);
    said.push(sentence);
  }

  const { tooMany } = totals(counts.naive, DATA.capacity);
  put('#hub-time', time);
  put('#hub-over', tooMany ? `${T.naive} +${format(tooMany)}${$('#wheel').clientWidth < 340 ? '' : ` ${T.tooMany}`}` : '');
  const moment = [T.snapshot, time, `${T.step} ${step}/${last}`, ...(step === last ? [T.atEnd] : [])].join(' · ');
  put('.moment', moment);
  put('.chosen b', `${T.section} ${section + 1}.`);
  const seats = (engine) => `${counts[engine][section]} ${T.of} ${DATA.capacity}`;
  const chosen = `${T.naive} ${seats('naive')}, ${T.safe.toLowerCase()} ${seats('safe')}.`;
  put('.chosen span', chosen);

  // What happened over the capacity: in this step, and in the chosen class during the whole run.
  const { naive } = current();
  const over = overSteps(naive, DATA.capacity, last);
  const here = sectionsOver(naive, DATA.capacity, step).map((index) => index + 1);
  const news = here.length ? `${T.overHere} ${here.length > 1 ? T.sections : T.section.toLowerCase()} ${here.join(', ')}.` : '';
  put('#over-here', news || `${T.overSteps} ${over.length}.`);
  const times = overSteps([naive[section]], DATA.capacity, last).map((index) => format(index * SECONDS, 2));
  const ends = ENGINES.map((engine) => `${T[engine].toLowerCase()} ${final[engine][section]}`).join(', ');
  put('#class-more', `${T.atEnd}: ${ends}. ${times.length ? `${times.length > 1 ? T.wentOverSteps : T.wentOver} ${times.join(', ')}.` : T.neverOver}`);
  put('#once', format(onceAt(step)));
  put('#link-said', '');
  $('#link').hidden = true;

  $('#section').value = section + 1;
  $('#wheel').setAttribute('aria-valuenow', section + 1);
  for (const slider of [$('#wheel'), $('#section')]) slider.setAttribute('aria-valuetext', `${T.section} ${section + 1}. ${chosen}`);
  const slider = $('#time');
  slider.max = last;
  slider.value = step;
  slider.setAttribute('aria-valuetext', `${time}. ${said.join(' ')}`);
  const name = timer ? T.pause : step >= last ? T.again : T.play;
  if ($('#play').dataset.name !== name) {
    $('#play').dataset.name = name;
    $('#play').innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${timer ? 'M2 1h4v14H2zM10 1h4v14h-4z' : 'M3 1l12 7-12 7z'}"/></svg>${name}`;
  }
  return [`${moment}.`, ...said, news].join(' ').trim();
}

/** Shows a new state and says it to a screen reader. A playing recording is not said step by step. */
const showAndSay = () => put('#said', show());

function pause() {
  clearInterval(replay.timer);
  replay.timer = 0;
}

function goTo(step) {
  pause();
  replay.step = Math.max(0, Math.min(end(), step));
  showAndSay();
}

function play() {
  clearInterval(replay.timer);
  if (replay.step >= end()) replay.step = 0;
  replay.timer = setInterval(() => {
    replay.step += 1;
    if (replay.step < end()) return show();
    pause();
    showAndSay();
  }, (SECONDS * 1000) / replay.speed);
  show();
}

function toggle() {
  if (!replay.timer) return play();
  pause();
  showAndSay();
}

/** Goes to the next step in which a class went over the capacity, and chooses that class. */
function goToOver() {
  const { naive } = current();
  const step = nextOver(overSteps(naive, DATA.capacity, end()), replay.step);
  if (step === undefined) return;
  [replay.section] = sectionsOver(naive, DATA.capacity, step);
  goTo(step);
}

/** Copies the address of the shown moment. Where the browser refuses, the address is shown to be copied by hand. */
async function copyLink() {
  pause();
  show();
  const address = momentLink(location.href, replay);
  try {
    await navigator.clipboard.writeText(address);
    put('#link-said', T.copied);
  } catch {
    put('#link-said', T.copyByHand);
    $('#link').value = address;
    $('#link').hidden = false;
    $('#link').select();
  }
}

function choose(section) {
  if (section === replay.section || section < 0) return;
  replay.section = section;
  show();
}

// The timeline: the enrollments of both engines after every step. The handle of the slider is the shown step.
function drawChart() {
  const svg = $('#curve');
  const width = svg.clientWidth;
  const last = end();
  const lines = Object.fromEntries(ENGINES.map((engine) => [
    engine,
    Array.from({ length: last + 1 }, (_, step) => totals(countsAt(current()[engine], step), DATA.capacity).enrolled),
  ]));
  const once = Array.from({ length: last + 1 }, (_, step) => onceAt(step));
  const x = (step) => 8 + (step / last) * (width - 16);
  const y = (enrolled) => 148 - (enrolled / DATA.seats) * 128;
  const path = (line) => `M${line.map((enrolled, step) => `${x(step).toFixed(1)} ${y(enrolled).toFixed(1)}`).join('L')}`;
  const named = Math.round(last * 0.3);
  let ticks = '';
  for (let second = 0; second <= last * SECONDS; second += 5) {
    ticks += `<text x="${x(second / SECONDS)}" y="187" text-anchor="${second ? 'middle' : 'start'}">${second} ${T.short}</text>`;
  }
  svg.innerHTML = `<path d="M8 ${y(DATA.seats)}H${width - 8}" stroke="${COLORS.soft}" stroke-dasharray="3 4"/>
<text x="8" y="13">${format(DATA.seats)} ${T.seats}</text>
<path d="${path(lines.safe)}" fill="none" stroke="${COLORS.safe}" stroke-width="3"/>
<path d="${path(lines.naive)}" fill="none" stroke="${COLORS.naive}" stroke-width="3"/>
<path d="${path(once)}" fill="none" stroke="${COLORS.naive}" stroke-width="2.5" stroke-dasharray="7 5"/>
<text class="naive" x="${x(named) - 8}" y="${y(lines.naive[named]) - 9}" text-anchor="end">${T.naive}</text>
<text class="safe" x="${x(named) + 10}" y="${y(lines.safe[named]) + 20}">${T.safe}</text>
${overSteps(current().naive, DATA.capacity, last).map((step) => `<rect x="${x(step) - 4}" y="153" width="8" height="8" fill="${COLORS.hot}"/>`).join('')}${ticks}`;
}

const wheel = $('#wheel');
const sections = DATA.recordings[0].naive.length;
const pointWheel = (event) => {
  const box = wheel.getBoundingClientRect();
  choose(wheelSection(wheelShape(box.width, sections), event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2));
};
const moving = (point) => (event) => {
  if (event.buttons || event.pointerType === 'mouse') point(event);
};
wheel.onpointerdown = pointWheel;
wheel.onpointermove = moving(pointWheel);
wheel.onkeydown = (event) => {
  const { section } = replay;
  const to = { ArrowRight: section + 1, ArrowUp: section + 1, ArrowLeft: section - 1, ArrowDown: section - 1, Home: 0, End: sections - 1 }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  choose((to + sections) % sections);
};
for (const engine of ENGINES) {
  const canvas = $(`#${engine}-seats`);
  const point = (event) => {
    const box = canvas.getBoundingClientRect();
    choose(gridSection(event.clientX - box.left, box.width, sections));
  };
  canvas.onpointerdown = point;
  canvas.onpointermove = moving(point);
}

const keys = { k: toggle, j: () => goTo(replay.step - 1), l: () => goTo(replay.step + 1), n: goToOver };
$('#play').onclick = keys.k;
$('#back').onclick = keys.j;
$('#forward').onclick = keys.l;
$('#next-over').onclick = keys.n;
$('#copy').onclick = copyLink;
// Only while the focus is inside the replay, and never together with a key of the browser such as Ctrl+L.
$('#replay').onkeydown = (event) => {
  const work = keys[event.key.toLowerCase()];
  if (!work || event.target.id === 'link' || event.ctrlKey || event.altKey || event.metaKey || (event.repeat && work === toggle)) return;
  event.preventDefault();
  work();
};
$('#section').oninput = (event) => choose(Number(event.target.value) - 1);
$('#start').onclick = () => {
  $('#replay').scrollIntoView();
  if (!replay.timer) play();
  $('#play').focus({ preventScroll: true });
};
$('#time').oninput = (event) => goTo(Number(event.target.value));
for (const input of document.querySelectorAll('[name=speed]')) {
  input.onchange = () => {
    replay.speed = Number(input.value);
    if (replay.timer) play();
  };
}
for (const input of document.querySelectorAll('[name=run]')) {
  input.onchange = () => {
    replay.run = Number(input.value);
    drawChart();
    goTo(replay.step);
  };
}

function drawAll() {
  drawChart();
  show();
}

// Without a moment in the address, the page opens on the final result of the first run, like the headline.
// Browsers may keep the buttons of the last visit, so they are set again.
Object.assign(replay, readMoment(location.search, DATA.recordings, DATA.capacity));
for (const [name, value] of [['run', replay.run], ['speed', 1]]) $(`[name=${name}][value="${value}"]`).checked = true;
drawAll();
const watch = new ResizeObserver(drawAll);
watch.observe($('#curve'));
watch.observe(wheel);
document.fonts.ready.then(drawAll);
