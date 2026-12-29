// Draws the recording. The rest of the page is plain HTML.
let recording;
let time = 0;
let playing = false;
let speed = 1;
let pointedAt = -1;

// Seats: every engine has half of a circle, every class is a wedge with 20 rows of 2 seats.
const canvas = $('#seats');
const draw = canvas.getContext('2d');
const POPULAR = 5; // The rush sends most students to classes 1 to 5.
const GAP = 0.055;
const WEDGE = (Math.PI - 2 * GAP) / DATA.recordings[0].naive.length;
let size;

function measure() {
  const box = canvas.getBoundingClientRect();
  const density = Math.min(devicePixelRatio || 1, 3);
  canvas.width = box.width * density;
  canvas.height = box.height * density;
  draw.setTransform(density, 0, 0, density, 0, 0);
  const radius = box.width * 0.485;
  size = { width: box.width, height: box.height, x: box.width / 2, y: box.height * 0.515, radius, inner: radius * (box.width < 480 ? 0.51 : 0.425), outer: radius * 0.9 };
}

const angleOf = (engine, section) => -Math.PI / 2 + (engine ? 1 : -1) * (GAP + (section + 0.5) * WEDGE);

function placeOf(engine, section, seat) {
  const { radius, inner, outer, x, y } = size;
  const without = seat >= DATA.capacity;
  const depth = (outer - inner) / (DATA.capacity / 2);
  const distance = without ? radius * (0.945 + (seat - DATA.capacity) * 0.03) : inner + depth * ((seat >> 1) + 0.5);
  const angle = angleOf(engine, section) + (without ? 0 : (seat % 2 ? 1 : -1) * WEDGE * 0.235);
  const at = (d) => [x + d * Math.cos(angle), y + d * Math.sin(angle)];
  return { at, distance, size: without ? radius * 0.0125 : Math.min(distance * WEDGE * 0.2, depth * 0.41) };
}

function dots(places, color) {
  draw.beginPath();
  for (const [x, y, radius] of places) {
    draw.moveTo(x + radius, y);
    draw.arc(x, y, radius, 0, 7);
  }
  draw.fillStyle = color;
  draw.fill();
}

function drawSeats() {
  const { width, height, x, y, radius, inner, outer } = size;
  const moving = playing && !calm;
  const empty = [];
  const without = [];
  const rings = [];
  draw.clearRect(0, 0, width, height);
  if (pointedAt >= 0) {
    draw.fillStyle = COLORS.rule;
    for (const engine of [0, 1]) {
      const angle = angleOf(engine, pointedAt);
      draw.beginPath();
      draw.arc(x, y, outer + radius * 0.012, angle - WEDGE / 2, angle + WEDGE / 2);
      draw.arc(x, y, inner - radius * 0.008, angle + WEDGE / 2, angle - WEDGE / 2, true);
      draw.fill();
    }
  }
  for (const engine of [0, 1]) {
    const taken = [];
    const fresh = [];
    recording.moments[engine].forEach((times, section) => {
      for (let seat = 0; seat < Math.max(DATA.capacity, times.length); seat++) {
        const place = placeOf(engine, section, seat);
        const age = seat < times.length ? time - times[seat] : -1;
        const dot = [...place.at(place.distance), place.size];
        if (age >= -1e-6) {
          if (seat >= DATA.capacity) {
            without.push(dot);
            if (moving && age < 1.2) rings.push([dot, age / 1.2]);
          } else {
            taken.push(dot);
            if (moving && age < 0.5) fresh.push([dot[0], dot[1], dot[2] * (1.7 - age * 1.4)]);
          }
          continue;
        }
        if (seat < DATA.capacity) empty.push([dot[0], dot[1], dot[2] * 0.72]);
        if (moving && age > -0.4 && seat < times.length) {
          const start = inner * 0.93;
          taken.push([...place.at(start + (place.distance - start) * (1 + age / 0.4) ** 2), radius * 0.0045]);
        }
      }
    });
    dots([...taken, ...fresh], engine ? COLORS.safe : COLORS.naive);
  }
  dots(empty, COLORS.free);
  dots(without, COLORS.hot);
  draw.strokeStyle = COLORS.hot;
  draw.lineWidth = 2;
  for (const [[dotX, dotY, dotSize], part] of rings) {
    draw.globalAlpha = 1 - part;
    draw.beginPath();
    draw.arc(dotX, dotY, dotSize * (1 + part * 5.4), 0, 7);
    draw.stroke();
  }
  draw.globalAlpha = 1;
  const half = GAP + POPULAR * WEDGE;
  draw.strokeStyle = COLORS.soft;
  draw.lineWidth = 1.5;
  draw.beginPath();
  draw.arc(x, y, radius, -Math.PI / 2 - half, -Math.PI / 2 + half);
  draw.stroke();
  draw.fillStyle = COLORS.soft;
  draw.textAlign = 'center';
  draw.font = `500 ${Math.max(13, radius * 0.045)}px Archivo,"Segoe UI",sans-serif`;
  draw.fillText(canvas.dataset.popular, x, y - radius * 1.022);
}

