const TOKEN_KEY = 'kt_token';
let meta = null;
let activeKurumKey = null;
let allRecords = [];
let allRequests = [];
let allUsers = [];
let draftsByKurum = {};

const STATUS_LABELS = {
  beklemede: 'Beklemede',
  inceleniyor: 'İnceleniyor',
  onaylandi: 'Onaylandı',
  reddedildi: 'Reddedildi',
  tamamlandi: 'Tamamlandı'
};

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fmtDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function showToast(msg, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  }, 3000);
}

async function api(path, options = {}) {
  const token = localStorage.getItem(TOKEN_KEY);
  const res = await fetch('/api' + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(options.headers || {})
    }
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/auth/login') {
    logout();
    throw new Error('Oturum süresi doldu.');
  }
  if (!res.ok) throw new Error(data.error || 'Bir hata oluştu.');
  return data;
}

function getKurum(key) {
  return (meta?.allKurumlar || []).find(k => k.key === key) || meta?.kurumlar?.[0];
}

function getKurumName(key) {
  const k = getKurum(key);
  return k ? k.shortName : key;
}

function logout() {
  localStorage.removeItem(TOKEN_KEY);
  meta = null;
  document.getElementById('appScreen').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', () => {
  // Login
  document.getElementById('loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errBox = document.getElementById('loginErr');
    errBox.style.display = 'none';
    const btn = document.getElementById('loginBtn');
    btn.disabled = true;
    btn.textContent = 'Giriş yapılıyor...';
    try {
      const data = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          username: document.getElementById('loginUser').value,
          password: document.getElementById('loginPass').value
        })
      });
      localStorage.setItem(TOKEN_KEY, data.token);
      await startApp();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.style.display = 'block';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Giriş Yap';
    }
  });

  document.getElementById('logoutBtn').addEventListener('click', logout);

  // View tabs
  document.querySelectorAll('.view-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.view;
      document.getElementById('viewKayitlar').style.display = v === 'kayitlar' ? 'block' : 'none';
      document.getElementById('viewIstekler').style.display = v === 'istekler' ? 'block' : 'none';
      document.getElementById('viewKullanicilar').style.display = v === 'kullanicilar' ? 'block' : 'none';
    });
  });

  // Modals close
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.remove('show');
    });
  });

  // Actions
  document.getElementById('addRowBtn').addEventListener('click', addDraftRow);
  document.getElementById('saveAllBtn').addEventListener('click', saveAllDrafts);
  document.getElementById('excelBtn').addEventListener('click', exportExcel);
  document.getElementById('refreshRecordsBtn').addEventListener('click', loadRecords);
  document.getElementById('recordSearch').addEventListener('input', renderSavedTable);

  document.getElementById('openReqBtn').addEventListener('click', () => openReqModal());
  document.getElementById('newReqBtn').addEventListener('click', () => openReqModal());
  document.getElementById('refreshReqsBtn').addEventListener('click', loadRequests);
  document.getElementById('reqKurumFilter').addEventListener('change', renderRequests);
  document.getElementById('reqStatusFilter').addEventListener('change', renderRequests);

  document.getElementById('reqForm').addEventListener('submit', submitRequest);
  document.getElementById('replyForm').addEventListener('submit', submitReply);
  document.getElementById('editForm').addEventListener('submit', submitEdit);

  document.getElementById('openUserModalBtn').addEventListener('click', () => {
    document.getElementById('userForm').reset();
    document.getElementById('uKurumWrap').style.display = 'block';
    document.getElementById('userModal').classList.add('show');
  });
  document.getElementById('uRole').addEventListener('change', (e) => {
    document.getElementById('uKurumWrap').style.display = e.target.value === 'admin' ? 'none' : 'block';
  });
  document.getElementById('userForm').addEventListener('submit', submitUser);

  if (localStorage.getItem(TOKEN_KEY)) {
    startApp();
  } else {
    document.getElementById('loginScreen').style.display = 'flex';
  }
});

