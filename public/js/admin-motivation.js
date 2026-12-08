/* Kelola Pesan Motivasi — CRUD lewat /api/admin/motivations + tab switcher */
(function () {
  'use strict';
  const g = (id) => document.getElementById(id);
  const MIN_MOTIVATIONS = 5;

  let list = [];
  let selId = null;
  let term = '';
  let filter = '';

  const tabs = { questions: g('tab-questions'), motivations: g('tab-motivations') };
  const tabBtns = { questions: g('tab-btn-questions'), motivations: g('tab-btn-motivations') };
  const newQBtn = g('new-question-btn');
  const newMBtn = g('new-motivation-btn');
  const listEl = g('m-list-container');
  const countEl = g('m-list-count');
  const quotaEl = g('m-quota-note');
  const searchEl = g('m-search-input');
  const filterEl = g('m-filter-indicator');
  const form = g('m-editor-form');
  const idEl = g('m-editor-id');
  const badge = g('m-editor-mode-badge');
  const indEl = g('m-editor-indicator');
  const msgEl = g('m-editor-message');
  const cntEl = g('m-char-count');
  const statusEl = g('m-editor-status');
  const prevInd = g('m-preview-indicator');
  const prevMsg = g('m-preview-message');

  fillIndicatorSelect(indEl, '-- Pilih indikator BK --');
  fillIndicatorSelect(filterEl, 'Semua indikator');

  const norm = (r) => ({
    id: r.id,
    code: `#M${String(r.id).padStart(2, '0')}`,
    indicator: r.indicator || '',
    message: r.message || '',
  });

  function switchTab(name) {
    const isM = name === 'motivations';
    tabs.questions.classList.toggle('hidden', isM);
    tabs.motivations.classList.toggle('hidden', !isM);
    newQBtn.classList.toggle('hidden', isM);
    newMBtn.classList.toggle('hidden', !isM);
    [['questions', !isM], ['motivations', isM]].forEach(([k, on]) => {
      tabBtns[k].classList.toggle('bg-comic-yellow', on);
      tabBtns[k].classList.toggle('bg-light-surface-variant', !on);
      tabBtns[k].setAttribute('aria-selected', String(on));
    });
    history.replaceState(null, '', '#' + name);
  }

  function showStatus(text, ok = true) {
    statusEl.textContent = text;
    statusEl.classList.remove('hidden', 'bg-cyan-accent', 'bg-light-tertiary', 'text-deep-navy', 'text-light-on-tertiary');
    statusEl.classList.add(...(ok ? ['bg-cyan-accent', 'text-deep-navy'] : ['bg-light-tertiary', 'text-light-on-tertiary']));
  }

  function setIndicator(value) {
    indEl.querySelectorAll('option[data-legacy]').forEach((o) => o.remove());
    const v = String(value || '').trim();
    if (v && ![...indEl.options].some((o) => o.value === v)) {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      o.dataset.legacy = 'true';
      indEl.appendChild(o);
    }
    indEl.value = v;
  }

  function updatePreview() {
    cntEl.textContent = `${msgEl.value.length}/300`;
    prevInd.textContent = indEl.value || '—';
    prevMsg.textContent = msgEl.value.trim() ? `“${msgEl.value.trim()}”` : '—';
  }

  function renderList() {
    const q = term.toLowerCase();
    const rows = list.filter(
      (m) =>
        (!filter || m.indicator === filter) &&
        (!q || m.code.toLowerCase().includes(q) || m.message.toLowerCase().includes(q) || m.indicator.toLowerCase().includes(q))
    );
    countEl.textContent = rows.length;
    quotaEl.textContent =
      list.length >= MIN_MOTIVATIONS
        ? `✓ ${list.length} pesan motivasi tersedia — cukup untuk 5 pesan per permainan.`
        : `⚠ Baru ${list.length} pesan. Tambah ${MIN_MOTIVATIONS - list.length} lagi (kekurangan akan memakai pesan berulang / bawaan).`;

    if (!rows.length) {
      listEl.innerHTML =
        '<div class="p-gutter-xl text-center text-light-on-surface-variant font-body text-body-md">' +
        (list.length ? 'Tidak ada pesan yang cocok.' : 'Belum ada pesan. Klik “MOTIVASI BARU”.') +
        '</div>';
      return;
    }
    listEl.innerHTML = rows
      .map((m) => {
        const bg = m.id === selId ? 'bg-light-secondary-container' : 'bg-light-surface-variant hover:bg-light-surface';
        return (
          `<div data-row-id="${m.id}" class="${bg} p-gutter-md flex items-center justify-between gap-gutter-sm cursor-pointer transition-colors duration-state-change">` +
          '<div class="flex items-start gap-gutter-sm min-w-0 flex-1">' +
          `<span class="inline-flex items-center justify-center bg-electric-blue text-white border-2 border-deep-navy rounded-sm px-2 py-1 font-label text-label-sm font-bold uppercase tabular-nums shrink-0">${esc(m.code)}</span>` +
          '<div class="min-w-0 flex-1">' +
          `<p class="font-label text-label-sm font-bold uppercase text-light-primary">${esc(m.indicator)}</p>` +
          `<p class="font-body text-body-md font-medium text-deep-navy line-clamp-2 text-pretty">${esc(m.message)}</p>` +
          '</div></div>' +
          '<div class="flex items-center gap-2 shrink-0">' +
          `<button type="button" data-action="edit" data-id="${m.id}" aria-label="Edit ${esc(m.code)}" class="w-8 h-8 bg-light-primary text-light-on-primary border-2 border-deep-navy rounded-md flex items-center justify-center comic-shadow comic-shadow-hover transition-transform duration-state-change"><span class="material-symbols-outlined text-label-lg" aria-hidden="true">edit</span></button>` +
          `<button type="button" data-action="delete" data-id="${m.id}" aria-label="Hapus ${esc(m.code)}" class="w-8 h-8 bg-light-tertiary text-light-on-tertiary border-2 border-deep-navy rounded-md flex items-center justify-center comic-shadow comic-shadow-hover transition-transform duration-state-change"><span class="material-symbols-outlined text-label-lg" aria-hidden="true">delete</span></button>` +
          '</div></div>'
        );
      })
      .join('');
  }

  function loadIntoEditor(item) {
    statusEl.classList.add('hidden');
    if (item) {
      selId = item.id;
      idEl.value = item.id;
      badge.textContent = `EDIT ${item.code}`;
      setIndicator(item.indicator);
      msgEl.value = item.message;
    } else {
      selId = null;
      idEl.value = '';
      badge.textContent = 'MOTIVASI BARU';
      setIndicator('');
      msgEl.value = '';
    }
    updatePreview();
    renderList();
  }

  async function loadAll(selectId) {
    try {
      const data = await api('/api/admin/motivations');
      list = (Array.isArray(data) ? data : []).map(norm);
      const target = selectId != null ? list.find((m) => Number(m.id) === Number(selectId)) : null;
      loadIntoEditor(target || (selectId === undefined ? list[0] || null : null));
    } catch (e) {
      listEl.innerHTML = `<div class="p-gutter-xl text-center text-light-tertiary font-body text-body-md font-bold">${esc(e.message)}</div>`;
      quotaEl.textContent = 'Gagal memuat pesan motivasi.';
    }
  }

  tabBtns.questions.addEventListener('click', () => switchTab('questions'));
  tabBtns.motivations.addEventListener('click', () => switchTab('motivations'));
  newMBtn.addEventListener('click', () => loadIntoEditor(null));
  g('m-cancel-btn').addEventListener('click', () => loadIntoEditor(list.find((m) => m.id === selId) || list[0] || null));
  searchEl.addEventListener('input', (e) => { term = e.target.value; renderList(); });
  filterEl.addEventListener('change', (e) => { filter = e.target.value; renderList(); });
  msgEl.addEventListener('input', updatePreview);
  indEl.addEventListener('change', updatePreview);

  listEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (btn) {
      const id = Number(btn.dataset.id);
      const found = list.find((m) => m.id === id);
      if (!found) return;
      if (btn.dataset.action === 'edit') return loadIntoEditor(found);
      try {
        const ok = await showConfirm({
          title: 'Hapus Pesan Motivasi?',
          message: `Pesan ${found.code} akan dihapus permanen.`,
          confirmText: 'Ya, Hapus',
          cancelText: 'Batal',
          danger: true,
          onConfirm: () => api(`/api/admin/motivations/${id}`, { method: 'DELETE' }),
        });
        if (ok) {
          await loadAll(selId === id ? undefined : selId);
          showStatus(`Pesan ${found.code} berhasil dihapus!`);
        }
      } catch (err) {
        showStatus(err.message, false);
        showError(err.message, { title: 'Gagal Menghapus Pesan', confirmText: 'Mengerti' });
      }
      return;
    }
    const row = e.target.closest('[data-row-id]');
    if (row) {
      const found = list.find((m) => m.id === Number(row.dataset.rowId));
      if (found) loadIntoEditor(found);
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = { indicator: indEl.value.trim(), message: msgEl.value.trim() };
    if (!body.indicator) return showStatus('Pilih indikator BK terlebih dahulu.', false);
    if (body.message.length < 5) return showStatus('Pesan motivasi minimal 5 karakter.', false);
    const id = idEl.value ? Number(idEl.value) : null;
    const submitBtn = form.querySelector('button[type="submit"]');
    submitBtn.disabled = true;
    try {
      const saved = await api(id ? `/api/admin/motivations/${id}` : '/api/admin/motivations', {
        method: id ? 'PUT' : 'POST',
        body: JSON.stringify(body),
      });
      await loadAll(saved?.id ?? id);
      showStatus(id ? 'Perubahan berhasil disimpan!' : 'Pesan motivasi baru berhasil ditambahkan!');
    } catch (err) {
      showStatus(err.message, false);
    } finally {
      submitBtn.disabled = false;
    }
  });

  switchTab(location.hash === '#motivations' ? 'motivations' : 'questions');
  api('/api/admin/me').then(() => loadAll()).catch(() => {});
})();