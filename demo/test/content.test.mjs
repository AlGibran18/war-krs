// Nothing of version 1.0.0 may disappear without a reason. content-1.0.0.json was made from the page that was online.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { render } from '../build.mjs';
import { content } from './content.mjs';

const before = JSON.parse(readFileSync(new URL('content-1.0.0.json', import.meta.url), 'utf8'));
const now = Object.fromEntries(['id', 'en'].map((lang) => [lang, Object.values(render(lang).pages).map(content)]));

/** Old text that is gone on purpose, with the reason. A text that is still on a page may not be in this list. */
const menu = 'The menu now leads to the two pages and to both languages.';
const headline = 'Since Phase 8D, the first page opens with the 100 smaller rushes, because only they show students without a seat.';
const halves = 'Two lecture halls replace the two half circles, and have their own descriptions.';
const live = 'The names stand below the lecture halls, next to the counts of the report.';
const sql = 'The shortened SQL is now the complete statement of the Kotlin code.';
const unproven = 'Nothing proved the claim about tutorials. Since Phase 8E, the page says what the naive engine does.';
const address = 'Since Phase 9A, the Indonesian pages address the visitor in one way, as "kamu".';
const shortened = Object.fromEntries(['SELECT count(*) FROM enrollments', 'INSERT INTO enrollments …;', 'UPDATE sections', 'SELECT 1 FROM enrollments', 'SELECT id FROM students', 'SELECT response FROM idempotent_requests'].map((text) => [text, sql]));
const gone = {
  id: {
    ...shortened,
    'Ia memakai pola yang umum di tutorial, juga tanpa indeks unik yang akan menolak mata kuliah ganda.': unproven,
    'Ilustrasi di browser Anda, gerakannya diperlambat.': address,
    'War KRS Penyebab Bukti GitHub English EN': menu,
    '10.000 mahasiswa, 2.000 kursi': headline,
    'Kursinya 2.000.': headline,
    'Satu mesin menerima 2.007 pendaftaran.': headline,
    '10.000 mahasiswa berebut kelas saat pengisian KRS dibuka.': headline,
    'Dua mesin menerima permintaan yang sama.': headline,
    'Hanya satu yang berhenti tepat waktu.': headline,
    'War KRS: 10.000 mahasiswa, 2.000 kursi': headline,
    '0 Naif': live,
    '0 Aman': live,
    'Dua setengah lingkaran berisi kursi. Mesin naif menerima 2.007 pendaftaran untuk 2.000 kursi, mesin aman 2.000.': halves,
    'Dua setengah lingkaran berisi kursi. Kiri mesin naif, kanan mesin aman. Titik merah di luar lingkaran adalah pendaftaran yang melebihi kapasitas.': halves,
  },
  en: {
    ...shortened,
    'It follows a pattern from many tutorials, also without the unique index that would refuse a repeated course.': unproven,
    'War KRS Cause Evidence GitHub Bahasa Indonesia ID': menu,
    '10,000 students, 2,000 seats': headline,
    '2,000 seats.': headline,
    'One engine accepted 2,007 enrollments.': headline,
    '10,000 students compete for classes when course registration opens.': headline,
    'Two engines get the same requests.': headline,
    'Only one stops in time.': headline,
    'War KRS: 10,000 students, 2,000 seats': headline,
    '0 Naive': live,
    'Two half circles of seats. The naive engine accepted 2,007 enrollments for 2,000 seats, the safe engine 2,000.': halves,
    'Two half circles of seats. The naive engine is on the left, the safe engine on the right. Red dots outside the circle are enrollments over the capacity.': halves,
  },
};

for (const lang of ['id', 'en']) {
  const all = (kind) => now[lang].flatMap((page) => page[kind]);
  const readable = [...all('sentences'), ...all('script'), ...all('descriptions')].join('\n');

  test(`every sentence and number of version 1.0.0 is still there, ${lang}`, () => {
    const old = [...before[lang].sentences, ...before[lang].script, ...before[lang].descriptions];
    const missing = old.filter((text) => !readable.includes(text));
    assert.deepEqual(missing.filter((text) => !(text in gone[lang])), []);
    for (const [text, reason] of Object.entries(gone[lang])) {
      assert.ok(old.includes(text) && missing.includes(text), `"${text}" is not gone`);
      assert.ok(reason);
    }
  });

  test(`every link of version 1.0.0 is still there, ${lang}`, () => {
    const outside = before[lang].links.filter((link) => link.startsWith('https:'));
    assert.deepEqual(outside.filter((link) => !all('links').includes(link)), []);
  });

  test(`the old anchors are still on the first page, ${lang}`, () => {
    for (const anchor of ['sebab', 'bukti', 'rebutan']) assert.ok(now[lang][0].anchors.includes(anchor), anchor);
  });
}