async function startApp() {
  try {
    meta = await api('/meta');
    activeKurumKey = meta.kurumlar[0].key;
    draftsByKurum = {};
    meta.kurumlar.forEach(k => { draftsByKurum[k.key] = []; });

    document.getElementById('loginScreen').style.display = 'none';
    document.getElementById('appScreen').style.display = 'block';

    const pill = document.getElementById('headerUserPill');
    pill.textContent = meta.isAdmin
      ? `🛡️ ${meta.user.name} (Admin)`
      : `🏛️ ${meta.user.name} — ${getKurumName(meta.userKurum)}`;

    const banner = document.getElementById('roleBanner');
    if (meta.isAdmin) {
      banner.className = 'role-banner admin-mode';
      banner.innerHTML = '<strong>🛡️ Admin Görünümü:</strong> Tüm 4 kurumun kayıtlarını ve kullanıcılardan gelen tüm istekleri görüntüleyip yönetebilirsiniz.';
      document.getElementById('kurumKicker').textContent = 'KURUM SEÇİN (TÜM KURUMLAR)';
      document.getElementById('istekSub').textContent = 'Tüm kurumlardan gelen istekler burada listelenir. Durum güncelleyip yanıt yazabilirsiniz.';
      document.getElementById('usersTabBtn').style.display = 'inline-flex';

      const kf = document.getElementById('reqKurumFilter');
      kf.style.display = 'inline-block';
      kf.innerHTML = '<option value="all">Tüm Kurumlar</option>' +
        meta.allKurumlar.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');

      document.getElementById('reqKurumWrap').style.display = 'block';
      document.getElementById('reqFormKurum').innerHTML =
        meta.allKurumlar.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');
      document.getElementById('uKurum').innerHTML =
        meta.allKurumlar.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');
    } else {
      banner.className = 'role-banner user-mode';
      banner.innerHTML = `<strong>🏛️ Kurum Kullanıcı Görünümü (${esc(getKurumName(meta.userKurum))}):</strong> Yalnızca kendi kurumunuzun kayıtlarını ve admine gönderdiğiniz istekleri görürsünüz.`;
      document.getElementById('kurumKicker').textContent = 'KURUMUNUZ';
      document.getElementById('istekSub').textContent = 'Admine gönderdiğiniz istekleri ve admin yanıtlarını buradan takip edebilirsiniz.';
      document.getElementById('usersTabBtn').style.display = 'none';
      document.getElementById('reqKurumFilter').style.display = 'none';
      document.getElementById('reqKurumWrap').style.display = 'none';
    }

    const tasks = [loadRecords(), loadRequests()];
    if (meta.isAdmin) tasks.push(loadUsers());
    await Promise.all(tasks);

    renderKurumTabs();
    renderDraftSection();
    renderSavedTable();
    renderRequests();
  } catch (err) {
    logout();
  }
}

async function loadRecords() {
  allRecords = await api('/kayitlar');
  renderKurumTabs();
  renderSavedTable();
}

async function loadRequests() {
  allRequests = await api('/istekler');
  const pending = allRequests.filter(r => r.durum === 'beklemede').length;
  const badge = document.getElementById('pendingBadge');
  badge.textContent = pending;
  badge.style.display = pending > 0 ? 'inline-block' : 'none';
  renderRequests();
}

async function loadUsers() {
  allUsers = await api('/users');
  renderUsers();
}

function renderKurumTabs() {
  const counts = {};
  allRecords.forEach(r => { counts[r.kurum] = (counts[r.kurum] || 0) + 1; });

  const el = document.getElementById('kurumTabs');
  el.innerHTML = meta.kurumlar.map(k => `
    <button class="kurum-tab ${k.key === activeKurumKey ? 'active' : ''}" data-kurum="${k.key}">
      <div class="kurum-num">${k.number}</div>
      <div>
        <div class="kurum-tab-title">${esc(k.title)}</div>
        <div class="kurum-tab-count">${counts[k.key] || 0} kayıt</div>
      </div>
    </button>
  `).join('');

  el.querySelectorAll('.kurum-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      activeKurumKey = btn.dataset.kurum;
      renderKurumTabs();
      renderDraftSection();
      renderSavedTable();
    });
  });
}

