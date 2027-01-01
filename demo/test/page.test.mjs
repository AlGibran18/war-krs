// node --test demo/test/*.test.mjs. The expected numbers are read from the reports again, not through data.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { render } from '../build.mjs';
import { address, folders, repository } from '../page.mjs';
import { statement } from '../sql.mjs';
import { languages } from '../text.mjs';

const require = createRequire(import.meta.url);
const { ENGINES, countsAt, lastStep, momentLink, nextOver, overSteps, raceForLastSeat, readMoment, sectionsOver, totals } = require('../player.js');
const { COUNTED, DONE, fullestRush, rushAt, rushesOver, seating, timetable, withoutSeat } = require('../rushes.js');
const { gridSection, gridShape } = require('../grid.js');
const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const result = (name) => JSON.parse(file(`docs/results/${name}`));
const add = (values) => values.reduce((a, b) => a + b, 0);
const load = result('phase-7b-load.json').runs;
const highest = (runs, value) => Math.max(...runs.map(value));
const rendered = Object.fromEntries(Object.keys(languages).map((lang) => [lang, render(lang)]));
/** html is the overview and the deep dive of one language together. */
const pages = Object.fromEntries(Object.entries(rendered).map(([lang, result]) => [lang, { ...result, html: Object.values(result.pages).join('') }]));
const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the replay ends with the enrollments of the report, in every run', () => {
  const { recordings, finals } = pages.id.data;
  for (const [engine, name] of [['naive', 'NAIVE'], ['safe', 'SAFE']]) {
    load[name].forEach((run, i) => {
      const expected = { enrolled: run.report.acceptedEnrollments, tooMany: run.seats.enrollmentsOverCapacity };
      assert.deepEqual(totals(countsAt(recordings[i][engine], lastStep(recordings[i])), 40), expected);
      assert.deepEqual(finals[i][engine], expected);
    });
  }
});

test('the replay shows the recorded number of every class at every step, and nothing in between', () => {
  for (const [i, recording] of pages.id.data.recordings.entries()) {
    const last = lastStep(recording);
    for (const name of ENGINES) {
      const { sections, stepMillis } = result(`phase-7b-load-replay/${name}-${i + 1}.json`);
      assert.equal(stepMillis, 250);
      assert.deepEqual(countsAt(recording[name], 0), sections.map(() => 0));
      for (let step = 1; step <= last; step++) {
        assert.deepEqual(countsAt(recording[name], step), sections.map(({ enrolled }) => enrolled[Math.min(step, enrolled.length) - 1]), `${name} ${i + 1}, step ${step}`);
      }
    }
    const tooMany = (step) => totals(countsAt(recording.naive, step), 40).tooMany;
    const more = Array.from({ length: last }, (_, step) => step + 1).filter((step) => tooMany(step) > tooMany(step - 1));
    assert.deepEqual(overSteps(recording.naive, 40, last), more);
    assert.deepEqual(overSteps(recording.safe, 40, last), []);
  }
});

test('the next enrollment over the capacity and its classes are the ones of the recording, in every run', () => {
  for (const [i, { naive, naiveOnce }] of pages.id.data.recordings.entries()) {
    const { sections, withoutRepeatedCourses } = result(`phase-7b-load-replay/naive-${i + 1}.json`);
    assert.deepEqual(naiveOnce, withoutRepeatedCourses);
    assert.equal(naiveOnce.length, sections[0].enrolled.length);
    const over = (section, step) => (step ? Math.max(0, sections[section].enrolled[step - 1] - 40) : 0);
    const events = [];
    for (let step = 1; step <= naiveOnce.length; step++) {
      const classes = sections.map((_, section) => section).filter((section) => over(section, step) > over(section, step - 1));
      assert.deepEqual(sectionsOver(naive, 40, step), classes, `run ${i + 1}, step ${step}`);
      if (classes.length) events.push(step);
    }
    assert.ok(events.length >= 6);
    const steps = overSteps(naive, 40, naiveOnce.length);
    // From the first moment, the button visits all of them in order and then starts again.
    const visited = [];
    for (let step = 0; visited.length <= events.length; visited.push(step)) step = nextOver(steps, step);
    assert.deepEqual(visited, [...events, events[0]]);
  }
  assert.equal(nextOver([], 3), undefined);
});

