# Naskah Teks Presentasi — TerraSense IoT
### Format siap tempel ke Canva Slides · 16:9 · 16 slide

> Cara pakai: buat presentasi 16:9 di Canva, lalu untuk setiap slide tempel bagian **Kicker**, **Judul**, **Isi**, dan **Catatan Narasi** (opsional, diucapkan atau ditaruh di Notes). Bagian **Saran Visual** hanya petunjuk desain dan tidak perlu ditampilkan.

---

## Panduan Desain (global, berlaku untuk semua slide)

- **Palet warna:** Emerald `#059669` (aksen utama) · Emerald terang `#10B981` (highlight) · Slate gelap `#0F172A` (latar dark) · Slate 50 `#F8FAFC` (latar light) · Amber `#F59E0B` (status menunggu / tanah kering) · Rose `#E11D48` (error, dipakai sangat hemat).
- **Font:** `Plus Jakarta Sans` (judul & isi) · `JetBrains Mono` (angka sensor, potongan kode, nama field).
- **Ikon (gaya Lucide):** `sprout`, `droplets`, `thermometer`, `wind`, `gauge`, `power`, `cpu`, `activity`, `sparkles`, `sliders-horizontal`, `shield-check`.
- **Gaya kartu:** putih membulat (radius 16–24 px) dengan bayangan halus di atas latar slate-50; versi gelap = kartu slate-900 di atas slate-950.
- **Konsistensi:** maksimal 5 bullet per slide, 5–10 kata per bullet.

---

## SLIDE 1 — Cover

**Kicker:** PROYEK LABORATORIUM IOT

**Judul:** TerraSense IoT

**Subjudul:** Sistem Monitoring & Penyiraman Otomatis Tanaman Akuarium Berbasis ESP32, Firebase Firestore, dan Gemini AI

**Baris bawah (ganti dengan data kamu):**
[Nama Penyusun] · [NIM / Kelas] · [Program Studi] · [Mata Kuliah] · [2026]

**Saran Visual:** Latar slate-950 dengan aksen gradasi emerald → teal; ikon `sprout` dalam kotak rounded; screenshot dashboard (mode terang) ditaruh miring di sisi kanan.

**Catatan Narasi:** "Selamat pagi/siang. Saya akan mempresentasikan TerraSense IoT, sistem IoT yang tidak hanya menyiram tanaman akuarium secara otomatis, tetapi juga memantau kondisi lingkungannya dan memberi rekomendasi perawatan lewat AI."

---

## SLIDE 2 — Latar Belakang

**Kicker:** MENGAPA PROYEK INI?

**Judul:** Penyiraman Manual Tidak Konsisten

**Isi:**
- Tanaman akuarium dan terarium butuh kelembapan tanah yang stabil.
- Jadwal siram manual mudah terlupa: tanah kering atau justru kebanjiran.
- Kondisi lingkungan (suhu, kelembapan udara, tekanan) tidak terpantau.
- Tidak ada riwayat kejadian, sehingga perawatan sulit dievaluasi.
- Pemilik butuh saran perawatan, bukan sekadar angka sensor.

**Saran Visual:** Tiga ikon sejajar: `droplets` (kelembapan), `clock` (jadwal terlupa), `help-circle` (tanpa wawasan).

**Catatan Narasi:** "Masalah utamanya bukan sekadar menyiram, tapi konsistensi dan visibilitas. Tanaman akuarium sensitif; sekali lupa, tanah bisa kering. Sebaliknya, penyiraman berlebih membuat akar membusuk."

---

## SLIDE 3 — Solusi & Tujuan

**Kicker:** SOLUSI YANG DITAWARKAN

**Judul:** Satu Sistem, Tiga Lapis Cerdas

**Isi:**
- **Otomatisasi** — ESP32 membaca sensor tanah dan menggerakkan pompa via relay.
- **Pemantauan** — dashboard web real-time membaca data dari Firestore.
- **Kecerdasan** — asisten AI Gemini menganalisis data sensor dan memberi saran.
- **Kontrol dua arah** — batas kelembapan diubah dari web, diterapkan perangkat.
- **Tujuan:** kelembapan tanah tetap ideal 24/7 tanpa intervensi manual.

**Saran Visual:** Tiga kartu berikon `cpu` (Otomatisasi), `layout-dashboard` (Pemantauan), `sparkles` (Kecerdasan); beri bingkai emerald pada kartu tengah.

