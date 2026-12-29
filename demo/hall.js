// Draws one lecture hall: 4 rows of seats, and one person for every student of the fullest class.
const ROWS = 4;
const WALK = 0.2; // How long a student walks to a seat, as progress of the rush.

/** Prepares a canvas for sharp lines and returns its pen and its size. */
function open(canvas) {
  const density = Math.min(devicePixelRatio || 1, 2);
  const [width, height] = [canvas.clientWidth, canvas.clientHeight];
  const size = [Math.round(width * density), Math.round(height * density)];
  if (canvas.width !== size[0] || canvas.height !== size[1]) [canvas.width, canvas.height] = size;
  const pen = canvas.getContext('2d');
  pen.setTransform(density, 0, 0, density, 0, 0);
  return { pen, width, height };
}

/** The place of a seat, and the size of a person there. The rows bend, and the back rows are higher and smaller. */
function seatPlace({ width, height }, row, column, perRow) {
  const scale = 1 - 0.115 * row;
  const angle = (column - (perRow - 1) / 2) * 0.105;
  return { x: width / 2 + Math.sin(angle) * width * 0.93 * scale, y: height * (0.7 - 0.145 * row) + (1 - Math.cos(angle)) * width * 0.3, size: width * 0.066 * scale };
}

function person(pen, x, y, size, color, standing) {
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(x, y - size * 0.92, size * 0.27, 0, 7);
  pen.fill();
  pen.beginPath();
  pen.roundRect(x - size * 0.38, y - size * 0.6, size * 0.76, size * (standing ? 1.35 : 0.8), [size * 0.34, size * 0.34, size * 0.1, size * 0.1]);
  pen.fill();
}

function glow(pen, x, y, radius, color, strength) {
  const light = pen.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, `${color}${Math.round(strength * 255).toString(16).padStart(2, '0')}`);
  light.addColorStop(1, 'transparent');
  pen.fillStyle = light;
  pen.fillRect(x - radius, y - radius, 2 * radius, 2 * radius);
}

/** A name above a person, with a small arrow. */
function label(pen, x, y, width, text) {
  const size = Math.max(14, width * 0.034);
  pen.font = `700 ${size}px Archivo,"Segoe UI",sans-serif`;
  const wide = pen.measureText(text).width + size * 1.3;
  pen.fillStyle = COLORS.ink;
  pen.beginPath();
  pen.roundRect(x - wide / 2, y - size * 0.95, wide, size * 1.75, size * 0.45);
  pen.fill();
  pen.beginPath();
  pen.moveTo(x - size * 0.4, y + size * 0.7);
  pen.lineTo(x + size * 0.4, y + size * 0.7);
  pen.lineTo(x, y + size * 1.2);
  pen.fill();
  pen.fillStyle = COLORS.paper;
  pen.textAlign = 'center';
  pen.fillText(text, x, y + size * 0.3);
}

const slowDown = (part) => 1 - (1 - part) ** 3;

/** The hall with its rows and the students who already sit. */
function drawRows(pen, box, engine, taken, perRow) {
  const { width, height } = box;
  const wall = pen.createLinearGradient(0, 0, 0, height);
  wall.addColorStop(0, COLORS.wall);
  wall.addColorStop(1, COLORS.floor);
  pen.fillStyle = wall;
  pen.fillRect(0, 0, width, height);
  for (const lamp of [0.2, 0.5, 0.8]) glow(pen, width * lamp, 0, width * 0.3, engine === 'safe' ? COLORS.safe : COLORS.lamp, 0.25);

  for (let row = ROWS - 1; row >= 0; row--) {
    const edge = [];
    for (let column = -1.6; column <= perRow + 0.6; column += 0.4) edge.push(seatPlace(box, row, column, perRow));
    const { size } = edge[0];
    const rail = (down, color, thick) => {
      pen.beginPath();
      for (const { x, y } of edge) pen.lineTo(x, y + size * down);
      pen.strokeStyle = color;
      pen.lineWidth = size * thick;
      pen.stroke();
    };
    pen.beginPath();
    pen.moveTo(-9, height + 9);
    for (const { x, y } of edge) pen.lineTo(x, y + size * 0.22);
    pen.lineTo(width + 9, height + 9);
    pen.fillStyle = COLORS[`tier-${'abcd'[row]}`];
    pen.fill();
    for (let column = 0; column < perRow; column++) {
      const { x, y } = seatPlace(box, row, column, perRow);
      pen.fillStyle = COLORS.chair;
      pen.beginPath();
      pen.roundRect(x - size * 0.46, y - size * 0.78, size * 0.92, size, size * 0.2);
      pen.fill();
      if (taken.has(row * perRow + column)) person(pen, x, y, size, COLORS[engine]);
    }
    rail(0.3, COLORS.rail, 0.2);
    rail(0.46, `${COLORS.wall}80`, 0.13);
  }
}

