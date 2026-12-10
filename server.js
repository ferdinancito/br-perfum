const express = require('express');
const path = require('path');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { readDb, writeDb, nextId } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';
const SESSION_SECRET = process.env.SESSION_SECRET || 'cambia-este-secreto';

app.use(express.json({ limit: '1mb' }));
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

function ensureAdmin() {
  const db = readDb();
  if (!db.admin || !db.admin.username) {
    db.admin = { username: ADMIN_USER, passwordHash: '' };
  }
  if (!db.admin.passwordHash) {
    db.admin.username = ADMIN_USER;
    db.admin.passwordHash = bcrypt.hashSync(ADMIN_PASS, 10);
    writeDb(db);
    console.log(`[admin] usuario: ${db.admin.username} / password: ${ADMIN_PASS}`);
  }
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  return res.status(401).json({ error: 'No autorizado' });
}

function safeProduct(p) {
  return {
    id: p.id,
    name: p.name,
    brand: p.brand,
    price: Number(p.price),
    stock: Number(p.stock),
    description: p.description || '',
    image: p.image || '',
    active: !!p.active
  };
}

function pushEvent(db, event) {
  if (!Array.isArray(db.events)) db.events = [];
  db.events.unshift({
    id: nextId('e', db.events),
    at: new Date().toISOString(),
    ...event
  });
  if (db.events.length > 200) db.events = db.events.slice(0, 200);
}

function parsePrice(v) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

function parseStock(v) {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 ? n : null;
}

// Public API
app.get('/api/products', (req, res) => {
  const db = readDb();
  const products = db.products.filter((p) => p.active).map(safeProduct);
  res.json(products);
});

app.post('/api/events', (req, res) => {
  const { type, productId, productName, qty } = req.body || {};
  const allowed = ['add_to_cart'];
  if (!allowed.includes(type)) return res.status(400).json({ error: 'Tipo inválido' });
  const db = readDb();
  pushEvent(db, {
    type,
    productId: String(productId || ''),
    productName: String(productName || '').slice(0, 120),
    qty: Math.max(1, Number(qty) || 1)
  });
  writeDb(db);
  res.json({ ok: true });
});

app.get('/api/products/:id', (req, res) => {
  const db = readDb();
  const p = db.products.find((x) => x.id === req.params.id && x.active);
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json(safeProduct(p));
});

app.post('/api/orders', (req, res) => {
  const { customer, phone, email, address, items } = req.body || {};
  if (!customer || !String(customer).trim()) {
    return res.status(400).json({ error: 'El nombre es obligatorio' });
  }
  if (!phone || !String(phone).trim()) {
    return res.status(400).json({ error: 'El teléfono es obligatorio' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'El carrito está vacío' });
  }

  const db = readDb();
  const normalized = [];
  for (const it of items) {
    const qty = Number(it.qty);
    if (!it.productId || !Number.isInteger(qty) || qty <= 0) {
      return res.status(400).json({ error: 'Item de carrito inválido' });
    }
    const product = db.products.find((p) => p.id === it.productId && p.active);
    if (!product) {
      return res.status(400).json({ error: `Producto no disponible (${it.productId})` });
    }
    if (Number(product.stock) < qty) {
      return res.status(400).json({ error: `Stock insuficiente para ${product.name}` });
    }
    normalized.push({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      qty
    });
  }

  // descontar stock
  for (const it of normalized) {
    const product = db.products.find((p) => p.id === it.productId);
    product.stock = Number(product.stock) - it.qty;
  }

  const total = normalized.reduce((sum, it) => sum + it.price * it.qty, 0);
  const order = {
    id: nextId('o', db.orders),
    customer: String(customer).trim(),
    phone: String(phone).trim(),
    email: String(email || '').trim(),
    address: String(address || '').trim(),
    items: normalized,
    total,
    status: 'pendiente',
    createdAt: new Date().toISOString()
  };
  db.orders.unshift(order);
  pushEvent(db, {
    type: 'new_order',
    productName: `${order.customer} · ${order.items.length} item(s)`,
    qty: 1,
    orderId: order.id,
    total: order.total
  });
  writeDb(db);
  res.status(201).json({ ok: true, order });
});

// Admin auth
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  const db = readDb();
  const okUser = String(username || '') === String(db.admin.username);
  const okPass = okUser && bcrypt.compareSync(String(password || ''), db.admin.passwordHash);
  if (!okPass) return res.status(401).json({ error: 'Credenciales inválidas' });
  req.session.admin = { username: db.admin.username };
  res.json({ ok: true, username: db.admin.username });
});