**Catatan Narasi:** "Solusinya kami pecah menjadi tiga lapis: perangkat, cloud, dan AI. Semua lapisan terhubung oleh satu sumber data, yaitu Firestore."

---

## SLIDE 4 — Arsitektur Sistem

**Kicker:** ARSITEKTUR END-TO-END

**Judul:** Dari Sensor ke Cloud ke Dashboard

**Isi (empat lapisan):**
1. **Lapisan Perangkat** — sensor kelembapan tanah, BME280, relay + pompa, ESP32.
2. **Lapisan Cloud** — Firebase Firestore: koleksi `aquarium_plant` (`config`, `status`, `status/logs`).
3. **Lapisan Aplikasi** — dashboard web (HTML + Tailwind + Firebase JS SDK) di Vercel.
4. **Lapisan AI** — `/api/ask-gemini` (Vercel Serverless) → Gemini 1.5 Flash.

**Isi (alur data):**
- ESP32 → Firestore: kirim status sensor tiap 10 detik, kirim log saat pompa berubah.
- Web → Firestore → ESP32: web menulis `config`, ESP32 menariknya di siklus berikutnya.
- Web → `/api/ask-gemini` → Gemini: pertanyaan + konteks sensor real-time.

**Saran Visual:** Diagram kotak 2×2 dengan panah dua arah; beri label kecil "PATCH /status", "POST /logs", "GET /config", "POST /api/ask-gemini".

**Catatan Narasi:** "Perhatikan bahwa perintah dari web tidak dikirim langsung ke ESP32. Web menulis ke Firestore, lalu ESP32 menariknya. Pola ini membuat sistem tetap jalan meski perangkat berada di jaringan berbeda."

---

## SLIDE 5 — Perangkat Keras

**Kicker:** HARDWARE

**Judul:** ESP32 + 3 Sensor, 1 Aktuator

**Isi:**
- **ESP32 DevKit** — mikrokontroler ber-Wi-Fi, otak sistem.
- **Sensor Soil Moisture kapasitif** — GPIO 33 (ADC1); kalibrasi 3200 (kering) – 1400 (basah).
- **BME280** — I2C SDA 27 / SCL 26 (alamat 0x76): suhu, kelembapan udara, tekanan.
- **Modul relay 1 channel** — GPIO 25, logika Active HIGH, menggerakkan pompa air.
- **Memori NVS internal** — menyimpan batas kelembapan terakhir agar bertahan setelah reboot.

**Saran Visual:** Foto rangkaian di kiri, tabel pin di kanan (Kolom: Pin | Komponen | Fungsi).

**Catatan Narasi:** "Semua komponen murah dan mudah didapat. Sensor kelembapan yang dipakai bertipe kapasitif — lebih tahan korosi dibanding tipe resistif yang cepat berkarat di lingkungan basah."

---

## SLIDE 6 — Stack Teknologi

**Kicker:** SOFTWARE & TEKNOLOGI

**Judul:** Ringan, Serverless, Tanpa Server Database

**Isi:**
- **Firmware ESP32** — C++/Arduino: `WiFi.h`, `HTTPClient`, `Adafruit_BME280`, `ArduinoJson`, `Preferences`.
- **Basis data** — Firebase Cloud Firestore (REST API dari ESP32, SDK dari web).
- **Frontend** — HTML + Tailwind CSS (CDN), Firebase JS SDK v10.12.2, Lucide Icons, Plus Jakarta Sans + JetBrains Mono.
- **Backend** — Vercel Serverless Function `/api/ask-gemini` (Node ≥ 22, batas waktu 10 detik).
- **AI** — Google Gemini API, model `gemini-1.5-flash`.

**Saran Visual:** Deretan logo: ESP32 · Firebase · Tailwind · Vercel · Gemini (atau ikon generik bila tidak ada logo resmi).

**Catatan Narasi:** "Tidak ada server yang kami kelola sendiri. Semua berjalan di layanan serverless yang gratis untuk skala proyek ini, jadi biaya operasionalnya praktis nol."

---

## SLIDE 7 — Alur Kerja ESP32

**Kicker:** SIKLUS SETIAP 10 DETIK

**Judul:** Lima Langkah di `loop()`

