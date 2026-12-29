// The seats of one engine: one column per class, filled from below. It is the wheel, unrolled.

/** Sizes of the grid. The space above the columns is for the enrollments over the capacity. */
function gridShape(width, height, sections, capacity) {
  const top = height * 0.1;
  const column = width / sections;
  const seat = (height - top) / capacity;
  return { width, height, top, column, seat, gap: column > 9 ? 2 : 1, space: seat > 5 ? 1.6 : 1 };
}

/** The class at a horizontal place. */
const gridSection = (x, width, sections) => Math.max(0, Math.min(sections - 1, Math.floor((x / width) * sections)));

function drawGrid(canvas, engine, counts, picked, capacity) {
  const { width, height } = canvas.getBoundingClientRect();
  const density = devicePixelRatio || 1;
  canvas.width = Math.round(width * density);
  canvas.height = Math.round(height * density);
  const draw = canvas.getContext('2d');
  draw.scale(density, density);
  const shape = gridShape(width, height, counts.length, capacity);
  const { top, column, seat, gap, space } = shape;

  draw.fillStyle = COLORS.rule;
  draw.fillRect(picked * column - gap / 2, 0, column, height);
  counts.forEach((count, section) => {
    const x = section * column;
    const full = seat - space;
    const thin = Math.max(1, full * 0.34);
    for (let number = 0; number < capacity; number++) {
      const y = height - (number + 1) * seat;
      const taken = number < count;
      draw.fillStyle = taken ? COLORS[engine] : COLORS.free;
      draw.fillRect(x, taken ? y : y + (full - thin) / 2, column - gap, taken ? full : thin);
    }
    draw.fillStyle = COLORS.hot;
    const mark = Math.max(column - gap, 6);
    const high = Math.min(mark, top - 6);
    for (let extra = 0; extra < count - capacity; extra++) {
      draw.fillRect(x + (column - gap - mark) / 2, top - 5 - (extra + 1) * high, mark, high - 1);
    }
  });
  draw.fillStyle = COLORS.ink;
  draw.fillRect(0, top - 3, width, 1.5);
}

if (typeof module !== 'undefined') module.exports = { gridShape, gridSection };
