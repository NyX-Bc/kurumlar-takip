const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const store = require('./store');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'kurumlar_takip_secret_2026';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const KURUMLAR = [
  {
    key: 'emniyet_zabita',
    number: 1,
    shortName: 'İl Emniyet / Büyükşehir Zabıta',
    title: 'İL EMNİYET MÜDÜRLÜĞÜ - BÜYÜKŞEHİR ZABITA',
    fields: [
      { key: 'ad_soyad', label: 'Ad Soyad', type: 'text', required: true, group: 'KİŞİSEL BİLGİLER' },
      { key: 'dogum_tarihi', label: 'Doğum Tarihi', type: 'date', group: 'KİŞİSEL BİLGİLER' },
      { key: 'tc', label: 'TC', type: 'text', maxLength: 11, group: 'KİŞİSEL BİLGİLER' },
      { key: 'telefon', label: 'Telefon Numarası', type: 'tel', group: 'KİŞİSEL BİLGİLER' },
      { key: 'anne_baba_adi', label: 'Anne Baba Adı', type: 'text', group: 'KİŞİSEL BİLGİLER' },
      { key: 'ihlal_yeri', label: 'İhlal Yeri', type: 'text', group: 'İHLAL VE ADRES BİLGİLERİ' },
      { key: 'ev_adresi', label: 'Ev Adresi', type: 'text', group: 'İHLAL VE ADRES BİLGİLERİ' },
      { key: 'yapilan_islem', label: 'Yapılan İşlem', type: 'text', group: 'İŞLEM BİLGİLERİ' }
    ]
  },
  {
    key: 'aile_sosyal',
    number: 2,
    shortName: 'Aile ve Sosyal Politikalar',
    title: 'AİLE VE SOSYAL POLİTİKALAR BAKANLIĞI',
    fields: [
      { key: 'ad_soyad', label: 'Ad Soyad', type: 'text', required: true, group: 'KİŞİSEL BİLGİLER' },
      { key: 'dogum_tarihi', label: 'Doğum Tarihi', type: 'date', group: 'KİŞİSEL BİLGİLER' },
      { key: 'tc', label: 'TC', type: 'text', maxLength: 11, group: 'KİŞİSEL BİLGİLER' },
      { key: 'ailevi_durum', label: 'Ailevi Durum', type: 'text', group: 'SOSYAL DURUM BİLGİLERİ' },
      { key: 'sosyal_yardim_durumu', label: 'Sosyal Yardım Durumu', type: 'text', group: 'SOSYAL DURUM BİLGİLERİ' },
      { key: 'ev_adresi', label: 'Ev Adresi', type: 'text', group: 'ADRES VE İŞLEM BİLGİLERİ' },
      { key: 'yapilan_islem', label: 'Yapılan İşlem', type: 'text', group: 'ADRES VE İŞLEM BİLGİLERİ' }
    ]
  },
  {
    key: 'sosyal_hizmetler',
    number: 3,
    shortName: 'Sosyal Hizmetler Dairesi',
    title: 'SOSYAL HİZMETLER DAİRESİ BAŞKANLIĞI',
    fields: [
      { key: 'ad_soyad', label: 'Ad Soyad', type: 'text', required: true, group: 'KİŞİSEL BİLGİLER' },
      { key: 'dogum_tarihi', label: 'Doğum Tarihi', type: 'date', group: 'KİŞİSEL BİLGİLER' },
      { key: 'tc', label: 'TC', type: 'text', maxLength: 11, group: 'KİŞİSEL BİLGİLER' },
      { key: 'ailevi_durum', label: 'Ailevi Durum', type: 'text', group: 'DURUM VE ADRES BİLGİLERİ' },
      { key: 'ev_adresi', label: 'Ev Adresi', type: 'text', group: 'DURUM VE ADRES BİLGİLERİ' },
      { key: 'yapilan_islem', label: 'Yapılan İşlem', type: 'text', group: 'İŞLEM BİLGİLERİ' }
    ]
  },
  {
    key: 'milli_egitim',
    number: 4,
    shortName: 'Milli Eğitim Müdürlüğü',
    title: 'MİLLİ EĞİTİM MÜDÜRLÜĞÜ',
    fields: [
      { key: 'ad_soyad', label: 'Ad Soyad', type: 'text', required: true, group: 'KİŞİSEL BİLGİLER' },
      { key: 'dogum_tarihi', label: 'Doğum Tarihi', type: 'date', group: 'KİŞİSEL BİLGİLER' },
      { key: 'tc', label: 'TC', type: 'text', maxLength: 11, group: 'KİŞİSEL BİLGİLER' },
      { key: 'ailevi_durum', label: 'Ailevi Durum', type: 'text', group: 'EĞİTİM VE AİLE BİLGİLERİ' },
      { key: 'egitim_durumu', label: 'Eğitim Durumu', type: 'text', group: 'EĞİTİM VE AİLE BİLGİLERİ' },
      { key: 'ev_adresi', label: 'Ev Adresi', type: 'text', group: 'ADRES VE İŞLEM BİLGİLERİ' },
      { key: 'yapilan_islem', label: 'Yapılan İşlem', type: 'text', group: 'ADRES VE İŞLEM BİLGİLERİ' }
    ]
  }
];

