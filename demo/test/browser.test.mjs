// The finished pages in a real browser. The expected numbers are read from the recordings again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { render } from '../build.mjs';
import { folders } from '../page.mjs';
import { serve, startBrowser } from './browser.mjs';

const files = new Map(Object.entries(folders).flatMap(([lang, names]) => {
  const { pages } = render(lang);
  return Object.entries(names).map(([kind, folder]) => [`${folder}index.html`, pages[kind]]);
}));
for (const name of ['archivo.woff2', 'icon.svg']) files.set(name, readFileSync(new URL(`../${name}`, import.meta.url)));
const overviews = ['', 'en/'];
const recorded = (engine, run) => JSON.parse(readFileSync(new URL(`../../docs/results/phase-7b-load-replay/${engine}-${run}.json`, import.meta.url), 'utf8')).sections;

let site;
let browser;
before(async () => {
  site = await serve((name) => files.get(name));
  browser = await startBrowser();
});
after(async () => {
  await browser?.stop();
  await site?.stop();
});

/** Opens a page, runs the work, and fails if the page had an error. */
async function visit(path, options, work) {
  const page = await browser.open(site.root + path, options);
  try {
    const result = await work(page);
    assert.deepEqual(page.problems, [], path);
    return result;
  } finally {
    await page.close();
  }
}

/** Reads what is painted for the step that the slider shows. It counts pixels in the color of a taken seat, a violation, and so on. */
function readPictures() {
  const near = (name) => {
    const value = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`);
    const wanted = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
    return (color) => color.every((part, i) => Math.abs(part - wanted[i]) < 24);
  };
  const reader = (canvas) => {
    const { data, width } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const density = canvas.width / canvas.clientWidth;
    return (x, y) => {
      const i = (Math.floor(y * density) * width + Math.floor(x * density)) * 4;
      // An empty pixel is transparent and shows the page.
      return data[i + 3] < 128 ? [0, 0, 0] : [...data.slice(i, i + 3)];
    };
  };
  /** The number of separate red marks on a line. */
  const marks = (pixels) => pixels.map(near('hot')).filter((red, i, all) => red && !all[i - 1]).length;
  const CAPACITY = 40;
  const CLASSES = 50;
  const count = (taken) => {
    const seats = Array.from({ length: CAPACITY }, (_, seat) => taken(seat));
    const free = seats.indexOf(false);
    // Taken seats have no hole below them.
    return free < 0 ? CAPACITY : seats.slice(free).includes(true) ? NaN : free;
  };

  const wheel = document.querySelector('#wheel canvas');
  const wheelAt = reader(wheel);
  const shape = wheelShape(wheel.clientWidth, CLASSES);
  const polar = (distance, angle) => wheelAt(shape.radius + distance * Math.cos(angle), shape.radius + distance * Math.sin(angle));
  const result = { wheel: {}, grid: {}, numbers: {} };
  for (const engine of ['naive', 'safe']) {
    const taken = near(engine);
    result.wheel[engine] = Array.from({ length: CLASSES }, (_, section) => {
      const inside = count((seat) => {
        const place = wheelSeat(shape, engine, section, seat, CAPACITY);
        return taken(polar(place.radius + place.row * 0.37, (place.from + place.to) / 2));
      });
      const outer = shape.ring(engine)[1];
      const line = Array.from({ length: 80 }, (_, i) => polar(outer + 1 + (i * shape.radius * 0.055) / 80, shape.start + (section + 0.5) * shape.wedge));
      return inside + marks(line);
    });

    const canvas = document.querySelector(`#${engine}-seats`);
    const gridAt = reader(canvas);
    const { width, height } = canvas.getBoundingClientRect();
    const grid = gridShape(width, height, CLASSES, CAPACITY);
    result.grid[engine] = Array.from({ length: CLASSES }, (_, section) => {
      const x = (section + 0.5) * grid.column - grid.gap / 2;
      const inside = count((seat) => taken(gridAt(x, height - (seat + 1) * grid.seat + (grid.seat - grid.space) * 0.15)));
      return inside + marks(Array.from({ length: 80 }, (_, i) => gridAt(x, (i / 80) * (grid.top - 4))));
    });
    const number = (selector) => Number(document.querySelector(selector).textContent.replace(/\D/g, ''));
    result.numbers[engine] = [number(`#${engine}-total`), number(`#hub-${engine}`), number(`#${engine}-over`)];
  }

  // The handle of the slider stands on the point of the lines that belongs to the same step.
  const slider = document.querySelector('#time');
  const handle = 8 + (slider.value / slider.max) * (slider.clientWidth - 16);
  const [safe, naive] = [...document.querySelectorAll('#curve path[fill=none]')].map((line) =>
    line.getAttribute('d').slice(1).split('L').map((point) => point.split(' ').map(Number)));
  const value = (line) => ((148 - line[slider.value][1]) / 128) * 2000;
  result.chart = { naive: value(naive), safe: value(safe), distance: Math.max(...[naive, safe].map((line) => Math.abs(line[slider.value][0] - handle))), points: naive.length };
  result.moment = [...document.querySelectorAll('.moment')].map((line) => line.textContent);
  return result;
}

const add = (values) => values.reduce((a, b) => a + b, 0);