test('a link opens its moment, and a wrong value becomes the one the page opens with', () => {
  const { recordings } = pages.id.data;
  const read = (search) => readMoment(search, recordings, 40);
  const opened = { run: 0, step: 75, section: 22 };
  for (const [run, recording] of recordings.entries()) {
    for (const step of [0, 1, 37, lastStep(recording)]) {
      for (const section of [0, 22, 49]) {
        const link = new URL(momentLink('https://example.org/war-krs/en/?run=9&x=1#bukti', { run, step, section }));
        assert.equal(link.origin + link.pathname + link.hash, 'https://example.org/war-krs/en/#replay');
        assert.deepEqual(read(link.search), { run, step, section });
      }
    }
  }
  assert.deepEqual(read(''), opened);
  assert.deepEqual(read('?run=1&step=37&class=5'), { run: 0, step: 37, section: 4 });
  for (const wrong of ['0', '7', '-1', '1.5', '1e1', 'x', '', '999999999999', '%00', '<b>', 'NaN', ' 1']) {
    assert.deepEqual(read(`?run=${wrong}`), opened, `run=${wrong}`);
  }
  for (const wrong of ['76', '-1', '1.5', 'x', '', '%E0%A4%A']) assert.deepEqual(read(`?step=${wrong}`), opened, `step=${wrong}`);
  for (const wrong of ['0', '51', '-3', 'x', '']) assert.deepEqual(read(`?class=${wrong}`), opened, `class=${wrong}`);
  // A step of a longer run does not exist in a shorter one.
  assert.equal(read('?run=4&step=75').step, lastStep(recordings[3]));
});

const rushReport = result('phase-7b-rushes.json').runsWithoutDoubleClicks;

test('the lecture halls end with the counts of the report, 96 and 0', () => {
  const { rushes, capacity } = pages.id.data;
  const over = (runs) => runs.filter(({ seats }) => seats.sectionsWithTooManyStudents > 0).length;
  assert.deepEqual([over(rushReport.NAIVE), over(rushReport.SAFE)], [96, 0]);
  assert.equal(rushesOver(rushes.naiveFullest, capacity, rushes.count), 96);
  assert.equal(rushesOver(rushes.safeFullest, capacity, rushes.count), 0);
  for (const { pages: { overview } } of Object.values(rendered)) {
    assert.match(overview, /<b id="naive-count">96<\/b>/);
    assert.match(overview, /<b id="safe-count">0<\/b>/);
  }
});

test('every rush in the lecture halls has the students of the report, and every seat at most one of them', () => {
  const { rushes, capacity } = pages.id.data;
  for (const [students, runs] of [[rushes.naiveFullest, rushReport.NAIVE], [rushes.safeFullest, rushReport.SAFE]]) {
    assert.equal(students.length, 100);
    runs.forEach(({ seats }, rush) => {
      assert.equal(students[rush], seats.mostStudentsInSection, `rush ${rush + 1}`);
      // The hall shows one class, so it may never claim more than the whole rush had.
      assert.ok(withoutSeat(students[rush], capacity) <= seats.studentsOverCapacity);
      assert.equal(withoutSeat(students[rush], capacity) > 0, seats.studentsOverCapacity > 0);
      const { seated } = seating(rush, { students: Math.min(capacity, students[rush]), capacity, perRow: 10, late: 1 });
      assert.equal(new Set(seated.map(({ seat }) => seat)).size, Math.min(capacity, students[rush]));
      assert.ok(seated.every(({ seat }) => seat >= 0 && seat < capacity));
    });
  }
  assert.equal(rushes.naiveFullest[fullestRush(rushes.naiveFullest)], 44);
  // "The same requests": both engines got the same seeds and the same number of attempts.
  rushReport.NAIVE.forEach((run, i) => {
    const attempts = ({ answers }) => add(Object.values(answers));
    assert.deepEqual([run.report.seed, run.report.students, attempts(run)], [rushReport.SAFE[i].report.seed, rushReport.SAFE[i].report.students, attempts(rushReport.SAFE[i])]);
  });
});