const VALID_KURUM_KEYS = KURUMLAR.map(k => k.key);
const ALLOWED_RECORD_FIELDS = [
  'ad_soyad', 'dogum_tarihi', 'tc', 'telefon', 'anne_baba_adi',
  'ihlal_yeri', 'ailevi_durum', 'sosyal_yardim_durumu',
  'egitim_durumu', 'ev_adresi', 'yapilan_islem'
];

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Oturum gerekli.' });
  }
  try {
    req.user = jwt.verify(header.slice(7), JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Geçersiz veya süresi dolmuş oturum.' });
  }
}

function isAdmin(user) {
  return user?.role === 'admin';
}

function pickRecordFields(body) {
  const clean = {};
  for (const f of ALLOWED_RECORD_FIELDS) {
    if (body[f] !== undefined) {
      clean[f] = typeof body[f] === 'string' ? body[f].trim() : body[f];
    }
  }
  return clean;
}

// ==================== AUTH ====================

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: 'Kullanıcı adı ve şifre zorunludur.' });
    }
    const user = await store.findUserByUsername(username);
    if (!user || !bcrypt.compareSync(password, user.password)) {
      return res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
    }

    const payload = { id: user.id, username: user.username, name: user.name, role: user.role, kurum: user.kurum };
    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, user: payload });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/meta', authMiddleware, (req, res) => {
  const admin = isAdmin(req.user);
  res.json({
    user: req.user,
    isAdmin: admin,
    userKurum: req.user.kurum,
    kurumlar: admin ? KURUMLAR : KURUMLAR.filter(k => k.key === req.user.kurum),
    allKurumlar: KURUMLAR,
    storage: store.usePostgres ? 'postgres' : 'json'
  });
});

// ==================== KAYITLAR ====================