test('the wheel, the seats, the line, and the numbers show the recorded step, in every step of all 6 runs', { timeout: 150000 }, async () => {
  const compare = async (page, runs) => {
    let compared = 0;
    for (const run of runs) {
      await page.click(`[name=run][value="${run - 1}"]`);
      const sections = { naive: recorded('naive', run), safe: recorded('safe', run) };
      const last = Math.max(...Object.values(sections).map((all) => all[0].enrolled.length));
      for (let step = 0; step <= last; step++) {
        const shown = await page.run(`(step) => {
          const slider = document.querySelector('#time');
          slider.value = step;
          slider.dispatchEvent(new Event('input'));
          return (${readPictures})();
        }`, step);
        const place = `run ${run}, step ${step}`;
        for (const engine of ['naive', 'safe']) {
          const expected = sections[engine].map(({ enrolled }) => (step ? enrolled[Math.min(step, enrolled.length) - 1] : 0));
          assert.deepEqual(shown.wheel[engine], expected, `wheel, ${engine}, ${place}`);
          assert.deepEqual(shown.grid[engine], expected, `seats, ${engine}, ${place}`);
          assert.deepEqual(shown.numbers[engine], [add(expected), add(expected), add(expected.map((value) => Math.max(0, value - 40)))], place);
          assert.ok(Math.abs(shown.chart[engine] - add(expected)) < 1, `line, ${engine}, ${place}`);
          compared += 100;
        }
        assert.equal(shown.chart.points, last + 1);
        assert.ok(shown.chart.distance < 0.1, `handle, ${place}`);
        for (const moment of shown.moment) assert.ok(moment.includes(` ${step}/${last}`), `${moment}, ${place}`);
      }
    }
    return compared;
  };
  const compared = await Promise.all([
    ...[[1, 2], [3, 4], [5, 6]].map((runs) => visit('', { scale: 2 }, (page) => compare(page, runs))),
    visit('en/', { width: 390, height: 844, scale: 3, touch: true }, (page) => compare(page, [1])),
  ]);
  assert.ok(add(compared) > 80000, `${compared}`);
});

test('the page opens on the final result of run 1, like the headline, and nothing moves by itself', { timeout: 60000 }, async () => {
  for (const path of overviews) {
    await visit(path, { calm: false }, async (page) => {
      const state = () => page.run(() => [document.querySelector('.moment').textContent, document.querySelector('.chosen').textContent, document.querySelector('#hub-naive').textContent]);
      const opened = await state();
      assert.match(opened[0], / 75\/75 · (Hasil akhir|Final result)$/);
      assert.match(opened[1], /^(Kelas|Class) 23\. (Naif|Naive) 41 (dari|of) 40, (aman|safe) 40 (dari|of) 40\.$/);
      assert.ok((await page.run(() => document.querySelector('h1').textContent)).includes(opened[2]));
      await page.run(() => new Promise((done) => setTimeout(done, 900)));
      assert.deepEqual(await state(), opened);
    });
  }
});

test('the main button plays the recording step by step, and the same button pauses it', { timeout: 60000 }, async () => {
  await visit('', { calm: false }, async (page) => {
    await page.run(() => {
      window.seen = [];
      new MutationObserver(() => {
        const step = Number(document.querySelector('#replay .moment').textContent.match(/(\d+)\/75/)[1]);
        if (window.seen.at(-1) !== step) window.seen.push(step);
        if (step === 5 && !window.paused) {
          window.paused = true;
          document.querySelector('#play').click();
        }
      }).observe(document.querySelector('#replay .moment'), { childList: true });
    });
    await page.click('#start');
    await page.run(() => new Promise((done) => setInterval(() => window.seen.at(-1) >= 5 && done(), 50)));
    await page.run(() => new Promise((done) => setTimeout(done, 700)));
    assert.deepEqual(await page.run(() => window.seen), [0, 1, 2, 3, 4, 5]);
    assert.equal(await page.run(() => document.activeElement.id), 'play');
    assert.equal(await page.run(() => document.querySelector('#play').textContent), 'Putar');
  });
});

test('a class is chosen with the mouse, by touch, and with the keyboard, in the wheel and in the seats', { timeout: 60000 }, async () => {
  const chosen = (page) => page.run(() => [...document.querySelectorAll('.chosen b')].map((name) => name.textContent));
  const target = (page, section) => page.run((index) => {
    const wheel = document.querySelector('#wheel');
    wheel.scrollIntoView({ block: 'center', behavior: 'instant' });
    const box = wheel.getBoundingClientRect();
    const shape = wheelShape(box.width, 50);
    const angle = shape.start + (index - 0.5) * shape.wedge;
    return [box.left + box.width / 2 + shape.radius * 0.75 * Math.cos(angle), box.top + box.height / 2 + shape.radius * 0.75 * Math.sin(angle)];
  }, section);
  for (const options of [{}, { width: 390, height: 844, touch: true }, { width: 320, height: 640, touch: true }]) {
    await visit('', options, async (page) => {
      for (const section of [1, 5, 17, 36, 50]) {
        await page.press(...(await target(page, section)));
        assert.deepEqual(await chosen(page), [`Kelas ${section}.`, `Kelas ${section}.`]);
      }
      await page.click('#safe-seats');
      assert.match((await chosen(page))[0], /^Kelas 2[56]\.$/);
      await page.run(() => document.querySelector('#wheel').focus());
      for (const [key, section] of [['Home', 1], ['ArrowLeft', 50], ['ArrowRight', 1], ['ArrowUp', 2], ['ArrowDown', 1], ['End', 50]]) {
        await page.key(key);
        assert.deepEqual(await chosen(page), [`Kelas ${section}.`, `Kelas ${section}.`], key);
        assert.equal(await page.run(() => document.querySelector('#wheel').getAttribute('aria-valuenow')), String(section));
      }
    });
  }
});
