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
const once = (run) => JSON.parse(readFileSync(new URL(`../../docs/results/phase-7b-load-replay/naive-${run}.json`, import.meta.url), 'utf8')).withoutRepeatedCourses;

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
  const [safe, naive, dashed] = [...document.querySelectorAll('#curve path[fill=none]')].map((line) =>
    line.getAttribute('d').slice(1).split('L').map((point) => point.split(' ').map(Number)));
  const value = (line) => ((148 - line[slider.value][1]) / 128) * 2000;
  result.chart = { naive: value(naive), safe: value(safe), distance: Math.max(...[naive, safe].map((line) => Math.abs(line[slider.value][0] - handle))), points: naive.length };
  const drawn = dashed[slider.value];
  result.once = [Number(document.querySelector('#once').textContent.replace(/\D/g, '')), ((148 - drawn[1]) / 128) * 2000];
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
        const distinct = step ? once(run)[Math.min(step, once(run).length) - 1] : 0;
        assert.equal(shown.once[0], distinct, `without repeated courses, ${place}`);
        assert.ok(Math.abs(shown.once[1] - distinct) < 1, `dashed line, ${place}`);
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

/** What the replay shows now. */
const moment = (page) => page.run(() => {
  const text = (selector) => document.querySelector(selector).textContent;
  return {
    run: Number(document.querySelector('[name=run]:checked').value) + 1,
    step: Number(text('#replay .moment').match(/ (\d+)\//)[1]),
    section: Number(text('#replay .chosen b').match(/\d+/)[0]),
    speed: document.querySelector('[name=speed]:checked').value,
    playing: ['Jeda', 'Pause'].includes(text('#play')),
  };
});
/** The steps in which more went over the capacity, with the classes, read from the recording. */
const events = (run) => {
  const sections = recorded('naive', run);
  const over = (section, step) => (step ? Math.max(0, section.enrolled[step - 1] - 40) : 0);
  return sections[0].enrolled.map((_, i) => i + 1)
    .map((step) => ({ step, classes: sections.flatMap((section, i) => (over(section, step) > over(section, step - 1) ? [i + 1] : [])) }))
    .filter(({ classes }) => classes.length);
};

test('the button for the next enrollment over the capacity visits every one of every run and names its classes', { timeout: 60000 }, async () => {
  await Promise.all(overviews.map((path) => visit(path, {}, async (page) => {
    for (let run = 1; run <= 6; run++) {
      await page.click(`[name=run][value="${run - 1}"]`);
      await page.run(() => { const slider = document.querySelector('#time'); slider.value = 0; slider.dispatchEvent(new Event('input')); });
      const all = events(run);
      assert.equal(await page.run(() => document.querySelector('#over-here').textContent.match(/\d+/)[0]), String(all.length));
      for (const { step, classes } of [...all, all[0]]) {
        await page.click('#next-over');
        const shown = await moment(page);
        assert.deepEqual([shown.run, shown.step, shown.section], [run, step, classes[0]]);
        const [here, more] = await page.run(() => ['#over-here', '#class-more'].map((id) => document.querySelector(id).textContent));
        assert.match(here, new RegExp(`: (kelas|class|classes) ${classes.join(', ')}\\.$`));
        const seconds = all.filter((event) => event.classes.includes(classes[0])).map((event) => (event.step / 4).toLocaleString(path ? 'en-US' : 'id-ID', { minimumFractionDigits: 2 }));
        assert.ok(more.endsWith(` ${seconds.join(', ')}.`), `${more}, ${seconds}`);
        const final = recorded('naive', run)[classes[0] - 1].enrolled.at(-1);
        assert.match(more, new RegExp(`: (naif|naive) ${final}, (aman|safe) 40\\.`));
      }
    }
    // A class that never went over the capacity.
    await page.run(() => { const slider = document.querySelector('#section'); slider.value = 3; slider.dispatchEvent(new Event('input')); });
    assert.match(await page.run(() => document.querySelector('#class-more').textContent), /(tidak melewati|did not go over)/);
  })));
});

test('every control of the replay works with the keyboard alone', { timeout: 60000 }, async () => {
  await visit('', {}, async (page) => {
    const tabTo = async (id) => {
      for (let i = 0; i < 60; i++) {
        if (await page.run((wanted) => document.activeElement.matches(wanted), id)) return;
        await page.key('Tab');
      }
      assert.fail(`Tab does not reach ${id}`);
    };
    const [first, second] = events(1);
    const press = async (key, expected) => {
      await page.key(key);
      const shown = await moment(page);
      for (const [name, value] of Object.entries(expected)) assert.equal(shown[name], value, `${key}: ${name}`);
    };
    await tabTo('#play');
    await press('n', { step: first.step, section: first.classes[0] });
    await press('l', { step: first.step + 1 });
    await press('j', { step: first.step });
    await press('J', { step: first.step - 1 });
    await press('n', { step: first.step });
    await press('k', { playing: true });
    await press('k', { playing: false });
    await press('Enter', { playing: true });
    await press('Enter', { playing: false });
    const { step } = await moment(page);
    await tabTo('#back');
    await press('Enter', { step: step - 1 });
    await tabTo('#forward');
    await press(' ', { step });
    await tabTo('#next-over');
    await press('Enter', { step: [first, second].find((event) => event.step > step).step });
    await tabTo('#time');
    for (const [key, to] of [['Home', 0], ['j', 0], ['ArrowRight', 1], ['End', 75], ['l', 75], ['ArrowLeft', 74]]) await press(key, { step: to });
    await tabTo('#section');
    for (const [key, to] of [['Home', 1], ['ArrowRight', 2], ['End', 50], ['ArrowLeft', 49]]) await press(key, { section: to, step: 74 });
    await tabTo('[name=run]');
    await press('ArrowRight', { run: 2 });
    await press('ArrowLeft', { run: 1 });
    await tabTo('[name=speed]');
    await press('ArrowRight', { speed: '2' });
    await tabTo('#copy');
    await page.run(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
    await page.key('Enter');
    await page.frames();
    assert.equal(await page.run(() => window.copied), `${site.root}?run=1&step=71&class=49#replay`);
  });
});

test('every control of the replay works with the mouse, and with touch at 320 and 390 pixels', { timeout: 60000 }, async () => {
  await Promise.all([{}, { width: 390, height: 844, touch: true }, { width: 320, height: 640, touch: true }].map((options) => visit('en/', options, async (page) => {
    const state = async (expected) => assert.deepEqual(Object.fromEntries(Object.entries(await moment(page)).filter(([name]) => name in expected)), expected);
    const pointAt = async (selector, part) => {
      await page.run((id) => document.querySelector(id).scrollIntoView({ block: 'center', behavior: 'instant' }), selector);
      const [x, y] = await page.run((id, share) => { const box = document.querySelector(id).getBoundingClientRect(); return [box.left + 8 + share * (box.width - 16), box.top + box.height / 2]; }, selector, part);
      await page.press(x, y);
    };
    await page.click('[name=run][value="1"]');
    await state({ run: 2, step: 71 });
    await page.click('#back');
    await state({ step: 70 });
    await page.click('#forward');
    await state({ step: 71 });
    await page.click('#next-over');
    await state({ step: events(2)[0].step, section: events(2)[0].classes[0] });
    await pointAt('#time', 30 / 71);
    await state({ step: 30, playing: false });
    await pointAt('#section', 0);
    await state({ section: 1 });
    await pointAt('#section', 1);
    await state({ section: 50 });
    await page.click('[name=speed][value="0.25"]');
    await state({ speed: '0.25' });
    await page.click('#play');
    await state({ playing: true });
    await page.click('#play');
    await state({ playing: false });
    await page.run(() => { navigator.clipboard.writeText = async (text) => { window.copied = text; }; });
    const { run, step, section } = await moment(page);
    await page.click('#copy');
    await page.frames();
    assert.equal(await page.run(() => window.copied), `${site.root}en/?run=${run}&step=${step}&class=${section}#replay`);
    assert.equal(await page.run(() => document.querySelector('#link-said').textContent), 'Link copied.');
  })));
});

test('the letters do nothing outside the replay or together with Ctrl, Alt, or the Command key', { timeout: 60000 }, async () => {
  await visit('', {}, async (page) => {
    await page.click('[name=run][value="0"]');
    await page.click('#next-over');
    const before = await moment(page);
    for (const selector of ['#wheel', '#start', '.top a', '#sebab a', 'footer a']) {
      await page.run((id) => document.querySelector(id).focus(), selector);
      for (const key of ['k', 'j', 'l', 'n']) await page.key(key);
      assert.deepEqual(await moment(page), before, selector);
    }
    await page.run(() => document.activeElement.blur());
    for (const key of ['k', 'j', 'l', 'n']) await page.key(key);
    assert.deepEqual(await moment(page), before, 'no focus');
    const stopped = await page.run(() => ['ctrlKey', 'altKey', 'metaKey'].flatMap((held) => ['k', 'j', 'l', 'n'].map((key) =>
      !document.querySelector('#play').dispatchEvent(new KeyboardEvent('keydown', { key, [held]: true, bubbles: true, cancelable: true })))));
    assert.ok(!stopped.includes(true));
    assert.deepEqual(await moment(page), before, 'with another key');
  });
});

test('a link opens the same run, step, and class at the replay, and wrong values do no harm', { timeout: 60000 }, async () => {
  const cases = [
    ['?run=1&step=37&class=23#replay', [1, 37, 23]],
    ['en/?run=6&step=45&class=50#replay', [6, 45, 50]],
    ['?run=4&step=0&class=1#replay', [4, 0, 1]],
    ['?run=99&step=-1&class=abc#replay', [1, 75, 23]],
    ['?run=%3Cscript%3E&step=1e3&class=#replay', [1, 75, 23]],
    ['?run=1&run=2&step=12&utm=x', [1, 12, 23]],
  ];
  await Promise.all(cases.map(([address, expected]) => visit(address, { width: 390, height: 844, touch: true }, async (page) => {
    const { run, step, section, playing } = await moment(page);
    assert.deepEqual([run, step, section, playing], [...expected, false], address);
    const counts = await page.run(readPictures);
    const at = (engine) => recorded(engine, run).map(({ enrolled }) => (step ? enrolled[Math.min(step, enrolled.length) - 1] : 0));
    assert.deepEqual(counts.numbers.naive.slice(0, 2), [add(at('naive')), add(at('naive'))], address);
    const top = await page.run(() => document.querySelector('#replay').getBoundingClientRect().top);
    if (address.includes('#')) assert.ok(Math.abs(top) < 2, `${address}: ${top}`);
  })));
  // Where the browser refuses to copy, the address is shown and chosen. It leads to the same moment.
  await visit('?utm=x', { width: 320, height: 640, touch: true }, async (page) => {
    await page.click('#next-over');
    const { run, step, section } = await moment(page);
    await page.run(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('refused')); });
    await page.click('#copy');
    await page.frames();
    const shown = await page.run(() => { const field = document.querySelector('#link'); return [field.value, field.value.slice(field.selectionStart, field.selectionEnd), field.offsetHeight > 0, document.documentElement.scrollWidth]; });
    const address = `${site.root}?run=${run}&step=${step}&class=${section}#replay`;
    assert.deepEqual(shown, [address, address, true, 320]);
    await page.click('#back');
    assert.equal(await page.run(() => document.querySelector('#link').offsetHeight), 0, 'an old link stays');
  });
});

test('a faster or slower recording shows every step, too', { timeout: 60000 }, async () => {
  const play = (speed, from, to) => visit(`?step=${from}`, {}, async (page) => {
    await page.click(`[name=speed][value="${speed}"]`);
    await page.run((stop) => {
      window.seen = [];
      const line = document.querySelector('#replay .moment');
      new MutationObserver(() => {
        const step = Number(line.textContent.match(/ (\d+)\//)[1]);
        if (window.seen.at(-1)?.[0] !== step) window.seen.push([step, performance.now()]);
        if (step === stop && document.querySelector('#play').textContent === 'Jeda') document.querySelector('#play').click();
      }).observe(line, { childList: true });
    }, to);
    await page.click('#play');
    await page.run((stop) => new Promise((done) => setInterval(() => window.seen.at(-1)?.[0] >= stop && done(), 20)), to);
    const seen = await page.run(() => window.seen);
    assert.deepEqual(seen.map(([step]) => step), Array.from({ length: to - from + 1 }, (_, i) => from + i), `speed ${speed}`);
    // A busy computer may be late, but the recording is never faster than its speed.
    const least = ((to - from - 1) * 250) / speed;
    assert.ok(seen.at(-1)[1] - seen[0][1] >= least * 0.9, `speed ${speed}: ${seen.at(-1)[1] - seen[0][1]} ms`);
  });
  await Promise.all([play(0.25, 10, 12), play(2, 10, 30)]);
});

const everyPage = [...files.keys()].filter((name) => name.endsWith('.html')).map((name) => name.replace('index.html', ''));
const deepDives = { 'teknis/': ['arsitektur', 'balapan', 'klik-ganda', 'keputusan', 'performa', 'keandalan'], 'en/engineering/': ['architecture', 'race', 'double-click', 'decisions', 'performance', 'reliability'] };

test('nothing scrolls sideways, is cut off, or is too small to tap, from 320 to 1440 pixels', { timeout: 90000 }, async () => {
  const check = () => {
    const box = (element) => element.getBoundingClientRect();
    const shown = (selector) => [...document.querySelectorAll(selector)].filter((element) => box(element).width && !element.closest('.unseen, .skip'));
    const name = (element) => `${element.tagName}.${element.className} ${element.textContent.trim().slice(0, 30)}`;
    const problems = [];
    const report = (kind, elements) => problems.push(...elements.map((element) => `${kind}: ${name(element)}`));
    if (document.documentElement.scrollWidth > innerWidth) problems.push(`The page is ${document.documentElement.scrollWidth} wide`);
    report('outside', shown('body *').filter((element) => (box(element).right > innerWidth + 1 || box(element).left < -1) && !element.closest('pre, .wrap, .track')));
    report('cut off', shown('.track i, .btn, .seg span, #steps button, .top a, .seq .n').filter((element) => element.scrollWidth > element.clientWidth + 1));
    report('too low', shown('button, .btn, summary, .seg label, .top a, .contents a').filter((element) => box(element).height < 43.9));
    report('too low', shown('.src a').filter((element) => box(element).height < 24));
    const menu = shown('.top a, .top > b');
    report('overlaps', menu.filter((one) => menu.some((other) => other !== one && box(one).left < box(other).right - 0.5 && box(other).left < box(one).right - 0.5 && box(one).top < box(other).bottom - 0.5 && box(other).top < box(one).bottom - 0.5)));
    return problems;
  };
  await Promise.all(everyPage.map(async (path) => {
    for (const width of [320, 360, 390, 430, 600, 768, 901, 1024, 1280, 1440]) {
      await visit(path, { width, height: 800, touch: width < 700 }, async (page) => assert.deepEqual(await page.run(check), [], `${path || '/'} at ${width}`));
    }
  }));
});

test('the whole wheel is on the first screen of a phone, and no label touches a seat, a mark, or the edge', { timeout: 90000 }, async () => {
  for (const path of overviews) {
    await visit(path, { width: 390, height: 844, touch: true }, async (page) => {
      const { top, bottom } = await page.run(() => document.querySelector('#wheel').getBoundingClientRect().toJSON());
      assert.ok(top > 0 && bottom <= 844, `${path}: ${top} to ${bottom}`);
    });
  }
  const touching = (runs) => {
    // Collect the labels while the page draws them.
    const labels = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function fillText(text, x, y) {
      const { width, actualBoundingBoxAscent: up, actualBoundingBoxDescent: down } = this.measureText(text);
      labels.push({ text: String(text), left: x - width / 2, right: x + width / 2, top: y - up, bottom: y + down });
      return original.call(this, text, x, y);
    };
    const problems = [];
    const slider = document.querySelector('#time');
    const wheel = document.querySelector('#wheel');
    const shape = wheelShape(wheel.querySelector('canvas').clientWidth, 50);
    const mark = Math.max(3, shape.radius * 0.023);
    const distance = shape.radius < 160 ? 2 : shape.radius < 220 ? 3 : 5;
    runs.forEach((over, run) => {
      const input = document.querySelectorAll('[name=run]')[run];
      input.checked = true;
      input.dispatchEvent(new Event('change'));
      labels.length = 0;
      slider.value = slider.max;
      slider.dispatchEvent(new Event('input'));
      if (labels.length !== 9) problems.push(`${labels.length} labels`);
      for (const { text, left, right, top, bottom } of labels) {
        const far = Math.max(Math.abs(left), Math.abs(right), Math.abs(top), Math.abs(bottom));
        if (far > shape.radius + 0.5) problems.push(`${text} is outside the picture`);
        for (let x = left - 1; x <= right + 1; x += 0.5) {
          for (let y = top - 1; y <= bottom + 1; y += 0.5) {
            const angle = (Math.atan2(y, x) - shape.start + 4 * Math.PI) % (2 * Math.PI);
            const section = Math.floor(angle / shape.wedge);
            if (section >= 50) continue;
            const radius = Math.hypot(x, y);
            for (const engine of ['naive', 'safe']) {
              const [inner, outer] = shape.ring(engine);
              if (radius > inner && radius < outer + 1.5) problems.push(`run ${run + 1}: ${text} touches a seat`);
              const extra = engine === 'naive' ? over[section] : 0;
              if (extra && radius > outer && radius < outer + distance + extra * (mark + 2)) problems.push(`run ${run + 1}: ${text} touches a mark`);
            }
          }
        }
      }
      // The text in the center stays inside the inner ring.
      const box = wheel.getBoundingClientRect();
      const inner = shape.ring('safe')[0];
      for (const element of document.querySelectorAll('.hub span, .hub b, .hub strong')) {
        const range = document.createRange();
        range.selectNodeContents(element);
        const text = range.getBoundingClientRect();
        if (!text.width) continue;
        for (const x of [text.left, text.right]) {
          const y = (text.top + text.bottom) / 2;
          if (Math.hypot(x - box.left - box.width / 2, y - box.top - box.height / 2) > inner) problems.push(`${element.textContent} leaves the center`);
        }
      }
    });
    CanvasRenderingContext2D.prototype.fillText = original;
    return [...new Set(problems)];
  };
  const runs = [1, 2, 3, 4, 5, 6].map((run) => recorded('naive', run).map(({ enrolled }) => Math.max(0, enrolled.at(-1) - 40)));
  await Promise.all(overviews.map(async (path) => {
    for (const width of [320, 360, 375, 380, 390, 439, 440, 768, 1440]) {
      await visit(path, { width, height: 900 }, async (page) => assert.deepEqual(await page.run(touching, runs), [], `${path || '/'} at ${width}`));
    }
  }));
});

test('the old anchors lead to their content in both languages, with and without JavaScript', { timeout: 60000 }, async () => {
  const wanted = {
    '': { sebab: /^Mengapa mesin naif kelebihan\?/, bukti: /^Hasil yang diukur/, rebutan: /^100 serbuan kecil.*96 dari 100/s },
    'en/': { sebab: /^Why does the naive engine accept too many\?/, bukti: /^What was measured/, rebutan: /^100 smaller rushes.*96 of 100/s },
  };
  await Promise.all(Object.entries(wanted).map(async ([path, anchors]) => {
    for (const [anchor, text] of Object.entries(anchors)) {
      for (const options of [{}, { width: 390, height: 844, touch: true }, { script: false }]) {
        for (const address of [path, `${path}index.html`]) {
          await visit(`${address}#${anchor}`, options, async (page) => {
            const target = await page.run((id) => {
              const element = document.getElementById(id);
              return { text: element.innerText.trim(), top: element.getBoundingClientRect().top, height: innerHeight };
            }, anchor);
            assert.match(target.text, text);
            assert.ok(target.top >= -1 && target.top < target.height / 2, `${address}#${anchor} is at ${target.top}`);
          });
        }
      }
    }
  }));
});

test('the menu and the language link open the right page', { timeout: 60000 }, async () => {
  await visit('', {}, async (page) => {
    const steps = [['.top nav a:last-child', 'teknis/'], ['.lang a:last-child', 'en/engineering/'], ['.top nav a:first-child', 'en/'], ['.lang a:first-child', '']];
    for (const [selector, path] of steps) {
      await page.follow(selector);
      assert.equal(await page.run(() => location.href), `${site.root}${path}index.html`);
      assert.equal(await page.run(() => document.querySelector('.lang [aria-current]').lang), await page.run(() => document.documentElement.lang));
    }
  });
});

test('the contents bar names the current part and never covers its title', { timeout: 60000 }, async () => {
  await Promise.all(Object.entries(deepDives).flatMap(([path, parts]) => [1440, 1021, 1020, 390, 320].map((width) => visit(path, { width, height: 800, touch: width < 700 }, async (page) => {
    const small = width <= 1020;
    const open = () => page.run(() => [document.querySelector('#contents-open').getAttribute('aria-expanded'), document.querySelector('#contents-list').offsetHeight > 0]);
    for (const part of parts) {
      if (small) await page.click('#contents-open');
      await page.click(`#contents-list a[href="#${part}"]`);
      await page.frames();
      const shown = await page.run((id) => {
        const bar = document.querySelector('.contents').getBoundingClientRect();
        const current = document.querySelectorAll('#contents-list [aria-current]');
        return { bar: bar.top, title: document.querySelector(`#${id} h2`).getBoundingClientRect().top - bar.bottom, current: [...current].map((link) => link.hash), named: document.querySelector('#contents-open').textContent.trim() === current[0]?.textContent };
      }, part);
      assert.deepEqual([Math.round(shown.bar), shown.current, shown.named], [0, [`#${part}`], true], `${path}#${part} at ${width}`);
      assert.ok(shown.title >= 0, `${part}: ${shown.title}`);
      if (small) assert.deepEqual(await open(), ['false', false]);
    }
    if (!small) return;
    await page.click('#contents-open');
    assert.deepEqual(await open(), ['true', true]);
    await page.key('Escape');
    assert.deepEqual(await open(), ['false', false], 'Escape');
    assert.equal(await page.run(() => document.activeElement.id), 'contents-open');
    await page.key('Enter');
    assert.deepEqual(await open(), ['true', true], 'Enter');
    await page.press(6, 780); // The margin: no link is there.
    assert.deepEqual(await open(), ['false', false], 'outside');
    await page.click('#contents-open');
    await page.click('#contents-open');
    assert.deepEqual(await open(), ['false', false], 'second tap');
    await page.click('.up');
    await page.frames();
    assert.ok(await page.run(() => scrollY) < 200);
  }))));
});

test('Tab reaches every control in the order of the page, with a visible focus that nothing covers', { timeout: 90000 }, async () => {
  await Promise.all(everyPage.flatMap((path) => [1440, 390].map((width) => visit(path, { width, height: 800 }, async (page) => {
    const expected = await page.run(() => {
      const radios = new Set();
      return [...document.querySelectorAll('a[href], button, input, summary, [tabindex="0"]')].filter((element) => {
        if (!element.getClientRects().length || element.closest('details:not([open]) > :not(summary)')) return false;
        if (element.type !== 'radio') return true;
        const first = !radios.has(element.name);
        radios.add(element.name);
        return first;
      }).length;
    });
    const seen = [];
    for (let i = 0; i < expected; i++) {
      await page.key('Tab');
      seen.push(await page.run(() => {
        const element = document.activeElement;
        const target = element.type === 'radio' ? element.nextElementSibling : element;
        const box = target.getBoundingClientRect();
        const bar = document.querySelector('.contents.live');
        const covered = bar && !bar.contains(element) && box.top < bar.getBoundingClientRect().bottom - 1 && box.bottom > bar.getBoundingClientRect().top;
        window.order ??= [...document.querySelectorAll('*')];
        return {
          name: `${element.tagName} ${element.id} ${element.textContent.trim().slice(0, 25)}`,
          index: window.order.indexOf(element),
          outline: getComputedStyle(target).outlineStyle,
          visible: box.bottom > 0 && box.top < innerHeight && !(covered && box.height < innerHeight / 2),
        };
      }));
    }
    for (const [i, { name, index, outline, visible }] of seen.entries()) {
      assert.ok(visible, `${path} at ${width}: ${name} is not visible`);
      assert.equal(outline, 'solid', `${path}: ${name}`);
      if (i) assert.ok(index > seen[i - 1].index, `${path}: ${name} comes too early`);
    }
  }))));
});

test('without JavaScript the texts, the results, and the code are there, and controls that do nothing are not', { timeout: 60000 }, async () => {
  for (const path of everyPage) {
    await visit(path, { script: false }, async (page) => {
      const shown = await page.run(() => ({
        text: document.body.innerText,
        controls: [...document.querySelectorAll('button, input, canvas, svg, [role=slider]')].filter((element) => element.getClientRects().length).length,
        parts: [...document.querySelectorAll('main h2')].filter((title) => title.offsetHeight).length,
      }));
      assert.equal(shown.controls, 0, path);
      assert.equal(shown.parts, path in deepDives ? 6 : 5, path);
      for (const part of path in deepDives ? ['1,940', 'FOR UPDATE', '55.5'] : ['2,007', '2,094', '214 ms']) {
        assert.ok(shown.text.includes(path.startsWith('en') ? part : part.replace(/(\d)([.,])(?=\d)/g, (_, digit, sign) => digit + (sign === ',' ? '.' : ','))), `${path}: ${part}`);
      }
    });
  }
});

test('the race for the last seat and the way of one enrollment still work', { timeout: 60000 }, async () => {
  await visit('teknis/', {}, async (page) => {
    const results = () => page.run(() => ['naive', 'safe'].map((engine) => Number(document.querySelector(`#race-${engine} header b`).textContent)));
    const before = await page.run(() => document.querySelector('#race-naive').innerText);
    assert.deepEqual(await results(), [41, 40]);
    for (const [key, expected] of [['End', [40, 40]], ['Home', [41, 40]]]) {
      await page.run(() => document.querySelector('#gap').focus());
      await page.key(key);
      assert.deepEqual(await results(), expected, key);
    }
    assert.ok(before.includes('Budi menghitung sebelum Ani selesai disimpan.'));
    for (let step = 1; step <= 5; step++) {
      await page.click(`#steps button:nth-child(${step})`);
      const state = await page.run(() => [[...document.querySelectorAll('#steps button')].findIndex((button) => button.getAttribute('aria-pressed') === 'true') + 1, document.querySelectorAll('#steps [aria-pressed=true]').length, document.querySelectorAll('#map .on').length]);
      assert.deepEqual(state, [step, 1, step === 4 ? 2 : 3]);
    }
  });
  // With movement: the race runs and ends with the same result.
  await visit('en/engineering/', { calm: false }, async (page) => {
    await page.click('#start-race');
    assert.deepEqual(await page.run(() => new Promise((done) => setInterval(() => {
      const text = document.querySelector('#race-safe .result').textContent;
      if (text && document.querySelector('#race-naive header b').textContent === '41') done(text.startsWith('Budi waits'));
    }, 100))), true);
  });
});