**Isi:**
1. Tarik konfigurasi terbaru dari Firestore (`aquarium_plant/config`).
2. Baca sensor tanah → `map(3200→0%, 1400→100%)` lalu `constrain(0–100)`.
3. Baca BME280: suhu, kelembapan udara, tekanan (fallback 0 bila gagal baca).
4. Bandingkan: `soil < threshold` → relay ON; selain itu relay OFF.
5. Kirim PATCH `status` + POST log `ACTION` saat status pompa berubah.

**Highlight (bar bawah):** Logika penyiraman tetap berjalan lokal walau Wi-Fi terputus.

**Saran Visual:** Timeline melingkar 10 detik dengan 5 titik bernomor; ikon `refresh-cw` di tengah.

**Catatan Narasi:** "Satu siklus berlangsung kurang dari satu detik, lalu menunggu 10 detik ke siklus berikutnya. Jadi ada dua jaminan: sensor tetap terbaca kalau internet mati, dan perubahan dari web aktif maksimal 10 detik kemudian."

---

## SLIDE 8 — Skema Data Firestore

**Kicker:** STRUKTUR BASIS DATA

**Judul:** Satu Koleksi, Tiga Dokumen

**Isi (blok kode):**
```
aquarium_plant/
├── config          { plant_type, moisture_threshold, updated_at }
├── status          { soil_moisture, air_temp, air_humidity,
│                     pressure, pump_status, applied_threshold }
└── status/logs/{autoId}
                    { level, message, uptime_sec, timestamp }
```

**Isi (penjelasan):**
- `config` = keinginan pengguna, ditulis oleh dashboard web.
- `status` = laporan kondisi aktual, ditulis oleh ESP32.
- `logs` = jejak kejadian dengan level `INFO` / `ACTION` / `WARN`.

**Saran Visual:** Pohon folder di kiri (font mono, latar slate-950, teks emerald), tiga kartu penjelasan di kanan.

**Catatan Narasi:** "Pemisahan ini sengaja: `config` adalah keinginan pengguna, `status` adalah laporan perangkat. Pemisahan inilah yang memungkinkan dashboard menampilkan status sinkronisasi."

---

## SLIDE 9 — Dashboard Web

**Kicker:** ANTARMUKA PENGGUNA

**Judul:** Semua Terpantau dalam Satu Layar

**Isi:**
- Empat kartu sensor: kelembapan tanah, suhu, kelembapan udara, tekanan udara.
- Progress bar kelembapan tanah lengkap dengan penanda batas aktif ESP32.
- Panel konfigurasi: jenis tanaman + slider/angka batas 5–95%.
- Badge sinkronisasi dan indikator koneksi (Firestore Live).
- Riwayat log aktivitas ESP32 dengan format tanggal & jam WIB.
- Fitur tambahan: mode gelap/terang, toast notification, prompt cepat AI.

**Saran Visual:** Dua screenshot berdampingan (mode terang & gelap); layout kiri 7 kolom (sensor) dan kanan 5 kolom (chat AI).

**Catatan Narasi:** "Dashboard dibangun dengan Tailwind sehingga responsif. Angka sensor ditampilkan besar bergaya monospace agar cepat dibaca, dan semua data diperbarui otomatis lewat listener real-time Firestore — tanpa refresh."

---

## SLIDE 10 — Logika Penyiraman & Kalibrasi

**Kicker:** LOGIKA KONTROL

**Judul:** Ambang Sederhana, Kalibrasi Manual

**Isi:**
- Rumus konversi: `soilPercent = constrain(map(raw, 3200, 1400, 0, 100), 0, 100)`.
- Batas default 35%; rentang aman 5–95% (divalidasi di web dan firmware).
- Disimpan di memori NVS (`Preferences`) agar bertahan setelah reboot.
- Pompa ON jika `soilPercent < threshold`; OFF jika `soilPercent ≥ threshold`.
- Nilai `DRY` dan `WET` dikalibrasi sekali sesuai sensor masing-masing.

**Saran Visual:** Bar/gauge horizontal; area kiri (di bawah batas) berwarna amber "Pompa ON", area kanan hijau "Pompa OFF".

**Catatan Narasi:** "Karena setiap sensor kapasitif punya karakteristik berbeda, nilai mentah tidak bisa dipakai langsung. Nilai analog dipetakan ke persentase, lalu dibandingkan dengan batas yang dapat diatur pengguna."

---

## SLIDE 11 — Sinkronisasi Dua Arah

