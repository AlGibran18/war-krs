// The results in both README files must match the saved reports.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const root = new URL('../../', import.meta.url);
const file = (path) => readFileSync(new URL(path, root), 'utf8');
const result = (name) => JSON.parse(file(`docs/results/${name}.json`));
const sum = (values) => values.reduce((a, b) => a + b, 0);
const total = (violations) => sum(Object.values(violations));
const readmes = { 'README.md': 'en-US', 'README.id.md': 'id-ID' };

const load = result('phase-7b-load');
const { NAIVE: naive, SAFE: safe } = load.runs;
const rushReport = result('phase-7b-rushes');
const rushes = ['runs', 'runsWithoutDoubleClicks'].flatMap((kind) => [rushReport[kind].NAIVE, rushReport[kind].SAFE]);
const three = result('phase-9b-rushes');
const causes = result('phase-9c-busy');
const { trials } = result('phase-9c-warmup');
const { starts } = result('phase-9d-pool');
const crashes = result('phase-4-crashes').crashes;
const redis = result('phase-5a-queue').kills;
const kills = ['Application', 'PostgreSQL'].map((component) => crashes.filter((crash) => crash.component === component));

const source = (path, pattern) => {
  const match = file(path).match(pattern);
  assert.ok(match, `${path} has no ${pattern}`);
  return Number(match[1].replaceAll(',', ''));
};
const highest = (runs, value) => Math.max(...runs.map(value));
const lowest = (runs, value) => Math.min(...runs.map(value));
const count = (runs, value) => runs.filter(value).length;

/**
 * Every sentence and table row with a number, in both languages. Each must be in the README, word for word, and
 * outside of them the README has no number. So a changed number always makes a test fail, also in the picture text.
 */
