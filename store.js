const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

const usePostgres = Boolean(process.env.DATABASE_URL);
let pool = null;

if (usePostgres) {
  pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.PGSSL === 'false' ? false : { rejectUnauthorized: false }
  });
}

function createSeedUsers() {
  const now = new Date().toISOString();

  return [
    { id: 'usr-admin', username: 'Adminsbb', password: bcrypt.hashSync('Sbb05454', 10), name: 'Sistem Yöneticisi', role: 'admin', kurum: 'all', created_at: now },
    { id: 'usr-zabita', username: 'Zabitasbb', password: bcrypt.hashSync('zabitasakarya5454', 10), name: 'Büyükşehir Zabıta', role: 'user', kurum: 'emniyet_zabita', created_at: now },
    { id: 'usr-emniyet', username: 'Emniyet', password: bcrypt.hashSync('Emniyetsakarya054', 10), name: 'İl Emniyet Müdürlüğü', role: 'user', kurum: 'emniyet_zabita', created_at: now },
    { id: 'usr-aile', username: 'Ailesosyal', password: bcrypt.hashSync('Ailesosyal054', 10), name: 'Aile ve Sosyal Politikalar', role: 'user', kurum: 'aile_sosyal', created_at: now },
    { id: 'usr-sosyal', username: 'Sosyalhizmet', password: bcrypt.hashSync('Sbbsosyal054', 10), name: 'Sosyal Hizmetler Dairesi', role: 'user', kurum: 'sosyal_hizmetler', created_at: now },
    { id: 'usr-meb', username: 'Meb', password: bcrypt.hashSync('Meb054', 10), name: 'Milli Eğitim Müdürlüğü', role: 'user', kurum: 'milli_egitim', created_at: now }
  ];
}

// ==================== JSON FALLBACK ====================

function loadJson() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const seed = { users: createSeedUsers(), kayitlar: [], istekler: [], logs: [], settings: {} };
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  if (!Array.isArray(parsed.users)) parsed.users = createSeedUsers();
  if (!Array.isArray(parsed.kayitlar)) parsed.kayitlar = [];
  if (!Array.isArray(parsed.istekler)) parsed.istekler = [];
  if (!Array.isArray(parsed.logs)) parsed.logs = [];
  if (!parsed.settings || typeof parsed.settings !== 'object') parsed.settings = {};
  return parsed;
}

function saveJson(db) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

// ==================== INIT ====================