test('the 100 rushes are shown in order, and each is counted once', () => {
  const { naiveFullest, count } = pages.id.data.rushes;
  const table = timetable(count);
  const whole = table.at(-1).start + table.at(-1).time;
  assert.ok(whole < 20000, `${whole} ms`);
  let before = { rush: 0, counted: 0 };
  for (let elapsed = 0; elapsed <= whole + 50; elapsed += 5) {
    const now = rushAt(table, elapsed);
    assert.ok(now.rush - before.rush <= 1 && now.rush >= before.rush);
    assert.ok(now.counted - before.counted <= 1 && now.counted >= before.counted);
    assert.equal(now.counted, now.progress >= COUNTED ? now.rush + 1 : now.rush);
    assert.equal(now.ended, elapsed >= whole);
    before = now;
  }
  assert.deepEqual([before.rush, before.progress, before.counted], [99, DONE, 100]);
  // While it plays, the count is the one of the rushes that have been shown.
  for (const counted of [0, 1, 7, 50, 100]) assert.equal(rushesOver(naiveFullest, 40, counted), rushReport.NAIVE.slice(0, counted).filter(({ seats }) => seats.mostStudentsInSection > 40).length);
});

test('the pages say what is measured and what is an illustration in the lecture halls', () => {
  assert.match(plain(pages.id.html), /kelas terpenuh di setiap serbuan, dihitung per mahasiswa berbeda, tanpa klik ganda\. Gerakan mereka, dan bagian saat kamu ikut, adalah ilustrasi\./);
  assert.match(plain(pages.en.html), /the fullest class of every rush, counted as different students, without double clicks\. Their movement, and the part where you join, are an illustration\./);
});

test('every class and every seat has its place in the grid', () => {
  const { recordings, sections, capacity } = pages.id.data;
  assert.equal(sections * capacity, 2000);
  for (const recording of recordings) for (const engine of ENGINES) assert.equal(recording[engine].length, sections);
  for (const width of [280, 350, 590]) {
    const { column, seat, top, height } = gridShape(width, (width * 23) / 50, sections, capacity);
    assert.ok(Math.abs(seat * capacity + top - height) < 1e-9);
    for (let section = 0; section < sections; section++) assert.equal(gridSection((section + 0.5) * column, width, sections), section);
    assert.equal(gridSection(-5, width, sections), 0);
    assert.equal(gridSection(width + 5, width, sections), sections - 1);
  }
});

test('the page shows the numbers of the reports', () => {
  const rushes = result('phase-7b-rushes.json').runsWithoutDoubleClicks;
  const crashes = [...result('phase-4-crashes.json').crashes, ...result('phase-5a-queue.json').kills];
  const violations = (runs, rule) => add(runs.map(({ report }) => (rule ? report.violations[rule] : add(Object.values(report.violations)))));
  assert.equal(add(crashes.map((crash) => crash.lostEnrollments)), 0);
  assert.equal(violations(load.SAFE), 0);
  for (const { html, format } of Object.values(pages)) {
    const text = plain(html);
    const shows = (...words) => {
      const phrase = words.map((word) => (typeof word === 'number' ? format(word) : word)).join(' ');
      assert.ok(text.includes(phrase), `The page does not show "${phrase}"`);
    };
    for (const number of [10000, 2000, violations(load.NAIVE), violations(load.NAIVE, 'BR-03'), crashes.length]) shows(number);
    shows(rushes.NAIVE.filter(({ seats }) => seats.sectionsWithTooManyStudents > 0).length);
    shows(Math.max(...rushes.NAIVE.map(({ seats }) => seats.mostStudentsInSection)));
    shows(load.NAIVE[0].report.acceptedEnrollments);
    assert.ok(text.includes(format(highest(load.SAFE, (run) => run.enrollment.max) / 1000, 1)));
    assert.ok(text.includes(format(result('phase-5b-before.json').runs.SAFE[0].enrollment.max / 1000, 1)));
  }
  const text = plain(pages.id.html);
  assert.match(text, /96 dari 100 .* 0 dari 100 .* 44 dari 40/);
  assert.match(text, /1\.940 dari 2\.094 pelanggaran/);
});

test('the response times cover every run of both engines', () => {
  const safe = load.SAFE;
  const p95 = Math.round(highest(safe, (run) => run.enrollment['p(95)']));
  const median = Math.round(highest(safe, (run) => run.enrollment.med));
  const queue = Math.round(highest(safe, (run) => run.queueTime.max) / 1000);
  assert.ok(p95 < 500);
  const { id, en } = pages;
  assert.equal(id.text.latency.title, `p95 mesin aman paling lama ${p95} ms dalam ${safe.length} pengujian`);
  assert.equal(en.text.latency.title, `The highest p95 of the safe engine in ${safe.length} test runs is ${p95} ms`);
  for (const part of [`di ${safe.length} dari ${safe.length} pengujian`, `paling lama ${median} ms`, `antre terlamanya ${queue} detik`]) assert.ok(id.text.latency.lead.includes(part), part);
  for (const part of [`in ${safe.length} of ${safe.length} test runs`, `at most ${median} ms`, `queue was ${queue} seconds`]) assert.ok(en.text.latency.lead.includes(part), part);
  // The chart and the table show the same runs as the title.
  assert.equal(id.data.latency.length, safe.length + load.NAIVE.length);
});