app.post('/api/admin/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

app.get('/api/admin/me', (req, res) => {
  if (req.session && req.session.admin) {
    return res.json({ authenticated: true, username: req.session.admin.username });
  }
  res.json({ authenticated: false });
});

// Admin sync from Torres
app.post('/api/admin/sync-torres', requireAdmin, async (req, res) => {
  try {
    const all = [];
    let page = 0;
    while (page < 30) {
      const url = `https://hydphhaupmzzsxcpuinx.supabase.co/functions/v1/store-api/catalog?page=${page}&limit=50&sort=name&priceRange=all&availableOnly=false&category=Tester`;
      const r = await fetch(url);
      if (!r.ok) throw new Error(`Error al consultar Torres (HTTP ${r.status})`);
      const j = await r.json();
      const items = Array.isArray(j.items) ? j.items : [];
      if (items.length === 0) break;
      all.push(...items);
      if (items.length < 50) break;
      page++;
    }

    const db = readDb();
    const byId = new Map(db.products.map((p) => [p.id, p]));
    let created = 0;
    let updated = 0;

    for (const it of all) {
      const size = it.sizeMl ? `${it.sizeMl} ml` : '';
      const gender = it.gender ? (it.gender.charAt(0).toUpperCase() + it.gender.slice(1)) : '';
      const parts = [];
      if (size) parts.push(size);
      if (gender) parts.push(gender);
      const descBase = (it.description || '').trim();
      const desc = parts.length ? `${descBase}${descBase ? ' · ' : ''}${parts.join(' · ')}` : descBase;
      const name = size ? `${it.name} ${size}` : it.name;
      const price = Number(it.priceClp || 0) + 20000;
      const stock = Number(it.availableQty || 0);
      const image = it.imageUrl || '';
      const brand = it.brand || 'BR Atelier Essence';
      const id = it.sku || '';

      if (!id) continue;
      const existing = byId.get(id);
      if (existing) {
        existing.name = name;
        existing.brand = brand;
        existing.price = price;
        existing.stock = stock;
        existing.description = desc;
        existing.image = image;
        // preserve existing.active
        updated++;
      } else {
        db.products.push({
          id,
          name,
          brand,
          price,
          stock,
          description: desc,
          image,
          active: true
        });
        created++;
      }
    }

    writeDb(db);
    res.json({ ok: true, total: all.length, created, updated });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message || 'No se pudo sincronizar' });
  }
});

// Admin products
app.get('/api/admin/products', requireAdmin, (req, res) => {
  const db = readDb();
  res.json(db.products.map(safeProduct));
});

app.post('/api/admin/products', requireAdmin, (req, res) => {
  const { name, brand, price, stock, description, image, active } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: 'Nombre requerido' });
  const pPrice = parsePrice(price);
  const pStock = parseStock(stock);
  if (pPrice === null) return res.status(400).json({ error: 'Precio inválido' });
  if (pStock === null) return res.status(400).json({ error: 'Stock inválido' });

  const db = readDb();
  const product = {
    id: nextId('p', db.products),
    name: String(name).trim(),
    brand: String(brand || 'BR Atelier Essence').trim(),
    price: pPrice,
    stock: pStock,
    description: String(description || '').trim(),
    image: String(image || '').trim(),
    active: active !== false
  };
  db.products.unshift(product);
  writeDb(db);
  res.status(201).json(safeProduct(product));
});

app.put('/api/admin/products/:id', requireAdmin, (req, res) => {
  const db = readDb();
  const product = db.products.find((p) => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Producto no encontrado' });

  const { name, brand, price, stock, description, image, active } = req.body || {};
  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ error: 'Nombre requerido' });
    product.name = String(name).trim();
  }
  if (brand !== undefined) product.brand = String(brand).trim();
  if (price !== undefined) {
    const pPrice = parsePrice(price);
    if (pPrice === null) return res.status(400).json({ error: 'Precio inválido' });
    product.price = pPrice;
  }
  if (stock !== undefined) {
    const pStock = parseStock(stock);
    if (pStock === null) return res.status(400).json({ error: 'Stock inválido' });
    product.stock = pStock;
  }
  if (description !== undefined) product.description = String(description).trim();
  if (image !== undefined) product.image = String(image).trim();
  if (active !== undefined) product.active = !!active;

  writeDb(db);
  res.json(safeProduct(product));
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  const db = readDb();
  const idx = db.products.findIndex((p) => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Producto no encontrado' });
  // soft delete: desactivar
  db.products[idx].active = false;
  writeDb(db);
  res.json({ ok: true });
});

// Admin orders
app.get('/api/admin/orders', requireAdmin, (req, res) => {
  const db = readDb();
  res.json(db.orders);
});

app.get('/api/admin/events', requireAdmin, (req, res) => {
  const db = readDb();
  res.json((db.events || []).slice(0, 100));
});

app.put('/api/admin/orders/:id', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  const allowed = ['pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado'];
  if (!allowed.includes(status)) return res.status(400).json({ error: 'Estado inválido' });
  const db = readDb();
  const order = db.orders.find((o) => o.id === req.params.id);
  if (!order) return res.status(404).json({ error: 'Pedido no encontrado' });

  // si se cancela un pedido que no estaba cancelado, devolver stock
  if (status === 'cancelado' && order.status !== 'cancelado') {
    for (const it of order.items) {
      const product = db.products.find((p) => p.id === it.productId);
      if (product) product.stock = Number(product.stock) + Number(it.qty);
    }
  }
  // si se reactiva un pedido cancelado, volver a descontar stock (si hay)
  if (order.status === 'cancelado' && status !== 'cancelado') {
    for (const it of order.items) {
      const product = db.products.find((p) => p.id === it.productId);
      if (!product || Number(product.stock) < Number(it.qty)) {
        return res.status(400).json({ error: `No hay stock para reactivar (${it.name})` });
      }
    }
    for (const it of order.items) {
      const product = db.products.find((p) => p.id === it.productId);
      product.stock = Number(product.stock) - Number(it.qty);
    }
  }

  order.status = status;
  writeDb(db);
  res.json(order);
});

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

ensureAdmin();
app.listen(PORT, () => {
  console.log(`Servidor listo en http://localhost:${PORT}`);
  console.log(`Admin: http://localhost:${PORT}/admin`);
});
