const TOKEN_KEY = 'kt_token';
let meta = null;
let activeKurumKey = null;
let allRecords = [];
let allRequests = [];
let allUsers = [];
let allLogs = [];
let lastAnaliz = null;
let draftsByKurum = {};
let ageChartInstance = null;
let kurumChartInstance = null;
let titleDraftConfig = [];
let surveyContext = null; // { mode: 'draft', idx } or { mode: 'saved', id }

const SURVEY_SECTIONS = [
  {
    code: 'B',
    title: 'B. OLAY VE TESPİT BİLGİLERİ',
    questions: [
      { key: 'q8', num: 8, text: 'Çocuğun tespit edildiği tarih ve yer' },
      { key: 'q9', num: 9, text: 'Tespit edilme nedeni (dilencilik, sokakta çalışma, mendil satışı, araç camı silme vb.)' },
      { key: 'q10', num: 10, text: 'Çocuğun yanında başka kişilerin bulunup bulunmadığı' },
      { key: 'q11', num: 11, text: 'Çocuğun daha önce benzer olaylarda tespit edilip edilmediği' },
      { key: 'q12', num: 12, text: 'Tekrarlayan olaylara ilişkin mevcut kayıtlar' }
    ]
  },
  {
    code: 'C',
    title: 'C. EMNİYET BİRİMLERİNCE YAPILAN İŞLEMLER',
    questions: [
      { key: 'q13', num: 13, text: 'Çocuğun teslim alınmasının ardından yapılan işlemler' },
      { key: 'q14', num: 14, text: 'Çocuğun ailesine ulaşılıp ulaşılmadığı' },
      { key: 'q15', num: 15, text: 'Ailesine teslim edilip edilmediği; edilmişse teslim tarihi ve şekli' },
      { key: 'q16', num: 16, text: 'Çocuk hakkında tutanak veya başka bir kayıt düzenlenip düzenlenmediği' },
      { key: 'q17', num: 17, text: 'Çocuğun güvenliğini tehdit eden herhangi bir durum tespit edilip edilmediği' },
      { key: 'q18', num: 18, text: 'Çocuğun yeniden sokakta bulunmasını önlemeye yönelik herhangi bir işlem veya takip yapılıp yapılmadığı' }
    ]
  },
  {
    code: 'D',
    title: 'D. ADLİ VE İDARİ BİLDİRİMLER',
    questions: [
      { key: 'q19', num: 19, text: 'Olayla ilgili Cumhuriyet Başsavcılığına bildirim yapılıp yapılmadığı' },
      { key: 'q20', num: 20, text: 'Bildirim yapılmışsa tarih ve ilgili işlem bilgisi' },
      { key: 'q21', num: 21, text: 'Çocuk hakkında adli veya idari süreç başlatılıp başlatılmadığı' },
      { key: 'q22', num: 22, text: 'Çocuğun korunması amacıyla ilgili kurumlara bildirim veya yönlendirme yapılıp yapılmadığı' },
      { key: 'q23', num: 23, text: 'Aile, çocuk veya çocuğu çalıştırdığı değerlendirilen kişiler hakkında herhangi bir işlem yapılıp yapılmadığı' }
    ]
  },
  {
    code: 'E',
    title: 'E. KURUMSAL YÖNLENDİRME VE TAKİP',
    questions: [
      { key: 'q24', num: 24, text: 'Çocuğun tekrar sokakta tespit edilmesi hâlinde yürütülen işlemler' },
      { key: 'q25', num: 25, text: 'Proje kapsamında ilgili kurumların değerlendirmesine sunulmasında fayda görülen diğer hususlar' }
    ]
  }
];

const TOTAL_SURVEY_QUESTIONS = SURVEY_SECTIONS.reduce((sum, s) => sum + s.questions.length, 0);

function countFilledSurvey(anket) {
  if (!anket || typeof anket !== 'object') return 0;
  return Object.values(anket).filter(v => String(v || '').trim().length > 0).length;
}

function calcAgeClient(dob) {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age--;
  return (age >= 0 && age <= 120) ? age : null;
}

const STATUS_LABELS = {
  beklemede: 'Beklemede',
  inceleniyor: 'İnceleniyor',
  onaylandi: 'Onaylandı',
  reddedildi: 'Reddedildi',
  tamamlandi: 'Tamamlandı'
};