test('the recording stops at the last enrollment, when every class is full', () => {
  assert.equal(pages.id.data.arrivalSeconds, result('phase-7b-load.json').settings.arrivalSeconds);
  for (const name of ['naive', 'safe']) {
    for (const run of load.SAFE.keys()) {
      const { sections, stepMillis } = result(`phase-7b-load-replay/${name}-${run + 1}.json`);
      const steps = sections[0].enrolled.length;
      assert.ok((steps * stepMillis) / 1000 < pages.id.data.arrivalSeconds);
      assert.ok(sections.every(({ enrolled, capacity }) => enrolled.at(-1) >= capacity), `${name} ${run + 1} still has seats`);
      assert.ok(sections.some(({ enrolled }) => enrolled.at(-1) > enrolled.at(-2)), `${name} ${run + 1} goes on after the last enrollment`);
    }
  }
});

test('the menu leads to both pages, and the language link to the same page in the other language', () => {
  for (const [lang, names] of Object.entries(folders)) {
    for (const [kind, folder] of Object.entries(names)) {
      const html = rendered[lang].pages[kind];
      const base = `${address}${folder}index.html`;
      const links = [...html.match(/<header[\s\S]*?<\/header>/)[0].matchAll(/<a href="([^"]+)"([^>]*)>([^<]+)</g)].map(([, href, attributes, name]) => ({ to: new URL(href, base).href, attributes, name }));
      const place = (code, other) => `${address}${folders[code][other]}index.html`;
      assert.deepEqual(links.map(({ to }) => to), [place(lang, 'overview'), place(lang, 'deep'), repository, place('id', kind), place('en', kind)]);
      assert.deepEqual(links.filter(({ attributes }) => attributes.includes('aria-current')).map(({ to }) => to), [place(lang, kind), place(lang, kind)]);
      // The name for a screen reader contains the visible text.
      for (const { attributes, name } of links.slice(3)) assert.match(attributes, new RegExp(`aria-label="${name}, `));
      assert.ok(html.includes(`<link rel="canonical" href="${address}${folder}">`));
    }
  }
});

test('every link inside the site leads to a page and an anchor that exist', () => {
  const targets = new Map(Object.entries(folders).flatMap(([lang, names]) => Object.entries(names).map(([kind, folder]) => [`${address}${folder}index.html`, rendered[lang].pages[kind]])));
  for (const [base, html] of targets) {
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const url = new URL(href, base);
      if (!url.href.startsWith(address)) continue;
      const target = targets.get(url.origin + url.pathname);
      assert.ok(target, `${base}: ${href}`);
      if (url.hash) assert.ok(target.includes(` id="${url.hash.slice(1)}"`), `${base}: ${href}`);
    }
    const ids = [...html.replace(/<script>[\s\S]*/, '').matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    assert.equal(new Set(ids).size, ids.length, 'An id is used twice');
  }
});

test('the page counts enrollments, and says so where students and enrollments differ', () => {
  for (const { html, format } of Object.values(pages)) {
    const text = plain(html);
    for (const { seats } of load.NAIVE) assert.doesNotMatch(text, new RegExp(`${format(seats.enrollments).replace('.', '\\.')} (different |simulated )?(students|mahasiswa)`));
  }
  const crowded = load.NAIVE.filter(({ seats }) => seats.sectionsWithTooManyStudents > 0).length;
  const faster = load.NAIVE.filter((run, i) => run.enrollment.med < load.SAFE[i].enrollment.med).length;
  assert.match(plain(pages.id.html), new RegExp(`kelas yang kelebihan muncul di ${crowded} dari ${load.NAIVE.length} pengujian`));
  assert.match(plain(pages.en.html), new RegExp(`too full in ${crowded} of these ${load.NAIVE.length} test runs`));
  // The pages say without a number that the naive engine is faster.
  assert.equal(faster, load.NAIVE.length);
  // Without double clicks, a student can still be saved twice from two browser tabs, so the page counts different students.
  assert.ok(pages.id.data.rushes.naiveOver.every((value, i) => value === result('phase-7b-rushes.json').runsWithoutDoubleClicks.NAIVE[i].seats.studentsOverCapacity));
});

