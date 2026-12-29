// The wheel: one segment per class, clockwise from class 1. The outer ring is the naive engine, the inner ring the safe one.
// Both rings have 20 rows of 2 seats with the same height, so a class at the same angle can be compared.
const RINGS = { naive: [0.645, 0.87], safe: [0.385, 0.61] };
const HIGHLIGHT = [0.375, 0.925];

/** Sizes and angles of a wheel. On a small one the labels need more room: a wider gap at the top and slightly smaller rings. */
function wheelShape(side, sections) {
  const radius = side / 2;
  const small = radius < 200;
  const gap = ((small ? 31 : 24) * Math.PI) / 180;
  const ring = (engine) => RINGS[engine].map((part) => part * radius * (small ? 0.975 : 1));
  return { radius, small, sections, ring, start: -Math.PI / 2 + gap / 2, wedge: (2 * Math.PI - gap) / sections };
}

/** The place of a seat: two seats per row, filled from the inside to the outside. */
function wheelSeat({ ring, start, wedge }, engine, section, seat, capacity) {
  const [inner, outer] = ring(engine);
  const row = (outer - inner) / (capacity / 2);
  const from = start + (section + (seat % 2) / 2) * wedge;
  return { radius: inner + Math.floor(seat / 2) * row, row, from, to: from + wedge / 2, right: seat % 2 === 1 };
}

/** The class at a point, measured from the center, or -1. */
function wheelSection({ radius, start, wedge, sections }, x, y) {
  const distance = Math.hypot(x, y) / radius;
  const section = Math.floor(((Math.atan2(y, x) - start + 4 * Math.PI) % (2 * Math.PI)) / wedge);
  return distance > HIGHLIGHT[0] && distance < 1 && section < sections ? section : -1;
}

/** Prepares a canvas for sharp lines and puts the zero point in its center. */
function wheelCanvas(canvas) {
  const side = Math.floor(canvas.parentElement.clientWidth);
  const density = devicePixelRatio || 1;
  canvas.style.width = `${side}px`;
  canvas.width = canvas.height = Math.round(side * density);
  const draw = canvas.getContext('2d');
  draw.setTransform(density, 0, 0, density, (side / 2) * density, (side / 2) * density);
  return { side, draw };
}

/** Adds a piece of a ring to the path. left and right are the free pixels at its sides. */
function wheelTile(draw, inner, outer, from, to, left = 0, right = left) {
  draw.moveTo(outer * Math.cos(from + left / outer), outer * Math.sin(from + left / outer));
  draw.arc(0, 0, outer, from + left / outer, to - right / outer);
  draw.arc(0, 0, inner, to - right / inner, from + left / inner, true);
  draw.closePath();
}

/** The same for one seat, with straight edges: the curve would differ by a tenth of a pixel, and 4,000 curves are slow. */
function wheelBlock(draw, inner, outer, from, to, left, right) {
  const corner = (radius, angle) => [radius * Math.cos(angle), radius * Math.sin(angle)];
  draw.moveTo(...corner(outer, from + left / outer));
  draw.lineTo(...corner(outer, to - right / outer));
  draw.lineTo(...corner(inner, to - right / inner));
  draw.lineTo(...corner(inner, from + left / inner));
  draw.closePath();
}

function wheelPaint(draw, color, path) {
  draw.beginPath();
  path();
  draw.fillStyle = color;
  draw.fill();
}

function wheelCapacity(draw, { start, wedge, sections }, radius, width) {
  draw.beginPath();
  draw.arc(0, 0, radius, start, start + wedge * sections);
  draw.strokeStyle = COLORS.ink;
  draw.lineWidth = width;
  draw.stroke();
}

