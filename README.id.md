# War KRS

[English](README.md) · **Bahasa Indonesia**

Simulator pengisian KRS yang tetap benar saat 10.000 mahasiswa simulasi berebut kursi yang sama. Dibangun dengan Kotlin, Spring Boot, PostgreSQL, dan Redis.

### [Buka demo](https://algibran18.github.io/war-krs/)

[![Rekaman: mesin naif memasukkan 2.010 mahasiswa ke 2.000 kursi, mesin aman berhenti di 2.000](docs/demo.id.gif)](https://algibran18.github.io/war-krs/)

"War KRS" adalah serbuan saat pengisian Kartu Rencana Studi dibuka dan semua orang mengincar kelas yang sama. Sistem yang membaca sisa kursi dulu, lalu menyimpan belakangan, bisa memasukkan 43 mahasiswa ke kelas berisi 40 kursi.

Proyek ini mengirim serbuan yang sama ke dua mesin pendaftaran:

- **Mesin naif:** hitung, bandingkan, simpan. Ini pola yang umum di tutorial, tanpa jeda buatan. Hasilnya melanggar aturan.
- **Mesin aman:** satu transaksi PostgreSQL yang mengunci mahasiswa, lalu mengambil kursi dengan pembaruan bersyarat.

## Hasil

### 10.000 mahasiswa

10.000 mahasiswa simulasi datang dalam 60 detik, melewati antrean, dan masing-masing mencoba mendaftar 4 kali. Kedua mesin menerima permintaan yang sama, tiga kali:

| | Naif | Aman |
| --- | ---: | ---: |
| Pelanggaran aturan di setiap pengujian | 352, 340, 340 | **0, 0, 0** |
| Mahasiswa melebihi kapasitas di setiap pengujian | 10, 9, 6 | **0, 0, 0** |
| Pendaftaran diterima yang hilang | 0 | 0 |
| p95 waktu pendaftaran di setiap pengujian, ms | 140, 32, 83 | 59, 56, 134 |
| Waktu antre terlama di setiap pengujian, detik | 56, 52, 53 | 53, 53, 55 |

p95 adalah batas waktu yang dipenuhi 95% permintaan. Tiga pengujian lain, yang dibuat kemudian untuk [analisis kurva](docs/results/phase-6a-curve-analysis.md), sebagian lebih lambat. Karena itu target dinilai dari semua 6 pengujian mesin aman:

| Target | Hasil | Tercapai |
| --- | --- | --- |
| Tidak ada pelanggaran aturan | 0 | Ya, di 6 dari 6 pengujian |
| p95 waktu pendaftaran di bawah 500 ms, tanpa waktu antre | 56 sampai 197 ms | Ya, di 6 dari 6 pengujian |
| Kesalahan server kurang dari 0,1%, termasuk `BUSY` | 0 kesalahan | Ya, di 6 dari 6 pengujian |

Satu pendaftaran paling lama memakan 2,4 detik. Uji beban penuh yang pertama menemukan masalah sungguhan: server web kehabisan sambungan, dan satu pendaftaran memakan 55 detik. Lihat laporan [sebelum](docs/results/phase-5b-before.md) dan [sesudah](docs/results/phase-5b-load.md) perbaikan.

### 100 serbuan yang lebih kecil

Setiap serbuan berisi 1.000 mahasiswa simulasi, paling banyak 200 pada saat yang sama:

| | Naif | Aman |
| --- | ---: | ---: |
| Pengujian dengan kelas yang kelebihan | **100 dari 100** | **0 dari 100** |
| Pengujian dengan pelanggaran aturan | 100 | 0 |
| Klik ganda dengan dua jawaban berbeda | 31.608 | 0 |
| Jawaban `BUSY` | 0 | 8 |

Kelas terpenuh di mesin naif berisi 44 mahasiswa untuk 40 kursi. [Laporan](docs/results/phase-3b-engines.md)

### 60 kali dimatikan paksa

Setiap bagian dimatikan paksa 20 kali di tengah serbuan 1.000 mahasiswa. Aplikasi dan PostgreSQL langsung dinyalakan lagi. Redis mati selama 2 detik dan kembali dalam keadaan kosong:

| | Aplikasi | PostgreSQL | Redis |
| --- | ---: | ---: | ---: |
| Pendaftaran diterima yang hilang | **0** | **0** | **0** |
| Pelanggaran aturan | 0 | 0 | 0 |
| Tersimpan, tetapi jawabannya tidak sampai | 20 | 3 | – |

Baris terakhir adalah kasus tersulit: mahasiswa tidak tahu hasilnya. Saat permintaan yang sama dikirim lagi, jawabannya adalah pendaftaran yang sudah ada. Laporan: [aplikasi dan PostgreSQL](docs/results/phase-4-crashes.md), [Redis](docs/results/phase-5a-queue.md)

## Cara kerja

```mermaid
flowchart LR
  S[Mahasiswa simulasi] -->|antre, tunggu izin| A[Aplikasi]
  S -->|mendaftar dengan izin| A
  A -->|urutan antrean| R[(Redis)]
  A -->|kursi, aturan, jawaban| P[(PostgreSQL)]
```

Paling banyak 200 mahasiswa memegang izin pada saat yang sama, dan yang lain menunggu di antrean. Satu pendaftaran adalah satu transaksi:

1. Kunci baris mahasiswa. Klik ganda menunggu di sini.
2. Cari jawaban tersimpan untuk permintaan yang sama. Kalau ada, kirim jawaban itu.
3. Periksa masa pendaftaran, mata kuliah, SKS, dan jadwal.
4. Ambil kursi: `UPDATE … SET enrolled_count = enrolled_count + 1 WHERE id = ? AND enrolled_count < capacity`.
5. Simpan pendaftaran beserta jawabannya, commit, lalu baru kirim jawaban.

### Keputusan desain

| Keputusan | Alasan |
| --- | --- |
| Hanya PostgreSQL yang memutuskan kursi | Redis bisa kehilangan datanya. Antrean mengatur tekanan, bukan kebenaran |
| Kunci mahasiswa dulu, baru kelas | SKS dan jadwal tersebar di beberapa baris, jadi tidak ada satu batasan yang bisa menjaganya. Urutan yang tetap mencegah dua transaksi saling menunggu |
| Kunci kelas paling akhir | Baris kelas populer terkunci sesingkat mungkin |
| Simpan jawaban dalam transaksi yang sama dengan pendaftaran | Setelah mati mendadak, keduanya ada atau keduanya tidak ada |
| Penolakan adalah hasil, bukan exception | Exception akan membatalkan jawaban yang disimpan |

Setiap aturan punya tes yang gagal kalau pelindungnya dihapus. Rinciannya ada di [desain teknis](docs/DESIGN.md) (bahasa Inggris).

## Kelemahan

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
- Jam Docker di laptop ini bisa berjalan sekitar 5% terlalu cepat. Tidak diketahui apakah ini terjadi saat pengukuran.
- Serbuan tidak berisi pembatalan. Pembatalan diuji terpisah dengan tes bersamaan.
- Di 1 dari 3 pengujian, sebagian keunggulan kecepatan mesin naif [belum terjelaskan](docs/results/phase-6a-curve-analysis.md).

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

Pakai `"engine": "naive"` untuk mesin naif. Port, dashboard, dan perintah untuk mengukur ulang ada di [README bahasa Inggris](README.md#measure-again).

Semua mahasiswa, mata kuliah, dan jadwal adalah fiktif. Proyek ini tidak terhubung dengan universitas mana pun.

## Lisensi

[MIT](LICENSE)