const LOG_ACTION_LABELS = {
  GIRIS: 'Giriş',
  KAYIT_EKLEME: 'Kayıt Ekleme',
  KAYIT_GUNCELLEME: 'Kayıt Güncelleme',
  KAYIT_SILME: 'Kayıt Silme',
  ISTEK_GONDERME: 'İstek Gönderme',
  ISTEK_YANITLAMA: 'İstek Yanıtlama',
  ISTEK_SILME: 'İstek Silme',
  BASLIK_GUNCELLEME: 'Başlık Güncelleme',
  KULLANICI_EKLEME: 'Kullanıcı Ekleme',
  KULLANICI_SILME: 'Kullanıcı Silme'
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
  if (key === 'all') return 'Tüm Kurumlar';
  const k = getKurum(key);
  return k ? k.shortName : (key || '-');
}

function logout() {
  localStorage.removeItem(TOKEN_KEY);
  meta = null;
  document.getElementById('appScreen').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
}

document.addEventListener('DOMContentLoaded', () => {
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

  document.querySelectorAll('.view-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      const v = btn.dataset.view;
      document.getElementById('viewKayitlar').style.display = v === 'kayitlar' ? 'block' : 'none';
      document.getElementById('viewIstekler').style.display = v === 'istekler' ? 'block' : 'none';
      document.getElementById('viewKullanicilar').style.display = v === 'kullanicilar' ? 'block' : 'none';
      document.getElementById('viewLoglar').style.display = v === 'loglar' ? 'block' : 'none';
      document.getElementById('viewAnaliz').style.display = v === 'analiz' ? 'block' : 'none';

      if (v === 'loglar' && meta?.isAdmin) loadLogs();
      if (v === 'analiz') loadAnaliz();
    });
  });

  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.close).classList.remove('show');
    });
  });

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

  // Editable Titles
  document.getElementById('editTitlesBtn').addEventListener('click', openTitlesModal);
  document.getElementById('titleKurumSelect').addEventListener('change', renderTitlesEditorForSelected);
  document.getElementById('titlesForm').addEventListener('submit', saveTitles);

  // Survey & CV Viewer
  document.getElementById('surveyForm').addEventListener('submit', (e) => {
    e.preventDefault();
    handleSaveSurvey(false);
  });
  document.getElementById('saveSurveyAndRowBtn').addEventListener('click', () => handleSaveSurvey(true));
  document.getElementById('cvPrintBtn').addEventListener('click', () => window.print());

  // Logs
  document.getElementById('refreshLogsBtn').addEventListener('click', loadLogs);
  document.getElementById('logKurumFilter').addEventListener('change', loadLogs);
  document.getElementById('logActionFilter').addEventListener('change', loadLogs);
  document.getElementById('logSearch').addEventListener('input', renderLogs);

  // Analytics
  document.getElementById('refreshAnalizBtn').addEventListener('click', loadAnaliz);
  document.getElementById('analizKurumFilter').addEventListener('change', loadAnaliz);
  document.getElementById('repeatFilterMode').addEventListener('change', renderRepeatTable);

  // Users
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

