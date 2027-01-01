// The two lecture halls in a real browser. The expected numbers are read from the report again.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { visit } from './site.mjs';

/** What the lecture halls show now. */
const rooms = (page) => page.run(() => {
  const text = (selector) => document.querySelector(selector).textContent;
  return {
    counts: [text('#naive-count'), text('#safe-count')].map(Number),
    now: [text('#naive-now'), text('#safe-now')],
    at: text('#rush-at'),
    button: text('#rush-play'),
    ticks: ['over', 'kept'].map((name) => document.querySelectorAll(`.pick .${name}`).length),
    why: document.querySelector('#join-why').offsetHeight > 0,
    worst: document.querySelector('#worst').offsetHeight > 0,
    counted: [...document.querySelectorAll('.rooms figcaption')].map((element) => element.checkVisibility({ visibilityProperty: true })),
    orange: document.querySelector('#naive-count').closest('figure').classList.contains('bad'),
  };
});
const rushReport = JSON.parse(readFileSync(new URL('../../docs/results/phase-7b-rushes.json', import.meta.url), 'utf8')).runsWithoutDoubleClicks;
const fullest = (engine) => rushReport[engine].map(({ seats }) => seats.mostStudentsInSection);

test('the lecture halls show the students of the report in all 100 rushes, as people and as words', { timeout: 60000 }, async () => {
  await Promise.all([['', {}], ['en/', { width: 390, height: 844, touch: true }]].map(([path, options]) => visit(path, options, async (page) => {
    const shown = await page.run(() => {
      // Every person has one head, and nothing else in the hall is a circle.
      const heads = {};
      const arc = CanvasRenderingContext2D.prototype.arc;
      CanvasRenderingContext2D.prototype.arc = function count(...place) {
        const key = `${this.canvas.id} ${this.fillStyle}`;
        heads[key] = (heads[key] ?? 0) + 1;
        return arc.apply(this, place);
      };
      const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
      const slider = document.querySelector('#rush');
      return Array.from({ length: 100 }, (_, i) => {
        for (const key of Object.keys(heads)) delete heads[key];
        slider.value = i + 1;
        slider.dispatchEvent(new Event('input'));
        const people = (hall, color) => heads[`${hall}-hall ${token(color)}`] ?? 0;
        return {
          people: [people('naive', 'naive'), people('naive', 'hot'), people('safe', 'safe'), people('safe', 'hot')],
          words: ['naive', 'safe'].map((engine) => document.querySelector(`#${engine}-now`).textContent.match(/\d+/g).map(Number)),
          at: Number(document.querySelector('#rush-at').textContent.match(/\d+/)[0]),
        };
      });
    });
    const [naive, safe] = [fullest('NAIVE'), fullest('SAFE')];
    shown.forEach(({ people, words, at }, i) => {
      const over = Math.max(0, naive[i] - 40);
      assert.deepEqual(people, [Math.min(40, naive[i]), over, safe[i], 0], `rush ${i + 1}`);
      assert.deepEqual(words, [over ? [naive[i], over] : [naive[i]], [safe[i]]], `rush ${i + 1}`);
      assert.equal(at, i + 1);
    });
  })));
});

test('all 100 rushes play in order and end at 96 and 0 on the fullest one, with a dimmed hall', { timeout: 60000 }, async () => {
  await visit('', { calm: false }, async (page) => {
    const first = await rooms(page);
    assert.deepEqual([first.counts, first.orange, first.button, first.worst], [[0, 0], false, 'Jeda', false]);
    const seen = await page.run(() => new Promise((done) => {
      const all = [];
      new MutationObserver(() => {
        const pair = ['#naive-count', '#safe-count'].map((id) => Number(document.querySelector(id).textContent));
        if (String(all.at(-1)) !== String(pair)) all.push(pair);
      }).observe(document.querySelector('.rooms'), { childList: true, characterData: true, subtree: true });
      const wait = setInterval(() => {
        if (document.querySelector('#rush-play').textContent !== 'Putar ulang') return;
        clearInterval(wait);
        done(all);
      }, 50);
    }));
    assert.deepEqual(seen.map(([naive]) => naive).filter((count) => count), Array.from({ length: 96 }, (_, i) => i + 1));
    assert.ok(seen.every(([, safe]) => safe === 0));
    const end = await rooms(page);
    assert.deepEqual([end.counts, end.ticks, end.at, end.orange, end.worst], [[96, 0], [96, 4], 'Serbuan 7 dari 100', true, true]);
    // It is the worst one, and no other rush is as bad.
    assert.deepEqual(fullest('NAIVE').flatMap((students, i) => (students >= Math.max(...fullest('NAIVE')) ? [i + 1] : [])), [7]);
    assert.equal(await page.run(() => document.querySelector('#worst').textContent), 'Serbuan terparah');
    assert.deepEqual(end.now, ['44 diterima, 4 tanpa kursi', '40 diterima, semua duduk']);
    const light = () => page.run(() => ['naive', 'safe'].map((engine) => {
      const canvas = document.querySelector(`#${engine}-hall`);
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height * 0.6);
      return data.reduce((sum, value) => sum + value, 0) / data.length;
    }));
    const [bright] = await light();
    await page.run(() => new Promise((done) => setTimeout(done, 1500)));
    const [dimmed, safe] = await light();
    assert.ok(dimmed < bright * 0.85 && safe > dimmed, `${bright}, ${dimmed}, ${safe}`);
  });
});

