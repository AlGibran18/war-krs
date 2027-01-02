<p align="center">
  <a href="https://algibran18.github.io/war-krs/"><img src="docs/images/banner.id.png" alt="War KRS: permintaan yang sama memasukkan 44 mahasiswa ke kelas berisi 40 kursi dengan mesin naif, dan 40 dengan mesin aman"></a>
</p>

<p align="center">
  <a href="https://algibran18.github.io/war-krs/"><img src="https://img.shields.io/badge/demo-buka-2a3bc4" alt="Buka demo"></a>
  <a href="https://github.com/AlGibran18/war-krs/actions/workflows/ci.yml"><img src="https://github.com/AlGibran18/war-krs/actions/workflows/ci.yml/badge.svg?branch=main" alt="Status CI"></a>
  <a href="https://github.com/AlGibran18/war-krs/releases/latest"><img src="https://img.shields.io/github/v/release/AlGibran18/war-krs?color=2a3bc4" alt="Rilis terbaru"></a>
  <img src="https://img.shields.io/badge/Kotlin-2.4-7F52FF?logo=kotlin&amp;logoColor=white" alt="Kotlin">
  <img src="https://img.shields.io/badge/Spring_Boot-4.2-6DB33F?logo=springboot&amp;logoColor=white" alt="Spring Boot">
  <img src="https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&amp;logoColor=white" alt="PostgreSQL">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-2a3bc4" alt="Lisensi MIT"></a>
</p>

<p align="center"><a href="README.md">English</a> · <b>Bahasa Indonesia</b></p>

**War KRS** adalah simulator pengisian KRS yang tetap benar saat 10.000 mahasiswa simulasi berebut kursi yang sama. Serbuan yang sama dikirim ke dua mesin pendaftaran, lalu sebuah pemeriksa menghitung setiap pelanggaran aturan. Di sekelilingnya ada backend yang lengkap: antrean virtual, permintaan yang aman diulang, uji beban, uji mati paksa, dan pemantauan.

