# Changelog Revisi Klien

1. Tema gameplay diperbarui ke identitas biru-ungu dan kuning seperti storyboard.
2. Fullscreen otomatis dicoba setelah tombol mulai ditekan; tersedia tombol fullscreen manual.
3. Ditambahkan audio countdown, backsound loop sintetis, koin, Mystery Box, tabrakan, dan jawaban benar/salah serta tombol senyap.
4. Mystery Box menampilkan pembahasan dan motivasi setelah jawaban dipilih; permainan dilanjutkan lewat tombol.
5. Bank pertanyaan diganti menjadi 16 pertanyaan dari PDF, diacak tanpa pengulangan dalam satu sesi; batas maksimal Mystery Box 10.
6. Skema database ditambah kolom motivation. Bank soal baru memakai ID 101–116 agar jawaban lama tidak rusak.
7. Tetap mempertahankan backend admin, refleksi, dan penyimpanan hasil.

Catatan: gambar environment 3D dan webcam masih merupakan komposisi Three.js di atas video kamera, bukan game komersial dengan aset 3D eksternal.


## Revisi 20 November 2026 — Nyawa, evaluasi akhir, dan backsound
- Menambahkan 3 nyawa pada HUD.
- Setiap tabrakan obstacle mengurangi satu nyawa; permainan berakhir saat nyawa habis atau waktu 5 menit habis.
- Mystery Box tidak lagi membocorkan jawaban benar/salah dan pembahasan setelah siswa menjawab.
- Jawaban disimpan dan dibahas seluruhnya di layar Game Over.
- Mengganti musik latar sederhana dengan loop arcade procedural (melodi, bass, dan ketukan) melalui Web Audio API.


## Revisi 23 November 2026 — Evaluasi Game Over dan Tema Admin
- Semua kartu hasil jawaban pada halaman Game Over sekarang terbuka otomatis sehingga jawaban siswa, kunci jawaban, pembahasan, dan pesan motivasi langsung terlihat. Siswa tetap dapat menutup kartu jika ingin.
- Teks petunjuk evaluasi diperbarui agar menjelaskan bahwa pembahasan tampil otomatis.
- CSS Admin BK diganti menyeluruh dari tema pink ke tema navy, ungu, biru, lavender, dan kuning yang konsisten dengan portal pemain.
- Struktur login, endpoint backend, database, serta data pertanyaan tidak diubah.