test('joining the rush never changes the counts, and explains itself with a link', { timeout: 60000 }, async () => {
  // Before the end, after it, with movement and without.
  await Promise.all([['', false, 1], ['en/', false, 1], ['', true, 0]].map(([path, calm, wait]) => visit(path, { calm }, async (page) => {
    if (wait) await page.run(() => new Promise((done) => setInterval(() => Number(document.querySelector('#naive-count').textContent) >= 2 && done(), 20)));
    const before = await rooms(page);
    assert.equal(before.why, false);
    assert.deepEqual(before.counted, [true, true]);
    await page.click('#join');
    const during = [];
    for (;;) {
      const now = await rooms(page);
      during.push(now);
      if (now.why) break;
      await page.run(() => new Promise((done) => setTimeout(done, 150)));
    }
    // The click itself may come one rush later.
    const { counts, ticks } = during[0];
    assert.ok(counts[0] - before.counts[0] <= 1 && counts[1] === 0, `${before.counts}, ${counts}`);
    assert.ok(calm || counts[0] < 96);
    // The counts of all rushes are not next to the result of the visitor.
    for (const now of during) assert.deepEqual([now.counts, now.ticks, now.counted, now.worst], [counts, ticks, [false, false], false]);
    const { now, at } = during.at(-1);
    assert.match(now[0], /^(Kamu diterima, tapi tanpa kursi|You are accepted, but have no seat)$/);
    assert.match(now[1], /^(Kelas penuh, dan kamu langsung tahu|Class full, and you know at once)$/);
    assert.match(at, /\((ilustrasi|illustration)\)$/);
    assert.ok((await page.run(() => document.querySelector('#rush-said').textContent)).includes(now[0]));
    if (!calm) {
      // The other rushes go on where they stopped.
      await page.click('#rush-play');
      const after = await rooms(page);
      assert.deepEqual([after.counts, after.why, after.counted], [counts, false, [true, true]]);
    }
    await page.click('#join');
    await page.run(() => new Promise((done) => setInterval(() => document.querySelector('#join-why').offsetHeight && done(), 50)));
    await page.follow('#join-why a');
    const target = await page.run(() => [location.pathname, location.hash, document.querySelector(location.hash).querySelector('#gap') !== null]);
    assert.deepEqual(target, path ? ['/war-krs/en/engineering/index.html', '#race', true] : ['/war-krs/teknis/index.html', '#balapan', true]);
  })));
});

