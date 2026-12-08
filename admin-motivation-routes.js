const express = require('express');
const db = require('./src/database');

const INDICATORS = [
  'Berpikir Kritis Sebelum Menyebarkan Informasi',
  'Tidak Menyebarkan Hoaks atau Berita Palsu',
  'Menggunakan Bahasa yang Baik dan Sopan dalam Berkomentar',
  'Menolak Perundungan (Cyberbullying) dan Menghina',
  'Menjaga Privasi dan Keamanan Akun Digital',
  'Menyadari Dampak Postingan terhadap Orang Lain',
  'Menghindari dan Menolak Konten Negatif',
  'Menggunakan Media Sosial untuk Tujuan Positif',
  'Mengatur Waktu Penggunaan Media Sosial secara Bijak'
];

function validate(body) {
  const b = body && typeof body === 'object' ? body : {};
  const indicator = String(b.indicator ?? '').trim();
  const message = String(b.message ?? '').trim();
  if (!INDICATORS.includes(indicator)) return { error: 'Pilih indikator BK yang valid.' };
  if (message.length < 5) return { error: 'Pesan motivasi minimal 5 karakter.' };
  if (message.length > 300) return { error: 'Pesan motivasi maksimal 300 karakter.' };
  return { value: { indicator, message } };
}

const parseId = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
};

module.exports = function createAdminMotivationRouter() {
  const router = express.Router();

  router.get('/', async (_req, res) => {
    try {
      res.set('Cache-Control', 'no-store');
      res.json(await db.getMotivations());
    } catch (err) {
      console.error('[admin-motivation] GET:', err);
      res.status(500).json({ message: 'Gagal memuat pesan motivasi.' });
    }
  });

  router.post('/', async (req, res) => {
    const { value, error } = validate(req.body);
    if (error) return res.status(400).json({ message: error });
    try {
      res.status(201).json(await db.createMotivation(value));
    } catch (err) {
      console.error('[admin-motivation] POST:', err);
      res.status(500).json({ message: 'Gagal menambah pesan motivasi.' });
    }
  });

  router.put('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: 'ID tidak valid.' });
    const { value, error } = validate(req.body);
    if (error) return res.status(400).json({ message: error });
    try {
      const updated = await db.updateMotivation(id, value);
      if (!updated) return res.status(404).json({ message: 'Pesan motivasi tidak ditemukan.' });
      res.json(updated);
    } catch (err) {
      console.error('[admin-motivation] PUT:', err);
      res.status(500).json({ message: 'Gagal menyimpan perubahan.' });
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = parseId(req.params.id);
    if (!id) return res.status(400).json({ message: 'ID tidak valid.' });
    try {
      const out = await db.deleteMotivation(id);
      if (out.status !== 200) return res.status(out.status).json({ message: out.message });
      res.json({ ok: true, id });
    } catch (err) {
      console.error('[admin-motivation] DELETE:', err);
      res.status(500).json({ message: 'Gagal menghapus pesan motivasi.' });
    }
  });

  return router;
};