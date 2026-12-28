// The two parts that explain the engines: the race for the last seat, and the way of one enrollment.
const HOT = { fill: '#2a3bc4', stroke: '#7fe0ff' };
const COLD = { fill: '#17227a', stroke: '#4552ad' };

let head = 100; // How much of the race has happened, in percent of the track.
let racing = false;

function drawRace() {
  const race = raceForLastSeat(Number($('#gap').value));
  for (const engine of ENGINES) {
    const { students, savedAt, end, late } = race[engine];
    const article = $(`#race-${engine}`);
    article.querySelectorAll('.track').forEach((track, i) => {
      track.innerHTML = students[i]
        .filter(({ from }) => from < head)
        .map(({ kind, from, length }) => {
          const seen = Math.min(length, head - from);
          const name = kind === 'wait' && length < 18 ? '' : T.race[kind];
          return `<i class="${kind}" style="left:${from}%;width:${seen}%">${seen >= length * 0.8 ? name : ''}</i>`;
        })
        .join('');
      if (racing) track.innerHTML += `<div class="head" style="left:${head}%"></div>`;
    });
    const taken = DATA.capacity - 1 + savedAt.filter((moment) => moment <= head).length;
    article.querySelector('header b').textContent = taken;
    article.classList.toggle('bad', taken > DATA.capacity);
    // Changes only at the end, so that a screen reader says it once.
    const result = head >= end ? T.race[`${engine}${late ? 'Late' : 'Close'}`] : '';
    const line = article.querySelector('.result');
    if (line.textContent !== result) line.textContent = result;
  }
}

$('#gap').oninput = () => {
  racing = false;
  head = 100;
  drawRace();
};
$('#race').onclick = () => {
  if (calm) return drawRace();
  racing = true;
  head = 0;
  const start = performance.now();
  requestAnimationFrame(function next(now) {
    if (!racing) return;
    head = Math.min(100, Math.max(0, now - start) / 32);
    if (head >= 100) racing = false;
    drawRace();
    if (racing) requestAnimationFrame(next);
  });
};
drawRace();

// The way of one enrollment: which parts work in each step.
const WAYS = [['student', 'app', 'redis'], ['redis', 'app', 'student'], ['student', 'app', 'postgres'], ['app', 'postgres'], ['postgres', 'app', 'student']];
const stepButtons = [...document.querySelectorAll('#steps button')];
let step = 2;
let mapSeen = false;
let mapFrame;

function drawMap() {
  const svg = $('#map');
  const width = svg.clientWidth;
  const small = width < 620;
  const boxWidth = small ? Math.min(150, width * 0.44) : Math.min(270, width * 0.27);
  const boxHeight = small ? 82 : 104;
  const [left, middle, right] = [boxWidth / 2 + 1, width / 2, width - boxWidth / 2 - 1];
  const at = small
    ? { student: [middle, 46], app: [middle, 196], redis: [left, 346], postgres: [right, 346] }
    : { student: [left, 150], app: [middle, 150], redis: [right, 58], postgres: [right, 242] };
  const way = WAYS[step];
  const line = (a, b) => {
    const used = way.some((part, i) => (part === a && way[i + 1] === b) || (part === b && way[i + 1] === a));
    return `<path d="M${at[a]}L${at[b]}" stroke="${(used ? HOT : COLD).stroke}" stroke-width="${used ? 4 : 2}"/>`;
  };
  svg.setAttribute('height', small ? 400 : 300);
  svg.innerHTML = `${line('student', 'app')}${line('app', 'redis')}${line('app', 'postgres')}
<circle r="9" fill="#fff" stroke="#0f175a" stroke-width="3"/>
${Object.entries(at)
  .map(([part, [x, y]]) => {
    const { fill, stroke } = way.includes(part) ? HOT : COLD;
    const [name, about] = T.parts[part];
    return `<rect x="${x - boxWidth / 2}" y="${y - boxHeight / 2}" width="${boxWidth}" height="${boxHeight}" rx="12" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
<text class="name" x="${x}" y="${y - 3}" font-size="${small ? 18 : 22}">${name}</text><text x="${x}" y="${y + 21}" font-size="${small ? 13 : 16}">${about}</text>`;
  })
  .join('')}`;

  const dot = svg.querySelector('circle');
  const place = (part) => {
    const i = Math.min(way.length - 2, Math.floor(part * (way.length - 1)));
    const rest = part * (way.length - 1) - i;
    const [from, to] = [at[way[i]], at[way[i + 1]]];
    dot.setAttribute('cx', from[0] + (to[0] - from[0]) * rest);
    dot.setAttribute('cy', from[1] + (to[1] - from[1]) * rest);
  };
  cancelAnimationFrame(mapFrame);
  place(0.5 / (way.length - 1));
  if (calm || !mapSeen) return;
  const start = performance.now();
  mapFrame = requestAnimationFrame(function next(now) {
    place((Math.max(0, now - start) % 2600) / 2600);
    mapFrame = requestAnimationFrame(next);
  });
}

stepButtons.forEach((button, i) => {
  button.onclick = () => {
    step = i;
    stepButtons.forEach((other, j) => other.setAttribute('aria-pressed', j === i));
    $('#explain').innerHTML = T.steps[i];
    drawMap();
  };
});
new ResizeObserver(drawMap).observe($('#steps'));
// The dot moves only while someone can see it.
new IntersectionObserver(([entry]) => {
  mapSeen = entry.isIntersecting;
  drawMap();
}).observe($('#map'));