**Kicker:** DESIRED STATE VS REPORTED STATE

**Judul:** Menjamin Perintah Web Sampai ke ESP32

**Isi (alur 4 langkah):**
1. Web menulis `config.moisture_threshold` — misal 35% → 50%.
2. ESP32 menarik config pada siklus berikutnya (maksimal 10 detik).
3. ESP32 melaporkan `status.applied_threshold = 50%`.
4. Dashboard membandingkan keduanya dan menampilkan badge status.

**Isi (dua kondisi badge):**
- Hijau: "Tersinkronisasi (ESP32: 50%)"
- Kuning: "Menunggu ESP32 (35% → 50%)"

**Poin kunci:** Antarmuka tidak "berbohong" — pengguna tahu persis kapan perubahan benar-benar aktif.

**Saran Visual:** Diagram dua kotak (Web ⇄ ESP32) dengan ikon `check-circle-2` (hijau) dan `clock` (kuning).

**Catatan Narasi:** "Ini bagian yang sering terlewat di proyek IoT: perintah sudah dikirim, tapi apakah sudah diterapkan? Karena itu kami menyimpan nilai yang diinginkan dan nilai yang dilaporkan perangkat secara terpisah."

---

## SLIDE 12 — Asisten Agronomi AI

**Kicker:** KECERDASAN BUATAN

**Judul:** Tanya Jawab Berbasis Data Sensor Nyata

**Isi:**
- Endpoint `POST /api/ask-gemini` — Vercel Serverless Function.
- Payload: `question` + `sensorContext` (tanaman, kelembapan tanah, suhu, kelembapan udara, tekanan, status pompa, target & applied threshold).
- Prompt sistem: peran "TerraSense AI", jawab ringkas dalam Bahasa Indonesia, beri saran perawatan konkret.
- Model `gemini-1.5-flash`, temperature 0.4, maxOutputTokens 700.
- API key hanya ada di server (`GEMINI_API_KEY`) — tidak pernah dikirim ke browser.
- Fallback: analisis lokal berbasis data sensor bila endpoint belum aktif.

**Saran Visual:** Screenshot percakapan chat di kiri; diagram request → response di kanan; chip contoh pertanyaan: "Kondisi tanaman saat ini?", "Batas siram sudah pas?", "Kenapa pompa belum menyala?".

**Catatan Narasi:** "Yang membuat asisten ini berbeda dari chatbot biasa: setiap pertanyaan otomatis disertai data sensor terkini. Jadi jawabannya kontekstual — misalnya AI tahu bahwa target 50% belum diterapkan karena ESP32 masih memakai 35%."

---

## SLIDE 13 — Keamanan & Konfigurasi

**Kicker:** KEAMANAN SISTEM

**Judul:** Secret di Server, Rules di Cloud

**Isi:**
- `GEMINI_API_KEY` disimpan di environment Vercel / `.env` lokal (sudah masuk `.gitignore`).
- Frontend hanya memakai `firebaseConfig` publik — aman di sisi client.
- Firestore Rules saat ini: baca & tulis terbuka untuk keperluan pengembangan.
- Rencana produksi: autentikasi dashboard + API key perangkat untuk menulis `status`.
- Handler menolak method selain `POST` (405) dan memvalidasi input pertanyaan.

**Saran Visual:** Ikon `shield-check` besar; dua kartu "Aman (secret di server)" dan "TODO (rules diperketat)".

**Catatan Narasi:** "Kami sengaja memisahkan mana yang boleh publik dan mana yang rahasia. Kunci Gemini tidak pernah sampai ke browser. Yang masih menjadi catatan adalah Firestore Rules yang terbuka — ini kami tandai sebagai pekerjaan lanjutan sebelum produksi."

---

## SLIDE 14 — Skenario Pengujian & Demo

**Kicker:** PENGUJIAN

**Judul:** Empat Kasus Uji Utama

**Isi (tabel):**

| Kasus | Input | Ekspektasi |
|---|---|---|
| Tanah kering | soil 28% < batas 35% | Pompa ON + log `ACTION` "Tanah kering (28%), Pompa dinyalakan." |
| Tanah lembap | soil 48% ≥ batas 35% | Pompa OFF |
| Ubah batas | web 35% → 50% | Badge "Menunggu ESP32", lalu "Tersinkronisasi" setelah ≤ 10 detik |
| Tanya AI | "Kenapa pompa belum menyala?" | Jawaban memakai data sensor + status sinkronisasi |