function facts(lang, format) {
  const say = (english, indonesian) => (lang === 'en-US' ? english : indonesian);
  const of = (part, all) => say(`${format(part)} of ${format(all)}`, `${format(part)} dari ${format(all)}`);
  const to = (from, until) => say(`${format(from)} to ${format(until)}`, `${format(from)} sampai ${format(until)}`);
  const row = (english, indonesian, cells) => `| ${say(english, indonesian)} | ${cells.join(' | ')} |`;
  const each = (runs, value) => runs.map((run) => format(Math.round(value(run)))).join(', ');
  const both = (value, bold = '') => [each(naive, value), `${bold}${each(safe, value)}${bold}`];

  const students = format(load.settings.students);
  const seats = format(naive[0].seats.seats);
  const accepted = (run) => run.seats.enrollments;
  const different = (run) => run.seats.differentStudents;
  const p95 = (run) => Math.round(run.enrollment['p(95)']);
  const broken = sum(naive.map((run) => total(run.report.violations)));
  const copies = sum(naive.map((run) => run.report.violations['BR-03']));
  const slowest = (runs) => format(highest(runs, (run) => run.enrollment.max) / 1000, 1);
  const older = [...result('phase-5b-load').runs.SAFE, ...result('phase-6a-curve').runs.SAFE];
  const before = format(Math.floor(highest(result('phase-5b-before').runs.SAFE, (run) => run.enrollment.max) / 1000));
  const latency = source('docs/results/phase-7b-load.md', /latency below (\d+) ms/);
  const errors = source('docs/results/phase-7b-load.md', /Less than ([\d.]+)% server errors/);
  const failed = sum(safe.map((run) => run.enrollmentErrors + run.queueErrors));
  const faster = count(naive, (run, i) => run.enrollment.med < safe[i].enrollment.med && p95(run) < p95(safe[i]));
  const reached = (value) => of(count(safe, value), safe.length);
  const attempts = source('app/src/test/kotlin/io/github/algibran18/warkrs/rush/RushPlan.kt', /Every student makes (\d) attempts/);

  const rushCount = rushes[0].length;
  const crowded = (run) => run.seats.studentsOverCapacity > 0;
  const rushStudents = format(rushes[0][0].report.students);
  const together = source('docs/results/phase-7b-rushes.md', /up to (\d+) of them at the same time/);
  const fullest = format(highest(rushes[2], (run) => run.seats.mostStudentsInSection));
  const capacity = source('docs/results/phase-7b-rushes.md', /Most different students in a section of (\d+) seats/);
  // The safe engine is the second and the fourth column.
  const rush = (value, bold) => rushes.map((runs, i) => { const cell = of(count(runs, value), runs.length); return i % 2 || i === bold ? `**${cell}**` : cell; });

  const crash = (byCrash, byRedis, bold = '') => [...kills.map((runs) => sum(runs.map(byCrash))), sum(redis.map(byRedis))].map((value) => `${bold}${format(value)}${bold}`);
  const killed = format(kills[0].length);
  const crashCount = format(crashes.length + redis.length);
  const crashStudents = format(source('docs/results/phase-4-crashes.md', /Each kill hit a rush of ([\d,]+) simulated/));
  const away = format(Math.round(redis[0].secondsWithoutRedis));

  const settings = 'app/src/main/resources/application.yaml';
  const places = format(source(settings, /max-active: (\d+)/));
  const minutes = source(settings, /permit-lifetime: (\d+)m/);
  const allowedClock = format(source('app/src/test/kotlin/io/github/algibran18/warkrs/rush/DockerClock.kt', /ALLOWED_ERROR_PERCENT = (\d+)\.0/));

  const ciStudents = format(source('.github/workflows/ci.yml', /loadReport -Pruns=1 -Pstudents=(\d+)/));
  const backendTests = readdirSync(new URL('app/src/test/kotlin', root), { recursive: true })
    .filter((name) => name.endsWith('.kt') && !name.endsWith('ReportTest.kt'))
    .reduce((all, name) => all + (file(`app/src/test/kotlin/${name.replaceAll('\\', '/')}`).match(/@(Parameterized)?Test\b/g) ?? []).length, 0);
  assert.ok(backendTests > 100, `${backendTests} backend tests`);
  const noSeat = [rushes[2], rushes[3]].map((runs) => count(runs, crowded));
  const lost = sum(crash((run) => run.lostEnrollments + run.lostAtEnd, (run) => run.lostEnrollments).map(Number));

  // Three engines
  const compared = (kind, english = '', indonesian = '') => {
    const engines = ['NAIVE', 'NAIVE_UNIQUE', 'SAFE'].map((engine) => three[kind][engine]);
    const line = (en, id, value) => row(en + english, id + indonesian, engines.map(value).map((cell, i) => (i === 2 ? `**${cell}**` : cell)));
    const rule = (name) => (runs) => format(sum(runs.map((run) => run.report.violations[name])));
    return [
      line('Course saved twice', 'Mata kuliah tersimpan dua kali', rule('BR-03')),
      line('Class over capacity', 'Kelas melebihi kapasitas', rule('BR-01')),
      line('Over the credit limit', 'Melebihi batas SKS', rule('BR-04')),
      line('Schedule conflict', 'Jadwal bentrok', rule('BR-05')),
      line('Rushes with any broken rule', 'Serbuan dengan pelanggaran aturan', (runs) => of(count(runs, (run) => total(run.report.violations) > 0), runs.length)),
    ];
  };
  const [overWithout, overWith] = ['NAIVE', 'NAIVE_UNIQUE'].map((engine) => format(sum(three.runsWithoutDoubleClicks[engine].map((run) => run.report.violations['BR-01']))));
  const everyRun = [three.runs, three.runsWithoutDoubleClicks].flatMap((kind) => Object.values(kind).flat());
  const busy = (runs) => sum(runs.map((run) => run.answers.BUSY ?? 0));

  // The causes of BUSY
  const byEngine = ['NAIVE', 'NAIVE_UNIQUE', 'SAFE'].map((engine) => [causes.runs, causes.runsWithoutDoubleClicks].flatMap((kind) => kind[engine]));
  const caused = (...names) => byEngine.map((runs) => format(sum(runs.flatMap((run) => names.map((name) => run.busyCauses[name] ?? 0)))));
  const measured = byEngine.flat();
  const isBusy = (run) => busy([run]) > 0;
  const duration = (run) => run.background.durationMillis;
  const slowestQuarter = byEngine.flatMap((runs) => [...runs].sort((a, b) => duration(b) - duration(a)).slice(0, runs.length / 4));
  const waitsForApplication = byEngine.map((runs) => Math.round(sum(runs.map((run) => run.background.averageWaits['idle in transaction'])) / runs.length));
  const firstRushes = trials.map((trial) => trial.warmUp.NAIVE[0]);
  const connections = source('app/src/main/resources/application.yaml', /maximum-pool-size: (\d+)/);
  const connectionSeconds = source('app/src/main/resources/application.yaml', /connection-timeout: (\d+)/) / 1000;

  // The size of the connection pool, as in PoolReport.kt
  const pools = [...new Set(starts.map((start) => start.size))].sort((a, b) => a - b);
  const largest = pools.at(-1);
  const poolRuns = (place, size) => starts.filter((start) => start.place === place && start.size === size).flatMap((start) => start.runs.SAFE);
  const middle = (values) => { const sorted = [...values].sort((a, b) => a - b); return (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2; };
  const poolTime = (place, size, value) => format(middle(poolRuns(place, size).map(value)), 1);
  const gain = (from, other) => {
    const ratios = other.map((run) => run.duration / from.find((before) => before.seed === run.seed).duration);
    return { percent: format(Math.round((1 - middle(ratios)) * 100)), seeds: of(count(ratios, (ratio) => ratio < 1), ratios.length) };
  };
  const larger = (place) => gain(poolRuns(place, connections), poolRuns(place, largest));
  const moved = gain(poolRuns('SAME_PROCESS', connections), poolRuns('DOCKER', connections));
  const durations = (place) => pools.map((size) => `${poolTime(place, size, (run) => run.duration / 1000)} ${say('s', 'dtk')}`);

  return [
    // Before the results
    say(`put ${fullest} students in a class of ${capacity} seats with the naive engine, and ${highest(rushes[3], (run) => run.seats.mostStudentsInSection)} with the safe engine`, `memasukkan ${fullest} mahasiswa ke kelas berisi ${capacity} kursi dengan mesin naif, dan ${highest(rushes[3], (run) => run.seats.mostStudentsInSection)} dengan mesin aman`),
    row('**Correct**', '**Benar**', [say(`${sum(safe.map((run) => run.violations))} broken rules in ${safe.length} load tests of the safe engine, each with ${students} simulated students`, `${sum(safe.map((run) => run.violations))} pelanggaran aturan dalam ${safe.length} uji beban mesin aman, masing-masing dengan ${students} mahasiswa simulasi`)]),
    row('**Compared**', '**Dibandingkan**', [say(`In ${rushCount} smaller rushes with the same requests, students had no seat in ${noSeat[0]} with the naive engine, and in ${noSeat[1]} with the safe one`, `Dalam ${rushCount} serbuan kecil dengan permintaan yang sama, ada mahasiswa tanpa kursi di ${noSeat[0]} serbuan mesin naif dan ${noSeat[1]} serbuan mesin aman`)]),
    row('**Survived crashes**', '**Utuh setelah dimatikan**', [say(`${crashCount} kills of the application, PostgreSQL, and Redis, and ${lost} accepted enrollments lost`, `Aplikasi, PostgreSQL, dan Redis dimatikan paksa ${crashCount} kali, dan ${lost} pendaftaran diterima yang hilang`)]),
    row('**Fast enough**', '**Cukup cepat**', [say(`p95 of at most ${highest(safe, p95)} ms in the load tests, with a target below ${latency} ms`, `p95 paling tinggi ${highest(safe, p95)} ms dalam uji beban, dengan target di bawah ${latency} ms`)]),
    say('There are more than 100 backend tests.', 'Ada lebih dari 100 tes backend.'),
    say(`sends a rush of ${ciStudents} simulated students through both engines`, `mengirim serbuan ${ciStudents} mahasiswa simulasi ke kedua mesin`),
    say(`stays correct while ${students} simulated students compete`, `tetap benar saat ${students} mahasiswa simulasi berebut`),
    say(`with the naive engine, students had no seat in ${of(count(rushes[2], crowded), rushCount)} rushes, with the safe engine in ${count(rushes[3], crowded)}]`, `dengan mesin naif, ada mahasiswa tanpa kursi di ${of(count(rushes[2], crowded), rushCount)} serbuan, dengan mesin aman di ${count(rushes[3], crowded)}]`),
    say(`can put ${fullest} students in a class of ${capacity}.`, `bisa memasukkan ${fullest} mahasiswa ke kelas berisi ${capacity} kursi.`),

    // 10,000 students
    say(`### ${students} students`, `### ${students} mahasiswa`),
    say(`${students} simulated students arrived within ${load.settings.arrivalSeconds} seconds`, `${students} mahasiswa simulasi datang dalam ${load.settings.arrivalSeconds} detik`),
    say(`tried to enroll ${attempts} times each. Both engines got the same requests in ${naive.length} runs:`, `mencoba mendaftar ${attempts} kali. Kedua mesin menerima permintaan yang sama dalam ${naive.length} pengujian:`),
    row('Broken rules in each run', 'Pelanggaran aturan di setiap pengujian', both((run) => total(run.report.violations), '**')),
    row('Enrollments over capacity in each run', 'Pendaftaran melebihi kapasitas di setiap pengujian', both((run) => run.seats.enrollmentsOverCapacity, '**')),
    row('Accepted enrollments lost', 'Pendaftaran diterima yang hilang', [naive, safe].map((runs) => sum(runs.map((run) => run.lostEnrollments)))),
    row('Enrollment latency p50 in each run, ms', 'p50 waktu pendaftaran di setiap pengujian, ms', both((run) => run.enrollment.med)),
    row('Enrollment latency p95 in each run, ms', 'p95 waktu pendaftaran di setiap pengujian, ms', both(p95)),
    row('Longest time in the queue in each run, s', 'Waktu antre terlama di setiap pengujian, detik', both((run) => run.queueTime.max / 1000)),
    say('p50 and p95 are the times that 50% and 95% of the requests stay below.', 'p50 dan p95 adalah batas waktu yang dipenuhi 50% dan 95% permintaan.'),
    say(`It accepted ${to(lowest(naive, accepted), highest(naive, accepted))} enrollments for ${seats} seats, but only ${to(lowest(naive, different), highest(naive, different))} remain when each student counts once per class.`, `Ia menerima ${to(lowest(naive, accepted), highest(naive, accepted))} pendaftaran untuk ${seats} kursi, tetapi hanya tersisa ${to(lowest(naive, different), highest(naive, different))} kalau setiap mahasiswa dihitung sekali per kelas.`),
    say(`Its p50 and its p95 were lower in ${of(faster, naive.length)} runs.`, `p50 dan p95-nya lebih rendah di ${of(faster, naive.length)} pengujian.`),
    say(`${format(copies)} of the ${format(broken)} broken rules are such copies`, `${format(copies)} dari ${format(broken)} pelanggaran adalah salinan seperti itu`),
    row('No broken rule', 'Tidak ada pelanggaran aturan', [sum(safe.map((run) => run.violations)), say(`Yes, in ${reached((run) => run.violations === 0)} runs`, `Ya, di ${reached((run) => run.violations === 0)} pengujian`)]),
    row(`Enrollment latency p95 below ${latency} ms, without queue time`, `p95 waktu pendaftaran di bawah ${latency} ms, tanpa waktu antre`, [`${to(lowest(safe, p95), highest(safe, p95))} ms`, say(`Yes, in ${reached((run) => run.p95 < latency)} runs`, `Ya, di ${reached((run) => run.p95 < latency)} pengujian`)]),
    row(`Less than ${format(errors, 1)}% server errors, including \`BUSY\``, `Kesalahan server kurang dari ${format(errors, 1)}%, termasuk \`BUSY\``, [say(`${failed} errors`, `${failed} kesalahan`), say(`Yes, in ${reached((run) => run.reachesErrors)} runs`, `Ya, di ${reached((run) => run.reachesErrors)} pengujian`)]),
    say(`Its slowest single enrollment took ${slowest(safe)} seconds, and ${slowest(older)} seconds in [older runs]`, `Pendaftaran terlamanya memakan ${slowest(safe)} detik, dan ${slowest(older)} detik di [pengujian lama]`),
    say(`one enrollment took ${before} seconds`, `satu pendaftaran memakan ${before} detik`),

    // Smaller rushes
    say(`### ${rushCount} smaller rushes`, `### ${rushCount} serbuan yang lebih kecil`),
    say(`Each rush had ${rushStudents} simulated students, up to ${together} of them at the same time.`, `Setiap serbuan berisi ${rushStudents} mahasiswa simulasi, paling banyak ${together} pada saat yang sama.`),
    row('Rushes with more enrollments than seats in a class', 'Serbuan dengan kelas yang pendaftarannya melebihi kursi', rush((run) => run.seats.sectionsOverCapacity > 0)),
    row('Rushes with more different students than seats in a class', 'Serbuan dengan kelas yang mahasiswa berbedanya melebihi kursi', rush((run) => run.seats.sectionsWithTooManyStudents > 0, 2)),
    row('Rushes with any broken rule', 'Serbuan dengan pelanggaran aturan', rush((run) => total(run.report.violations) > 0)),
    row('Double clicks with two different answers', 'Klik ganda dengan dua jawaban berbeda', [...rushes.slice(0, 2).map((runs) => format(sum(runs.map((run) => run.changedRepeats)))), '–', '–']),
    row('`BUSY` answers', 'Jawaban `BUSY`', rushes.map((runs) => sum(runs.map((run) => run.answers.BUSY ?? 0)))),
    say(`the fullest class of the naive engine had ${fullest} different students in ${capacity} seats.`, `kelas terpenuh di mesin naif berisi ${fullest} mahasiswa berbeda untuk ${capacity} kursi.`),

    // The unique index
    say(`in ${three.runs.SAFE.length} rushes with double clicks and ${three.runsWithoutDoubleClicks.SAFE.length} without.`, `dalam ${three.runs.SAFE.length} serbuan dengan klik ganda dan ${three.runsWithoutDoubleClicks.SAFE.length} tanpa klik ganda.`),
    ...compared('runs'),
    ...compared('runsWithoutDoubleClicks', ', no double clicks', ', tanpa klik ganda'),
    say(`${overWithout} over capacity without it, and ${overWith} with it.`, `${overWithout} melebihi kapasitas tanpa indeks, dan ${overWith} dengan indeks.`),
    say(`${of(busy(everyRun), sum(everyRun.map((run) => total(run.answers))))} requests got \`BUSY\``, `${of(busy(everyRun), sum(everyRun.map((run) => total(run.answers))))} permintaan mendapat \`BUSY\``),
    say(`The older measurement had ${busy(rushes.flat())}.`, `Pengukuran lama hanya punya ${busy(rushes.flat())}.`),

    // The causes of BUSY
    say(`${of(busy(measured), sum(measured.map((run) => total(run.answers))))} requests got \`BUSY\`, in ${of(count(measured, isBusy), measured.length)} rushes`, `${of(busy(measured), sum(measured.map((run) => total(run.answers))))} permintaan mendapat \`BUSY\`, di ${of(count(measured, isBusy), measured.length)} serbuan`),
    row(`No free database connection within ${connectionSeconds} seconds`, `Tidak ada koneksi database yang bebas dalam ${connectionSeconds} detik`, caused('NO_CONNECTION')),
    row('A lock, a slow statement, a lost connection, or Redis', 'Kunci, perintah yang lambat, koneksi putus, atau Redis', caused('LOCK_TIMEOUT', 'STATEMENT_TIMEOUT', 'CONNECTION_LOST', 'REDIS')),
    say(`Up to ${together} students share ${connections} connections.`, `Paling banyak ${together} mahasiswa berbagi ${connections} koneksi.`),
    say(`${count(slowestQuarter, isBusy)} of the ${count(measured, isBusy)} rushes with a \`BUSY\` belong to the slowest quarter`, `${count(slowestQuarter, isBusy)} dari ${count(measured, isBusy)} serbuan dengan \`BUSY\` termasuk seperempat yang paling lambat`),
    say(`the first rush after a start had \`BUSY\` answers ${of(count(firstRushes, (run) => total(run.busyCauses) > 0), trials.length)} times`, `serbuan pertama setelah sistem menyala menghasilkan \`BUSY\` ${of(count(firstRushes, (run) => total(run.busyCauses) > 0), trials.length)} kali`),
    say(`On average, ${to(Math.min(...waitsForApplication), Math.max(...waitsForApplication))} connections waited`, `Rata-rata ${to(Math.min(...waitsForApplication), Math.max(...waitsForApplication))} koneksi menunggu`),

    // The size of the connection pool
    row('Place of the application', 'Tempat aplikasi', pools.map((size) => say(`${size} connections`, `${size} koneksi`))),
    row('Windows, in the process of the students', 'Windows, di dalam proses mahasiswa', durations('SAME_PROCESS')),
    row('Windows, in a process of its own', 'Windows, di proses sendiri', durations('OWN_PROCESS')),
    row('Docker, next to PostgreSQL', 'Docker, di sebelah PostgreSQL', durations('DOCKER')),
    say(`one empty round trip took ${poolTime('SAME_PROCESS', connections, (run) => run.medianRoundTrip)} ms`, `satu bolak-balik kosong memakan ${poolTime('SAME_PROCESS', connections, (run) => run.medianRoundTrip)} ms`),
    say(`a transaction took ${poolTime('DOCKER', connections, (run) => run.averageTransaction)} ms instead of ${poolTime('SAME_PROCESS', connections, (run) => run.averageTransaction)} ms, and the rushes were ${moved.percent}% faster with the same ${connections} connections, in ${moved.seeds} comparisons`, `satu transaksi memakan ${poolTime('DOCKER', connections, (run) => run.averageTransaction)} ms, bukan ${poolTime('SAME_PROCESS', connections, (run) => run.averageTransaction)} ms, dan serbuannya ${moved.percent}% lebih cepat dengan ${connections} koneksi yang sama, di ${moved.seeds} perbandingan`),
    say(`On Windows, ${largest} connections made the rushes ${larger('SAME_PROCESS').percent}% and ${larger('OWN_PROCESS').percent}% faster`, `Di Windows, ${largest} koneksi membuat serbuan ${larger('SAME_PROCESS').percent}% dan ${larger('OWN_PROCESS').percent}% lebih cepat`),
    say(`${largest} connections were faster in only ${larger('DOCKER').seeds} comparisons`, `${largest} koneksi lebih cepat hanya di ${larger('DOCKER').seeds} perbandingan`),
    say(`looked only at Windows, and ${largest} connections fulfil it. The setting still stays at ${connections},`, `hanya melihat Windows, dan ${largest} koneksi memenuhinya. Pengaturannya tetap ${connections},`),

    // Crashes
    say(`### ${crashCount} crashes`, `### ${crashCount} kali dimatikan paksa`),
    say(`Each component was killed ${killed} times in the middle of a rush of ${crashStudents} students.`, `Setiap bagian dimatikan paksa ${killed} kali di tengah serbuan ${crashStudents} mahasiswa.`),
    say(`Redis stayed away for ${away} seconds and came back empty:`, `Redis mati selama ${away} detik dan kembali dalam keadaan kosong:`),
    row('Accepted enrollments lost', 'Pendaftaran diterima yang hilang', crash((run) => run.lostEnrollments + run.lostAtEnd, (run) => run.lostEnrollments, '**')),
    row('Broken rules', 'Pelanggaran aturan', crash((run) => total(run.violationsAfterCrash) + total(run.violationsAtEnd), (run) => total(run.violations))),
    row('Saved, but the answer never arrived', 'Tersimpan, tetapi jawabannya tidak sampai', [...kills.map((runs) => sum(runs.map((run) => run.committedWithoutAnswer))), '–']),

    // How it works, and the weaknesses
    say(`At most ${places} students hold a permit`, `Paling banyak ${places} mahasiswa memegang izin`),
    say(`for up to ${minutes} minutes, also after its student has left`, `paling lama ${minutes} menit, juga setelah mahasiswanya keluar`),
    say(`More than ${places} students can then enroll`, `Lebih dari ${places} mahasiswa lalu bisa mendaftar`),
    say('the application needs up to 2 seconds to notice', 'aplikasi perlu sampai 2 detik untuk menyadarinya'),
    say(`wrong by more than ${allowedClock}%`, `selisihnya lebih dari ${allowedClock}%`),
    say(`In 1 of 3 older runs, a part`, `Di 1 dari 3 pengujian lama, sebagian`),
    say(`in the ${naive.length} newer runs`, `Di ${naive.length} pengujian yang lebih baru`),

    // Try it
    say('Java 17 or later to start Gradle. Gradle downloads Java 25', 'Java 17 atau lebih baru untuk menjalankan Gradle. Gradle mengunduh Java 25'),
    say('The commands here use run 1. Student 5 joins', 'Perintah di sini memakai pengujian 1. Mahasiswa 5 masuk'),
    say(`within ${minutes} minutes. Sending`, `dalam ${minutes} menit. Mengirim`),
    ...(lang === 'en-US'
      ? [
          ...[...file('compose.yaml').matchAll(/\$\{(KRS_\w+_PORT):-(\d+)\}/g)].map(([, port, number]) => `\`${port}\` (${number})`),
          `| ${students} students through both engines. Needs about 6 GB of memory for Docker | 27 minutes |`,
          `| ${rushCount} smaller rushes through the naive engine, the one with a unique index, and the safe engine, with and without double clicks | 91 minutes |`,
          'with the application in three places | 40 minutes |',
          'application and PostgreSQL | 13 minutes |',
          'Kills of Redis | 7 minutes |',
          'This needs Node.js 24',
        ]
      : []),
  ];
}

/** The text between a heading and the next one of the same level. */
const section = (text, heading) => {
  const found = text.split(/^## /m).find((part) => part.startsWith(`${heading}\n`));
  assert.ok(found, `No heading ${heading}`);
  return found;
};

for (const [name, locale] of Object.entries(readmes)) {
  const text = file(name);
  const format = (value, digits = 0) => value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });

  test(`${name}: every number is in its sentence and matches the reports`, () => {
    // Without the addresses of links and pictures, because the names of reports contain numbers.
    let rest = text.replace(/ (src|href)="[^"]*"/g, '').replace(/\]\([^)]*\)/g, ']').replace(/<http[^>]*>/g, '');
    for (const fact of facts(locale, format)) {
      assert.ok(rest.includes(fact), `Missing: ${fact}`);
      rest = rest.replace(fact, () => ' ');
    }
    const numbers = rest
      .replace(/```[\s\S]*?```/g, '') // Commands. The other test compares them.
      .replace(/`[^`\n]*`/g, '')
      .replace(/^\d\. /gm, '') // Numbered steps
      .replace(/\bk6\b/g, '') // The name of a program
      .match(/^.*\d.*$/gm);
    assert.equal(numbers, null);
  });

  test(`${name}: every link to a file or heading works`, () => {
    for (const [, path] of text.matchAll(/(?:\]\(|(?:src|href)=")(?!https?:)([^)"]+)[)"]/g)) {
      const [target, heading] = path.split('#');
      assert.ok(existsSync(new URL(target, root)), path);
      if (heading) assert.ok(file(target || name).match(/^#+ .*$/gm).some((line) => line.replace(/^#+ /, '').toLowerCase().replace(/[^\p{L}\p{N} _-]/gu, '').replaceAll(' ', '-') === heading), path);
    }
  });

  test(`${name}: the badges show the versions of the build`, () => {
    for (const [badge, path, version] of [
      ['Kotlin', 'app/build.gradle.kts', /kotlin\("jvm"\) version "(\d+\.\d+)/],
      ['Spring_Boot', 'app/build.gradle.kts', /springframework\.boot"\) version "(\d+\.\d+)/],
      ['PostgreSQL', 'compose.yaml', /image: postgres:(\d+)/],
    ]) assert.ok(text.includes(`badge/${badge}-${file(path).match(version)[1]}-`), badge);
  });
}

test('both README files have the same tables and commands', () => {
  const [english, indonesian] = Object.keys(readmes).map(file);
  const commands = (text) => [...text.matchAll(/```bash\n([\s\S]*?)```/g)].map(([, code]) => code);
  const translated = commands(indonesian);
  assert.ok(translated.length > 5);
  for (const code of translated) assert.ok(commands(english).includes(code), code);
  const same = (pattern, ...headings) => {
    const [first, second] = [english, indonesian].map((text, i) => section(text, headings[i]).match(pattern).length);
    assert.equal(first, second, headings[0]);
  };
  same(/^\|/gm, 'At a glance', 'Sekilas');
  same(/^\|/gm, 'Problem and solution', 'Masalah dan solusi');
  same(/^\|/gm, 'Results', 'Hasil');
  same(/^\|/gm, 'Design decisions', 'Keputusan desain');
  same(/^- /gm, 'Engineering quality', 'Mutu rekayasa');
  same(/^- /gm, 'Limitations', 'Batasan');
  assert.equal(english.match(/^## /gm).length, indonesian.match(/^## /gm).length);
});
