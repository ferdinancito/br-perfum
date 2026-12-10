(() => {
  const $ = (id) => document.getElementById(id);
  const loginView = $('loginView');
  const dashboardView = $('dashboardView');
  const logoutBtn = $('logoutBtn');
  const loginError = $('loginError');
  const productsTableBody = $('productsTableBody');
  const ordersTableBody = $('ordersTableBody');
  const productFormWrap = $('productFormWrap');
  const productForm = $('productForm');
  const productFormError = $('productFormError');

  let products = [];
  let orders = [];
  let events = [];
  let lastSeenEventId = null;

  const fmt = (n) =>
    new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(Number(n) || 0);

  const fmtDate = (iso) => {
    if (!iso) return '-';
    try { return new Date(iso).toLocaleString('es-CL'); } catch { return iso; }
  };

  function escapeHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  async function api(url, options = {}) {
    const res = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Error de servidor');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function showDashboard() {
    loginView.classList.add('hidden');
    dashboardView.classList.remove('hidden');
    logoutBtn.classList.remove('hidden');
  }
  function showLogin() {
    dashboardView.classList.add('hidden');
    loginView.classList.remove('hidden');
    logoutBtn.classList.add('hidden');
  }

  async function checkAuth() {
    try {
      const me = await api('/api/admin/me', { method: 'GET', headers: {} });
      if (me.authenticated) {
        showDashboard();
        await loadAll();
      } else {
        showLogin();
      }
    } catch {
      showLogin();
    }
  }

  async function login(e) {
    e.preventDefault();
    loginError.textContent = '';
    const form = e.target;
    const payload = {
      username: form.username.value.trim(),
      password: form.password.value
    };
    try {
      await api('/api/admin/login', { method: 'POST', body: JSON.stringify(payload) });
      form.reset();
      showDashboard();
      await loadAll();
    } catch (err) {
      loginError.textContent = err.message || 'No se pudo iniciar sesión';
    }
  }

  async function logout() {
    try { await api('/api/admin/logout', { method: 'POST' }); } catch {}
    showLogin();
  }

  async function loadAll() {
    await Promise.all([loadProducts(), loadOrders(), loadEvents()]);
  }

  function renderStats() {
    $('statProducts').textContent = String(products.length);
    $('statStock').textContent = String(products.reduce((s, p) => s + Number(p.stock || 0), 0));
    $('statOrders').textContent = String(orders.length);
    $('statPending').textContent = String(orders.filter((o) => o.status === 'pendiente').length);
  }

  async function loadProducts() {
    try {
      products = await api('/api/admin/products', { method: 'GET', headers: {} });
      renderProducts();
      renderStats();
    } catch (err) {
      if (err.status === 401) return showLogin();
      productsTableBody.innerHTML = `<tr><td colspan="5" class="muted">Error al cargar productos.</td></tr>`;
    }
  }

  function renderProducts() {
    if (products.length === 0) {
      productsTableBody.innerHTML = '<tr><td colspan="5" class="muted">No hay productos. Crea el primero.</td></tr>';
      return;
    }
    productsTableBody.innerHTML = products.map((p) => {
      const stockPill = Number(p.stock) <= 0
        ? '<span class="pill off">Sin stock</span>'
        : Number(p.stock) <= 3
          ? `<span class="pill warn">${p.stock} (bajo)</span>`
          : `<span class="pill ok">${p.stock}</span>`;
      const statusPill = p.active ? '<span class="pill ok">Activo</span>' : '<span class="pill off">Oculto</span>';
      const img = p.image || 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=200&q=60';
      return `
        <tr>
          <td>
            <div class="product-cell">
              <img class="thumb" src="${escapeHtml(img)}" alt="" onerror="this.style.visibility='hidden'">
              <div>
                <div class="product-cell-name">${escapeHtml(p.name)}</div>
                <div class="product-cell-meta">${escapeHtml(p.brand || '')} · ID: ${escapeHtml(p.id)}</div>
              </div>
            </div>
          </td>
          <td>${fmt(p.price)}</td>
          <td>${stockPill}</td>
          <td>${statusPill}</td>
          <td>
            <div class="actions">
              <button class="action-btn" data-action="edit" data-id="${escapeHtml(p.id)}">Editar</button>
              <button class="action-btn" data-action="toggle" data-id="${escapeHtml(p.id)}">${p.active ? 'Ocultar' : 'Activar'}</button>
              <button class="action-btn danger" data-action="delete" data-id="${escapeHtml(p.id)}">Eliminar</button>
            </div>
          </td>
        </tr>`;
    }).join('');
  }

  function openProductForm(product = null) {
    productForm.reset();
    productFormError.textContent = '';
    $('productFormTitle').textContent = product ? 'Editar producto' : 'Nuevo producto';
    productForm.elements.id.value = product ? product.id : '';
    productForm.elements.name.value = product ? product.name : '';
    productForm.elements.brand.value = product ? (product.brand || '') : 'BR Atelier Essence';
    productForm.elements.price.value = product ? product.price : '';
    productForm.elements.stock.value = product ? product.stock : '';
    productForm.elements.image.value = product ? (product.image || '') : '';
    productForm.elements.description.value = product ? (product.description || '') : '';
    productForm.elements.active.checked = product ? !!product.active : true;
    productFormWrap.classList.remove('hidden');
    productFormWrap.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function closeProductForm() {
    productForm.reset();
    productForm.elements.id.value = '';
    productFormError.textContent = '';
    productFormWrap.classList.add('hidden');
  }

  async function saveProduct(e) {
    e.preventDefault();
    productFormError.textContent = '';
    const f = productForm.elements;
    const id = f.id.value.trim();
    const payload = {
      name: f.name.value.trim(),
      brand: f.brand.value.trim(),
      price: Number(f.price.value),
      stock: Number(f.stock.value),
      image: f.image.value.trim(),
      description: f.description.value.trim(),
      active: f.active.checked
    };
    const btn = $('saveProductBtn');
    btn.disabled = true;
    btn.textContent = 'Guardando...';
    try {
      if (id) {
        await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/api/admin/products', { method: 'POST', body: JSON.stringify(payload) });
      }
      closeProductForm();
      await loadProducts();
    } catch (err) {
      if (err.status === 401) return showLogin();
      productFormError.textContent = err.message || 'No se pudo guardar';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Guardar producto';
    }
  }

  async function toggleProduct(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    try {
      await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify({ active: !p.active }) });
      await loadProducts();
    } catch (err) {
      if (err.status === 401) return showLogin();
      alert(err.message || 'No se pudo actualizar');
    }
  }

  async function deleteProduct(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    if (!confirm(`¿Eliminar "${p.name}" de la tienda? (Se ocultará del catálogo)`)) return;
    try {
      await api(`/api/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE' });
      await loadProducts();
    } catch (err) {
      if (err.status === 401) return showLogin();
      alert(err.message || 'No se pudo eliminar');
    }
  }

  async function loadOrders() {
    try {
      orders = await api('/api/admin/orders', { method: 'GET', headers: {} });
      renderOrders();
      renderStats();
    } catch (err) {
      if (err.status === 401) return showLogin();
      ordersTableBody.innerHTML = `<tr><td colspan="5" class="muted">Error al cargar pedidos.</td></tr>`;
    }
  }

  function renderOrders() {
    if (orders.length === 0) {
      ordersTableBody.innerHTML = '<tr><td colspan="5" class="muted">No hay pedidos todavía.</td></tr>';
      return;
    }
    ordersTableBody.innerHTML = orders.map((o) => {
      const items = (o.items || []).map((it) => `<div>${escapeHtml(it.name)} x ${Number(it.qty)} (${fmt(it.price)})</div>`).join('');
      const contact = [o.phone, o.email, o.address].filter(Boolean).map(escapeHtml).join('\n');
      const status = o.status || 'pendiente';
      return `
        <tr>
          <td>
            <div class="order-customer">#${escapeHtml(o.id)}</div>
            <div class="order-meta">${escapeHtml(fmtDate(o.createdAt))}</div>
          </td>
          <td>
            <div class="order-customer">${escapeHtml(o.customer || '-')}</div>
            <div class="order-meta">${contact || '-'}</div>
          </td>
          <td><div class="order-items">${items || '-'}</div></td>
          <td><strong>${fmt(o.total)}</strong></td>
          <td>
            <select class="status-select status-${escapeHtml(status)}" data-order-id="${escapeHtml(o.id)}">
              ${['pendiente','confirmado','enviado','entregado','cancelado'].map((s) => `<option value="${s}" ${s===status?'selected':''}>${s}</option>`).join('')}
            </select>
          </td>
        </tr>`;
    }).join('');
  }

  async function updateOrderStatus(orderId, status) {
    try {
      await api(`/api/admin/orders/${encodeURIComponent(orderId)}`, { method: 'PUT', body: JSON.stringify({ status }) });
      await loadOrders();
      await loadProducts(); // stock puede cambiar al cancelar/reactivar
    } catch (err) {
      if (err.status === 401) return showLogin();
      alert(err.message || 'No se pudo actualizar el pedido');
      await loadOrders();
    }
  }

  function eventLabel(type) {
    if (type === 'add_to_cart') return 'Agregó al carrito';
    if (type === 'new_order') return 'Nuevo pedido';
    return type || 'Evento';
  }

  async function loadEvents() {
    try {
      events = await api('/api/admin/events', { method: 'GET', headers: {} });
      renderEvents();
    } catch (err) {
      if (err.status === 401) return showLogin();
      const body = $('activityTableBody');
      if (body) body.innerHTML = `<tr><td colspan="3" class="muted">Error al cargar actividad.</td></tr>`;
    }
  }

  function renderEvents() {
    const body = $('activityTableBody');
    if (!body) return;
    if (!events.length) {
      body.innerHTML = '<tr><td colspan="3" class="muted">Sin actividad todavía.</td></tr>';
      return;
    }
    body.innerHTML = events.map((ev) => {
      let detail = ev.productName ? `${escapeHtml(ev.productName)}${ev.qty && ev.type !== 'new_order' ? ` (x${ev.qty})` : ''}` : '-';
      if (ev.type === 'new_order' && ev.total != null) detail += ` · Total: ${fmt(ev.total)}`;
      return `
        <tr>
          <td>${escapeHtml(fmtDate(ev.at))}</td>
          <td><span class="pill ${ev.type === 'new_order' ? 'ok' : ''}">${escapeHtml(eventLabel(ev.type))}</span></td>
          <td>${detail}</td>
        </tr>`;
    }).join('');

    // badge for new events
    const badge = $('activityBadge');
    if (badge) {
      if (lastSeenEventId === null) {
        lastSeenEventId = events[0]?.id || null;
        badge.classList.add('hidden');
      } else {
        const idx = events.findIndex(e => e.id === lastSeenEventId);
        const newCount = idx === -1 ? events.length : idx;
        if (newCount > 0) {
          badge.textContent = String(newCount);
          badge.classList.remove('hidden');
        } else {
          badge.classList.add('hidden');
        }
      }
    }
  }

  function markEventsSeen() {
    if (events.length) lastSeenEventId = events[0].id;
    const badge = $('activityBadge');
    if (badge) badge.classList.add('hidden');
  }

  // Tabs
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      const name = tab.dataset.tab;
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
      $('tab-' + name).classList.remove('hidden');
      if (name === 'activity') markEventsSeen();
    });
  });

  // Events
  $('loginForm').addEventListener('submit', login);
  logoutBtn.addEventListener('click', logout);
  $('newProductBtn').addEventListener('click', () => openProductForm(null));
  $('cancelProductBtn').addEventListener('click', closeProductForm);
  productForm.addEventListener('submit', saveProduct);
  $('refreshOrdersBtn').addEventListener('click', loadOrders);
  const refreshActivityBtn = $('refreshActivityBtn');
  if (refreshActivityBtn) refreshActivityBtn.addEventListener('click', loadEvents);

  const syncTorresBtn = $('syncTorresBtn');
  if (syncTorresBtn) {
    syncTorresBtn.addEventListener('click', async () => {
      const status = $('syncStatus');
      syncTorresBtn.disabled = true;
      syncTorresBtn.textContent = 'Sincronizando...';
      if (status) status.textContent = 'Consultando catálogo de Torres...';
      try {
        const r = await api('/api/admin/sync-torres', { method: 'POST' });
        if (status) status.textContent = `Sincronizado: ${r.total} productos (actualizados: ${r.updated}, nuevos: ${r.created}). Precios con +$20.000 aplicados.`;
        await loadProducts();
      } catch (err) {
        if (err.status === 401) return showLogin();
        if (status) status.textContent = 'Error: ' + (err.message || 'No se pudo sincronizar');
      } finally {
        syncTorresBtn.disabled = false;
        syncTorresBtn.textContent = 'Sincronizar Torres';
      }
    });
  }

  productsTableBody.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    if (action === 'edit') {
      const p = products.find((x) => x.id === id);
      if (p) openProductForm(p);
    } else if (action === 'toggle') {
      toggleProduct(id);
    } else if (action === 'delete') {
      deleteProduct(id);
    }
  });

  ordersTableBody.addEventListener('change', (e) => {
    const sel = e.target.closest('[data-order-id]');
    if (!sel) return;
    updateOrderStatus(sel.dataset.orderId, sel.value);
  });

  // Polling de actividad/pedidos
  setInterval(() => {
    if (!dashboardView.classList.contains('hidden')) {
      loadEvents();
      loadOrders();
    }
  }, 15000);

  // Init
  checkAuth();
})();