/** counts: { naive, safe }, each the enrollments per class. picked: the chosen class, or -1. */
function drawWheel(canvas, counts, picked, capacity, words) {
  const { side, draw } = wheelCanvas(canvas);
  const shape = wheelShape(side, counts.naive.length);
  const { radius, small, start, wedge } = shape;
  const segment = (section) => [start + section * wedge, start + (section + 1) * wedge];
  const [outside, middle] = radius > 220 ? [1.5, 0.8] : [1, 0.5];
  const text = (part, least) => `${Math.max(radius < 160 ? 11 : least, radius * part)}px Archivo,"Segoe UI",sans-serif`;
  draw.textAlign = 'center';
  draw.textBaseline = 'middle';

  if (picked >= 0) wheelPaint(draw, COLORS.rule, () => wheelTile(draw, radius * HIGHLIGHT[0], radius * HIGHLIGHT[1], ...segment(picked)));
  for (const engine of ENGINES) {
    const [inner, outer] = shape.ring(engine);
    const seat = (section, number, below, height) => {
      const place = wheelSeat(shape, engine, section, number, capacity);
      const bottom = place.radius + below * place.row;
      wheelBlock(draw, bottom, bottom + height * place.row, place.from, place.to, place.right ? middle : outside, place.right ? outside : middle);
    };
    // A free seat is a thin line, so that it differs from a taken one by more than its color.
    // One path per class, because a browser fills one path with thousands of pieces slowly.
    counts[engine].forEach((count, section) => {
      wheelPaint(draw, COLORS.free, () => {
        for (let number = count; number < capacity; number++) seat(section, number, 0.22, 0.3);
      });
      wheelPaint(draw, COLORS[engine], () => {
        for (let number = 0; number < Math.min(count, capacity); number++) seat(section, number, 0, 0.74);
      });
    });
    wheelCapacity(draw, shape, outer + 1.5, 1.5);
    // Marks over the capacity have a fixed size, so that they stay visible. They are counted, not measured.
    const mark = Math.max(3, radius * 0.023);
    const distance = radius < 160 ? 2 : radius < 220 ? 3 : 5;
    wheelPaint(draw, COLORS.hot, () => counts[engine].forEach((count, section) => {
      for (let extra = 0; extra < count - capacity; extra++) {
        const from = outer + distance + extra * (mark + 2);
        wheelTile(draw, from, from + mark, ...segment(section), 3);
      }
    }));
    draw.font = `600 ${text(0.054, 12)}`;
    draw.fillStyle = engine === 'safe' ? COLORS.primary : COLORS.ink;
    draw.fillText(words[engine], 0, -(inner + outer) / 2);
  }

  draw.font = `400 ${text(0.048, 12)}`;
  draw.fillStyle = COLORS.soft;
  draw.fillText(words.capacity, 0, -radius * 0.925);
  counts.naive.forEach((_, section) => {
    if (section && (section + 1) % 10) return;
    const angle = start + (section + 0.5) * wedge;
    const [x, y] = [Math.cos(angle), Math.sin(angle)];
    // On a small wheel the numbers move to the edge, away from the red marks.
    const edge = Math.min((radius - draw.measureText(section + 1).width / 2) / Math.abs(x), (radius - 6) / Math.abs(y));
    const far = small ? edge : radius * 0.965;
    draw.fillText(section + 1, far * x, far * y);
  });
}

/** The small copy next to the replay: one bar per class instead of single seats. */
function drawSmallWheel(canvas, counts, capacity) {
  const { side, draw } = wheelCanvas(canvas);
  const shape = wheelShape(Math.max(side, 1), counts.naive.length);
  const { start, wedge } = shape;
  for (const engine of ENGINES) {
    const [inner, outer] = shape.ring(engine);
    const bars = (heightOf) => counts[engine].forEach((count, section) => {
      const height = heightOf(count);
      if (height) wheelTile(draw, inner, inner + height * (outer - inner), start + section * wedge, start + (section + 1) * wedge, 0.4);
    });
    wheelPaint(draw, COLORS.rule, () => bars(() => 1));
    wheelPaint(draw, COLORS[engine], () => bars((count) => Math.min(count, capacity) / capacity));
    wheelCapacity(draw, shape, outer + 1.5, 0.8);
    wheelPaint(draw, COLORS.hot, () => counts[engine].forEach((count, section) => {
      for (let extra = 0; extra < count - capacity; extra++) {
        wheelTile(draw, outer + 3 + extra * 5, outer + 6 + extra * 5, start + section * wedge, start + (section + 1) * wedge, -0.5);
      }
    }));
  }
}

if (typeof module !== 'undefined') module.exports = { wheelShape, wheelSeat, wheelSection };