test('the lecture halls draw nothing while nobody can see them or nothing moves', { timeout: 60000 }, async () => {
  const drawn = (page, time) => page.run((wait) => new Promise((done) => {
    let count = 0;
    const original = window.requestAnimationFrame;
    window.requestAnimationFrame = (work) => original((now) => { count += 1; work(now); });
    setTimeout(() => { window.requestAnimationFrame = original; done(count); }, wait);
  }), time);
  await Promise.all([
    visit('', { calm: false }, async (page) => {
      assert.ok(await drawn(page, 400) > 3, 'It plays');
      await page.run(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
      await page.frames();
      const before = await rooms(page);
      assert.equal(await drawn(page, 1500), 0, 'out of sight');
      assert.deepEqual(await rooms(page), before);
      await page.run(() => scrollTo({ top: 0, behavior: 'instant' }));
      assert.ok(await drawn(page, 400) > 3, 'back in sight');
      await page.click('#rush-play');
      assert.equal((await rooms(page)).button, 'Putar');
      assert.equal(await drawn(page, 300), 0, 'paused');
      // At the end, the people move a little for some seconds, then everything stands still.
      await page.run(() => { const slider = document.querySelector('#rush'); slider.value = 7; slider.dispatchEvent(new Event('input')); });
      await page.run(() => new Promise((done) => setTimeout(done, 5000)));
      assert.equal(await drawn(page, 300), 0, 'after the end');
    }),
    visit('', { calm: true }, async (page) => {
      assert.equal(await drawn(page, 500), 0, 'less motion');
      assert.deepEqual((await rooms(page)).counts, [96, 0]);
    }),
  ]);
});

test('the lecture halls work with the keyboard and by touch', { timeout: 60000 }, async () => {
  await visit('', {}, async (page) => {
    await page.run(() => document.querySelector('#rush').focus());
    for (const [key, rush] of [['Home', 1], ['ArrowRight', 2], ['End', 100], ['ArrowLeft', 99]]) {
      await page.key(key);
      const shown = await rooms(page);
      assert.deepEqual([shown.at, shown.counts, shown.worst], [`Serbuan ${rush} dari 100`, [96, 0], false], key);
      assert.ok((await page.run(() => document.querySelector('#rush').getAttribute('aria-valuetext'))).startsWith(`Serbuan ${rush} dari 100. Mesin naif: ${fullest('NAIVE')[rush - 1]} diterima`));
    }
    await page.run(() => document.querySelector('#rush-play').focus());
    await page.key('Enter');
    assert.equal((await rooms(page)).button, 'Jeda');
    await page.key('Enter');
    assert.equal((await rooms(page)).button, 'Putar');
  });
  await Promise.all([320, 390].map((width) => visit('en/', { width, height: 844, touch: true }, async (page) => {
    await page.click('#join');
    assert.equal((await rooms(page)).why, true);
    await page.click('#rush');
    assert.match((await rooms(page)).at, /^Rush 5[01] of 100$/);
    await page.click('#rush-play');
    assert.equal((await rooms(page)).button, 'Pause');
  })));
});

/** How much of an element is on the screen and not under the contents above or the buttons below, from 0 to 1. */
const visible = (page, ...selectors) => page.run((all) => all.map((selector) => {
  const element = document.querySelector(selector);
  const { top, bottom, height } = element.getBoundingClientRect();
  const edge = (query, side) => (document.querySelector(query)?.contains(element) ? undefined : document.querySelector(query)?.getBoundingClientRect()[side]);
  const from = Math.max(0, edge('.contents.live', 'bottom') ?? 0);
  const until = Math.min(innerHeight, edge('.controls:has(#play)', 'top') ?? innerHeight);
  return Math.max(0, Math.min(until, bottom) - Math.max(from, top)) / height;
}), selectors);
const PHONES = [{ width: 360, height: 640, touch: true }, { width: 390, height: 844, touch: true }];

test('on a phone, the pause button is on the first screen and every press shows its result', { timeout: 60000 }, async () => {
  const all = async (page, what, ...selectors) => {
    await page.frames();
    (await visible(page, ...selectors)).forEach((part, i) => assert.ok(part > 0.97, `${what}: ${selectors[i]} is visible to ${Math.round(part * 100)}%`));
  };
  await Promise.all(PHONES.flatMap((phone) => [['', 'teknis/'], ['en/', 'en/engineering/']].map(async ([overview, deep]) => {
    const size = `${phone.width} ${overview}`;
    await visit(overview, { ...phone, calm: false }, async (page) => {
      assert.ok(await page.run(() => ['Jeda', 'Pause'].includes(document.querySelector('#rush-play').textContent)));
      await all(page, size, '#rush-play', '#join', '#naive-hall');
    });
    await visit(overview, phone, async (page) => {
      await page.click('#join');
      await all(page, `join, ${size}`, '#naive-now', '#naive-hall', '#safe-now', '#safe-hall');
    });
    await visit(deep, phone, async (page) => {
      await page.click('#next-over');
      await all(page, `next, ${size}`, '#naive-over', '#naive-seats', '#safe-seats', '.controls .chosen');
      // The buttons stay at the bottom while the seats are at the top.
      await page.run(() => document.querySelector('#replay h2').scrollIntoView({ behavior: 'instant' }));
      await page.frames();
      assert.ok(await page.run(() => Math.abs(innerHeight - document.querySelector('.controls:has(#play)').getBoundingClientRect().bottom) < 2), `buttons, ${size}`);
      await page.click('#start-race');
      await all(page, `race, ${size}`, '#race-naive header b', '#race-naive .result', '#race-safe header b', '#race-safe .result');
    });
  })));
});

test('on a phone, two buttons go one rush back or forward', { timeout: 60000 }, async () => {
  await visit('en/', PHONES[0], async (page) => {
    const press = async (id) => {
      await page.click(id);
      return (await rooms(page)).at;
    };
    assert.equal(await press('#rush-next'), 'Rush 8 of 100');
    assert.equal(await press('#rush-back'), 'Rush 7 of 100');
    assert.equal(await page.run(() => document.querySelector('#rush-said').textContent), `Rush 7 of 100. Naive engine: ${fullest('NAIVE')[6]} accepted, 4 without a seat. Safe engine: 40 accepted, all seated.`);
    await page.run(() => { const slider = document.querySelector('#rush'); slider.value = 100; slider.dispatchEvent(new Event('input')); });
    assert.equal(await press('#rush-next'), 'Rush 100 of 100');
    await page.run(() => { const slider = document.querySelector('#rush'); slider.value = 1; slider.dispatchEvent(new Event('input')); });
    assert.equal(await press('#rush-back'), 'Rush 1 of 100');
  });
});

test('on a phone, everything that can be pressed is large enough, and the labels of the race fit', { timeout: 60000 }, async () => {
  await Promise.all([320, ...PHONES.map(({ width }) => width)].flatMap((width) => ['', 'teknis/', 'en/', 'en/engineering/'].map((path) => visit(path, { width, height: 844, touch: true }, async (page) => {
    const problems = await page.run(() => {
      const shown = (element) => element.getClientRects().length && !element.closest('.skip');
      // The names of the reports are in a list of their own. WCAG asks for 24 pixels.
      const small = [...document.querySelectorAll('a, button, input, summary')].filter(shown)
        .filter((element) => Math.min(...[...element.getClientRects()].map(({ height }) => height)) < (element.closest('.src') ? 24 : 43.5))
        .map((element) => `${element.id || element.textContent}: ${element.getBoundingClientRect().height}`);
      const cut = [...document.querySelectorAll('.track i, .controls .btn, .at .btn')].filter((element) => shown(element) && element.scrollWidth > element.clientWidth + 1).map((element) => `cut: ${element.textContent}`);
      const tiny = [...document.querySelectorAll('.track i')].filter((element) => parseFloat(getComputedStyle(element).fontSize) < 14).map((element) => `tiny: ${element.textContent}`);
      return [...small, ...cut, ...tiny];
    });
    assert.deepEqual(problems, [], `${width} ${path}`);
  }))));
});

test('the names of both engines are on the first screen, complete and readable', { timeout: 60000 }, async () => {
  const laptops = [{ width: 1366, height: 633 }, { width: 1536, height: 730 }];
  const phones = [320, 360, 390].map((width) => ({ width, height: 844, touch: true }));
  await Promise.all([...laptops, { width: 720, height: 800 }, ...phones].flatMap((size) => [['', 'Mesin naif', 'Mesin aman'], ['en/', 'Naive engine', 'Safe engine']].map(([path, ...names]) => visit(path, size, async (page) => {
    const labels = () => page.run(() => [...document.querySelectorAll('.now')].map((label) => {
      // A canvas turns every way to write a color into numbers from 0 to 255.
      const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
      const light = (color) => {
        pen.fillStyle = '#0b1250';
        pen.fillRect(0, 0, 1, 1);
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
        return [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => value / 255)
          .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
          .reduce((sum, value, i) => sum + value * [0.2126, 0.7152, 0.0722][i], 0);
      };
      const contrast = (element) => {
        const [low, high] = [getComputedStyle(element).color, getComputedStyle(label).backgroundColor].map(light).sort((a, b) => a - b);
        return (high + 0.05) / (low + 0.05);
      };
      const box = label.getBoundingClientRect();
      const figure = label.closest('figure').getBoundingClientRect();
      const words = document.createRange();
      words.selectNodeContents(label);
      const text = words.getBoundingClientRect();
      return {
        name: label.querySelector('b').textContent,
        bottom: box.bottom,
        fits: box.left >= figure.left && box.right <= figure.right + 0.5 && text.right <= box.right && text.bottom <= box.bottom && figure.right <= innerWidth,
        contrast: Math.min(...[...label.children].map(contrast)),
      };
    }));
    const check = (shown, what) => {
      assert.deepEqual(shown.map(({ name }) => name), names, what);
      for (const { name, fits, contrast } of shown) assert.ok(fits && contrast >= 4.5, `${what}, ${name}: fits ${fits}, contrast ${contrast}`);
    };
    const first = await labels();
    check(first, `${size.width} ${path}`);
    // On a phone, the halls are below each other, so only the first one is on the first screen.
    for (const { name, bottom } of size.touch ? first.slice(0, 1) : first) assert.ok(bottom <= size.height, `${size.width} ${path}, ${name}: first screen`);
    await page.click('#join');
    await page.frames();
    check(await labels(), `join, ${size.width} ${path}`);
  }))));
});