async function initStore() {
  if (!usePostgres) {
    loadJson();
    console.log('Depolama modu: Yerel JSON (data/db.json)');
    return;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kt_users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      kurum TEXT NOT NULL DEFAULT 'emniyet_zabita',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kt_kayitlar (
      id TEXT PRIMARY KEY,
      kurum TEXT NOT NULL,
      ad_soyad TEXT NOT NULL,
      dogum_tarihi TEXT DEFAULT '',
      tc TEXT DEFAULT '',
      telefon TEXT DEFAULT '',
      anne_baba_adi TEXT DEFAULT '',
      ihlal_yeri TEXT DEFAULT '',
      ihlal_tarihi TEXT DEFAULT '',
      ailevi_durum TEXT DEFAULT '',
      sosyal_yardim_durumu TEXT DEFAULT '',
      egitim_durumu TEXT DEFAULT '',
      ev_adresi TEXT DEFAULT '',
      yapilan_islem TEXT DEFAULT '',
      anket JSONB DEFAULT '{}'::jsonb,
      created_by TEXT DEFAULT '',
      created_by_id TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  // Safe migration for existing databases
  await pool.query(`ALTER TABLE kt_kayitlar ADD COLUMN IF NOT EXISTS ihlal_tarihi TEXT DEFAULT ''`);
  await pool.query(`ALTER TABLE kt_kayitlar ADD COLUMN IF NOT EXISTS anket JSONB DEFAULT '{}'::jsonb`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kt_istekler (
      id TEXT PRIMARY KEY,
      kurum TEXT NOT NULL,
      kayit_id TEXT,
      istek_turu TEXT DEFAULT 'Genel Talep',
      konu TEXT NOT NULL,
      aciklama TEXT DEFAULT '',
      ilgili_kisi TEXT DEFAULT '',
      durum TEXT DEFAULT 'beklemede',
      admin_notu TEXT DEFAULT '',
      gonderen_id TEXT DEFAULT '',
      gonderen_ad TEXT DEFAULT '',
      yanitlayan TEXT DEFAULT '',
      yanit_tarihi TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kt_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT DEFAULT '',
      user_name TEXT DEFAULT '',
      user_role TEXT DEFAULT '',
      kurum TEXT DEFAULT '',
      action TEXT NOT NULL,
      detail TEXT DEFAULT '',
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS kt_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  const { rows } = await pool.query('SELECT COUNT(*)::int AS cnt FROM kt_users');
  if (rows[0].cnt === 0) {
    for (const u of createSeedUsers()) {
      await pool.query(
        `INSERT INTO kt_users (id, username, password, name, role, kurum, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (id) DO NOTHING`,
        [u.id, u.username, u.password, u.name, u.role, u.kurum, u.created_at]
      );
    }
  }

  // One-time migration: update to SBB official 6 accounts (Zabitasbb, Emniyet, Ailesosyal, Sosyalhizmet, Meb, Adminsbb)
  const v3Mig = await getSetting('passwords_v3_sbb_migrated');
  if (!v3Mig) {
    for (const u of createSeedUsers()) {
      await pool.query(
        `INSERT INTO kt_users (id, username, password, name, role, kurum, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET
           username = EXCLUDED.username,
           password = EXCLUDED.password,
           name = EXCLUDED.name,
           role = EXCLUDED.role,
           kurum = EXCLUDED.kurum`,
        [u.id, u.username, u.password, u.name, u.role, u.kurum, u.created_at]
      );
    }
    await setSetting('passwords_v3_sbb_migrated', { done: true, at: new Date().toISOString() });
  }
  console.log('Depolama modu: PostgreSQL (kalıcı veritabanı aktif)');
}

// ==================== SETTINGS ====================

async function getSetting(key) {
  if (!usePostgres) {
    return loadJson().settings[key] || null;
  }
  const { rows } = await pool.query('SELECT value FROM kt_settings WHERE key = $1 LIMIT 1', [key]);
  return rows[0]?.value || null;
}

async function setSetting(key, value) {
  if (!usePostgres) {
    const db = loadJson();
    db.settings[key] = value;
    saveJson(db);
    return value;
  }
  await pool.query(
    `INSERT INTO kt_settings (key, value, updated_at)
     VALUES ($1, $2::jsonb, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [key, JSON.stringify(value)]
  );
  return value;
}

// ==================== LOGS ====================

async function addLog(entry) {
  if (!usePostgres) {
    const db = loadJson();
    db.logs.unshift(entry);
    if (db.logs.length > 1000) db.logs = db.logs.slice(0, 1000);
    saveJson(db);
    return entry;
  }
  await pool.query(
    `INSERT INTO kt_logs (id, user_id, user_name, user_role, kurum, action, detail, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [entry.id, entry.user_id || '', entry.user_name || '', entry.user_role || '', entry.kurum || '', entry.action, entry.detail || '', entry.created_at]
  );
  return entry;
}

async function listLogs({ limit = 200, kurum, action } = {}) {
  if (!usePostgres) {
    let list = loadJson().logs;
    if (kurum && kurum !== 'all') list = list.filter(l => l.kurum === kurum);
    if (action && action !== 'all') list = list.filter(l => l.action === action);
    return list.slice(0, limit);
  }
  const conds = [];
  const vals = [];
  if (kurum && kurum !== 'all') {
    vals.push(kurum);
    conds.push(`kurum = $${vals.length}`);
  }
  if (action && action !== 'all') {
    vals.push(action);
    conds.push(`action = $${vals.length}`);
  }
  vals.push(limit);
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { rows } = await pool.query(
    `SELECT * FROM kt_logs ${where} ORDER BY created_at DESC LIMIT $${vals.length}`,
    vals
  );
  return rows;
}

// ==================== USERS ====================

async function findUserByUsername(username) {
  const uname = String(username).trim().toLowerCase();
  if (!usePostgres) {
    return loadJson().users.find(u => u.username.toLowerCase() === uname) || null;
  }
  const { rows } = await pool.query('SELECT * FROM kt_users WHERE LOWER(username) = $1 LIMIT 1', [uname]);
  return rows[0] || null;
}

async function listUsers() {
  if (!usePostgres) {
    return loadJson().users.map(({ password, ...u }) => u);
  }
  const { rows } = await pool.query('SELECT id, username, name, role, kurum, created_at FROM kt_users ORDER BY created_at ASC');
  return rows;
}

async function createUser(user) {
  if (!usePostgres) {
    const db = loadJson();
    db.users.push(user);
    saveJson(db);
    const { password, ...safe } = user;
    return safe;
  }
  const { rows } = await pool.query(
    `INSERT INTO kt_users (id, username, password, name, role, kurum, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, username, name, role, kurum, created_at`,
    [user.id, user.username, user.password, user.name, user.role, user.kurum, user.created_at]
  );
  return rows[0];
}

async function deleteUser(id) {
  if (!usePostgres) {
    const db = loadJson();
    const idx = db.users.findIndex(u => u.id === id);
    if (idx === -1) return false;
    db.users.splice(idx, 1);
    saveJson(db);
    return true;
  }
  const res = await pool.query('DELETE FROM kt_users WHERE id = $1', [id]);
  return res.rowCount > 0;
}

// ==================== KAYITLAR ====================

async function listKayitlar({ kurum } = {}) {
  if (!usePostgres) {
    let rows = loadJson().kayitlar;
    if (kurum) rows = rows.filter(r => r.kurum === kurum);
    return [...rows].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  if (kurum) {
    const { rows } = await pool.query('SELECT * FROM kt_kayitlar WHERE kurum = $1 ORDER BY created_at DESC', [kurum]);
    return rows;
  }
  const { rows } = await pool.query('SELECT * FROM kt_kayitlar ORDER BY created_at DESC');
  return rows;
}

async function getKayitById(id) {
  if (!usePostgres) {
    return loadJson().kayitlar.find(r => r.id === id) || null;
  }
  const { rows } = await pool.query('SELECT * FROM kt_kayitlar WHERE id = $1 LIMIT 1', [id]);
  return rows[0] || null;
}

async function insertKayitlar(records) {
  if (!usePostgres) {
    const db = loadJson();
    db.kayitlar.push(...records);
    saveJson(db);
    return records;
  }
  const inserted = [];
  for (const r of records) {
    const { rows } = await pool.query(
      `INSERT INTO kt_kayitlar (
        id, kurum, ad_soyad, dogum_tarihi, tc, telefon, anne_baba_adi,
        ihlal_yeri, ihlal_tarihi, ailevi_durum, sosyal_yardim_durumu, egitim_durumu,
        ev_adresi, yapilan_islem, anket, created_by, created_by_id, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb,$16,$17,$18,$19)
      RETURNING *`,
      [
        r.id, r.kurum, r.ad_soyad, r.dogum_tarihi || '', r.tc || '', r.telefon || '',
        r.anne_baba_adi || '', r.ihlal_yeri || '', r.ihlal_tarihi || '', r.ailevi_durum || '',
        r.sosyal_yardim_durumu || '', r.egitim_durumu || '', r.ev_adresi || '',
        r.yapilan_islem || '', JSON.stringify(r.anket || {}), r.created_by || '', r.created_by_id || '',
        r.created_at, r.updated_at
      ]
    );
    inserted.push(rows[0]);
  }
  return inserted;
}

async function updateKayit(id, updates) {
  const now = new Date().toISOString();
  if (!usePostgres) {
    const db = loadJson();
    const idx = db.kayitlar.findIndex(r => r.id === id);
    if (idx === -1) return null;
    db.kayitlar[idx] = { ...db.kayitlar[idx], ...updates, updated_at: now };
    saveJson(db);
    return db.kayitlar[idx];
  }
  const keys = Object.keys(updates);
  const sets = keys.map((k, i) => k === 'anket' ? `${k} = $${i + 1}::jsonb` : `${k} = $${i + 1}`);
  sets.push(`updated_at = $${keys.length + 1}`);
  const vals = [...keys.map(k => k === 'anket' ? JSON.stringify(updates[k] || {}) : updates[k]), now, id];
  const { rows } = await pool.query(
    `UPDATE kt_kayitlar SET ${sets.join(', ')} WHERE id = $${keys.length + 2} RETURNING *`,
    vals
  );
  return rows[0] || null;
}

async function deleteKayit(id) {
  if (!usePostgres) {
    const db = loadJson();
    const idx = db.kayitlar.findIndex(r => r.id === id);
    if (idx === -1) return false;
    db.kayitlar.splice(idx, 1);
    saveJson(db);
    return true;
  }
  const res = await pool.query('DELETE FROM kt_kayitlar WHERE id = $1', [id]);
  return res.rowCount > 0;
}

// ==================== İSTEKLER ====================

async function listIstekler({ kurum, durum } = {}) {
  if (!usePostgres) {
    let list = loadJson().istekler;
    if (kurum) list = list.filter(i => i.kurum === kurum);
    if (durum && durum !== 'all') list = list.filter(i => i.durum === durum);
    return [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  }
  const conds = [];
  const vals = [];
  if (kurum) {
    vals.push(kurum);
    conds.push(`kurum = $${vals.length}`);
  }
  if (durum && durum !== 'all') {
    vals.push(durum);
    conds.push(`durum = $${vals.length}`);
  }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
  const { rows } = await pool.query(`SELECT * FROM kt_istekler ${where} ORDER BY created_at DESC`, vals);
  return rows;
}

async function getIstekById(id) {
  if (!usePostgres) {
    return loadJson().istekler.find(i => i.id === id) || null;
  }
  const { rows } = await pool.query('SELECT * FROM kt_istekler WHERE id = $1 LIMIT 1', [id]);
  return rows[0] || null;
}

async function insertIstek(item) {
  if (!usePostgres) {
    const db = loadJson();
    db.istekler.push(item);
    saveJson(db);
    return item;
  }
  const { rows } = await pool.query(
    `INSERT INTO kt_istekler (
      id, kurum, kayit_id, istek_turu, konu, aciklama, ilgili_kisi,
      durum, admin_notu, gonderen_id, gonderen_ad, yanitlayan, yanit_tarihi, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
    RETURNING *`,
    [
      item.id, item.kurum, item.kayit_id, item.istek_turu, item.konu,
      item.aciklama, item.ilgili_kisi, item.durum, item.admin_notu,
      item.gonderen_id, item.gonderen_ad, item.yanitlayan, item.yanit_tarihi, item.created_at
    ]
  );
  return rows[0];
}

async function updateIstek(id, { durum, admin_notu, yanitlayan, yanit_tarihi }) {
  if (!usePostgres) {
    const db = loadJson();
    const idx = db.istekler.findIndex(i => i.id === id);
    if (idx === -1) return null;
    db.istekler[idx] = { ...db.istekler[idx], durum, admin_notu, yanitlayan, yanit_tarihi };
    saveJson(db);
    return db.istekler[idx];
  }
  const { rows } = await pool.query(
    `UPDATE kt_istekler
     SET durum = $1, admin_notu = $2, yanitlayan = $3, yanit_tarihi = $4
     WHERE id = $5 RETURNING *`,
    [durum, admin_notu, yanitlayan, yanit_tarihi, id]
  );
  return rows[0] || null;
}

async function deleteIstek(id) {
  if (!usePostgres) {
    const db = loadJson();
    const idx = db.istekler.findIndex(i => i.id === id);
    if (idx === -1) return false;
    db.istekler.splice(idx, 1);
    saveJson(db);
    return true;
  }
  const res = await pool.query('DELETE FROM kt_istekler WHERE id = $1', [id]);
  return res.rowCount > 0;
}

module.exports = {
  usePostgres,
  initStore,
  getSetting,
  setSetting,
  addLog,
  listLogs,
  findUserByUsername,
  listUsers,
  createUser,
  deleteUser,
  listKayitlar,
  getKayitById,
  insertKayitlar,
  updateKayit,
  deleteKayit,
  listIstekler,
  getIstekById,
  insertIstek,
  updateIstek,
  deleteIstek
};