**[Buka demo](https://algibran18.github.io/war-krs/)** untuk ikut berebut kursi, atau lihat **[halaman teknis](https://algibran18.github.io/war-krs/teknis/)** untuk SQL dan hasil pengukurannya. Keduanya bisa dibuka tanpa akun.

[Sekilas](#sekilas) · [Hasil](#hasil) · [Cara kerja](#cara-kerja) · [Coba sendiri](#coba-sendiri) · [Keputusan desain](#keputusan-desain) · [Batasan](#batasan) · [Dokumentasi](#dokumentasi)

[![Dua ruang kuliah: dengan mesin naif, ada mahasiswa tanpa kursi di 96 dari 100 serbuan, dengan mesin aman di 0](docs/demo.id.gif)](https://algibran18.github.io/war-krs/)

## Sekilas

| | |
| --- | --- |
| **Benar** | 0 pelanggaran aturan dalam 6 uji beban mesin aman, masing-masing dengan 10.000 mahasiswa simulasi |
| **Dibandingkan** | Dalam 100 serbuan kecil dengan permintaan yang sama, ada mahasiswa tanpa kursi di 96 serbuan mesin naif dan 0 serbuan mesin aman |
| **Utuh setelah dimatikan** | Aplikasi, PostgreSQL, dan Redis dimatikan paksa 60 kali, dan 0 pendaftaran diterima yang hilang |
| **Cukup cepat** | p95 paling tinggi 214 ms dalam uji beban, dengan target di bawah 500 ms |
| **Kelemahan utama** | Semuanya berjalan di satu laptop tanpa jaringan sungguhan, dan tidak ada login |

## Masalah dan solusi

"War KRS" adalah serbuan saat pengisian Kartu Rencana Studi dibuka dan semua orang mengincar kelas yang sama. Sistem yang membaca sisa kursi dulu, lalu menyimpan belakangan, bisa memasukkan 44 mahasiswa ke kelas berisi 40 kursi.

| Mesin | Cara kerjanya | Saat diserbu |
| --- | --- | --- |
| **Naif** | Hitung, bandingkan, simpan, dalam transaksi biasa tanpa kunci dan tanpa jeda buatan | Tiap langkah benar kalau hanya ada satu permintaan. Bersama-sama, hasilnya melanggar aturan |
| **Aman** | Satu transaksi yang mengunci mahasiswa, lalu mengambil kursi dengan pembaruan bersyarat | Permintaan berikutnya menunggu giliran, lalu melihat jumlah kursi yang sebenarnya |

Perbedaannya dalam SQL, dipersingkat:

```sql
-- Naif: hitung kursi, simpan belakangan
SELECT count(*) FROM enrollments WHERE section_id = ? AND cancelled_at IS NULL;
-- Permintaan lain bisa menyela di sini
INSERT INTO enrollments (student_id, section_id, …) VALUES (?, ?, …);

-- Aman: periksa dan ambil kursi dalam satu perintah
UPDATE sections SET enrolled_count = enrolled_count + 1
WHERE id = ? AND enrolled_count < capacity
RETURNING id;
```

## Lihat kejadiannya

**Coba buat satu kursi terisi dua orang.** Geser jarak waktu antara dua klik, lalu lihat keputusan kedua mesin. Bagian ini ilustrasi. Ia berjalan di browser dan menampilkan SQL dari kode Kotlin.

[![Dua mahasiswa mengincar kursi terakhir: mesin naif menerima keduanya, mesin aman menyuruh yang kedua menunggu lalu menolaknya](docs/images/race.id.png)](https://algibran18.github.io/war-krs/teknis/)

<details>
<summary><b>Putar ulang rekaman uji beban</b>: setiap kelas dan setiap kursi, langkah demi langkah</summary>

[![Putar ulang uji beban: di mesin naif ada kelas yang melebihi kapasitas, di mesin aman tidak ada](docs/images/replay.id.png)](https://algibran18.github.io/war-krs/teknis/)

Rekaman bisa melompat ke setiap pendaftaran yang melebihi kapasitas, dan sebuah tautan bisa menunjuk ke saat mana pun.

</details>

## Hasil

### 10.000 mahasiswa

10.000 mahasiswa simulasi datang dalam 60 detik, melewati antrean, dan masing-masing mencoba mendaftar 4 kali. Kedua mesin menerima permintaan yang sama dalam 6 pengujian:

| | Naif | Aman |
| --- | ---: | ---: |
| Pelanggaran aturan di setiap pengujian | 310, 345, 349, 355, 346, 389 | **0, 0, 0, 0, 0, 0** |
| Pendaftaran melebihi kapasitas di setiap pengujian | 7, 10, 6, 8, 9, 13 | **0, 0, 0, 0, 0, 0** |
| Pendaftaran diterima yang hilang | 0 | 0 |
| p50 waktu pendaftaran di setiap pengujian, ms | 6, 5, 4, 4, 4, 4 | 11, 9, 7, 7, 7, 7 |
| p95 waktu pendaftaran di setiap pengujian, ms | 162, 66, 27, 32, 27, 31 | 214, 113, 78, 82, 53, 47 |
| Waktu antre terlama di setiap pengujian, detik | 54, 51, 51, 51, 51, 51 | 56, 53, 52, 52, 52, 52 |

p50 dan p95 adalah batas waktu yang dipenuhi 50% dan 95% permintaan.

**Pendaftaran bukan mahasiswa.** Mesin naif menyimpan banyak klik ganda dua kali. Ia menerima 2.006 sampai 2.013 pendaftaran untuk 2.000 kursi, tetapi hanya tersisa 1.658 sampai 1.720 kalau setiap mahasiswa dihitung sekali per kelas. Di pengujian ini, tidak ada kelas yang mahasiswa berbedanya melebihi kursi. Serbuan yang lebih kecil di bawah menunjukkan bahwa itu juga terjadi.

**Mesin naif lebih cepat.** p50 dan p95-nya lebih rendah di 6 dari 6 pengujian. Ia juga tidak punya indeks unik yang mencegah mata kuliah tersimpan dua kali. Dengan indeks itu, PostgreSQL akan menolak salinan kedua, dan 1.940 dari 2.094 pelanggaran adalah salinan seperti itu. [Indeks itu saja tidak cukup](#apakah-indeks-unik-saja-cukup), seperti ditunjukkan mesin ketiga.

Mesin aman mencapai semua target:

| Target | Hasil | Tercapai |
| --- | --- | --- |
| Tidak ada pelanggaran aturan | 0 | Ya, di 6 dari 6 pengujian |
| p95 waktu pendaftaran di bawah 500 ms, tanpa waktu antre | 47 sampai 214 ms | Ya, di 6 dari 6 pengujian |
| Kesalahan server kurang dari 0,1%, termasuk `BUSY` | 0 kesalahan | Ya, di 6 dari 6 pengujian |

Pendaftaran terlamanya memakan 0,9 detik, dan 2,4 detik di [pengujian lama](docs/results/phase-6a-curve.md). Uji beban penuh yang pertama menemukan masalah sungguhan: server web kehabisan sambungan, dan satu pendaftaran memakan 55 detik. Lihat laporan [sebelum](docs/results/phase-5b-before.md) perbaikan dan [sekarang](docs/results/phase-7b-load.md).

### 100 serbuan yang lebih kecil

Setiap serbuan berisi 1.000 mahasiswa simulasi, paling banyak 200 pada saat yang sama. Setiap serbuan dikirim dua kali ke masing-masing mesin: sekali dengan klik ganda, dan sekali dengan setiap permintaan hanya dikirim satu kali, supaya rebutan kursi antara mahasiswa berbeda terlihat:

| | Naif | Aman | Naif, tanpa klik ganda | Aman, tanpa klik ganda |
| --- | ---: | ---: | ---: | ---: |
| Serbuan dengan kelas yang pendaftarannya melebihi kursi | 99 dari 100 | **0 dari 100** | 97 dari 100 | **0 dari 100** |
| Serbuan dengan kelas yang mahasiswa berbedanya melebihi kursi | 4 dari 100 | **0 dari 100** | **96 dari 100** | **0 dari 100** |
| Serbuan dengan pelanggaran aturan | 100 dari 100 | **0 dari 100** | 100 dari 100 | **0 dari 100** |
| Klik ganda dengan dua jawaban berbeda | 31.593 | 0 | – | – |
| Jawaban `BUSY` | 0 | 1 | 0 | 0 |

Tanpa klik ganda, kelas terpenuh di mesin naif berisi 44 mahasiswa berbeda untuk 40 kursi. Mesin naif tidak menyimpan jawaban, jadi klik ganda mendapat jawaban berbeda juga tanpa rebutan. [Laporan](docs/results/phase-7b-rushes.md)

### Apakah indeks unik saja cukup?

Tidak. Mesin ketiga menjawab pertanyaan ini. Ia menjalankan kode mesin naif, tetapi dengan indeks unik, sehingga PostgreSQL menolak mata kuliah yang sudah dimiliki mahasiswa itu. Ketiga mesin menerima permintaan yang sama dalam 100 serbuan dengan klik ganda dan 100 tanpa klik ganda. Ini jumlah pelanggaran dari semua serbuan:

| | Naif | Naif dengan indeks unik | Aman |
| --- | ---: | ---: | ---: |
| Mata kuliah tersimpan dua kali | 21.083 | 0 | **0** |
| Kelas melebihi kapasitas | 463 | 225 | **0** |
| Melebihi batas SKS | 1.243 | 369 | **0** |
| Jadwal bentrok | 82 | 61 | **0** |
| Serbuan dengan pelanggaran aturan | 100 dari 100 | 99 dari 100 | **0 dari 100** |
| Mata kuliah tersimpan dua kali, tanpa klik ganda | 157 | 0 | **0** |
| Kelas melebihi kapasitas, tanpa klik ganda | 240 | 244 | **0** |
| Melebihi batas SKS, tanpa klik ganda | 449 | 418 | **0** |
| Jadwal bentrok, tanpa klik ganda | 58 | 63 | **0** |
| Serbuan dengan pelanggaran aturan, tanpa klik ganda | 100 dari 100 | 100 dari 100 | **0 dari 100** |

**Indeks itu mengerjakan tepat satu tugas.** Tidak ada lagi mata kuliah yang tersimpan dua kali. Ia hanya membandingkan baris milik satu mahasiswa untuk satu mata kuliah, jadi ia tidak bisa melihat kursi terakhir, SKS, atau jadwal. Tanpa klik ganda, ia tidak mengurangi kelas yang terlalu penuh: 240 melebihi kapasitas tanpa indeks, dan 244 dengan indeks. Dengan klik ganda jumlahnya turun, karena salinan tidak lagi mengisi kelas.

Pengukuran ini lebih baru daripada yang di atas, jadi angka mesin naif sedikit berbeda. 323 dari 2.639.178 permintaan mendapat `BUSY`, artinya tanpa jawaban pasti. Penyebabnya tidak tercatat, jadi bagian berikut mengukurnya lagi. Pengukuran lama hanya punya 1. [Laporan](docs/results/phase-9b-rushes.md)

### Kenapa ada permintaan yang tidak dijawab?

`BUSY` memberi tahu mahasiswa bahwa belum ada jawaban pasti, dan bahwa permintaan yang sama perlu dikirim lagi. Serbuan yang sama dijalankan sekali lagi dengan ketiga mesin, dan kali ini aplikasi menghitung penyebabnya. 56 dari 2.639.178 permintaan mendapat `BUSY`, di 18 dari 600 serbuan, dan semuanya karena satu sebab:

| Penyebab | Naif | Naif dengan indeks unik | Aman |
| --- | ---: | ---: | ---: |
| Tidak ada koneksi database yang bebas dalam 2 detik | 4 | 14 | 38 |
| Kunci, perintah yang lambat, koneksi putus, atau Redis | 0 | 0 | 0 |

**Serbuan menghabiskan koneksi database.** Paling banyak 200 mahasiswa berbagi 20 koneksi. Waktu tunggunya sering lama, jadi gangguan kecil sudah cukup: 17 dari 18 serbuan dengan `BUSY` termasuk seperempat yang paling lambat di mesinnya. Dalam percobaan, serbuan pertama setelah sistem menyala menghasilkan `BUSY` 6 dari 6 kali. Rata-rata 14 sampai 16 koneksi menunggu perintah berikutnya dari aplikasi, bukan menunggu PostgreSQL. Bagian berikut menunjukkan alasannya.

Batasnya tidak diubah, karena batas yang lebih panjang hanya menyembunyikan waktu tunggu. Mahasiswa yang mengulang permintaannya tidak kehilangan apa pun: tes sengaja memicu setiap kegagalan database ini, lalu mesin aman menjawab kunci yang sama dan menyimpan pendaftarannya satu kali. [Laporan](docs/results/phase-9c-busy.md) · [Percobaan](docs/results/phase-9c-warmup.md)

### Apakah menambah koneksi membantu?

Hanya kalau jalur ke database-nya panjang. Serbuan yang sama dijalankan dengan tiga ukuran kumpulan koneksi, dan dengan aplikasi di tiga tempat. PostgreSQL selalu di Docker. Satu serbuan mesin aman memakan waktu:

| Tempat aplikasi | 20 koneksi | 40 koneksi | 80 koneksi |
| --- | ---: | ---: | ---: |
| Windows, di dalam proses mahasiswa | 7,3 dtk | 5,9 dtk | 5,2 dtk |
| Windows, di proses sendiri | 8,3 dtk | 7,2 dtk | 6,3 dtk |
| Docker, di sebelah PostgreSQL | 4,2 dtk | 4,0 dtk | 3,7 dtk |

- **Masalahnya jalurnya, bukan mahasiswanya.** Satu permintaan menahan koneksinya selama sekitar sepuluh kali bolak-balik ke PostgreSQL. Dari Windows ke dalam Docker, satu bolak-balik kosong memakan 2,5 ms saat serbuan. Di Docker, satu transaksi memakan 16,5 ms, bukan 29,7 ms, dan serbuannya 46% lebih cepat dengan 20 koneksi yang sama, di 8 dari 8 perbandingan. Memberi aplikasi proses sendiri tidak membuatnya lebih cepat.
- **Kumpulan yang lebih besar menutupi jalur yang panjang.** Di Windows, 80 koneksi membuat serbuan 31% dan 21% lebih cepat, walaupun setiap transaksi jadi sekitar tiga kali lebih lama. Di Docker tidak ada keuntungan yang jelas: 80 koneksi lebih cepat hanya di 4 dari 8 perbandingan.

Aturan yang dibuat sebelum pengukuran hanya melihat Windows, dan 80 koneksi memenuhinya. Pengaturannya tetap 20, karena Docker Compose menjalankan aplikasi di sebelah PostgreSQL. Mesin aman tidak melanggar aturan dengan ukuran mana pun. [Laporan](docs/results/phase-9d-pool.md)

### 60 kali dimatikan paksa

Setiap bagian dimatikan paksa 20 kali di tengah serbuan 1.000 mahasiswa. Hanya mesin aman yang diuji dengan cara ini. Aplikasi dan PostgreSQL langsung dinyalakan lagi. Redis mati selama 2 detik dan kembali dalam keadaan kosong:

| | Aplikasi | PostgreSQL | Redis |
| --- | ---: | ---: | ---: |
| Pendaftaran diterima yang hilang | **0** | **0** | **0** |
| Pelanggaran aturan | 0 | 0 | 0 |
| Tersimpan, tetapi jawabannya tidak sampai | 20 | 3 | – |

Baris terakhir adalah kasus tersulit: mahasiswa tidak tahu hasilnya. Saat permintaan yang sama dikirim lagi, jawabannya adalah pendaftaran yang sudah ada. Laporan: [aplikasi dan PostgreSQL](docs/results/phase-4-crashes.md), [Redis](docs/results/phase-5a-queue.md)

## Cara kerja

```mermaid
flowchart LR
  S["Mahasiswa simulasi<br/>k6"] -->|"1. antre, tunggu izin"| Q
  S -->|"2. mendaftar dengan izin"| E
  subgraph app["Aplikasi: Kotlin, Spring Boot"]
    Q["Antrean virtual"]
    E["Mesin<br/>naif atau aman"]
    C["Pemeriksa<br/>menghitung pelanggaran"]
  end
  Q -->|urutan antrean| R[("Redis")]
  E -->|kursi, aturan, jawaban| P[("PostgreSQL")]
  C -->|membaca setelah pengujian| P
  app -->|metrik| M["Prometheus<br/>+ Grafana"]
```

Paling banyak 200 mahasiswa memegang izin pada saat yang sama, dan yang lain menunggu di antrean. Satu pendaftaran adalah satu transaksi:

1. Kunci baris mahasiswa. Klik ganda menunggu di sini.
2. Cari jawaban tersimpan untuk permintaan yang sama. Kalau ada, kirim jawaban itu.
3. Periksa masa pendaftaran, mata kuliah, SKS, dan jadwal.
4. Ambil kursi: `UPDATE … SET enrolled_count = enrolled_count + 1 WHERE id = ? AND enrolled_count < capacity`.
5. Simpan pendaftaran beserta jawabannya, commit, lalu baru kirim jawaban.

**Dibangun dengan** Kotlin, Spring Boot, PostgreSQL, Redis, Testcontainers, k6, Docker Compose, Prometheus, Grafana, dan GitHub Actions. Demonya HTML, CSS, dan JavaScript biasa.

## Keputusan desain

| Keputusan | Alasan |
| --- | --- |
| Hanya PostgreSQL yang memutuskan kursi | Redis bisa kehilangan datanya. Antrean mengatur tekanan, bukan kebenaran |
| Kunci mahasiswa dulu, baru kelas | SKS dan jadwal tersebar di beberapa baris, jadi tidak ada satu batasan yang bisa menjaganya. Urutan yang tetap mencegah dua transaksi saling menunggu |
| Kunci kelas paling akhir | Baris kelas populer terkunci sesingkat mungkin |
| Simpan jawaban dalam transaksi yang sama dengan pendaftaran | Setelah mati mendadak, keduanya ada atau keduanya tidak ada |
| Penolakan adalah hasil, bukan exception | Exception akan membatalkan jawaban yang disimpan |

Rinciannya ada di [desain teknis](docs/DESIGN.md) (bahasa Inggris).

## Mutu rekayasa

- **Database sungguhan.** Ada lebih dari 100 tes backend. Tes yang memerlukan PostgreSQL atau Redis memakai yang sungguhan di dalam kontainer, bukan tiruan di memori. Tes bersamaan melepas semua permintaan serentak, tidak mengandalkan jeda waktu.
- **Tes yang bisa gagal.** Setiap aturan punya tes yang gagal kalau pelindungnya dihapus.
- **Uji beban di CI.** Setiap pull request menyalakan sistem dengan Docker Compose dan mengirim serbuan 500 mahasiswa simulasi ke kedua mesin.
- **Angka yang punya sumber.** Tes mencocokkan hasil di README ini dan di demo dengan laporan yang tersimpan. Angka yang salah membuat CI gagal.
- **Pengukuran yang menolak berbohong.** Uji beban berhenti kalau jam Docker meleset, karena semua waktunya akan ikut salah.
- **Versi yang dikunci.** Image Docker dikunci dengan digest, dan GitHub Actions dengan commit.

## Batasan

**Pada aplikasi**

- Tidak ada login. Siapa pun yang bisa menjangkau API bisa bertindak sebagai mahasiswa mana pun, jadi API hanya dibuka di `127.0.0.1`.
- Aplikasi berjalan sebagai satu proses. Antreannya sudah diuji dengan dua, tetapi penutupan pengujian memakai kunci di memori satu aplikasi.
- Kalau Redis mati, urutan antrean hilang, dan mahasiswa yang menunggu harus antre lagi.
- Izin tetap berlaku sampai kedaluwarsa, paling lama 2 menit, juga setelah mahasiswanya keluar atau Redis dikosongkan. Lebih dari 200 mahasiswa lalu bisa mendaftar pada saat yang sama. Kursinya tetap benar.
- Kalau Redis macet dan tidak mati, aplikasi perlu sampai 2 detik untuk menyadarinya. Ini diuji dengan permintaan tunggal, bukan saat serbuan.
- Kalau jam komputer mundur tepat di jadwal buka atau tutup, permintaan pada saat itu bisa salah ditolak atau salah diterima.

**Pada bukti**

- Semuanya, termasuk mahasiswa simulasi, berjalan di satu laptop tanpa jaringan sungguhan. Angkanya bukan angka server sungguhan.
- Yang dimatikan hanya program. Listrik padam, kerusakan disk, dan program yang mati saat pembatalan atau saat pengujian dibuat atau ditutup belum diuji.
- Jam Docker di laptop ini bisa berjalan beberapa persen terlalu cepat. Uji beban dan serbuan kecil sekarang memeriksanya dan berhenti kalau selisihnya lebih dari 1%. Pengujian mati paksa lebih lama dibuat dan belum memeriksanya.
- Serbuan tidak berisi pembatalan. Pembatalan diuji terpisah dengan tes bersamaan.
- Di 1 dari 3 pengujian lama, sebagian keunggulan mesin naif dalam mengisi kursi [belum terjelaskan](docs/results/phase-6a-curve-analysis.md). Di 6 pengujian yang lebih baru, ini tidak muncul.

## Coba sendiri

Anda perlu Docker, dan Java 17 atau lebih baru untuk menjalankan Gradle. Gradle mengunduh Java 25 sendiri. Di Windows, jalankan perintahnya di Git Bash.

Jalankan semua tes dengan PostgreSQL dan Redis sungguhan:

```bash
./gradlew check
```

Aplikasi menandatangani izin dengan sebuah kunci rahasia dan tidak mau menyala tanpanya. Buat berkas `.env` berisi kunci acak, cukup sekali:

```bash
echo "KRS_PERMIT_SECRET=$(openssl rand -hex 32)" > .env
```

Nyalakan aplikasi, PostgreSQL, dan Redis, lalu buat satu pengujian:

```bash
docker compose up --build --wait
curl -X POST http://127.0.0.1:8088/api/v1/runs -H "Content-Type: application/json" -d '{"engine": "safe", "seed": 1, "students": 100}'
```

Jawabannya berisi `id` pengujian. Perintah di sini memakai pengujian 1. Mahasiswa 5 masuk antrean dan meminta izin:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/queue -H "Content-Type: application/json" -d '{"studentId": 5}'
curl http://127.0.0.1:8088/api/v1/runs/1/queue/5
```

Daftarkan dengan `permit` dari jawaban itu dalam 2 menit. Mengirim perintah yang sama sekali lagi menghasilkan pendaftaran yang sama:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/enrollments -H "X-Queue-Permit: <permit>" -H "Idempotency-Key: 6f1c2a9e-3b0d-4c5e-9a57-2f8f4f0f7d11" -H "Content-Type: application/json" -d '{"sectionId": 12}'
```

Tutup pengujian untuk melihat laporan pemeriksa, lalu matikan semuanya:

```bash
curl -X POST http://127.0.0.1:8088/api/v1/runs/1/finish
docker compose down
```

Pakai `"engine": "naive"` untuk mesin naif, atau `"naive_unique"` untuk yang memakai indeks unik. Port, dashboard, dan perintah untuk mengukur ulang ada di [README bahasa Inggris](README.md#measure-again).

## Isi repositori

```text
app/         aplikasi dan tes backend (Kotlin)
demo/        demo publik, tesnya, dan gambar README ini
docs/        kebutuhan, desain, peta jalan, dan laporan tersimpan
load/        uji beban dengan k6
monitoring/  Prometheus dan dashboard Grafana
prototype/   bukti pertama
```

## Dokumentasi

Semua dokumen berbahasa Inggris.

| Topik | Dokumen |
| --- | --- |
| Mulai di sini | [Kebutuhan produk](docs/PRD.md) · [Desain teknis](docs/DESIGN.md) · [Spesifikasi demo](docs/SHOWCASE.md) |
| Bukti | [Uji beban](docs/results/phase-7b-load.md) · [Serbuan kecil](docs/results/phase-7b-rushes.md) · [Indeks unik](docs/results/phase-9b-rushes.md) · [Penyebab `BUSY`](docs/results/phase-9c-busy.md) · [Kumpulan koneksi](docs/results/phase-9d-pool.md) · [Mati paksa](docs/results/phase-4-crashes.md) · [Redis](docs/results/phase-5a-queue.md) · [Prototipe](prototype/README.md) |
| Proyek | [Catatan perubahan](CHANGELOG.md) · [Peta jalan](docs/ROADMAP.md) · [Ide](docs/IDEAS.md) |

Semua mahasiswa, mata kuliah, dan jadwal adalah fiktif. Proyek ini tidak terhubung dengan universitas mana pun.

## Lisensi

[MIT](LICENSE). Dibuat oleh [Al Gibran](https://github.com/AlGibran18).