app.get('/api/kayitlar', authMiddleware, async (req, res) => {
  try {
    const admin = isAdmin(req.user);
    let kurum = null;
    if (!admin) {
      kurum = req.user.kurum;
    } else if (req.query.kurum && VALID_KURUM_KEYS.includes(req.query.kurum)) {
      kurum = req.query.kurum;
    }
    const rows = await store.listKayitlar({ kurum });
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/kayitlar', authMiddleware, async (req, res) => {
  try {
    const admin = isAdmin(req.user);
    const isBatch = Array.isArray(req.body);
    const items = isBatch ? req.body : [req.body];

    if (items.length === 0) {
      return res.status(400).json({ error: 'Kaydedilecek satır bulunamadı.' });
    }

    const now = new Date().toISOString();
    const toCreate = [];

    for (const item of items) {
      const fields = pickRecordFields(item || {});
      if (!fields.ad_soyad) {
        return res.status(400).json({ error: 'Ad Soyad alanı zorunludur.' });
      }
      const targetKurum = admin && VALID_KURUM_KEYS.includes(item.kurum) ? item.kurum : req.user.kurum;
      if (!VALID_KURUM_KEYS.includes(targetKurum)) {
        return res.status(400).json({ error: 'Geçerli bir kurum seçilmelidir.' });
      }
      toCreate.push({
        id: uuidv4(),
        kurum: targetKurum,
        ...fields,
        created_by: req.user.name || req.user.username,
        created_by_id: req.user.id,
        created_at: now,
        updated_at: now
      });
    }

    const created = await store.insertKayitlar(toCreate);
    res.json(isBatch ? created : created[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/kayitlar/:id', authMiddleware, async (req, res) => {
  try {
    const existing = await store.getKayitById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Kayıt bulunamadı.' });

    if (!isAdmin(req.user) && existing.kurum !== req.user.kurum) {
      return res.status(403).json({ error: 'Başka bir kuruma ait kaydı düzenleyemezsiniz.' });
    }

    const updates = pickRecordFields(req.body || {});
    const updated = await store.updateKayit(req.params.id, updates);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/kayitlar/:id', authMiddleware, async (req, res) => {
  try {
    const existing = await store.getKayitById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Kayıt bulunamadı.' });

    if (!isAdmin(req.user) && existing.kurum !== req.user.kurum) {
      return res.status(403).json({ error: 'Başka bir kuruma ait kaydı silemezsiniz.' });
    }

    await store.deleteKayit(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== İSTEKLER ====================

app.get('/api/istekler', authMiddleware, async (req, res) => {
  try {
    const admin = isAdmin(req.user);
    let kurum = null;
    if (!admin) {
      kurum = req.user.kurum;
    } else if (req.query.kurum && VALID_KURUM_KEYS.includes(req.query.kurum)) {
      kurum = req.query.kurum;
    }
    const list = await store.listIstekler({ kurum, durum: req.query.durum });
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/istekler', authMiddleware, async (req, res) => {
  try {
    const { istek_turu, konu, aciklama, ilgili_kisi, kayit_id, kurum } = req.body || {};
    if (!konu || !String(konu).trim()) {
      return res.status(400).json({ error: 'İstek konusu zorunludur.' });
    }

    const admin = isAdmin(req.user);
    const targetKurum = admin && VALID_KURUM_KEYS.includes(kurum) ? kurum : req.user.kurum;
    if (!VALID_KURUM_KEYS.includes(targetKurum)) {
      return res.status(400).json({ error: 'Geçerli bir kurum seçilmelidir.' });
    }

    const item = await store.insertIstek({
      id: uuidv4(),
      kurum: targetKurum,
      kayit_id: kayit_id || null,
      istek_turu: String(istek_turu || 'Genel Talep').trim(),
      konu: String(konu).trim(),
      aciklama: String(aciklama || '').trim(),
      ilgili_kisi: String(ilgili_kisi || '').trim(),
      durum: 'beklemede',
      admin_notu: '',
      gonderen_id: req.user.id,
      gonderen_ad: req.user.name || req.user.username,
      yanitlayan: '',
      yanit_tarihi: null,
      created_at: new Date().toISOString()
    });

    res.json(item);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/istekler/:id', authMiddleware, async (req, res) => {
  try {
    if (!isAdmin(req.user)) {
      return res.status(403).json({ error: 'İstekleri yalnızca admin yanıtlayabilir.' });
    }
    const existing = await store.getIstekById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'İstek bulunamadı.' });

    const allowed = ['beklemede', 'inceleniyor', 'onaylandi', 'reddedildi', 'tamamlandi'];
    if (req.body.durum && !allowed.includes(req.body.durum)) {
      return res.status(400).json({ error: 'Geçersiz durum.' });
    }

    const updated = await store.updateIstek(req.params.id, {
      durum: req.body.durum || existing.durum,
      admin_notu: req.body.admin_notu !== undefined ? String(req.body.admin_notu).trim() : existing.admin_notu,
      yanitlayan: req.user.name || req.user.username,
      yanit_tarihi: new Date().toISOString()
    });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/istekler/:id', authMiddleware, async (req, res) => {
  try {
    const existing = await store.getIstekById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'İstek bulunamadı.' });

    if (!isAdmin(req.user) && (existing.gonderen_id !== req.user.id || existing.durum !== 'beklemede')) {
      return res.status(403).json({ error: 'Yalnızca beklemedeki kendi isteğinizi silebilirsiniz.' });
    }

    await store.deleteIstek(req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== KULLANICILAR (ADMIN) ====================

app.get('/api/users', authMiddleware, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Yetkisiz erişim.' });
    res.json(await store.listUsers());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', authMiddleware, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Yetkisiz erişim.' });
    const { username, password, name, role, kurum } = req.body || {};
    if (!username || !password || !name) {
      return res.status(400).json({ error: 'Ad, kullanıcı adı ve şifre zorunludur.' });
    }
    const dup = await store.findUserByUsername(username);
    if (dup) return res.status(400).json({ error: 'Bu kullanıcı adı zaten kayıtlı.' });

    const finalRole = role === 'admin' ? 'admin' : 'user';
    const finalKurum = finalRole === 'admin' ? 'all' : (VALID_KURUM_KEYS.includes(kurum) ? kurum : 'emniyet_zabita');

    const safe = await store.createUser({
      id: uuidv4(),
      username: String(username).trim(),
      password: bcrypt.hashSync(password, 10),
      name: String(name).trim(),
      role: finalRole,
      kurum: finalKurum,
      created_at: new Date().toISOString()
    });
    res.json(safe);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', authMiddleware, async (req, res) => {
  try {
    if (!isAdmin(req.user)) return res.status(403).json({ error: 'Yetkisiz erişim.' });
    if (req.params.id === req.user.id || req.params.id === 'usr-admin') {
      return res.status(400).json({ error: 'Ana admin hesabı silinemez.' });
    }
    const ok = await store.deleteUser(req.params.id);
    if (!ok) return res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (req, res) => res.json({ ok: true, storage: store.usePostgres ? 'postgres' : 'json' }));

store.initStore()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Kurumlar Arası Takip Sistemi http://localhost:${PORT} adresinde çalışıyor.`);
    });
  })
  .catch((err) => {
    console.error('Veritabanı başlatılamadı:', err);
    process.exit(1);
  });