test('the explanation of the naive curve matches both measurements', () => {
  const analysis = file('docs/results/phase-6a-curve-analysis.md');
  for (const [folder, runs] of [['phase-6a-curve-replay', [1, 2, 3]], ['phase-7b-load-replay', [1, 2, 3, 4, 5, 6]]]) {
    const rows = runs.map((run) => {
      const [naive, safe] = ['naive', 'safe'].map((name) => result(`${folder}/${name}-${run}.json`));
      const at = (recording, step) => add(recording.sections.map(({ enrolled }) => enrolled[step]));
      const half = safe.withoutRepeatedCourses.findIndex((_, step) => at(safe, step) >= 1000);
      const [all, once, other] = [at(naive, half), naive.withoutRepeatedCourses[half], at(safe, half)];
      return [other, all, all - once, `${Math.round((all / other - 1) * 100)}%`, `${Math.round((once / other - 1) * 100)}%`];
    });
    rows[0].forEach((_, i) => assert.ok(analysis.includes(`| ${rows.map((row) => row[i]).join(' | ')} |`), `${folder}: | ${rows.map((row) => row[i]).join(' | ')} |`));
    // The page says "mostly": in every run, the copies are more than half of the lead.
    for (const [safe, naive, copies] of rows) assert.ok(copies > (naive - safe) / 2, `${copies} of ${naive - safe}`);
  }
});

test('in the race for the last seat, only the naive engine can put two students in it', () => {
  const problems = new Set();
  for (let gap = 0; gap <= 52; gap++) {
    const { naive, safe } = raceForLastSeat(gap);
    assert.equal(safe.savedAt.length, 1, `safe, gap ${gap}`);
    // The second student is counted wrong exactly when the first one has not been saved yet.
    assert.equal(naive.savedAt.length, gap < naive.savedAt[0] ? 2 : 1, `naive, gap ${gap}`);
    problems.add(naive.savedAt.length);
    for (const { end, students } of [naive, safe]) {
      assert.ok(end <= 100, `gap ${gap} ends at ${end}`);
      for (const parts of students) parts.slice(1).forEach((part, i) => assert.equal(part.from, parts[i].from + parts[i].length));
    }
  }
  assert.equal(problems.size, 2, 'A visitor should be able to see both results');
});

test('each page is at most 60 KB when compressed', () => {
  // One request loads the HTML with its styles, scripts, and recordings inside. GitHub Pages sends it with gzip.
  // Not counted: the font, which both pages share and the browser keeps, the logo as the icon of the tab, and the picture for shared links.
  for (const [lang, { pages: parts }] of Object.entries(rendered)) {
    for (const [kind, html] of Object.entries(parts)) {
      const size = gzipSync(html).length;
      assert.ok(size <= 60000, `${lang} ${kind} has ${size} bytes`);
      assert.deepEqual([...html.matchAll(/<(?:script|img|iframe|link rel="stylesheet")[^>]*(?:src|href)=/g)], []);
    }
  }
});

test('no number is typed into the texts', () => {
  const source = file('demo/text.mjs')
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/^\/\/.*$|https?:[^'`\s]*|BR-\d+|\b(p50|p95|k6)\b/gm, '')
    // The definition of p95, English "GitHub" paths, and the counts of the illustration with two clicks.
    .replace(/phase-\d\w?-[\w.]+/g, '')
    .replace('dipenuhi 95% permintaan', '')
    .replace('that 95% of the requests meet', '')
    .replace(/\], [012], (\[|null)|\[null, [012], /g, '');
  assert.deepEqual(source.match(/.*\d.*/g), null);
});

test('both languages have the same parts', () => {
  const shape = (value) =>
    Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, shape(part)])) : typeof value;
  assert.deepEqual(shape(pages.id.text), shape(pages.en.text));
  for (const { html } of Object.values(pages)) assert.doesNotMatch(plain(html), /undefined|NaN|\[object/);
});

test('the page says that it is a recording of simulated students, and uses one word for the engines', () => {
  assert.match(plain(pages.id.html), /Ini rekaman pengujian\. Semua mahasiswa adalah simulasi\./);
  assert.match(plain(pages.en.html), /This is a recorded test\. All students are simulated\./);
  assert.doesNotMatch(plain(pages.id.html), /sistem/i);
  assert.equal(plain(pages.id.html).match(/p95 adalah/g).length, 1);
});

