# Panduan memasang atau mengganti audio Cyber Smart Run

Semua audio bawaan sudah ada di `public/audio/`. Tidak perlu mengunduh audio lagi untuk mencoba proyek.

## Audio bawaan
- `bgm.wav`: musik latar loop selama gameplay.
- `coin.wav`: ketika koin diambil.
- `box.wav`: ketika Mystery Box ditemukan.
- `crash.wav`: ketika karakter menabrak rintangan.
- `jump.wav`: ketika karakter melompat.
- `slide.wav`: ketika karakter melakukan slide.
- `countdown.wav`: hitungan mundur 3, 2, 1.
- `gameover.wav`: saat permainan selesai.
- `correct.wav` dan `wrong.wav`: efek tambahan jika nanti ingin dipakai untuk feedback jawaban.

## Cara mengganti backsound dengan MP3 milik sendiri
1. Siapkan file audio yang boleh digunakan untuk proyek (pastikan lisensi/penggunaannya aman).
2. Letakkan file di `public/audio/`, misalnya `backsound-saya.mp3`.
3. Buka `public/game.html`.
4. Cari bagian paling bawah:

   ```html
   <audio id="bgmAudio" src="/audio/bgm.wav" preload="auto" loop></audio>
   ```

5. Ganti menjadi:

   ```html
   <audio id="bgmAudio" src="/audio/backsound-saya.mp3" preload="auto" loop></audio>
   ```

6. Simpan dan refresh browser dengan `Ctrl + Shift + R`.

## Cara mengganti efek suara
1. Letakkan file efek suara di `public/audio/`, misalnya `suara-koin.mp3`.
2. Buka `public/js/game.js`.
3. Cari objek `audioFiles` di bagian awal file.
4. Ubah path yang sesuai. Contoh:

   ```javascript
   const audioFiles = {
     coin: '/audio/suara-koin.mp3',
     box: '/audio/box.wav',
     crash: '/audio/crash.wav',
     jump: '/audio/jump.wav',
     slide: '/audio/slide.wav',
     count: '/audio/countdown.wav',
     gameover: '/audio/gameover.wav',
     correct: '/audio/correct.wav',
     wrong: '/audio/wrong.wav',
     select: '/audio/coin.wav'
   };
   ```

5. Simpan dan refresh dengan `Ctrl + Shift + R`.

**Catatan:** Jangan menghapus nama key seperti `coin`, `box`, `crash`, `jump`, `slide`, `count`, dan `gameover`; cukup ganti alamat file di sebelah kanan. File musik harus memakai `loop` agar terus diputar selama permainan. Musik Subway Surfers merupakan musik berhak cipta, jadi gunakan audio sendiri atau audio yang lisensinya mengizinkan penggunaan proyek.
