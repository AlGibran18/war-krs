// The words of the page in both languages. Numbers are never typed here: they come from data.mjs as `n`.
const repository = 'https://github.com/AlGibran18/war-krs';

const sql = (gap, wait) => ({
  count: `SELECT count(*) FROM enrollments
WHERE section_id = ?
  AND cancelled_at IS NULL;
<i>-- ${gap}</i>
INSERT INTO enrollments …;`,
  take: `UPDATE sections
SET enrolled_count = enrolled_count + 1
WHERE id = ?
  <em>AND enrolled_count &lt; capacity</em>
RETURNING id;`,
  look: `SELECT 1 FROM enrollments
WHERE student_id = ? AND term_id = ?
  AND course_id = ?
  AND cancelled_at IS NULL;
<i>-- ${gap}</i>
INSERT INTO enrollments …;`,
  lock: `SELECT id FROM students
WHERE id = ? <em>FOR UPDATE</em>;
<i>-- ${wait}</i>
SELECT response FROM idempotent_requests
WHERE student_id = ?
  AND idempotency_key = ?;`,
});

export const languages = {
  id: {
    locale: 'id-ID',
    ogLocale: 'id_ID',
    other: { code: 'en', name: 'English' },
    write: (n) => {
      const code = sql('permintaan lain bisa masuk di sini', 'klik kedua menunggu di sini, lalu:');
      return {
        title: `War KRS: ${n.students} mahasiswa, ${n.seats} kursi`,
        description: `Rekaman uji beban: dua mesin pendaftaran menerima permintaan yang sama dari ${n.students} mahasiswa simulasi. Satu mesin melanggar aturan ${n.violations} kali, yang lain ${n.safeViolations}.`,
        previewAlt: `Dua setengah lingkaran berisi kursi. Mesin naif menerima ${n.naive[0]} mahasiswa untuk ${n.seats} kursi, mesin aman ${n.safe[0]}.`,
        previewText: `${n.students} mahasiswa simulasi, dua mesin pendaftaran`,
        skip: 'Langsung ke isi',
        nav: { label: 'Utama', why: 'Penyebab', proof: 'Bukti', code: 'GitHub', codeUrl: repository },
        hero: {
          title: `Kursinya ${n.seats}. Satu mesin menerima <span data-naive>${n.naive[0]}</span>.`,
          lead: `${n.students} mahasiswa berebut kelas saat pengisian KRS dibuka. Dua mesin menerima permintaan yang sama. Hanya satu yang berhenti tepat waktu.`,
          recording: 'Ini rekaman pengujian. Semua mahasiswa adalah simulasi.',
          speed: 'Kecepatan',
          run: 'Pengujian',
          runName: 'Uji',
          naive: 'Naif',
          safe: 'Aman',
          popular: 'kelas paling populer',
          arena: `Dua setengah lingkaran berisi kursi. Kiri mesin naif, kanan mesin aman. Titik merah di luar lingkaran adalah mahasiswa tanpa kursi.`,
          timeline: 'Waktu rekaman',
          curve: `Garis naif naik lebih cepat karena sebagian mata kuliah tersimpan dua kali: saat diukur ulang tanpa simpanan ganda itu, garisnya hampir berimpit dengan mesin aman di ${n.curveExplained} dari ${n.curveRuns} pengujian, sedangkan di ${n.curveOpen} pengujian masih ada sisa selisih yang sebabnya belum terbukti.`,
          curveLink: 'Lihat pengukurannya',
        },
        script: {
          play: 'Putar', pause: 'Jeda', again: 'Putar ulang', seconds: 'detik', short: 'dtk', section: 'Kelas', of: 'dari',
          noSeat: 'tanpa kursi', seats: 'kursi', naive: 'Naif', safe: 'Aman', target: 'target p95', slowest: 'terlama',
        },
        why: {
          title: 'Dua mahasiswa melihat kursi terakhir yang sama',
          lead: `Ilustrasi: kelas berisi ${n.capacity} kursi, dan ${n.capacityLess} sudah terisi. Ani dan Budi mendaftar pada saat yang sama.`,
          unit: 'terisi',
          naive: {
            name: 'Mesin naif', how: 'hitung, bandingkan, simpan',
            steps: [
              [['Ani', `menghitung ${n.capacityLess}, masih ada kursi`], n.capacityLess, ['Budi', `menghitung ${n.capacityLess}, masih ada kursi`]],
              [['Ani', 'disimpan'], n.capacity, null],
              [null, n.capacityMore, ['Budi', 'juga disimpan, dari hitungan lama']],
            ],
            code: code.count,
            note: 'Tiap langkah benar kalau hanya ada satu pendaftar.',
          },
          safe: {
            name: 'Mesin aman', how: 'periksa dan ambil sekaligus',
            steps: [
              [['Ani', 'mengambil kursi'], n.capacityLess, ['Budi', 'menunggu Ani selesai']],
              [['Ani', 'disimpan'], n.capacity, null],
              [null, n.capacity, ['Budi', 'langsung dijawab: kelas penuh']],
            ],
            code: code.take,
            note: 'PostgreSQL mengunci baris kelas, jadi tidak ada celah antara memeriksa dan mengambil.',
          },
        },
        twice: {
          title: 'Satu mahasiswa mengeklik dua kali',
          lead: `Ini yang paling sering terjadi: ${n.repeated} dari ${n.violations} pelanggaran mesin naif adalah mata kuliah yang tersimpan dua kali untuk mahasiswa yang sama. Ilustrasi: Ani menekan tombol daftar dua kali.`,
          unit: 'tersimpan',
          naive: {
            name: 'Mesin naif', how: 'cari, lalu simpan',
            steps: [
              [['Klik pertama', 'mencari: belum diambil'], 0, ['Klik kedua', 'mencari: belum diambil']],
              [['Klik pertama', 'disimpan'], 1, null],
              [null, 2, ['Klik kedua', 'juga disimpan']],
            ],
            code: code.look,
            note: 'Klik kedua mencari sebelum klik pertama selesai disimpan.',
          },
          safe: {
            name: 'Mesin aman', how: 'kunci mahasiswa dulu',
            steps: [
              [['Klik pertama', 'mengunci baris Ani'], 0, ['Klik kedua', 'menunggu kunci']],
              [['Klik pertama', 'disimpan bersama jawabannya'], 1, null],
              [null, 1, ['Klik kedua', 'mendapat jawaban yang sama']],
            ],
            code: code.lock,
            note: 'Permintaan dari satu mahasiswa diproses bergantian. Kunci yang sama menjaga batas SKS dan jadwal.',
          },
        },
        proof: {
          text: `pelanggaran aturan pada mesin aman dalam ${n.runs} pengujian. Mesin naif melanggar <strong>${n.violations}</strong> kali dengan permintaan yang sama.`,
          rules: `Pelanggaran mesin naif, ${n.runs} pengujian`,
          names: {
            'BR-01': 'Kelas melebihi kapasitas', 'BR-03': 'Mata kuliah tersimpan dua kali', 'BR-04': 'Melebihi batas SKS',
            'BR-05': 'Jadwal bentrok', 'BR-06': 'Di luar masa pendaftaran',
          },
          rushes: `Diulang dalam ${n.rushes} serbuan yang lebih kecil`,
          rushesLead: `Setiap batang adalah satu serbuan dengan ${n.rushStudents} mahasiswa. Tingginya adalah jumlah mahasiswa tanpa kursi.`,
          naive: 'Mesin naif', safe: 'Mesin aman',
          naiveOver: `serbuan dengan kelas yang kelebihan`,
          safeOver: 'serbuan dengan kelas yang kelebihan',
          fullest: 'mahasiswa di kelas terpenuh mesin naif',
          of: 'dari',
          rushesAlt: `Mesin naif kelebihan mahasiswa dalam ${n.naiveOver} dari ${n.rushes} serbuan, mesin aman dalam ${n.safeOver}.`,
          report: `Laporan ${n.rushes} serbuan`,
        },
        latency: {
          title: `p95 mesin aman paling lama ${n.p95} ms`,
          lead: `p95 adalah batas waktu yang dipenuhi 95% permintaan. Targetnya di bawah ${n.target} ms, tanpa menghitung waktu antre. Mesin aman mencapainya di ${n.reached} dari ${n.runs} pengujian. Dalam ${n.repeatedRuns} pengujian ulang, p95 tertingginya ${n.repeatedP95} ms.`,
          alt: 'Waktu jawab setiap pengujian. Angkanya ada di tabel di bawah.',
          table: 'Lihat angkanya dalam tabel',
          run: 'Pengujian', slowest: 'Terlama',
        },
        crash: {
          title: `Dimatikan paksa ${n.kills} kali, ${n.lost === '0' ? 'tidak ada' : n.lost} pendaftaran yang hilang`,
          lead: `Setiap titik adalah satu serbuan ${n.crashStudents} mahasiswa pada mesin aman yang diganggu di tengah jalan. Setelah semuanya menyala lagi, pendaftaran yang sudah diterima diperiksa satu per satu.`,
          names: { Application: ['Aplikasi', 'menjalankan aturan'], PostgreSQL: ['PostgreSQL', 'menyimpan kursi'], Redis: ['Redis', 'menyimpan antrean'] },
          lost: 'hilang', times: 'kali dimatikan',
        },
        found: {
          title: 'Uji beban menemukan masalah sungguhan',
          text: [
            `Server web membatasi jumlah sambungan. Saat batas itu penuh, mahasiswa berikutnya tertahan di luar, dan satu pendaftaran menunggu ${n.slowBefore} detik. Batasnya lalu dinaikkan.`,
            'p95 tidak menunjukkan masalah ini, karena hampir semua permintaan tetap cepat. Karena itu laporan juga mencatat permintaan yang paling lama.',
          ],
          before: 'Pendaftaran terlama sebelum diperbaiki', after: `Sesudah, terlama dari ${n.runsAfter} pengujian`, seconds: 'detik',
        },
        limits: {
          title: 'Yang tidak dibuktikan proyek ini',
          items: [
            'Semuanya berjalan di satu laptop, tanpa jaringan sungguhan.',
            'Listrik padam dan kerusakan disk tidak diuji. Yang dimatikan hanya program.',
            'Kalau Redis mati, urutan antrean hilang dan mahasiswa harus antre lagi.',
            'Uji beban tidak berisi pembatalan. Pembatalan diuji terpisah.',
          ],
          links: [['Kode di GitHub', repository], ['Laporan uji beban', `${repository}/blob/main/docs/results/phase-5b-load.md`], ['Desain teknis', `${repository}/blob/main/docs/DESIGN.md`]],
          foot: 'Dibuat oleh Al Gibran dengan Kotlin, Spring Boot, PostgreSQL, dan Redis. Tidak terhubung dengan universitas mana pun.',
        },
      };
    },
  },

  en: {
    locale: 'en-US',
    ogLocale: 'en_US',
    other: { code: 'id', name: 'Bahasa Indonesia' },
    write: (n) => {
      const code = sql('another request can slip in here', 'the second click waits here, then:');
      return {
        title: `War KRS: ${n.students} students, ${n.seats} seats`,
        description: `A recorded load test: two enrollment engines get the same requests from ${n.students} simulated students. One breaks the rules ${n.violations} times, the other ${n.safeViolations}.`,
        previewAlt: `Two half circles of seats. The naive engine accepted ${n.naive[0]} students for ${n.seats} seats, the safe engine ${n.safe[0]}.`,
        previewText: `${n.students} simulated students, two enrollment engines`,
        skip: 'Skip to the content',
        nav: { label: 'Main', why: 'Cause', proof: 'Evidence', code: 'GitHub', codeUrl: repository },
        hero: {
          title: `${n.seats} seats. One engine accepted <span data-naive>${n.naive[0]}</span>.`,
          lead: `${n.students} students compete for classes when course registration opens. Two engines get the same requests. Only one stops in time.`,
          recording: 'This is a recorded test. All students are simulated.',
          speed: 'Speed',
          run: 'Test run',
          runName: 'Run',
          naive: 'Naive',
          safe: 'Safe',
          popular: 'most popular classes',
          arena: 'Two half circles of seats. The naive engine is on the left, the safe engine on the right. Red dots outside the circle are students without a seat.',
          timeline: 'Time of the recording',
          curve: `The naive line rises faster because some courses are saved twice: measured again without those duplicates, it almost matches the safe engine in ${n.curveExplained} of ${n.curveRuns} test runs, while ${n.curveOpen} keeps a gap whose cause is not proven.`,
          curveLink: 'See the measurement',
        },
        script: {
          play: 'Play', pause: 'Pause', again: 'Play again', seconds: 'seconds', short: 's', section: 'Class', of: 'of',
          noSeat: 'no seat', seats: 'seats', naive: 'Naive', safe: 'Safe', target: 'p95 target', slowest: 'slowest',
        },
        why: {
          title: 'Two students see the same last seat',
          lead: `Illustration: a class has ${n.capacity} seats, and ${n.capacityLess} are taken. Ani and Budi enroll at the same moment.`,
          unit: 'taken',
          naive: {
            name: 'Naive engine', how: 'count, compare, save',
            steps: [
              [['Ani', `counts ${n.capacityLess}, a seat is free`], n.capacityLess, ['Budi', `counts ${n.capacityLess}, a seat is free`]],
              [['Ani', 'is saved'], n.capacity, null],
              [null, n.capacityMore, ['Budi', 'is saved too, from an old count']],
            ],
            code: code.count,
            note: 'Every step is correct when only one student enrolls.',
          },
          safe: {
            name: 'Safe engine', how: 'check and take in one step',
            steps: [
              [['Ani', 'takes the seat'], n.capacityLess, ['Budi', 'waits for Ani']],
              [['Ani', 'is saved'], n.capacity, null],
              [null, n.capacity, ['Budi', 'is told at once: class full']],
            ],
            code: code.take,
            note: 'PostgreSQL locks the row of the class, so nothing fits between checking and taking.',
          },
        },
        twice: {
          title: 'One student clicks twice',
          lead: `This happens most often: ${n.repeated} of the ${n.violations} violations of the naive engine are courses saved twice for the same student. Illustration: Ani presses the button twice.`,
          unit: 'saved',
          naive: {
            name: 'Naive engine', how: 'look, then save',
            steps: [
              [['First click', 'looks: not taken yet'], 0, ['Second click', 'looks: not taken yet']],
              [['First click', 'is saved'], 1, null],
              [null, 2, ['Second click', 'is saved too']],
            ],
            code: code.look,
            note: 'The second click looks before the first one has been saved.',
          },
          safe: {
            name: 'Safe engine', how: 'lock the student first',
            steps: [
              [['First click', 'locks the row of Ani'], 0, ['Second click', 'waits for the lock']],
              [['First click', 'is saved with its answer'], 1, null],
              [null, 1, ['Second click', 'gets the same answer']],
            ],
            code: code.lock,
            note: 'Requests of one student take turns. The same lock protects the credit limit and the schedule.',
          },
        },
        proof: {
          text: `violations with the safe engine in ${n.runs} test runs. The naive engine broke the rules <strong>${n.violations}</strong> times with the same requests.`,
          rules: `Violations of the naive engine, ${n.runs} test runs`,
          names: {
            'BR-01': 'Class over capacity', 'BR-03': 'Course saved twice', 'BR-04': 'Over the credit limit',
            'BR-05': 'Schedule conflict', 'BR-06': 'Outside the enrollment period',
          },
          rushes: `Repeated in ${n.rushes} smaller rushes`,
          rushesLead: `Each bar is one rush of ${n.rushStudents} students. Its height is the number of students without a seat.`,
          naive: 'Naive engine', safe: 'Safe engine',
          naiveOver: 'rushes with an oversold class',
          safeOver: 'rushes with an oversold class',
          fullest: 'students in the fullest class of the naive engine',
          of: 'of',
          rushesAlt: `The naive engine oversold in ${n.naiveOver} of ${n.rushes} rushes, the safe engine in ${n.safeOver}.`,
          report: `Report of the ${n.rushes} rushes`,
        },
        latency: {
          title: `The highest p95 of the safe engine is ${n.p95} ms`,
          lead: `p95 is the time limit that 95% of the requests meet. The target is below ${n.target} ms, without the time in the queue. The safe engine reached it in ${n.reached} of ${n.runs} test runs. In ${n.repeatedRuns} repeated runs, its highest p95 was ${n.repeatedP95} ms.`,
          alt: 'Response times of every test run. The numbers are in the table below.',
          table: 'See the numbers in a table',
          run: 'Test run', slowest: 'Slowest',
        },
        crash: {
          title: `Killed ${n.kills} times, ${n.lost === '0' ? 'no' : n.lost} enrollments lost`,
          lead: `Each dot is one rush of ${n.crashStudents} students on the safe engine that was disturbed halfway. After everything was running again, the accepted enrollments were checked one by one.`,
          names: { Application: ['Application', 'runs the rules'], PostgreSQL: ['PostgreSQL', 'keeps the seats'], Redis: ['Redis', 'keeps the queue'] },
          lost: 'lost', times: 'kills',
        },
        found: {
          title: 'The load test found a real problem',
          text: [
            `The web server limits its connections. When it was full, later students were stuck outside, and one enrollment waited ${n.slowBefore} seconds. The limit was then raised.`,
            'p95 did not show the problem, because almost all requests stayed fast. That is why the reports also record the slowest request.',
          ],
          before: 'Slowest enrollment before the fix', after: `After it, slowest of ${n.runsAfter} test runs`, seconds: 'seconds',
        },
        limits: {
          title: 'What this project does not prove',
          items: [
            'Everything ran on one laptop, without a real network.',
            'A power failure or a broken disk was not tested. Only programs were killed.',
            'When Redis dies, the order of the queue is lost and students have to join again.',
            'The load test has no cancellations. They are tested separately.',
          ],
          links: [['Code on GitHub', repository], ['Load test report', `${repository}/blob/main/docs/results/phase-5b-load.md`], ['Technical design', `${repository}/blob/main/docs/DESIGN.md`]],
          foot: 'Built by Al Gibran with Kotlin, Spring Boot, PostgreSQL, and Redis. Not connected to any university.',
        },
      };
    },
  },
};