function populateKurumSelects() {
  const optsAll = '<option value="all">Tüm Kurumlar</option>' +
    meta.allKurumlar.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');
  const optsOnly = meta.allKurumlar.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');

  document.getElementById('reqKurumFilter').innerHTML = optsAll;
  document.getElementById('logKurumFilter').innerHTML = optsAll;
  document.getElementById('analizKurumFilter').innerHTML = optsAll;
  document.getElementById('reqFormKurum').innerHTML = optsOnly;
  document.getElementById('uKurum').innerHTML = optsOnly;
}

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
      ? `${meta.user.name} (Admin)`
      : `${meta.user.name} - ${getKurumName(meta.userKurum)}`;

    populateKurumSelects();

    if (meta.isAdmin) {
      document.getElementById('kurumKicker').textContent = 'KURUM SEÇİN';
      document.getElementById('istekSub').textContent = 'Tüm kurumlardan gelen istekler burada listelenir. Durum güncelleyip yanıt yazabilirsiniz.';
      document.getElementById('usersTabBtn').style.display = 'inline-flex';
      document.getElementById('logsTabBtn').style.display = 'inline-flex';
      document.getElementById('editTitlesBtn').style.display = 'inline-flex';
      document.getElementById('reqKurumFilter').style.display = 'inline-block';
      document.getElementById('reqKurumWrap').style.display = 'block';
      document.getElementById('analizKurumFilter').style.display = 'inline-block';
    } else {
      document.getElementById('kurumKicker').textContent = 'KURUMUNUZ';
      document.getElementById('istekSub').textContent = 'Admine gönderdiğiniz istekleri ve admin yanıtlarını buradan takip edebilirsiniz.';
      document.getElementById('usersTabBtn').style.display = 'none';
      document.getElementById('logsTabBtn').style.display = 'none';
      document.getElementById('editTitlesBtn').style.display = 'none';
      document.getElementById('reqKurumFilter').style.display = 'none';
      document.getElementById('reqKurumWrap').style.display = 'none';
      document.getElementById('analizKurumFilter').style.display = 'none';
    }

    const tasks = [loadRecords(), loadRequests()];
    if (meta.isAdmin) tasks.push(loadUsers(), loadLogs());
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
      <th class="col" style="width:150px;">İşlem</th>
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

  const isEmniyet = activeKurumKey === 'emniyet_zabita';
  tbody.innerHTML = drafts.map((row, idx) => {
    const filledCnt = countFilledSurvey(row.anket);
    const surveyBtn = isEmniyet
      ? `<button class="btn ${filledCnt > 0 ? 'btn-green' : 'btn-amber'}" style="padding:6px 10px; font-size:12px;" onclick="openDraftSurvey(${idx})">${filledCnt > 0 ? `Anket (${filledCnt}/${TOTAL_SURVEY_QUESTIONS})` : 'Anketi Doldur'}</button>`
      : '';
    return `
    <tr>
      <td style="font-weight:700; color:#475569;">${idx + 1}</td>
      ${k.fields.map(f => `
        <td>
          <input class="sheet-input" type="${f.type || 'text'}" ${f.maxLength ? `maxlength="${f.maxLength}"` : ''}
            placeholder="${esc(f.label)}" value="${esc(row[f.key] || '')}" data-idx="${idx}" data-key="${f.key}">
        </td>
      `).join('')}
      <td style="white-space:nowrap;">
        ${surveyBtn}
        <button class="btn btn-blue" style="padding:6px 10px; font-size:12px;" onclick="saveOneDraft(${idx})">Kaydet</button>
        <button class="btn btn-outline" style="padding:6px 10px; font-size:12px; color:#dc2626;" onclick="removeDraft(${idx})">Sil</button>
      </td>
    </tr>
  `;
  }).join('');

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

  const isEmniyetSaved = activeKurumKey === 'emniyet_zabita';
  tbody.innerHTML = rows.map((r, i) => {
    const filledCnt = countFilledSurvey(r.anket);
    const surveyBtn = isEmniyetSaved
      ? `<button class="btn ${filledCnt > 0 ? 'btn-green' : 'btn-amber'}" style="padding:5px 9px; font-size:12px;" onclick="openSavedSurvey('${r.id}')">${filledCnt > 0 ? `Anket (${filledCnt}/${TOTAL_SURVEY_QUESTIONS})` : 'Anket Doldur'}</button>`
      : '';
    return `
    <tr>
      <td style="color:#64748b; font-weight:600;">${i + 1}</td>
      ${k.fields.map(f => `<td>${esc(r[f.key] || '-')}</td>`).join('')}
      <td style="white-space:nowrap;">
        ${surveyBtn}
        <button class="btn btn-blue" style="padding:5px 9px; font-size:12px;" onclick="openCvModal('${r.id}')">İçeriği Gör</button>
        <button class="btn btn-outline" style="padding:5px 9px; font-size:12px;" onclick="openEdit('${r.id}')">Düzenle</button>
        <button class="btn btn-outline" style="padding:5px 9px; font-size:12px;" onclick="openReqForRecord('${r.id}')">İstek</button>
        <button class="btn btn-outline" style="padding:5px 9px; font-size:12px; color:#dc2626;" onclick="delRecord('${r.id}')">Sil</button>
      </td>
    </tr>
  `;
  }).join('');
}

// ==================== ANKET (B-C-D-E) & CV DOSYA GÖRÜNÜMÜ ====================