/** The dark hall with one beam of light for every student without a seat. */
function dim(pen, { width, height }, places, size, strength) {
  pen.globalAlpha = 0.66 * strength;
  pen.fillStyle = COLORS.night;
  pen.fillRect(0, 0, width, height);
  pen.globalAlpha = strength;
  for (const x of places) {
    const top = width / 2 + (x - width / 2) * 0.55;
    const beam = pen.createLinearGradient(0, 0, 0, height);
    beam.addColorStop(0, `${COLORS.beam}0d`);
    beam.addColorStop(1, `${COLORS['beam-end']}6b`);
    pen.fillStyle = beam;
    pen.beginPath();
    pen.moveTo(top - size * 0.12, 0);
    pen.lineTo(top + size * 0.12, 0);
    pen.lineTo(x + size * 0.85, height);
    pen.lineTo(x - size * 0.85, height);
    pen.fill();
  }
  pen.globalAlpha = 1;
}

/**
 * plan: what seating() returned. progress: how much of the rush has happened. accepted: whether the late students were accepted.
 * light: how far the hall has been dimmed, from 0 to 1. sway: the small movement of somebody who has to stand.
 * words: the labels of the visitor, when the visitor joined.
 */
function drawHall(canvas, engine, { plan, progress, accepted, perRow, light = 0, sway = 0, words }) {
  const box = open(canvas);
  const { pen, width, height } = box;
  const walked = (student) => (progress - student.at) / WALK;
  drawRows(pen, box, engine, new Set(plan.seated.filter((student) => walked(student) >= 1).map(({ seat }) => seat)), perRow);

  for (const student of plan.seated) {
    const part = walked(student);
    if (part <= 0 || part >= 1) continue;
    const way = slowDown(part);
    const goal = seatPlace(box, Math.floor(student.seat / perRow), student.seat % perRow, perRow);
    const start = { x: width * student.from, y: height * 1.15 };
    person(pen, start.x + (goal.x - start.x) * way, start.y + (goal.y - start.y) * way - Math.sin(way * Math.PI) * height * 0.06, goal.size * (1.5 - 0.5 * way), COLORS[engine]);
  }

  const size = width * 0.078;
  const places = plan.late.map((_, i) => width / 2 + (i - (plan.late.length - 1) / 2) * size * 1.75);
  if (accepted && light) dim(pen, box, places, size, light);
  if (accepted) plan.late.forEach((student, i) => glow(pen, places[i], height * 0.93, size * 2.1, COLORS.hot, 0.35 * Math.min(1, Math.max(0, walked(student)))));

  plan.late.forEach((student, i) => {
    const part = walked(student);
    if (part <= 0) return;
    if (accepted) {
      const way = slowDown(Math.min(1, part));
      const x = width * student.from + (places[i] - width * student.from) * way;
      const y = height * (1.2 - 0.285 * way) + Math.sin(sway * 2.4 + i * 1.7) * size * 0.04;
      pen.fillStyle = `${COLORS.paper}66`;
      pen.beginPath();
      pen.ellipse(x, y + size * 0.78, size * 0.55, size * 0.13, 0, 0, 7);
      pen.fill();
      person(pen, x, y, size, COLORS.hot, true);
      if (words) label(pen, x, y - size * 1.85, width, way > 0.9 ? words.accepted : words.you);
      return;
    }
    // Refused at once: comes, turns around, and leaves.
    const way = words ? (progress - student.at) / 0.48 : part;
    if (way >= 1) return;
    const y = height * (1.2 - (words ? 0.285 : 0.24) * Math.sin(way * Math.PI));
    pen.globalAlpha = 0.75;
    person(pen, places[i], y, size, words ? COLORS.ink : COLORS.away, true);
    pen.globalAlpha = 1;
    if (words) label(pen, places[i], y - size * 1.85, width, way > 0.3 ? words.refused : words.you);
  });
}