// Timeline: the enrollments of both engines, and every one over the capacity.
function drawCurve() {
  const svg = $('#curve');
  const width = svg.clientWidth;
  const side = 8;
  const highest = DATA.seats * 1.05;
  const x = (moment) => side + (moment / recording.end) * (width - 2 * side);
  const y = (students) => 90 - (students / highest) * 78;
  const lines = recording.moments.map((sections) =>
    Array.from({ length: recording.steps + 1 }, (_, step) => totals(sections, DATA.capacity, step * STEP).enrolled),
  );
  const path = (line) => `M${line.map((students, step) => `${x(step * STEP)} ${y(students)}`).join('L')}`;
  const without = recording.moments[0].flatMap((times) => times.slice(DATA.capacity));
  const label = (line, moment, dx, dy, anchor, color, name) =>
    `<text x="${x(moment) + dx}" y="${y(line[Math.round(moment / STEP)]) + dy}" text-anchor="${anchor}" style="fill:${color};font-weight:600">${name}</text>`;
  let ticks = '';
  for (let second = 0; second <= recording.end; second += 5) {
    ticks += `<text x="${x(second)}" y="114" text-anchor="${second ? 'middle' : 'start'}">${second} ${T.short}</text>`;
  }
  svg.innerHTML = `<path d="M${side} ${y(DATA.seats)}H${width - side}" stroke="${COLORS.soft}" stroke-dasharray="3 5"/>
<text x="${side}" y="${y(DATA.seats) - 6}">${format(DATA.seats)} ${T.seats}</text>
<path d="${path(lines[1])}" fill="none" stroke="${COLORS.safe}" stroke-width="2.5"/>
<path d="${path(lines[0])}" fill="none" stroke="${COLORS.naive}" stroke-width="2.5"/>
${without.map((moment) => `<circle cx="${x(moment)}" cy="${y(totals(recording.moments[0], DATA.capacity, moment).enrolled)}" r="5" fill="${COLORS.hot}" stroke="${COLORS.paper}" stroke-width="2"/>`).join('')}
${label(lines[0], 3, -10, -4, 'end', COLORS.ink, T.naive)}${label(lines[1], 4.5, 10, 18, 'start', COLORS.primary, T.safe)}${ticks}`;
}

function show() {
  drawSeats();
  const [naive, safe] = recording.moments.map((sections) => totals(sections, DATA.capacity, time));
  $('#naive-total').textContent = format(naive.enrolled);
  $('#safe-total').textContent = format(safe.enrolled);
  const tooMany = naive.tooMany ? `+${format(naive.tooMany)} ${T.tooMany}` : '';
  $('#too-many').innerHTML = tooMany.replace(' ', ' <br>');
  $('#clock').textContent = `${format(time, 1)} ${T.seconds}`;
  $('#time').value = time;
  $('#time').setAttribute('aria-valuetext', `${format(time, 1)} ${T.seconds}. ${T.naive} ${format(naive.enrolled)} ${tooMany}. ${T.safe} ${format(safe.enrolled)}.`);
}

function label() {
  const icon = playing ? 'M2 1h4v14H2zM10 1h4v14h-4z' : 'M3 1l12 7-12 7z';
  const name = playing ? T.pause : time >= recording.end ? T.again : T.play;
  $('#play').innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${icon}"/></svg>${name}`;
}

function stop() {
  playing = false;
  label();
  show();
}

function play() {
  if (time >= recording.end) time = 0;
  playing = true;
  label();
  let last = performance.now();
  requestAnimationFrame(function next(now) {
    if (!playing) return;
    // A hidden tab gets no frames. Do not jump ahead when it comes back.
    time = Math.min(recording.end, time + (Math.min(100, Math.max(0, now - last)) / 1000) * speed);
    last = now;
    if (time >= recording.end) return stop();
    show();
    requestAnimationFrame(next);
  });
}

function choose(run) {
  playing = false;
  recording = readRecording(DATA.recordings[run]);
  $('#time').max = recording.end;
  $('#time').step = STEP;
  $('[data-naive]').textContent = format(totals(recording.moments[0], DATA.capacity, recording.end).enrolled);
  time = calm ? recording.end : 0;
}

$('#play').onclick = () => (playing ? stop() : play());
$('#time').oninput = (event) => {
  time = Number(event.target.value);
  stop();
};
for (const input of document.querySelectorAll('[name=speed]')) input.onchange = () => (speed = Number(input.value));
for (const input of document.querySelectorAll('[name=run]')) {
  input.onchange = () => {
    choose(Number(input.value));
    drawCurve();
    if (calm) stop();
    else play();
  };
}

function showTip(tip, event, html, width) {
  const box = tip.parentElement.getBoundingClientRect();
  tip.hidden = false;
  tip.innerHTML = html;
  tip.style.left = `${Math.max(0, Math.min(box.width - width, event.clientX - box.left + 14))}px`;
  tip.style.top = `${event.clientY - box.top + 14}px`;
}

canvas.onpointermove = (event) => {
  const box = canvas.getBoundingClientRect();
  const x = event.clientX - box.left - size.x;
  const y = event.clientY - box.top - size.y;
  const distance = Math.hypot(x, y);
  const section = Math.floor((Math.atan2(Math.abs(x), -y) - GAP) / WEDGE);
  const inside = distance > size.inner && distance < size.radius && section >= 0 && section < recording.moments[0].length;
  pointedAt = inside ? section : -1;
  $('#tip').hidden = !inside;
  if (inside) {
    const [naive, safe] = recording.moments.map((sections) => countUntil(sections[section], time));
    showTip($('#tip'), event, `<b>${T.section} ${section + 1}</b>${T.naive} ${naive} ${T.of} ${DATA.capacity}<br>${T.safe} ${safe} ${T.of} ${DATA.capacity}`, 150);
  }
  if (!playing) show();
};
canvas.onpointerleave = () => {
  pointedAt = -1;
  $('#tip').hidden = true;
  if (!playing) show();
};

function drawAll() {
  measure();
  drawCurve();
  show();
}

choose(0);
label();
drawAll();
new ResizeObserver(drawAll).observe($('#arena'));
document.fonts.ready.then(drawAll);
if (!calm) setTimeout(() => time === 0 && !playing && play(), 700);