function renderSurveyModalBody(existingAnket = {}) {
  document.getElementById('surveyBody').innerHTML = SURVEY_SECTIONS.map(sec => `
    <div class="survey-section">
      <div class="survey-section-title">${esc(sec.title)}</div>
      ${sec.questions.map(q => `
        <div class="survey-item">
          <label class="survey-q" for="sv_${q.key}">${q.num}. ${esc(q.text)}</label>
          <input class="survey-input" id="sv_${q.key}" name="${q.key}" type="text" placeholder="Kısa cevap yazın..." value="${esc(existingAnket[q.key] || '')}">
        </div>
      `).join('')}
    </div>
  `).join('');
}

function collectSurveyAnswers() {
  const result = {};
  document.querySelectorAll('#surveyBody .survey-input').forEach(inp => {
    const val = inp.value.trim();
    if (val) result[inp.name] = val;
  });
  return result;
}

window.openDraftSurvey = (idx) => {
  const row = draftsByKurum[activeKurumKey]?.[idx];
  if (!row) return;
  surveyContext = { mode: 'draft', idx };
  document.getElementById('surveyPersonSubtitle').textContent = row.ad_soyad
    ? `Kişi: ${row.ad_soyad} (Taslak Satır #${idx + 1})`
    : `Taslak Satır #${idx + 1}`;
  document.getElementById('saveSurveyAndRowBtn').style.display = 'inline-flex';
  renderSurveyModalBody(row.anket || {});
  document.getElementById('surveyModal').classList.add('show');
};

window.openSavedSurvey = (id) => {
  const rec = allRecords.find(r => r.id === id);
  if (!rec) return;
  surveyContext = { mode: 'saved', id };
  document.getElementById('surveyPersonSubtitle').textContent = `Kayıtlı Kişi: ${rec.ad_soyad}${rec.tc ? ` (TC: ${rec.tc})` : ''}`;
  document.getElementById('saveSurveyAndRowBtn').style.display = 'none';
  renderSurveyModalBody(rec.anket || {});
  document.getElementById('surveyModal').classList.add('show');
};

