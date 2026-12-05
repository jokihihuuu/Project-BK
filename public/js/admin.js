const $ = (id) => document.getElementById(id);
let submissions = [];

async function api(url, options = {}) {
  const r = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...options });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.message || 'Terjadi kesalahan.');
  return d;
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function resetLoginForm() {
  const form = $('loginForm');
  const u = $('username');
  const p = $('password');
  const err = $('loginError');
  const icon = $('togglePasswordIcon');
  const btn = $('togglePassword');

  if (form) form.reset();
  if (u) u.value = '';
  if (p) {
    p.value = '';
    p.type = 'password';
  }
  if (icon) icon.textContent = 'visibility';
  if (btn) {
    btn.setAttribute('aria-pressed', 'false');
    btn.setAttribute('aria-label', 'Tampilkan password');
  }
  if (err) err.textContent = '';
}

async function checkSession() {
  try {
    await api('/api/admin/me');
    showDashboard();
  } catch {
    resetLoginForm();
    $('loginPanel').classList.remove('hidden');
  }
}

$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('loginError').textContent = '';
  try {
    await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username: $('username').value, password: $('password').value }),
    });
    resetLoginForm();
    showDashboard();
  } catch (err) {
    $('loginError').textContent = err.message;
  }
});

async function showDashboard() {
  $('loginPanel').classList.add('hidden');
  $('dashboard').classList.remove('hidden');
  await loadSubmissions();
}

async function loadSubmissions() {
  try {
    submissions = await api('/api/admin/submissions');
    $('totalStudents').textContent = submissions.length;
    $('totalBoxes').textContent = submissions.reduce((n, s) => n + s.collected, 0);
    $('averageScore').textContent = submissions.length
      ? Math.round(submissions.reduce((n, s) => n + s.score, 0) / submissions.length)
      : 0;
    $('totalCorrect').textContent = submissions.reduce((n, s) => n + s.correctCount, 0);
    renderRows(submissions);
  } catch (e) {
    $('submissionRows').innerHTML = `<tr><td colspan="6">${esc(e.message)}</td></tr>`;
  }
}

function renderRows(rows) {
  const td = 'py-3.5 px-4 font-body text-body-md text-deep-navy';
  $('submissionRows').innerHTML = rows.length
    ? rows
      .map(
        (s) =>
          `<tr data-player-row class="hover:bg-light-primary-container/40 transition-colors duration-state-change"><td class="${td} font-bold">${esc(s.studentName)}</td><td class="${td}">${esc([s.school, s.grade].filter(Boolean).join(' · ') || '-')}</td><td class="${td} tabular-nums font-bold">${s.score}</td><td class="${td} tabular-nums">${s.coins}</td><td class="${td} tabular-nums">${s.collected}</td><td class="${td} text-right"><button data-id="${s.id}" type="button" class="inline-flex items-center bg-comic-yellow text-on-comic-yellow font-label text-label-sm uppercase border-2 border-deep-navy rounded-md px-3.5 py-1.5 comic-shadow comic-shadow-hover transition-transform duration-state-change">DETAIL</button></td></tr>`
      )
      .join('')
    : '<tr><td colspan="6" class="py-gutter-xl px-gutter-md text-center"><img src="/assets/dashboard-empty.svg" alt="" class="mx-auto w-full max-w-xs mb-gutter-sm"><p class="font-headline text-title-lg text-deep-navy">Belum ada hasil permainan.</p><p class="font-body text-body-md text-light-on-surface-variant">Hasil skor, koin, dan refleksi siswa akan muncul di sini setelah permainan selesai.</p></td></tr>';

  document.querySelectorAll('[data-id]').forEach((b) =>
    b.addEventListener('click', () => showDetail(b.dataset.id))
  );
}

$('searchInput').addEventListener('input', (e) => {
  const q = e.target.value.toLowerCase();
  renderRows(
    submissions.filter((s) => [s.studentName, s.school, s.grade].join(' ').toLowerCase().includes(q))
  );
});

async function showDetail(id) {
  try {
    const d = await api(`/api/admin/submissions/${id}`);
    $('detailName').textContent = d.studentName;
    $('detailMeta').textContent = `${d.school || 'Sekolah tidak diisi'} · ${d.grade || 'Kelas tidak diisi'} · Skor ${d.score} · ${d.coins} koin · ${d.collected} box · Benar ${d.correctCount} · Salah ${d.wrongCount} · ${d.createdAt}`;
    $('detailAnswers').innerHTML = d.answers.length
      ? d.answers
        .map((a, i) => {
          const ok = a.isCorrect;
          return `<article class="bg-light-surface-variant border-2 border-deep-navy border-l-8 ${ok ? 'border-l-electric-blue' : 'border-l-light-tertiary'} rounded-lg comic-shadow overflow-hidden"><div class="${ok ? 'bg-light-primary-container' : 'bg-light-secondary-container'} border-b-2 border-deep-navy p-gutter-md flex flex-col gap-1"><span class="self-start inline-flex items-center ${ok ? 'bg-light-primary text-light-on-primary' : 'bg-light-tertiary text-light-on-tertiary'} border-2 border-deep-navy rounded-md px-2 py-0.5 font-label text-label-sm uppercase">${ok ? '✓ BENAR' : '✕ SALAH'} · ${esc(a.category)}</span><h3 class="font-label text-body-md font-bold text-deep-navy text-pretty">${i + 1}. ${esc(a.prompt)}</h3></div><div class="p-gutter-md flex flex-col gap-2.5 font-body text-body-md text-deep-navy whitespace-pre-wrap"><p><b class="${ok ? 'text-light-primary' : 'text-light-tertiary'}">Jawaban siswa:</b> ${esc(a.selectedOption)}. ${esc(a.options[a.selectedOption.charCodeAt(0) - 65])}</p><p><b class="text-light-primary">Jawaban benar:</b> ${esc(a.correctOption)}. ${esc(a.options[a.correctOption.charCodeAt(0) - 65])}</p><p class="text-light-on-surface-variant"><b class="text-deep-navy">Pembahasan:</b> ${esc(a.explanation)}</p><p class="bg-light-surface border-2 border-deep-navy rounded-md p-gutter-sm"><b class="text-deep-navy">Pesan motivasi:</b> ${esc(a.motivation || '-')}</p></div></article>`;
        })
        .join('')
      : '<p class="font-body text-body-md text-light-on-surface-variant">Siswa belum mendapatkan Mystery Box.</p>';

    $('detailReflections').innerHTML = [d.reflection1, d.reflection2, d.reflection3]
      .map(
        (v, i) =>
          `<article class="bg-light-surface border-2 border-deep-navy rounded-lg p-gutter-md comic-shadow"><p class="font-label text-label-lg font-bold text-light-primary mb-1">Refleksi ${i + 1}</p><p class="font-body text-body-md text-deep-navy whitespace-pre-wrap">${esc(v || '-')}</p></article>`
      )
      .join('');

    $('detailPanel').classList.remove('hidden');
    $('detailPanel').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    alert(e.message);
  }
}

$('closeDetail').addEventListener('click', () => $('detailPanel').classList.add('hidden'));

$('logoutBtn').addEventListener('click', async () => {
  try {
    await api('/api/admin/logout', { method: 'POST' });
  } finally {
    $('dashboard').classList.add('hidden');
    $('detailPanel').classList.add('hidden');
    resetLoginForm();
    $('loginPanel').classList.remove('hidden');
  }
});

checkSession();