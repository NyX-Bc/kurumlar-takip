const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function createSeedData() {
  const adminHash = bcrypt.hashSync('admin123', 10);
  const userHash = bcrypt.hashSync('123456', 10);
  const now = new Date().toISOString();

  return {
    users: [
      {
        id: 'usr-admin',
        username: 'admin',
        password: adminHash,
        name: 'Sistem Yöneticisi',
        role: 'admin',
        kurum: 'all',
        created_at: now
      },
      {
        id: 'usr-emniyet',
        username: 'emniyet',
        password: userHash,
        name: 'Emniyet / Zabıta Kullanıcısı',
        role: 'user',
        kurum: 'emniyet_zabita',
        created_at: now
      },
      {
        id: 'usr-aile',
        username: 'aile',
        password: userHash,
        name: 'Aile ve Sosyal Politikalar Kullanıcısı',
        role: 'user',
        kurum: 'aile_sosyal',
        created_at: now
      },
      {
        id: 'usr-sosyal',
        username: 'sosyal',
        password: userHash,
        name: 'Sosyal Hizmetler Kullanıcısı',
        role: 'user',
        kurum: 'sosyal_hizmetler',
        created_at: now
      },
      {
        id: 'usr-meb',
        username: 'meb',
        password: userHash,
        name: 'Milli Eğitim Kullanıcısı',
        role: 'user',
        kurum: 'milli_egitim',
        created_at: now
      }
    ],
    kayitlar: [],
    istekler: []
  };
}

function loadDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const seed = createSeedData();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.users)) parsed.users = createSeedData().users;
    if (!Array.isArray(parsed.kayitlar)) parsed.kayitlar = [];
    if (!Array.isArray(parsed.istekler)) parsed.istekler = [];
    return parsed;
  } catch (err) {
    const seed = createSeedData();
    fs.writeFileSync(DB_FILE, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

function saveDb(db) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}

module.exports = { loadDb, saveDb };