function buildThead(fields, actionTitle) {
  const groups = [];
  fields.forEach(f => {
    const last = groups[groups.length - 1];
    if (last && last.name === f.group) last.span++;
    else groups.push({ name: f.group, span: 1 });
  });

  return `
    <tr>
      <th class="grp grp-0">#</th>
      ${groups.map((g, i) => `<th class="grp grp-${(i % 3) + 1}" colspan="${g.span}">${esc(g.name)}</th>`).join('')}
      <th class="grp grp-0">${esc(actionTitle)}</th>
    </tr>
    <tr>
      <th class="col" style="width:42px;">#</th>
      ${fields.map(f => `<th class="col">${esc(f.label)}${f.required ? ' *' : ''}</th>`).join('')}
      <th class="col" style="width:115px;">İşlem</th>
    </tr>
  `;
}

function renderDraftSection() {
  const k = getKurum(activeKurumKey);
  document.getElementById('activeKurumTitle').textContent = k.title;
  document.getElementById('draftThead').innerHTML = buildThead(k.fields, 'SATIR İŞLEMLERİ');

  const drafts = draftsByKurum[activeKurumKey] || [];
  document.getElementById('draftCountText').textContent = `${drafts.length} taslak satır`;
  const tbody = document.getElementById('draftTbody');

  if (drafts.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${k.fields.length + 2}" style="text-align:center; padding:20px; color:#64748b;">Taslak satır yok. Veri girmek için <strong>"+ Satır ekle"</strong> düğmesine tıklayın.</td></tr>`;
    return;
  }

  tbody.innerHTML = drafts.map((row, idx) => `
    <tr>
      <td style="font-weight:700; color:#475569;">${idx + 1}</td>
      ${k.fields.map(f => `
        <td>
          <input class="sheet-input" type="${f.type || 'text'}" ${f.maxLength ? `maxlength="${f.maxLength}"` : ''}
            placeholder="${esc(f.label)}" value="${esc(row[f.key] || '')}" data-idx="${idx}" data-key="${f.key}">
        </td>
      `).join('')}
      <td style="white-space:nowrap;">
        <button class="icon-btn" title="Kaydet" onclick="saveOneDraft(${idx})">💾</button>
        <button class="icon-btn del" title="Sil" onclick="removeDraft(${idx})">🗑️</button>
      </td>
    </tr>
  `).join('');

  tbody.querySelectorAll('.sheet-input').forEach(inp => {
    inp.addEventListener('input', (e) => {
      draftsByKurum[activeKurumKey][Number(e.target.dataset.idx)][e.target.dataset.key] = e.target.value;
    });
  });
}

function addDraftRow() {
  draftsByKurum[activeKurumKey].push({});
  renderDraftSection();
  const first = document.querySelector('#draftTbody tr:last-child .sheet-input');
  if (first) first.focus();
}

window.removeDraft = (idx) => {
  draftsByKurum[activeKurumKey].splice(idx, 1);
  renderDraftSection();
};

