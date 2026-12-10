const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SEED_PATH = path.join(DATA_DIR, 'seed.json');

const DEFAULT_DB = {
  products: [
    {
      id: 'p1',
      name: 'Perfume Ejemplo 1',
      brand: 'BR Atelier Essence',
      price: 29990,
      stock: 10,
      description: 'Fragancia elegante y duradera. Edita este producto desde el panel admin.',
      image: 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80',
      active: true
    },
    {
      id: 'p2',
      name: 'Perfume Ejemplo 2',
      brand: 'BR Atelier Essence',
      price: 34990,
      stock: 5,
      description: 'Notas frescas y sofisticadas. Edita este producto desde el panel admin.',
      image: 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
      active: true
    },
    {
      id: 'p3',
      name: 'Perfume Ejemplo 3',
      brand: 'BR Atelier Essence',
      price: 25990,
      stock: 8,
      description: 'Aroma intenso para ocasiones especiales. Edita este producto desde el panel admin.',
      image: 'https://images.unsplash.com/photo-1523293182086-7651a899d37f?auto=format&fit=crop&w=800&q=80',
      active: true
    }
  ],
  orders: [],
  admin: {
    username: 'admin',
    // se genera al iniciar el servidor si está vacío (password por defecto: admin123)
    passwordHash: ''
  }
};

function ensureDb() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) {
    if (fs.existsSync(SEED_PATH)) {
      fs.copyFileSync(SEED_PATH, DB_PATH);
      return;
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(DEFAULT_DB, null, 2), 'utf8');
  }
}

function readDb() {
  ensureDb();
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  return JSON.parse(raw);
}

function writeDb(data) {
  ensureDb();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, DB_PATH);
}

function nextId(prefix, items) {
  const n = items.reduce((max, it) => {
    const m = String(it.id || '').match(/(\d+)$/);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
  return prefix + (n + 1);
}

module.exports = { readDb, writeDb, nextId, DB_PATH };