async function handleSaveSurvey(alsoSavePerson) {
  if (!surveyContext) return;
  const answers = collectSurveyAnswers();

  if (surveyContext.mode === 'draft') {
    const idx = surveyContext.idx;
    const row = draftsByKurum[activeKurumKey]?.[idx];
    if (!row) return;
    row.anket = answers;
    document.getElementById('surveyModal').classList.remove('show');
    renderDraftSection();

    if (alsoSavePerson) {
      if (!row.ad_soyad || !row.ad_soyad.trim()) {
        showToast('Anket taslağa eklendi. Kişiyi kaydetmek için Ad Soyad alanını doldurun.', 'error');
        return;
      }
      await window.saveOneDraft(idx);
    } else {
      showToast('Anket taslak satıra kaydedildi. Şimdi satırdaki Kaydet düğmesine basabilirsiniz.');
    }
    return;
  }

  if (surveyContext.mode === 'saved') {
    try {
      await api(`/kayitlar/${surveyContext.id}`, {
        method: 'PUT',
        body: JSON.stringify({ anket: answers })
      });
      document.getElementById('surveyModal').classList.remove('show');
      showToast('Anket bilgileri güncellendi.');
      await loadRecords();
      if (document.getElementById('cvModal').classList.contains('show')) {
        window.openCvModal(surveyContext.id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  }
}

window.openCvModal = (id) => {
  const rec = allRecords.find(r => r.id === id);
  if (!rec) return;
  const k = getKurum(rec.kurum);
  const age = calcAgeClient(rec.dogum_tarihi);
  const initials = String(rec.ad_soyad || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('');

  const editSurveyBtn = document.getElementById('cvEditSurveyBtn');
  if (rec.kurum === 'emniyet_zabita') {
    editSurveyBtn.style.display = 'inline-flex';
    editSurveyBtn.onclick = () => window.openSavedSurvey(rec.id);
  } else {
    editSurveyBtn.style.display = 'none';
  }

  const anket = (rec.anket && typeof rec.anket === 'object') ? rec.anket : {};
  const showSurvey = rec.kurum === 'emniyet_zabita' || countFilledSurvey(anket) > 0;

  const personalHtml = `
    <div class="cv-section">
      <div class="cv-section-title">A. ÇOCUĞUN KİMLİK, İLETİŞİM VE İŞLEM BİLGİLERİ</div>
      <div class="cv-grid">
        ${k.fields.map(f => {
          let val = rec[f.key] || '-';
          if (f.key === 'dogum_tarihi' && rec.dogum_tarihi && age !== null) {
            val = `${rec.dogum_tarihi} (${age} yaş)`;
          }
          return `
            <div>
              <div class="cv-field-label">${esc(f.label)}</div>
              <div class="cv-field-val">${esc(val)}</div>
            </div>
          `;
        }).join('')}
        <div>
          <div class="cv-field-label">Kaydeden</div>
          <div class="cv-field-val">${esc(rec.created_by || '-')}</div>
        </div>
        <div>
          <div class="cv-field-label">Kayıt Tarihi</div>
          <div class="cv-field-val">${fmtDate(rec.created_at)}</div>
        </div>
      </div>
    </div>
  `;

  const surveyHtml = showSurvey
    ? SURVEY_SECTIONS.map(sec => `
        <div class="cv-section">
          <div class="cv-section-title">${esc(sec.title)}</div>
          ${sec.questions.map(q => `
            <div class="cv-qa-item">
              <div class="cv-qa-q">${q.num}. ${esc(q.text)}</div>
              <div class="cv-qa-a">${esc(anket[q.key] || '-')}</div>
            </div>
          `).join('')}
        </div>
      `).join('')
    : '';

  document.getElementById('cvPrintArea').innerHTML = `
    <div class="cv-header">
      <div class="cv-avatar">${esc(initials || '?')}</div>
      <div>
        <div class="cv-name">${esc(rec.ad_soyad)}</div>
        <div class="cv-meta-row">
          <span>Kurum: <strong>${esc(k.shortName)}</strong></span>
          ${rec.tc ? `<span>TC: <strong>${esc(rec.tc)}</strong></span>` : ''}
          ${age !== null ? `<span>Yaş: <strong>${age}</strong></span>` : ''}
          ${rec.ihlal_tarihi ? `<span>İhlal Tarihi: <strong>${esc(rec.ihlal_tarihi)}</strong></span>` : ''}
        </div>
      </div>
    </div>
    ${personalHtml}
    ${surveyHtml}
  `;

  document.getElementById('cvModal').classList.add('show');
};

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

// ==================== BAŞLIK / SÜTUN DÜZENLEME (ADMIN) ====================

function openTitlesModal() {
  titleDraftConfig = JSON.parse(JSON.stringify(meta.allKurumlar));
  const sel = document.getElementById('titleKurumSelect');
  sel.innerHTML = titleDraftConfig.map(k => `<option value="${k.key}">${k.number}. ${esc(k.shortName)}</option>`).join('');
  sel.value = activeKurumKey;
  renderTitlesEditorForSelected();
  document.getElementById('titlesModal').classList.add('show');
}

function syncCurrentTitleInputs() {
  const key = document.getElementById('titleKurumSelect').dataset.loadedKey;
  if (!key) return;
  const k = titleDraftConfig.find(x => x.key === key);
  if (!k) return;
  k.shortName = document.getElementById('titleShortName').value.trim() || k.shortName;
  k.title = document.getElementById('titleMainTitle').value.trim() || k.title;
  document.querySelectorAll('#titleColumnsEditor [data-colkey]').forEach(inp => {
    const f = k.fields.find(x => x.key === inp.dataset.colkey);
    if (!f) return;
    if (inp.dataset.prop === 'label') f.label = inp.value.trim() || f.label;
    if (inp.dataset.prop === 'group') f.group = inp.value.trim() || f.group;
  });
}

function renderTitlesEditorForSelected() {
  syncCurrentTitleInputs();
  const sel = document.getElementById('titleKurumSelect');
  const key = sel.value;
  sel.dataset.loadedKey = key;
  const k = titleDraftConfig.find(x => x.key === key);
  if (!k) return;

  document.getElementById('titleShortName').value = k.shortName;
  document.getElementById('titleMainTitle').value = k.title;
  document.getElementById('titleColumnsEditor').innerHTML = k.fields.map(f => `
    <div class="title-edit-row">
      <div class="field" style="margin:0;">
        <label>Sütun Adı (<code>${esc(f.key)}</code>)</label>
        <input type="text" data-colkey="${esc(f.key)}" data-prop="label" value="${esc(f.label)}" required>
      </div>
      <div class="field" style="margin:0;">
        <label>Üst Grup Başlığı</label>
        <input type="text" data-colkey="${esc(f.key)}" data-prop="group" value="${esc(f.group)}" required>
      </div>
    </div>
  `).join('');
}

async function saveTitles(e) {
  e.preventDefault();
  syncCurrentTitleInputs();
  try {
    const res = await api('/settings/kurumlar', {
      method: 'PUT',
      body: JSON.stringify({ kurumlar: titleDraftConfig })
    });
    meta.allKurumlar = res.kurumlar;
    meta.kurumlar = meta.isAdmin ? res.kurumlar : res.kurumlar.filter(k => k.key === meta.userKurum);
    populateKurumSelects();
    renderKurumTabs();
    renderDraftSection();
    renderSavedTable();
    document.getElementById('titlesModal').classList.remove('show');
    showToast('Başlıklar kaydedildi.');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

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
            ${meta.isAdmin ? `<button class="btn btn-blue" style="padding:6px 11px; font-size:12.5px;" onclick="openReply('${r.id}')">Yanıtla</button>` : ''}
            ${canDel ? `<button class="btn btn-outline" style="padding:6px 10px; font-size:12.5px; color:#dc2626;" onclick="delReq('${r.id}')">Sil</button>` : ''}
          </div>
        </div>
        <div class="req-meta">
          <span><strong>Kurum:</strong> ${esc(getKurumName(r.kurum))}</span>
          <span><strong>Tür:</strong> ${esc(r.istek_turu)}</span>
          <span><strong>Gönderen:</strong> ${esc(r.gonderen_ad)}</span>
          ${r.ilgili_kisi ? `<span><strong>İlgili:</strong> ${esc(r.ilgili_kisi)}</span>` : ''}
          <span><strong>Tarih:</strong> ${fmtDate(r.created_at)}</span>
        </div>
        ${r.aciklama ? `<div style="font-size:13.5px; color:#334155; white-space:pre-wrap;">${esc(r.aciklama)}</div>` : ''}
        ${r.admin_notu ? `<div class="req-reply"><strong>Admin Yanıtı (${esc(r.yanitlayan || 'Admin')} - ${fmtDate(r.yanit_tarihi)}):</strong><br>${esc(r.admin_notu)}</div>` : ''}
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
  document.getElementById('replySummary').innerHTML = `<strong>${esc(r.konu)}</strong><br><span style="color:#64748b;">${esc(getKurumName(r.kurum))} - ${esc(r.gonderen_ad)}</span>${r.aciklama ? `<div style="margin-top:6px;">${esc(r.aciklama)}</div>` : ''}`;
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

// ==================== LOGLAR (ADMIN) ====================

async function loadLogs() {
  if (!meta?.isAdmin) return;
  try {
    const kurum = document.getElementById('logKurumFilter').value || 'all';
    const action = document.getElementById('logActionFilter').value || 'all';
    allLogs = await api(`/logs?kurum=${encodeURIComponent(kurum)}&action=${encodeURIComponent(action)}&limit=250`);
    renderLogs();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderLogs() {
  const q = (document.getElementById('logSearch').value || '').toLowerCase().trim();
  const list = allLogs.filter(l => {
    if (!q) return true;
    return `${l.user_name} ${l.detail} ${l.action} ${getKurumName(l.kurum)}`.toLowerCase().includes(q);
  });

  const tbody = document.getElementById('logsTbody');
  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:22px; color:#64748b;">Log kaydı bulunamadı.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(l => `
    <tr>
      <td style="white-space:nowrap; color:#475569;">${fmtDate(l.created_at)}</td>
      <td><strong>${esc(l.user_name)}</strong></td>
      <td>${esc(getKurumName(l.kurum))}</td>
      <td><span class="log-badge log-${esc(l.action)}">${esc(LOG_ACTION_LABELS[l.action] || l.action)}</span></td>
      <td>${esc(l.detail)}</td>
    </tr>
  `).join('');
}

// ==================== İSTATİSTİK & ANALİZ ====================

async function loadAnaliz() {
  try {
    const kf = meta.isAdmin ? (document.getElementById('analizKurumFilter').value || 'all') : '';
    const qs = kf && kf !== 'all' ? `?kurum=${encodeURIComponent(kf)}` : '';
    lastAnaliz = await api('/analiz' + qs);
    renderAnaliz();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function renderAnaliz() {
  if (!lastAnaliz) return;
  const a = lastAnaliz;

  document.getElementById('kpiAvgAge').textContent = a.ortalamaYas !== null ? `${a.ortalamaYas} yaş` : '-';
  document.getElementById('kpiAgeRange').textContent = a.yasHesaplanan > 0
    ? `${a.yasHesaplanan} kayıt | En küçük: ${a.enKucukYas}, En büyük: ${a.enBuyukYas}`
    : 'Doğum tarihi girilmiş kayıt yok';
  document.getElementById('kpiTotalRecords').textContent = a.toplamKayit;
  document.getElementById('kpiUniquePersons').textContent = a.tekilKisi;
  document.getElementById('kpiRepeatCount').textContent = a.tekrarlayanlar.length;

  renderCharts(a);
  renderRepeatTable();
}

function renderCharts(a) {
  if (typeof Chart === 'undefined') return;

  const ageCtx = document.getElementById('ageChart').getContext('2d');
  if (ageChartInstance) ageChartInstance.destroy();
  const ageLabels = Object.keys(a.yasGruplari);
  const ageValues = Object.values(a.yasGruplari);

  ageChartInstance = new Chart(ageCtx, {
    type: 'bar',
    data: {
      labels: ageLabels,
      datasets: [{
        label: 'Kişi / Kayıt Sayısı',
        data: ageValues,
        backgroundColor: ['#3b82f6', '#2563eb', '#1d4ed8', '#f59e0b', '#10b981', '#94a3b8'],
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } }
    }
  });

  const kCtx = document.getElementById('kurumChart').getContext('2d');
  if (kurumChartInstance) kurumChartInstance.destroy();
  const kKeys = Object.keys(a.kurumDagilimi);
  kurumChartInstance = new Chart(kCtx, {
    type: 'doughnut',
    data: {
      labels: kKeys.map(k => getKurumName(k)),
      datasets: [{
        data: kKeys.map(k => a.kurumDagilimi[k]),
        backgroundColor: ['#1d4ed8', '#059669', '#d97706', '#7c3aed']
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: 'bottom' } }
    }
  });
}

function renderRepeatTable() {
  const tbody = document.getElementById('repeatTbody');
  if (!lastAnaliz) return;
  const mode = document.getElementById('repeatFilterMode').value;
  let list = lastAnaliz.tekrarlayanlar || [];
  if (mode === 'same_offense') {
    list = list.filter(x => x.ayni_islem_tekrar);
  }

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center; padding:24px; color:#64748b;">Bu kritere uyan tekrarlayan kayıt bulunmuyor.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map((p, i) => `
    <tr>
      <td style="font-weight:700; color:#475569;">${i + 1}</td>
      <td><strong>${esc(p.ad_soyad)}</strong></td>
      <td><code>${esc(p.tc)}</code></td>
      <td>${p.yas !== null ? esc(p.yas) : '-'}</td>
      <td><span class="repeat-badge ${p.toplam_tekrar >= 3 ? 'high' : ''}">${p.toplam_tekrar} Kez</span></td>
      <td>${p.ayni_islem_detay.length ? esc(p.ayni_islem_detay.join(', ')) : '<span style="color:#64748b;">Farklı işlemler</span>'}</td>
      <td>${esc(p.kurumlar.map(getKurumName).join(', '))}</td>
      <td>${esc(p.tum_islemler.join(' | '))}</td>
      <td style="white-space:nowrap;">${fmtDate(p.son_tarih)}</td>
    </tr>
  `).join('');
}

// ==================== KULLANICILAR (ADMIN) ====================

function renderUsers() {
  const tbody = document.getElementById('usersTbody');
  tbody.innerHTML = allUsers.map(u => `
    <tr>
      <td><strong>${esc(u.name)}</strong></td>
      <td><code>${esc(u.username)}</code></td>
      <td>${u.role === 'admin' ? '<span class="st-badge st-reddedildi">Admin</span>' : '<span class="st-badge st-onaylandi">Kullanıcı</span>'}</td>
      <td>${u.role === 'admin' ? 'Tüm Kurumlar' : esc(getKurumName(u.kurum))}</td>
      <td>${u.id !== 'usr-admin' && u.id !== meta.user.id ? `<button class="btn btn-outline" style="padding:5px 9px; font-size:12px; color:#dc2626;" onclick="delUser('${u.id}')">Sil</button>` : '-'}</td>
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
      if (k.key === 'emniyet_zabita') {
        const anket = (r.anket && typeof r.anket === 'object') ? r.anket : {};
        SURVEY_SECTIONS.forEach(sec => {
          sec.questions.forEach(q => {
            obj[`${q.num}. ${q.text}`] = anket[q.key] || '';
          });
        });
      }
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