test('every statement on the page is a complete statement of the Kotlin code, and fits on a phone of 390 pixels', () => {
  const flat = (code) => code.replace(/\s+/g, ' ').replace(/ ?([(),]) ?/g, '$1').trim();
  const kotlin = ['NaiveEngine', 'SafeEngine', 'EnrollmentQueries', 'Answers']
    .map((name) => file(`app/src/main/kotlin/io/github/algibran18/warkrs/enrollment/${name}.kt`))
    .join('\n');
  // Every text between quotes, as one line per statement and with the schema of both engines.
  const written = new Set([...kotlin.matchAll(/"""([\s\S]*?)"""|"([^"\n]*)"/g)]
    .map(([, long, short]) => flat(long ?? short))
    .flatMap((sql) => ['naive', 'safe'].map((schema) => sql.replaceAll('$schema', schema))));
  for (const { html } of Object.values(pages)) {
    const blocks = [...html.matchAll(/<pre[^>]*><code>([\s\S]*?)<\/code>/g)].map(([, code]) => code);
    assert.equal(blocks.length, 4);
    const shown = blocks.flatMap((code) => {
      const sql = code.replace(/<i>.*?<\/i>/g, '').replace(/<[^>]+>/g, '').replaceAll('&lt;', '<');
      for (const line of code.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').split('\n')) assert.ok(line.length <= 42, `${line.length} characters: ${line}`);
      return sql.split(';').map(flat).filter(Boolean);
    });
    assert.equal(shown.length, 7);
    for (const sql of shown) assert.ok(written.has(sql), `Not in the Kotlin code: ${sql}`);
    assert.ok(html.includes('<em>AND enrolled_count &lt; capacity</em>') && html.includes('<em>FOR UPDATE</em>'));
  }
});

test('the build stops when a statement is gone from the code', () => {
  assert.throws(() => statement('fun other() = "SELECT 1"', 'fun hasCourse(', 'safe'), /no SQL after "fun hasCourse\("/);
  assert.throws(() => statement('fun hasCourse() = 1', 'fun hasCourse(', 'safe'), /no SQL/);
});

test('the page loads nothing from other sites and has a preview for links', () => {
  for (const [lang, kind] of Object.keys(folders).flatMap((code) => [[code, 'overview'], [code, 'deep']])) {
    const html = rendered[lang].pages[kind];
    const loaded = [...html.matchAll(/<(?:link|script|img|iframe)\b[^>]*>/g)].map(([tag]) => tag).filter((tag) => !/rel="(canonical|alternate)"/.test(tag));
    for (const tag of loaded) assert.doesNotMatch(tag, /https?:/);
    assert.doesNotMatch(html, /window\.demo|url\(['"]?https?:/);
    const own = `https://algibran18.github.io/war-krs/${lang === 'id' ? '' : 'en/'}`;
    assert.ok(html.includes(`<meta property="og:image" content="${own}preview.png">`));
    assert.match(html, /<title>War KRS: [^<]+<\/title>\n<meta name="description" content="[^"]{80,200}">/);
  }
});

test('the logo is the same file everywhere, and a screen reader does not read it in the menu', () => {
  const logo = file('demo/logo.svg');
  const shapes = (svg) => [...svg.matchAll(/<(rect|circle|path)\b[^>]*>/g)].map(([tag]) => tag);
  assert.equal(shapes(logo).length, 8);
  for (const { pages: parts } of Object.values(rendered)) {
    for (const html of Object.values(parts)) {
      const [header] = html.match(/<header class="in top"[\s\S]*?<\/header>/);
      assert.match(header, /<b><svg class="logo" viewBox="0 0 64 64" aria-hidden="true">/);
      assert.deepEqual(shapes(header), shapes(logo));
      assert.match(html, /<link rel="icon" href="[./]*logo\.svg" type="image\/svg\+xml">/);
    }
  }
  for (const readme of ['README.md', 'README.id.md']) assert.match(file(readme).split('\n', 3).join('\n'), /src="docs\/images\/banner(\.id)?\.png"/);
  // demo/pictures.mjs draws the banner with the same file.
  assert.match(file('demo/pictures.mjs'), /<img src="logo\.svg" alt="">/);
});