**Isi (cara demo):**
- Mode data asli: jalankan `vercel dev`, ESP32 menulis ke Firestore.
- Mode simulasi: tombol "Simulasi Siklus ESP32" mensimulasikan satu siklus 10 detik.

**Saran Visual:** Tabel bergaya kartu; kolom Ekspektasi diberi ikon `check-circle-2` hijau.

**Catatan Narasi:** "Keempat kasus ini yang kami pakai untuk memverifikasi sistem: dua untuk logika pompa, satu untuk sinkronisasi dua arah, dan satu untuk integrasi AI."

---

## SLIDE 15 — Keterbatasan & Rencana Pengembangan

**Kicker:** EVALUASI

**Judul:** Yang Masih Bisa Ditingkatkan

**Isi (keterbatasan saat ini):**
- Firestore Rules belum dibatasi per pengguna / per perangkat.
- Belum ada autentikasi dashboard — siapa pun bisa mengubah batas kelembapan.
- Belum ada grafik time-series; data tersimpan sebagai status terbaru + log.
- Kontrol pompa murni ambang batas: belum ada durasi minimum (anti-cycling) atau histeresis.
- Kalibrasi sensor masih manual dan spesifik per perangkat.

**Isi (usulan pengembangan):**
- Notifikasi Telegram/email saat pompa aktif atau sensor gagal.
- Penjadwalan penyiraman + sensor tambahan (cahaya, level air).
- Autentikasi pengguna, riwayat sensor, dan OTA update firmware.

**Saran Visual:** Split dua kolom: "Saat ini" (ikon `alert-triangle` amber) dan "Berikutnya" (ikon `rocket` emerald).

**Catatan Narasi:** "Kami menuliskan keterbatasan secara jujur karena itu yang menentukan langkah berikutnya. Prioritas pertama adalah keamanan: rules Firestore dan autentikasi dashboard."

---

## SLIDE 16 — Kesimpulan & Penutup

**Kicker:** KESIMPULAN

**Judul:** TerraSense IoT — Siram Otomatis, Pantau Real-time, Saran dari AI

**Isi:**
- Penyiraman otomatis berbasis ambang kelembapan yang bisa diatur dari web.
- Monitoring real-time empat parameter: kelembapan tanah, suhu, kelembapan udara, tekanan.
- Sinkronisasi dua arah yang transparan antara dashboard dan perangkat.
- Asisten AI memberi rekomendasi perawatan berbasis data sensor nyata.
- Arsitektur serverless dan hemat biaya: ESP32 + Firestore + Vercel + Gemini.

**Baris penutup:** Terima kasih — Silakan bertanya (Q&A)

**Saran Visual:** Ulangi gaya cover (slate-950 + emerald), ikon `sprout`, dan tautan/QR ke dashboard demo.

**Catatan Narasi:** "Kesimpulannya, TerraSense IoT menggabungkan tiga hal: otomatisasi di perangkat, transparansi di cloud, dan wawasan dari AI. Terima kasih, saya siap menerima pertanyaan."

---

## Lampiran (opsional, bila butuh slide tambahan)

- **Lampiran A — Contoh prompt AI:** jawaban diminta ringkas, format markdown ringan (`**tebal**` untuk angka penting, bullet `-`), menyebut data belum terbaca bila bernilai `?`, serta mengecek jam dan log pompa terakhir sebelum menjawab soal pompa.
- **Lampiran B — Penanganan waktu log:** ESP32 sinkron jam via NTP (`pool.ntp.org`, UTC+7/WIB); log menyimpan `timestamp` epoch + `uptime_sec`; dashboard memakai "jangkar waktu perangkat" di localStorage; bila belum ada acuan, ditampilkan durasi `+HH:MM:SS`.
- **Lampiran C — Variabel lingkungan:** `GEMINI_API_KEY` (wajib), `GEMINI_MODEL` (opsional, default `gemini-1.5-flash`).
- **Lampiran D — Perintah menjalankan:** `npm run dev` (vercel dev) untuk lokal, `npm run deploy` untuk produksi.
- **Lampiran E — Kalimat cadangan:** "Sistem ini dirancang agar kegagalan sekecil mungkin: kalau internet putus, tanaman tetap disiram; kalau data belum terbaca, antarmuka jujur menampilkan tanda `--`."




