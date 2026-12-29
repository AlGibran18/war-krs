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
    name: 'Bahasa Indonesia',
    write: (n) => {
      const code = sql('permintaan lain bisa masuk di sini', 'klik kedua menunggu di sini, lalu:');
      return {
        pages: {
          overview: {
            title: `War KRS: ${n.students} mahasiswa, ${n.seats} kursi`,
            description: `Rekaman uji beban: dua mesin pendaftaran menerima permintaan yang sama dari ${n.students} mahasiswa simulasi. Satu mesin melanggar aturan ${n.violations} kali, yang lain ${n.safeViolations}.`,
          },
          deep: {
            title: 'War KRS: bedah teknis',
            description: `Jalannya satu pendaftaran, cara kursi terakhir terjual dua kali, alasan setiap keputusan, waktu jawab dari ${n.runs} pengujian, dan ${n.kills} uji mati paksa.`,
          },
        },
        previewAlt: `Dua setengah lingkaran berisi kursi. Mesin naif menerima ${n.naive[0]} pendaftaran untuk ${n.seats} kursi, mesin aman ${n.safe[0]}.`,
        previewText: `${n.students} mahasiswa simulasi, dua mesin pendaftaran`,
        skip: 'Langsung ke isi',
        nav: { label: 'Utama', overview: 'Ringkasan &amp; Eksperimen', deep: 'Bedah Teknis', language: 'Bahasa', code: 'GitHub' },
        source: 'Sumber',
        hero: {
          title: `Kursinya ${n.seats}. Mesin naif menerima ${n.naive[0]} pendaftaran.`,
          lead: `${n.students} mahasiswa berebut kelas saat pengisian KRS dibuka. Dua mesin menerima permintaan yang sama. Hanya satu yang berhenti tepat waktu.`,
          recording: `Ini rekaman pengujian. Semua mahasiswa adalah simulasi. Judul di atas adalah hasil akhir uji ${n.first} dari ${n.runs}.`,
          start: 'Putar rekaman', deep: 'Bedah teknisnya',
          timeline: 'Waktu rekaman',
          counts: 'Yang dihitung adalah pendaftaran, bukan mahasiswa: mesin naif bisa menyimpan satu mahasiswa dua kali di kelas yang sama.',
          stops: `Mahasiswa datang selama ${n.arrival} detik, tetapi rekaman berhenti di pendaftaran terakhir, karena sesudah itu semua kelas sudah penuh.`,
          curve: 'Garis naif naik lebih cepat, terutama karena sebagian mata kuliah tersimpan dua kali.',
          curveLink: 'Lihat pengukurannya',
        },
        wheel: {
          label: 'Roda kelas. Panah kiri dan kanan memilih kelas.', group: 'Jumlah pendaftaran tiap kelas pada kedua mesin',
          naive: 'Mesin naif, ring luar', safe: 'Mesin aman, ring dalam', free: 'Kursi kosong', limit: `Kapasitas ${n.capacity} kursi`, over: 'Melebihi kapasitas',
          key: `Kelas ${n.first} sampai ${n.sections} searah jarum jam. Kelas ${n.first} sampai ${n.popular} adalah kelas paling populer. Satu petak adalah satu kursi, dengan skala yang sama di kedua ring.`,
        },
        replay: {
          title: 'Rekaman pengujian',
          unrolled: 'Ini roda yang sama, dibentangkan. Kolom paling kiri adalah kelas pertama, dan setiap petak tetap satu kursi.',
          noScript: 'Rekaman ini memerlukan JavaScript. Hasil akhirnya tetap ada di tabel di bawah.',
          naive: 'Terisi, mesin naif', safe: 'Terisi, mesin aman', speed: 'Kecepatan', run: 'Uji',
          marks: 'Kotak merah pada garis waktu adalah langkah saat kelebihan bertambah.',
          note: `Ini rekaman uji beban, bukan simulasi langsung. Datanya adalah jumlah pendaftaran tiap kelas, dicatat setiap ${n.step} detik.`,
          table: 'Hasil akhir semua uji dalam tabel', columns: ['Uji', 'Mesin naif', 'Kelebihan', 'Mesin aman', 'Kelebihan'],
        },
        script: {
          play: 'Putar', pause: 'Jeda', again: 'Putar ulang', seconds: 'detik', short: 'dtk', section: 'Kelas', of: 'dari',
          tooMany: 'kelebihan', seats: 'kursi', naive: 'Naif', safe: 'Aman', target: 'target p95', slowest: 'terlama',
          none: 'tidak ada kelebihan', enrollments: 'pendaftaran', final: 'Akhir uji', atEnd: 'Hasil akhir', snapshot: 'Snapshot rekaman', step: 'Langkah',
          engines: { naive: 'Mesin naif', safe: 'Mesin aman' },
          race: {
            count: `hitung: ${n.capacityLess}`, recount: `hitung: ${n.capacity}`, save: 'simpan', over: 'simpan', take: 'kunci, ambil, simpan', wait: 'menunggu', full: 'penuh',
            naiveClose: `Budi menghitung sebelum Ani selesai disimpan. Keduanya melihat ${n.capacityLess}, dan keduanya disimpan.`,
            naiveLate: 'Budi datang setelah Ani selesai disimpan, jadi hitungannya benar. Itu sebabnya kesalahan ini mudah lolos saat diuji sendirian.',
            safeClose: 'Budi menunggu sampai Ani selesai. Setelah itu kursinya habis, dan Budi mendapat jawaban: kelas penuh.',
            safeLate: 'Kursi sudah habis saat Budi datang. Jawabannya langsung: kelas penuh.',
          },
          parts: { student: ['Mahasiswa', 'simulasi dengan k6'], app: ['Aplikasi', 'Kotlin, Spring Boot'], redis: ['Redis', 'antrean'], postgres: ['PostgreSQL', 'kursi dan aturan'] },
          steps: [
            'Mahasiswa meminta giliran. <b>Redis hanya menyimpan urutan antrean</b> dan tidak pernah tahu jumlah kursi, jadi kalau Redis mati, tidak ada kursi yang berubah.',
            'Saat gilirannya tiba, mahasiswa menerima izin bertanda tangan. <b>Aplikasi bisa memeriksa izin itu tanpa bertanya lagi ke Redis.</b>',
            'Mahasiswa mengirim pilihan kelas dan izinnya. Aplikasi membuka satu transaksi dan <b>mengunci baris mahasiswa lebih dulu</b>, supaya klik ganda diproses bergantian.',
            'Aturan diperiksa, lalu kursi diambil dengan satu perintah. <b>PostgreSQL satu-satunya yang memutuskan kursi.</b> Pendaftaran dan jawabannya disimpan dalam transaksi yang sama.',
            '<b>Jawaban baru dikirim setelah data tersimpan.</b> Kalau sambungan putus, permintaan yang sama bisa dikirim lagi dan mendapat jawaban yang sama.',
          ],
        },
        why: {
          title: 'Coba buat satu kursi terisi dua orang',
          lead: `Kelas berisi ${n.capacity} kursi, dan ${n.capacityLess} sudah terisi. Ani dan Budi mengincar kursi terakhir. Geser jarak waktunya, lalu lihat apa yang terjadi di kedua mesin.`,
          gap: 'Kapan Budi menekan tombol?', together: 'Bersamaan', later: 'Lebih lambat',
          start: 'Daftarkan Ani dan Budi',
          illustration: 'Ilustrasi di browser Anda, gerakannya diperlambat.',
          of: 'dari',
          naive: { name: 'Mesin naif', code: code.count, note: 'Tiap langkah benar kalau hanya ada satu pendaftar.' },
          safe: { name: 'Mesin aman', code: code.take, note: 'PostgreSQL mengunci baris kelas, jadi tidak ada celah antara memeriksa dan mengambil.' },
        },
        twice: {
          title: 'Satu mahasiswa mengeklik dua kali',
          lead: `Ini yang paling sering terjadi: ${n.repeated} dari ${n.violations} pelanggaran mesin naif adalah mata kuliah yang tersimpan dua kali untuk mahasiswa yang sama. Kalau setiap mahasiswa dihitung sekali per kelas, kelas yang kelebihan muncul di ${n.crowdedRuns} dari ${n.runs} pengujian ini. Rebutan kursi antarmahasiswa terlihat di <a href="#rebutan">serbuan tanpa klik ganda</a>. Ilustrasi: Ani menekan tombol daftar dua kali.`,
          unit: 'tersimpan',
          naive: {
            name: 'Mesin naif', how: 'cari, lalu simpan',
            steps: [
              [['Klik pertama', 'mencari: belum diambil'], 0, ['Klik kedua', 'mencari: belum diambil']],
              [['Klik pertama', 'disimpan'], 1, null],
              [null, 2, ['Klik kedua', 'juga disimpan']],
            ],
            code: code.look,
            note: 'Klik kedua mencari sebelum klik pertama selesai disimpan, dan tidak ada indeks unik yang menolaknya.',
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
        way: {
          title: 'Perjalanan satu pendaftaran',
          lead: 'Pilih satu langkah untuk melihat bagian mana yang bekerja, dan mengapa dibuat begitu.',
          alt: 'Mahasiswa mengirim permintaan ke aplikasi. Aplikasi memakai Redis untuk antrean dan PostgreSQL untuk kursi.',
          steps: ['Antre', 'Dapat izin', 'Mendaftar', 'Ambil kursi', 'Jawaban'],
        },
        proof: {
          text: `pelanggaran aturan pada mesin aman dalam ${n.runs} pengujian. Mesin naif melanggar <strong>${n.violations}</strong> kali dengan permintaan yang sama.`,
          rules: `Pelanggaran mesin naif, ${n.runs} pengujian`,
          names: {
            'BR-01': 'Kelas melebihi kapasitas', 'BR-03': 'Mata kuliah tersimpan dua kali', 'BR-04': 'Melebihi batas SKS',
            'BR-05': 'Jadwal bentrok', 'BR-06': 'Di luar masa pendaftaran',
          },
          rushes: `${n.rushes} serbuan yang lebih kecil, tanpa klik ganda`,
          rushesLead: `Setiap batang adalah satu serbuan dengan ${n.rushStudents} mahasiswa, dan setiap permintaan dikirim satu kali. Tingginya adalah jumlah mahasiswa berbeda yang melebihi kapasitas kelas.`,
          naive: 'Mesin naif', safe: 'Mesin aman',
          naiveOver: 'serbuan dengan kelas yang kelebihan mahasiswa',
          safeOver: 'serbuan dengan kelas yang kelebihan mahasiswa',
          fullest: 'mahasiswa berbeda di kelas terpenuh mesin naif',
          of: 'dari',
          rushesAlt: `Mesin naif kelebihan mahasiswa dalam ${n.naiveOver} dari ${n.rushes} serbuan, mesin aman dalam ${n.safeOver}.`,
          report: `Laporan ${n.rushes} serbuan`,
        },
        latency: {
          range: 'Garis: dari p50 sampai terlama. Titik besar: p95.', dashed: `Garis putus-putus: target p95, ${n.target} ms.`,
          title: `p95 mesin aman paling lama ${n.p95} ms dalam ${n.safeRuns} pengujian`,
          lead: `p95 adalah batas waktu yang dipenuhi 95% permintaan. Targetnya di bawah ${n.target} ms, tanpa menghitung waktu antre, dan mesin aman mencapainya di ${n.reached} dari ${n.safeRuns} pengujian. Mediannya (p50), yaitu batas untuk separuh permintaan, paling lama ${n.median} ms. Waktu antre terlamanya ${n.queue} detik. Mesin naif lebih cepat: mediannya lebih rendah di ${n.fasterRuns} dari ${n.runs} pengujian.`,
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
          before: 'Pendaftaran terlama sebelum diperbaiki', after: `Sesudah, terlama dari ${n.safeRuns} pengujian`, seconds: 'detik',
        },
        limits: {
          title: 'Yang tidak dibuktikan proyek ini',
          items: [
            'Semuanya berjalan di satu laptop, tanpa jaringan sungguhan.',
            'Listrik padam dan kerusakan disk tidak diuji. Yang dimatikan hanya program.',
            'Kalau Redis mati, urutan antrean hilang dan mahasiswa harus antre lagi.',
            'Uji beban tidak berisi pembatalan. Pembatalan diuji terpisah.',
          ],
        },
        more: { title: 'Mengapa mesin aman tetap benar?', text: 'Bedah teknis berisi jalannya satu pendaftaran, penyebab kelebihannya, alasan setiap keputusan, dan semua pengukuran.', link: 'Buka bedah teknis' },
        deep: {
          title: 'Bagaimana kursi tetap benar',
          lead: 'Untuk pembaca teknis: jalannya satu pendaftaran, penyebab kelebihannya, keputusan di baliknya, dan hasil pengukurannya.',
          contents: 'Isi halaman', up: 'Ke atas',
          items: [
            ['architecture', 'arsitektur', 'Arsitektur'], ['race', 'balapan', 'Kursi terakhir'], ['twice', 'klik-ganda', 'Klik ganda'],
            ['decisions', 'keputusan', 'Keputusan'], ['performance', 'performa', 'Performa'], ['reliability', 'keandalan', 'Keandalan'],
          ],
          decisions: 'Keputusan di baliknya',
        },
        about: {
          title: 'Dibuat oleh Al Gibran',
          text: 'Mahasiswa informatika. Proyek ini saya buat untuk membuktikan dengan pengukuran, bukan dengan klaim, bahwa pendaftaran tetap benar saat diserbu.',
          choices: [
            ['PostgreSQL yang memutuskan kursi', `Redis hanya mengatur antrean. Saat Redis dimatikan ${n.redisKills} kali, tidak ada pendaftaran yang hilang.`],
            ['Mahasiswa dikunci dulu, baru kelas', 'Urutan yang selalu sama mencegah dua permintaan saling menunggu selamanya.'],
            ['Mesin naif tidak dibuat lebih buruk', 'Tidak ada jeda buatan. Ia memakai pola yang umum di tutorial, juga tanpa indeks unik yang akan menolak mata kuliah ganda. Ia bahkan lebih cepat.'],
          ],
          links: [['Kode di GitHub', repository], ['Laporan uji beban', `${repository}/blob/main/docs/results/phase-7b-load.md`], ['Desain teknis', `${repository}/blob/main/docs/DESIGN.md`]],
          foot: 'Dibangun dengan Kotlin, Spring Boot, PostgreSQL, dan Redis. Tidak terhubung dengan universitas mana pun.',
        },
      };
    },
  },

  en: {
    locale: 'en-US',
    ogLocale: 'en_US',
    name: 'English',
    write: (n) => {
      const code = sql('another request can slip in here', 'the second click waits here, then:');
      return {
        pages: {
          overview: {
            title: `War KRS: ${n.students} students, ${n.seats} seats`,
            description: `A recorded load test: two enrollment engines get the same requests from ${n.students} simulated students. One breaks the rules ${n.violations} times, the other ${n.safeViolations}.`,
          },
          deep: {
            title: 'War KRS: engineering deep dive',
            description: `The way of one enrollment, how the last seat is sold twice, the reason for every decision, the response times of ${n.runs} test runs, and ${n.kills} forced crashes.`,
          },
        },
        previewAlt: `Two half circles of seats. The naive engine accepted ${n.naive[0]} enrollments for ${n.seats} seats, the safe engine ${n.safe[0]}.`,
        previewText: `${n.students} simulated students, two enrollment engines`,
        skip: 'Skip to the content',
        nav: { label: 'Main', overview: 'Overview &amp; Experiment', deep: 'Engineering Deep Dive', language: 'Language', code: 'GitHub' },
        source: 'Source',
        hero: {
          title: `${n.seats} seats. The naive engine accepted ${n.naive[0]} enrollments.`,
          lead: `${n.students} students compete for classes when course registration opens. Two engines get the same requests. Only one stops in time.`,
          recording: `This is a recorded test. All students are simulated. The headline is the final result of run ${n.first} of ${n.runs}.`,
          start: 'Play the recording', deep: 'Deep dive',
          timeline: 'Time of the recording',
          counts: 'These are enrollments, not students: the naive engine can save one student twice in the same class.',
          stops: `Students arrive for ${n.arrival} seconds, but the recording stops at the last enrollment, because every class is full by then.`,
          curve: 'The naive line rises faster, mostly because some courses are saved twice.',
          curveLink: 'See the measurement',
        },
        wheel: {
          label: 'Wheel of classes. The left and right arrows choose a class.', group: 'Enrollments per class in both engines',
          naive: 'Naive engine, outer ring', safe: 'Safe engine, inner ring', free: 'Free seat', limit: `Capacity of ${n.capacity} seats`, over: 'Over capacity',
          key: `Classes ${n.first} to ${n.sections} run clockwise. Classes ${n.first} to ${n.popular} are the most popular classes. One mark is one seat, on the same scale in both rings.`,
        },
        replay: {
          title: 'The recorded test',
          unrolled: 'This is the same wheel, unrolled. The column on the far left is the first class, and every mark is still one seat.',
          noScript: 'This recording needs JavaScript. The final results are still in the table below.',
          naive: 'Taken, naive engine', safe: 'Taken, safe engine', speed: 'Speed', run: 'Run',
          marks: 'A red square on the timeline is a step in which more enrollments went over the capacity.',
          note: `This is a recorded load test, not a live simulation. Its data is the number of enrollments per class, recorded every ${n.step} seconds.`,
          table: 'Final results of all runs in a table', columns: ['Run', 'Naive engine', 'Too many', 'Safe engine', 'Too many'],
        },
        script: {
          play: 'Play', pause: 'Pause', again: 'Play again', seconds: 'seconds', short: 's', section: 'Class', of: 'of',
          tooMany: 'too many', seats: 'seats', naive: 'Naive', safe: 'Safe', target: 'p95 target', slowest: 'slowest',
          none: 'none too many', enrollments: 'enrollments', final: 'End of run', atEnd: 'Final result', snapshot: 'Recording snapshot', step: 'Step',
          engines: { naive: 'Naive engine', safe: 'Safe engine' },
          race: {
            count: `count: ${n.capacityLess}`, recount: `count: ${n.capacity}`, save: 'save', over: 'save', take: 'lock, take, save', wait: 'waiting', full: 'full',
            naiveClose: `Budi counts before Ani has been saved. Both see ${n.capacityLess}, and both are saved.`,
            naiveLate: 'Budi comes after Ani has been saved, so the count is right. That is why this mistake is easy to miss when one person tests alone.',
            safeClose: 'Budi waits until Ani is done. Then the seat is gone, and Budi gets the answer: class full.',
            safeLate: 'The seat is already gone when Budi comes. The answer comes at once: class full.',
          },
          parts: { student: ['Students', 'simulated with k6'], app: ['Application', 'Kotlin, Spring Boot'], redis: ['Redis', 'queue'], postgres: ['PostgreSQL', 'seats and rules'] },
          steps: [
            'A student asks for a turn. <b>Redis only keeps the order of the queue</b> and never knows the number of seats, so losing Redis changes no seat.',
            'When the turn comes, the student gets a signed permit. <b>The application can check it without asking Redis again.</b>',
            'The student sends the chosen class and the permit. The application opens one transaction and <b>locks the row of the student first</b>, so a double click takes turns.',
            'The rules are checked, then one statement takes the seat. <b>Only PostgreSQL decides about seats.</b> The enrollment and its answer are saved in the same transaction.',
            '<b>The answer is sent only after the data is saved.</b> If the connection breaks, the same request can be sent again and gets the same answer.',
          ],
        },
        why: {
          title: 'Try to put two students in one seat',
          lead: `A class has ${n.capacity} seats, and ${n.capacityLess} are taken. Ani and Budi want the last one. Move the time between them and see what both engines do.`,
          gap: 'When does Budi press the button?', together: 'Same moment', later: 'Later',
          start: 'Enroll Ani and Budi',
          illustration: 'An illustration in your browser, in slow motion.',
          of: 'of',
          naive: { name: 'Naive engine', code: code.count, note: 'Every step is correct when only one student enrolls.' },
          safe: { name: 'Safe engine', code: code.take, note: 'PostgreSQL locks the row of the class, so nothing fits between checking and taking.' },
        },
        twice: {
          title: 'One student clicks twice',
          lead: `This happens most often: ${n.repeated} of the ${n.violations} violations of the naive engine are courses saved twice for the same student. If every student counts once per class, a class was too full in ${n.crowdedRuns} of these ${n.runs} test runs. The race between students shows in the <a href="#rebutan">rushes without double clicks</a>. Illustration: Ani presses the button twice.`,
          unit: 'saved',
          naive: {
            name: 'Naive engine', how: 'look, then save',
            steps: [
              [['First click', 'looks: not taken yet'], 0, ['Second click', 'looks: not taken yet']],
              [['First click', 'is saved'], 1, null],
              [null, 2, ['Second click', 'is saved too']],
            ],
            code: code.look,
            note: 'The second click looks before the first one has been saved, and no unique index refuses it.',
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
        way: {
          title: 'The way of one enrollment',
          lead: 'Choose a step to see which part works, and why it was built that way.',
          alt: 'Students send requests to the application. The application uses Redis for the queue and PostgreSQL for the seats.',
          steps: ['Queue', 'Permit', 'Enroll', 'Take a seat', 'Answer'],
        },
        proof: {
          text: `violations with the safe engine in ${n.runs} test runs. The naive engine broke the rules <strong>${n.violations}</strong> times with the same requests.`,
          rules: `Violations of the naive engine, ${n.runs} test runs`,
          names: {
            'BR-01': 'Class over capacity', 'BR-03': 'Course saved twice', 'BR-04': 'Over the credit limit',
            'BR-05': 'Schedule conflict', 'BR-06': 'Outside the enrollment period',
          },
          rushes: `${n.rushes} smaller rushes, without double clicks`,
          rushesLead: `Each bar is one rush of ${n.rushStudents} students, and every request was sent once. Its height is the number of different students over the capacity of a class.`,
          naive: 'Naive engine', safe: 'Safe engine',
          naiveOver: 'rushes with too many students in a class',
          safeOver: 'rushes with too many students in a class',
          fullest: 'different students in the fullest class of the naive engine',
          of: 'of',
          rushesAlt: `The naive engine oversold in ${n.naiveOver} of ${n.rushes} rushes, the safe engine in ${n.safeOver}.`,
          report: `Report of the ${n.rushes} rushes`,
        },
        latency: {
          range: 'Line: from p50 to the slowest. Large dot: p95.', dashed: `Dashed line: the p95 target, ${n.target} ms.`,
          title: `The highest p95 of the safe engine in ${n.safeRuns} test runs is ${n.p95} ms`,
          lead: `p95 is the time limit that 95% of the requests meet. The target is below ${n.target} ms, without the time in the queue, and the safe engine reached it in ${n.reached} of ${n.safeRuns} test runs. Its median (p50), the limit for half of the requests, was at most ${n.median} ms. Its longest time in the queue was ${n.queue} seconds. The naive engine is faster: its median was lower in ${n.fasterRuns} of ${n.runs} test runs.`,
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
          before: 'Slowest enrollment before the fix', after: `After it, slowest of ${n.safeRuns} test runs`, seconds: 'seconds',
        },
        limits: {
          title: 'What this project does not prove',
          items: [
            'Everything ran on one laptop, without a real network.',
            'A power failure or a broken disk was not tested. Only programs were killed.',
            'When Redis dies, the order of the queue is lost and students have to join again.',
            'The load test has no cancellations. They are tested separately.',
          ],
        },
        more: { title: 'Why does the safe engine stay correct?', text: 'The deep dive has the way of one enrollment, the cause of the extra ones, the reason for every decision, and all measurements.', link: 'Open the deep dive' },
        deep: {
          title: 'How the seats stay correct',
          lead: 'For technical readers: the way of one enrollment, the cause of the extra ones, the decisions behind the design, and the measurements.',
          contents: 'On this page', up: 'To the top',
          items: [
            ['architecture', 'architecture', 'Architecture'], ['race', 'race', 'The last seat'], ['twice', 'double-click', 'Double click'],
            ['decisions', 'decisions', 'Decisions'], ['performance', 'performance', 'Performance'], ['reliability', 'reliability', 'Reliability'],
          ],
          decisions: 'The decisions behind it',
        },
        about: {
          title: 'Built by Al Gibran',
          text: 'Informatics student. I built this project to prove with measurements, not with claims, that enrollments stay correct during a rush.',
          choices: [
            ['PostgreSQL decides about seats', `Redis only runs the queue. When Redis was killed ${n.redisKills} times, no enrollment was lost.`],
            ['First lock the student, then the class', 'The order is always the same, so two requests never wait for each other forever.'],
            ['The naive engine was not made worse', 'It has no artificial delay. It follows a pattern from many tutorials, also without the unique index that would refuse a repeated course. It is even faster.'],
          ],
          links: [['Code on GitHub', repository], ['Load test report', `${repository}/blob/main/docs/results/phase-7b-load.md`], ['Technical design', `${repository}/blob/main/docs/DESIGN.md`]],
          foot: 'Built with Kotlin, Spring Boot, PostgreSQL, and Redis. Not connected to any university.',
        },
      };
    },
  },
};