window.saveOneDraft = async (idx) => {
  const row = draftsByKurum[activeKurumKey][idx];
  if (!row?.ad_soyad?.trim()) return showToast('Ad Soyad alanı zorunludur.', 'error');
  try {
    await api('/kayitlar', { method: 'POST', body: JSON.stringify({ ...row, kurum: activeKurumKey }) });
    draftsByKurum[activeKurumKey].splice(idx, 1);
    showToast('Satır kaydedildi.');
    renderDraftSection();
    await loadRecords();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

async function saveAllDrafts() {
  const drafts = draftsByKurum[activeKurumKey] || [];
  if (drafts.length === 0) return showToast('Kaydedilecek taslak yok.', 'error');
  const bad = drafts.findIndex(r => !r.ad_soyad?.trim());
  if (bad !== -1) return showToast(`${bad + 1}. satırda Ad Soyad boş.`, 'error');
  try {
    await api('/kayitlar', {
      method: 'POST',
      body: JSON.stringify(drafts.map(r => ({ ...r, kurum: activeKurumKey })))
    });
    draftsByKurum[activeKurumKey] = [];
    showToast(`${drafts.length} satır kaydedildi.`);
    renderDraftSection();
    await loadRecords();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderSavedTable() {
  const k = getKurum(activeKurumKey);
  const q = (document.getElementById('recordSearch').value || '').toLowerCase().trim();
  const rows = allRecords.filter(r => {
    if (r.kurum !== activeKurumKey) return false;
    if (!q) return true;
    return k.fields.some(f => String(r[f.key] || '').toLowerCase().includes(q));
  });

  document.getElementById('savedCount').textContent = rows.length;
  document.getElementById('savedSub').textContent = `${k.shortName} kurumuna ait kayıtlar.`;
  document.getElementById('savedThead').innerHTML = buildThead(k.fields, 'KAYIT İŞLEMLERİ');

  const tbody = document.getElementById('savedTbody');
  if (rows.length === 0) {
    tbody.innerHTML = `<tr><td colspan="${k.fields.length + 2}" style="text-align:center; padding:22px; color:#64748b;">Henüz kayıt bulunmuyor.</td></tr>`;
    return;
  }

  tbody.innerHTML = rows.map((r, i) => `
    <tr>
      <td style="color:#64748b; font-weight:600;">${i + 1}</td>
      ${k.fields.map(f => `<td>${esc(r[f.key] || '-')}</td>`).join('')}
      <td style="white-space:nowrap;">
        <button class="icon-btn" title="Düzenle" onclick="openEdit('${r.id}')">✏️</button>
        <button class="icon-btn" title="İstek Gönder" onclick="openReqForRecord('${r.id}')">📩</button>
        <button class="icon-btn del" title="Sil" onclick="delRecord('${r.id}')">🗑️</button>
      </td>
    </tr>
  `).join('');
}

window.openEdit = (id) => {
  const rec = allRecords.find(r => r.id === id);
  if (!rec) return;
  const k = getKurum(rec.kurum);
  document.getElementById('editId').value = rec.id;
  document.getElementById('editFields').innerHTML = k.fields.map(f => `
    <div class="field">
      <label>${esc(f.label)}${f.required ? ' *' : ''}</label>
      <input type="${f.type || 'text'}" name="${f.key}" ${f.required ? 'required' : ''} ${f.maxLength ? `maxlength="${f.maxLength}"` : ''} value="${esc(rec[f.key] || '')}">
    </div>
  `).join('');
  document.getElementById('editModal').classList.add('show');
};

async function submitEdit(e) {
  e.preventDefault();
  const id = document.getElementById('editId').value;
  const payload = Object.fromEntries(new FormData(e.target).entries());
  try {
    await api(`/kayitlar/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    document.getElementById('editModal').classList.remove('show');
    showToast('Kayıt güncellendi.');
    await loadRecords();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.delRecord = async (id) => {
  if (!confirm('Bu kaydı silmek istiyor musunuz?')) return;
  try {
    await api(`/kayitlar/${id}`, { method: 'DELETE' });
    showToast('Kayıt silindi.');
    await loadRecords();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ==================== İSTEKLER ====================

function openReqModal(pre = {}) {
  document.getElementById('reqForm').reset();
  document.getElementById('reqKayitId').value = pre.kayit_id || '';
  document.getElementById('reqIlgiliKisi').value = pre.ilgili_kisi || '';
  document.getElementById('reqKonu').value = pre.konu || '';
  if (meta.isAdmin) document.getElementById('reqFormKurum').value = activeKurumKey;
  document.getElementById('reqModal').classList.add('show');
}

window.openReqForRecord = (id) => {
  const rec = allRecords.find(r => r.id === id);
  if (!rec) return;
  openReqModal({
    kayit_id: rec.id,
    ilgili_kisi: [rec.ad_soyad, rec.tc].filter(Boolean).join(' - '),
    konu: `${rec.ad_soyad} hakkında talep`
  });
};

async function submitRequest(e) {
  e.preventDefault();
  try {
    await api('/istekler', {
      method: 'POST',
      body: JSON.stringify({
        kurum: meta.isAdmin ? document.getElementById('reqFormKurum').value : meta.userKurum,
        istek_turu: document.getElementById('reqTuru').value,
        konu: document.getElementById('reqKonu').value,
        ilgili_kisi: document.getElementById('reqIlgiliKisi').value,
        aciklama: document.getElementById('reqAciklama').value,
        kayit_id: document.getElementById('reqKayitId').value || null
      })
    });
    document.getElementById('reqModal').classList.remove('show');
    showToast('İstek admine gönderildi.');
    await loadRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderRequests() {
  const kf = document.getElementById('reqKurumFilter').value || 'all';
  const sf = document.getElementById('reqStatusFilter').value || 'all';
  const list = allRequests.filter(r => {
    if (meta.isAdmin && kf !== 'all' && r.kurum !== kf) return false;
    if (sf !== 'all' && r.durum !== sf) return false;
    return true;
  });

  const el = document.getElementById('requestsList');
  if (list.length === 0) {
    el.innerHTML = '<div style="text-align:center; padding:24px; color:#64748b;">Gösterilecek istek bulunmuyor.</div>';
    return;
  }

  el.innerHTML = list.map(r => {
    const canDel = meta.isAdmin || (r.gonderen_id === meta.user.id && r.durum === 'beklemede');
    return `
      <div class="req-card">
        <div class="req-head">
          <div>
            <span class="st-badge st-${esc(r.durum)}">${esc(STATUS_LABELS[r.durum] || r.durum)}</span>
            <strong style="margin-left:8px; font-size:15px;">${esc(r.konu)}</strong>
          </div>
          <div style="display:flex; gap:6px;">
            ${meta.isAdmin ? `<button class="btn btn-blue" style="padding:6px 11px; font-size:12.5px;" onclick="openReply('${r.id}')">🛡️ Yanıtla</button>` : ''}
            ${canDel ? `<button class="btn btn-outline" style="padding:6px 10px; font-size:12.5px; color:#dc2626;" onclick="delReq('${r.id}')">🗑️ Sil</button>` : ''}
          </div>
        </div>
        <div class="req-meta">
          <span>🏛️ <strong>${esc(getKurumName(r.kurum))}</strong></span>
          <span>🏷️ ${esc(r.istek_turu)}</span>
          <span>👤 ${esc(r.gonderen_ad)}</span>
          ${r.ilgili_kisi ? `<span>🧾 ${esc(r.ilgili_kisi)}</span>` : ''}
          <span>🕒 ${fmtDate(r.created_at)}</span>
        </div>
        ${r.aciklama ? `<div style="font-size:13.5px; color:#334155; white-space:pre-wrap;">${esc(r.aciklama)}</div>` : ''}
        ${r.admin_notu ? `<div class="req-reply"><strong>Admin Yanıtı (${esc(r.yanitlayan || 'Admin')} — ${fmtDate(r.yanit_tarihi)}):</strong><br>${esc(r.admin_notu)}</div>` : ''}
      </div>
    `;
  }).join('');
}

window.openReply = (id) => {
  const r = allRequests.find(x => x.id === id);
  if (!r) return;
  document.getElementById('replyReqId').value = r.id;
  document.getElementById('replyStatus').value = r.durum;
  document.getElementById('replyNote').value = r.admin_notu || '';
  document.getElementById('replySummary').innerHTML = `<strong>${esc(r.konu)}</strong><br><span style="color:#64748b;">${esc(getKurumName(r.kurum))} — ${esc(r.gonderen_ad)}</span>${r.aciklama ? `<div style="margin-top:6px;">${esc(r.aciklama)}</div>` : ''}`;
  document.getElementById('replyModal').classList.add('show');
};

async function submitReply(e) {
  e.preventDefault();
  const id = document.getElementById('replyReqId').value;
  try {
    await api(`/istekler/${id}`, {
      method: 'PUT',
      body: JSON.stringify({
        durum: document.getElementById('replyStatus').value,
        admin_notu: document.getElementById('replyNote').value
      })
    });
    document.getElementById('replyModal').classList.remove('show');
    showToast('Yanıt kaydedildi.');
    await loadRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.delReq = async (id) => {
  if (!confirm('Bu isteği silmek istiyor musunuz?')) return;
  try {
    await api(`/istekler/${id}`, { method: 'DELETE' });
    showToast('İstek silindi.');
    await loadRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ==================== KULLANICILAR (ADMIN) ====================

function renderUsers() {
  const tbody = document.getElementById('usersTbody');
  tbody.innerHTML = allUsers.map(u => `
    <tr>
      <td><strong>${esc(u.name)}</strong></td>
      <td><code>${esc(u.username)}</code></td>
      <td>${u.role === 'admin' ? '<span class="st-badge st-reddedildi">Admin</span>' : '<span class="st-badge st-onaylandi">Kullanıcı</span>'}</td>
      <td>${u.role === 'admin' ? 'Tüm Kurumlar' : esc(getKurumName(u.kurum))}</td>
      <td>${u.id !== 'usr-admin' && u.id !== meta.user.id ? `<button class="icon-btn del" onclick="delUser('${u.id}')">🗑️</button>` : '-'}</td>
    </tr>
  `).join('');
}

async function submitUser(e) {
  e.preventDefault();
  try {
    await api('/users', {
      method: 'POST',
      body: JSON.stringify({
        name: document.getElementById('uName').value,
        username: document.getElementById('uUsername').value,
        password: document.getElementById('uPassword').value,
        role: document.getElementById('uRole').value,
        kurum: document.getElementById('uKurum').value
      })
    });
    document.getElementById('userModal').classList.remove('show');
    showToast('Kullanıcı oluşturuldu.');
    await loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

window.delUser = async (id) => {
  if (!confirm('Bu kullanıcıyı silmek istiyor musunuz?')) return;
  try {
    await api(`/users/${id}`, { method: 'DELETE' });
    showToast('Kullanıcı silindi.');
    await loadUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
};

// ==================== EXCEL ====================

function exportExcel() {
  if (typeof XLSX === 'undefined') return showToast('Excel kütüphanesi yüklenemedi.', 'error');
  const wb = XLSX.utils.book_new();
  const list = meta.isAdmin ? meta.allKurumlar : [getKurum(activeKurumKey)];

  list.forEach(k => {
    const rows = allRecords.filter(r => r.kurum === k.key).map((r, i) => {
      const obj = { '#': i + 1 };
      k.fields.forEach(f => { obj[f.label] = r[f.key] || ''; });
      obj['Kaydeden'] = r.created_by || '';
      obj['Tarih'] = fmtDate(r.created_at);
      return obj;
    });
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [k.fields.reduce((a, f) => ({ ...a, [f.label]: '' }), { '#': '' })]);
    XLSX.utils.book_append_sheet(wb, ws, k.shortName.replace(/[\\/*?:[\]]/g, '').slice(0, 31));
  });

  const name = meta.isAdmin
    ? `Kurumlar_Tumu_${new Date().toISOString().slice(0, 10)}.xlsx`
    : `${activeKurumKey}_${new Date().toISOString().slice(0, 10)}.xlsx`;
  XLSX.writeFile(wb, name);
  showToast('Excel dosyası indirildi.');
}
