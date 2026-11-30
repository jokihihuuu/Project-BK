# Cyber Smart Run — Revisi Tema & Bank Soal PDF

## Fitur
- Tema biru-ungu arcade sesuai storyboard klien.
- Gameplay 3D Three.js dengan webcam sebagai latar, hand tracking MediaPipe, kursor ujung telunjuk, keyboard fallback.
- Tombol fullscreen, countdown 3-2-1, backsound sintetis Web Audio dan efek koin/box/tabrakan/jawaban.
- 16 pertanyaan dari PDF dipasang sebagai bank soal; setiap sesi mengacak soal tanpa pengulangan dan maksimal 10 Mystery Box.
- Setelah menjawab, siswa melihat pembahasan dan pesan motivasi sebelum kembali bermain.
- Hasil, jawaban, dan refleksi tersimpan di SQLite dan dapat dilihat admin.

## Menjalankan
1. Pastikan Node.js terpasang.
2. Salin `.env.example` menjadi `.env`, isi ADMIN_USERNAME, ADMIN_PASSWORD, SESSION_SECRET. Untuk admin kedua isi ADMIN2_USERNAME dan ADMIN2_PASSWORD.
3. Jalankan `npm.cmd install` lalu `npm.cmd start`.
4. Buka `http://localhost:3000`.
5. Izinkan kamera saat bermain. Tekan tombol fullscreen jika browser tidak masuk fullscreen otomatis.

## Catatan
- Hand tracking membutuhkan internet saat pertama kali memuat MediaPipe WASM/model.
- Audio dibuat langsung dengan Web Audio API sehingga tidak membutuhkan file MP3. Browser memerlukan interaksi pengguna untuk mengaktifkan audio.
- Webcam diproses lokal di browser dan tidak diunggah ke server.
- Bank soal PDF disimpan dengan ID 101–116 agar data jawaban lama pada database tetap utuh.
- Jika database lama sudah pernah dibuat, saat server dijalankan kolom baru ditambahkan dan 16 soal PDF dimasukkan tanpa menghapus hasil lama.


## Revisi gameplay: sistem nyawa dan evaluasi di akhir
- Setiap sesi dimulai dengan 3 nyawa.
- Tabrakan obstacle yang tidak berhasil dihindari mengurangi 1 nyawa (dengan jeda anti-hit ganda 1,25 detik).
- Game berakhir ketika timer habis atau nyawa mencapai 0.
- Jawaban Mystery Box langsung disimpan, tetapi benar/salah, kunci jawaban, pembahasan, dan motivasi tidak ditampilkan saat permainan berlangsung.
- Seluruh evaluasi jawaban ditampilkan pada layar Game Over.
- Backsound arcade procedural dibuat dengan Web Audio API; tombol SUARA dapat mengaktifkan/menonaktifkan audio.


## Revisi 23 November 2026: Game Over dan tema Admin BK

### Yang berubah
- Pada Game Over, seluruh kartu jawaban otomatis terbuka. Siswa langsung melihat jawaban yang dipilih, kunci jawaban, pembahasan, dan pesan motivasi. Kartu tetap dapat ditutup manual.
- Teks petunjuk evaluasi diperbarui agar sesuai dengan perilaku baru.
- Tampilan Admin BK menggunakan tema navy, ungu, biru, lavender, dan kuning agar seragam dengan portal pemain. Kartu statistik, header, tombol Detail, pencarian, tabel, dan detail siswa sudah disesuaikan.
- Login, endpoint API, skema database, dan data jawaban tidak diubah.

### Memasang revisi
1. Hentikan server dengan `Ctrl + C`.
2. Buat salinan cadangan folder proyek.
3. Ekstrak ZIP revisi ini.
4. Salin isi folder `Cyber_Smart_Run_Final` ke folder proyek yang dipakai VS Code, lalu izinkan penggantian file.
5. Jangan menimpa `.env` milikmu dan jangan menghapus folder `data` agar konfigurasi admin serta data siswa tetap ada.
6. Jalankan `npm.cmd install` jika dependensi belum terpasang.
7. Jalankan `npm.cmd start`, lalu buka `http://localhost:3000`.
8. Uji satu sesi game: jawab Mystery Box, akhiri permainan, lalu pastikan pembahasan terlihat otomatis. Buka `/admin` dan pastikan seluruh komponen sudah bertema biru-ungu.

Catatan: `src/database.js` akan memperbarui seed pertanyaan dengan ID 101–116 saat server dijalankan. Database siswa yang sudah ada tidak perlu dihapus.
