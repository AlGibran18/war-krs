// node --test demo/test/*.test.mjs. The expected numbers are read from the reports again, not through data.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { render } from '../build.mjs';
import { languages } from '../text.mjs';

const { STEP, raceForLastSeat, readRecording, totals } = createRequire(import.meta.url)('../player.js');
const file = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const result = (name) => JSON.parse(file(`docs/results/${name}`));
const add = (values) => values.reduce((a, b) => a + b, 0);
const load = result('phase-5b-load.json').runs;
const again = result('phase-6a-curve.json').runs;
const highest = (runs, value) => Math.max(...runs.map(value));
const pages = Object.fromEntries(Object.keys(languages).map((lang) => [lang, render(lang)]));
const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the player ends with the enrollments of the report, in every run', () => {
  for (const [engine, name] of [[0, 'NAIVE'], [1, 'SAFE']]) {
    load[name].forEach((run, i) => {
      const { moments, end } = readRecording(pages.id.data.recordings[i]);
      const { enrolled, withoutSeat } = totals(moments[engine], 40, end);
      assert.equal(enrolled, run.report.acceptedEnrollments);
      assert.equal(withoutSeat, run.report.seatsOverCapacity);
    });
  }
});

test('the player shows the recorded number at the end of every step', () => {
  for (const [i, recording] of pages.id.data.recordings.entries()) {
    const { moments, steps } = readRecording(recording);
    ['naive', 'safe'].forEach((name, engine) => {
      const { sections } = result(`phase-5b-load-replay/${name}-${i + 1}.json`);
      for (let step = 0; step < steps; step++) {
        const recorded = add(sections.map(({ enrolled }) => enrolled[Math.min(step, enrolled.length - 1)]));
        assert.equal(totals(moments[engine], 40, (step + 1) * STEP).enrolled, recorded, `${name} ${i + 1}, step ${step}`);
      }
    });
  }
});

test('the page shows the numbers of the reports', () => {
  const rushes = result('phase-3b-engines.json').runs;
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
    shows(rushes.NAIVE.filter(({ report }) => report.seatsOverCapacity > 0).length);
    shows(Math.max(...rushes.NAIVE.map(({ report }) => report.fullestOversoldSection)));
    shows(load.NAIVE[0].report.acceptedEnrollments);
    assert.ok(text.includes(format(highest([...load.SAFE, ...again.SAFE], (run) => run.enrollment.max) / 1000, 1)));
    assert.ok(text.includes(format(result('phase-5b-before.json').runs.SAFE[0].enrollment.max / 1000, 1)));
  }
  const text = plain(pages.id.html);
  assert.match(text, /100 dari 100 .* 0 dari 100 .* 44 dari 40/);
  assert.match(text, /955 dari 1\.032 pelanggaran/);
});

test('the response times cover every run of the safe engine, also the repeated ones', () => {
  const safe = [...load.SAFE, ...again.SAFE];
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
  assert.equal(id.data.latency.length, safe.length + load.NAIVE.length + again.NAIVE.length);
});

test('the recording stops at the last enrollment, when every class is full', () => {
  assert.equal(pages.id.data.arrivalSeconds, result('phase-5b-load.json').settings.arrivalSeconds);
  for (const name of ['naive', 'safe']) {
    for (const run of [1, 2, 3]) {
      const { sections, stepMillis } = result(`phase-5b-load-replay/${name}-${run}.json`);
      const steps = sections[0].enrolled.length;
      assert.ok((steps * stepMillis) / 1000 < pages.id.data.arrivalSeconds);
      assert.ok(sections.every(({ enrolled, capacity }) => enrolled.at(-1) >= capacity), `${name} ${run} still has seats`);
      assert.ok(sections.some(({ enrolled }) => enrolled.at(-1) > enrolled.at(-2)), `${name} ${run} goes on after the last enrollment`);
    }
  }
});

test('red marks the violations of a rule, and nothing else', () => {
  const rules = file('demo/style.css').split('}').filter((rule) => /var\(--hot(-ink)?\)/.test(rule)).map((rule) => rule.split('{')[0].trim());
  assert.deepEqual(rules.sort(), ['#without-seat', '.facts .bad dd,.duo strong', '.rules i', '.seq .n.over', '.sticks i', '.track .over', '.why .bad header b']);
});

test('the name of the language link contains the text that is visible', () => {
  for (const { html } of Object.values(pages)) {
    const [, name, wide, narrow] = html.match(/hreflang="\w+" lang="\w+" aria-label="([^"]+)"><span class="wide">([^<]+)<\/span><span class="narrow">([^<]+)</);
    for (const visible of [wide, narrow]) assert.match(name, new RegExp(`\\b${visible}\\b`));
  }
});

test('the explanation of the naive curve matches the new measurement', () => {
  const analysis = file('docs/results/phase-6a-curve-analysis.md');
  const rows = [1, 2, 3].map((run) => {
    const [naive, safe] = ['naive', 'safe'].map((name) => result(`phase-6a-curve-replay/${name}-${run}.json`));
    const at = (recording, step) => add(recording.sections.map(({ enrolled }) => enrolled[step]));
    const half = safe.withoutRepeatedCourses.findIndex((_, step) => at(safe, step) >= 1000);
    const [all, once, other] = [at(naive, half), naive.withoutRepeatedCourses[half], at(safe, half)];
    return [other, all, all - once, `${Math.round((all / other - 1) * 100)}%`, `${Math.round((once / other - 1) * 100)}%`];
  });
  rows[0].forEach((_, i) => assert.ok(analysis.includes(`| ${rows.map((row) => row[i]).join(' | ')} |`), `Row ${i + 1}: ${rows.map((row) => row[i])}`));
  // The page says "mostly": in every run, the copies are more than half of the lead.
  for (const [safe, naive, copies] of rows) assert.ok(copies > (naive - safe) / 2, `${copies} of ${naive - safe}`);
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

test('no number is typed into the texts', () => {
  const source = file('demo/text.mjs')
    .replace(/\$\{[^}]*\}/g, '')
    .replace(/^\/\/.*$|https?:[^'`\s]*|BR-\d+|\b(p50|p95|k6)\b/gm, '')
    // The definition of p95, English "GitHub" paths, and the counts of the illustration with two clicks.
    .replace(/phase-\d\w-[\w.]+/g, '')
    .replace('dipenuhi 95% permintaan', '')
    .replace('that 95% of the requests meet', '')
    .replace(/\], [012], (\[|null)|\[null, [012], /g, '')
    .replace(/SELECT 1 FROM|enrolled_count \+ 1|n\.(naive|safe)\[0\]/g, '');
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

test('the SQL fits on a phone of 390 pixels and is the SQL of the engines', () => {
  const kotlin = ['NaiveEngine', 'SafeEngine', 'EnrollmentQueries', 'Answers']
    .map((name) => file(`app/src/main/kotlin/io/github/algibran18/warkrs/enrollment/${name}.kt`))
    .join('\n');
  for (const part of ['AND enrolled_count < capacity', 'FOR UPDATE', 'SET enrolled_count = enrolled_count + 1', 'AND course_id = ?', 'SELECT count(*) FROM']) {
    assert.ok(kotlin.includes(part), `The engines do not contain ${part}`);
    assert.ok(pages.id.html.replaceAll('&lt;', '<').includes(part), `The page does not contain ${part}`);
  }
  for (const { html } of Object.values(pages)) {
    for (const [, code] of html.matchAll(/<pre[^>]*><code>([\s\S]*?)<\/code>/g)) {
      for (const line of code.replace(/<[^>]+>/g, '').replaceAll('&lt;', '<').split('\n')) {
        assert.ok(line.length <= 42, `${line.length} characters: ${line}`);
      }
    }
  }
});

test('the page loads nothing from other sites and has a preview for links', () => {
  for (const [lang, { html }] of Object.entries(pages)) {
    const loaded = [...html.matchAll(/<(?:link|script|img|iframe)\b[^>]*>/g)].map(([tag]) => tag).filter((tag) => !/rel="(canonical|alternate)"/.test(tag));
    for (const tag of loaded) assert.doesNotMatch(tag, /https?:/);
    assert.doesNotMatch(html, /window\.demo|url\(['"]?https?:/);
    const own = `https://algibran18.github.io/war-krs/${lang === 'id' ? '' : 'en/'}`;
    assert.ok(html.includes(`<meta property="og:image" content="${own}preview.png">`));
    assert.match(html, /<title>War KRS: [^<]+<\/title>\n<meta name="description" content="[^"]{80,200}">/);
  }
});
