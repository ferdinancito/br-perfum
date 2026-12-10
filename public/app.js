(() => {
  const CART_KEY = 'br_cart_v1';
  let products = [];
  let cart = loadCart();
  const params = new URLSearchParams(window.location.search);
  let budgetMin = params.get('min') ? Number(params.get('min')) : null;
  let budgetMax = params.get('max') ? Number(params.get('max')) : null;

  const $ = (id) => document.getElementById(id);
  const productsGrid = $('productsGrid');
  const cartCount = $('cartCount');
  const cartItems = $('cartItems');
  const cartTotal = $('cartTotal');
  const cartDrawer = $('cartDrawer');
  const drawerOverlay = $('drawerOverlay');
  const checkoutOverlay = $('checkoutOverlay');
  const successOverlay = $('successOverlay');
  const checkoutSummary = $('checkoutSummary');
  const checkoutError = $('checkoutError');
  const searchInput = $('searchInput');
  const brandFilter = $('brandFilter');
  const genderFilter = $('genderFilter');
  const stockFilter = $('stockFilter');
  const sortFilter = $('sortFilter');
  const resultsCount = $('resultsCount');

  const fmt = (n) =>
    new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(Number(n) || 0);

  function loadCart() {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((i) => i && i.productId && Number(i.qty) > 0) : [];
    } catch {
      return [];
    }
  }

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
  }

  function cartQtyTotal() {
    return cart.reduce((sum, i) => sum + Number(i.qty), 0);
  }

  function cartTotalValue() {
    return cart.reduce((sum, i) => {
      const p = products.find((x) => x.id === i.productId);
      return sum + (p ? Number(p.price) * Number(i.qty) : 0);
    }, 0);
  }

  function syncCartWithProducts() {
    // remove items that no longer exist or are inactive, clamp qty to stock
    cart = cart
      .map((i) => {
        const p = products.find((x) => x.id === i.productId);
        if (!p) return null;
        const qty = Math.min(Number(i.qty), Number(p.stock));
        if (qty <= 0) return null;
        return { productId: i.productId, qty };
      })
      .filter(Boolean);
    saveCart();
  }

  function setCartCount() {
    cartCount.textContent = String(cartQtyTotal());
  }

  function openCart() {
    cartDrawer.classList.add('open');
    drawerOverlay.classList.add('open');
    cartDrawer.setAttribute('aria-hidden', 'false');
  }
  function closeCart() {
    cartDrawer.classList.remove('open');
    drawerOverlay.classList.remove('open');
    cartDrawer.setAttribute('aria-hidden', 'true');
  }

  function openCheckout() {
    if (cart.length === 0) return;
    renderCheckoutSummary();
    checkoutError.textContent = '';
    checkoutOverlay.classList.add('open');
  }
  function closeCheckout() {
    checkoutOverlay.classList.remove('open');
  }

  function openSuccess(orderId) {
    $('successText').textContent = `Tu pedido ${orderId ? '#' + orderId : ''} fue registrado. Te contactaremos para coordinar la entrega.`;
    successOverlay.classList.add('open');
  }
  function closeSuccess() {
    successOverlay.classList.remove('open');
  }

  function getStockBadge(p) {
    if (Number(p.stock) <= 0) return { text: 'Agotado', cls: 'out' };
    if (Number(p.stock) <= 3) return { text: `Últimas ${p.stock}`, cls: 'low' };
    return { text: 'Disponible', cls: '' };
  }

  function getGender(p) {
    const t = `${p.name || ''} ${p.description || ''}`.toLowerCase();
    if (t.includes('unisex')) return 'unisex';
    if (t.includes('mujer')) return 'mujer';
    if (t.includes('hombre')) return 'hombre';
    return '';
  }

  function populateBrandFilter() {
    if (!brandFilter) return;
    const brands = [...new Set(products.map((p) => (p.brand || '').trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
    const current = brandFilter.value;
    brandFilter.innerHTML = '<option value="">Todas las marcas</option>' + brands.map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)}</option>`).join('');
    if (brands.includes(current)) brandFilter.value = current;
  }

  function renderProducts() {
    if (!productsGrid) return;
    const q = ((searchInput ? searchInput.value : '') || '').trim().toLowerCase();
    const brand = brandFilter ? brandFilter.value : '';
    const gender = genderFilter ? genderFilter.value : '';
    const stock = stockFilter ? stockFilter.value : '';
    const sort = sortFilter ? sortFilter.value : 'featured';

    let list = products.filter((p) => {
      if (budgetMin !== null && Number(p.price) < budgetMin) return false;
      if (budgetMax !== null && Number(p.price) > budgetMax) return false;
      if (brand && (p.brand || '') !== brand) return false;
      if (gender && getGender(p) !== gender) return false;
      if (stock === 'instock' && Number(p.stock) <= 0) return false;
      if (stock === 'out' && Number(p.stock) > 0) return false;
      if (!q) return true;
      return (p.name || '').toLowerCase().includes(q) || (p.brand || '').toLowerCase().includes(q) || (p.description || '').toLowerCase().includes(q);
    });

    if (sort === 'price-asc') list.sort((a,b) => Number(a.price) - Number(b.price));
    else if (sort === 'price-desc') list.sort((a,b) => Number(b.price) - Number(a.price));
    else if (sort === 'name') list.sort((a,b) => (a.name||'').localeCompare(b.name||'', 'es'));

    if (resultsCount) resultsCount.textContent = `${list.length} producto${list.length === 1 ? '' : 's'}`;

    productsGrid.innerHTML = '';
    if (list.length === 0) {
      productsGrid.innerHTML = '<div class="loading">No se encontraron productos.</div>';
      return;
    }

    const tpl = $('productCardTpl');
    for (const p of list) {
      const node = tpl.content.cloneNode(true);
      const img = node.querySelector('.product-img');
      img.src = p.image || 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80';
      img.alt = p.name;
      img.onerror = () => { img.src = 'https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80'; };

      const badge = node.querySelector('.badge-stock');
      const b = getStockBadge(p);
      badge.textContent = b.text;
      if (b.cls) badge.classList.add(b.cls);

      node.querySelector('.product-brand').textContent = p.brand || 'BR Atelier Essence';
      node.querySelector('.product-name').textContent = p.name;
      node.querySelector('.product-desc').textContent = p.description || '';
      node.querySelector('.product-price').textContent = fmt(p.price);

      const btn = node.querySelector('.add-btn');
      if (Number(p.stock) <= 0) {
        btn.disabled = true;
        btn.textContent = 'Sin stock';
      } else {
        btn.addEventListener('click', () => addToCart(p.id));
      }

      productsGrid.appendChild(node);
    }
  }

  function renderCart() {
    if (cart.length === 0) {
      cartItems.innerHTML = '<div class="cart-empty">Tu carrito está vacío.</div>';
      cartTotal.textContent = fmt(0);
      setCartCount();
      return;
    }

    cartItems.innerHTML = '';
    for (const item of cart) {
      const p = products.find((x) => x.id === item.productId);
      if (!p) continue;
      const row = document.createElement('div');
      row.className = 'cart-item';
      row.innerHTML = `
        <img class="cart-item-img" src="${escapeHtml(p.image || '')}" alt="${escapeHtml(p.name)}" onerror="this.src='https://images.unsplash.com/photo-1541643600914-78b084683601?auto=format&fit=crop&w=800&q=80'">
        <div>
          <div class="cart-item-name">${escapeHtml(p.name)}</div>
          <div class="cart-item-meta">${fmt(p.price)}</div>
          <div class="qty">
            <button type="button" data-action="dec" aria-label="Menos">−</button>
            <span>${item.qty}</span>
            <button type="button" data-action="inc" aria-label="Más">+</button>
          </div>
          <button type="button" class="cart-remove" data-action="remove">Quitar</button>
        </div>
        <div class="cart-item-price">${fmt(Number(p.price) * Number(item.qty))}</div>
      `;
      row.querySelector('[data-action="dec"]').addEventListener('click', () => updateQty(p.id, item.qty - 1));
      row.querySelector('[data-action="inc"]').addEventListener('click', () => updateQty(p.id, item.qty + 1));
      row.querySelector('[data-action="remove"]').addEventListener('click', () => removeFromCart(p.id));
      cartItems.appendChild(row);
    }

    cartTotal.textContent = fmt(cartTotalValue());
    setCartCount();
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function trackEvent(type, payload) {
    try {
      fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, ...payload })
      }).catch(() => {});
    } catch {}
  }

  function addToCart(productId) {
    const p = products.find((x) => x.id === productId);
    if (!p || Number(p.stock) <= 0) return;
    const existing = cart.find((i) => i.productId === productId);
    if (existing) {
      if (existing.qty >= Number(p.stock)) {
        alert('No hay más stock disponible para este producto.');
        return;
      }
      existing.qty += 1;
    } else {
      cart.push({ productId, qty: 1 });
    }
    saveCart();
    renderCart();
    openCart();
    trackEvent('add_to_cart', { productId: p.id, productName: p.name, qty: 1 });
  }

  function updateQty(productId, qty) {
    const p = products.find((x) => x.id === productId);
    const item = cart.find((i) => i.productId === productId);
    if (!item) return;
    if (qty <= 0) {
      removeFromCart(productId);
      return;
    }
    const max = p ? Number(p.stock) : qty;
    item.qty = Math.min(qty, max);
    saveCart();
    renderCart();
  }

  function removeFromCart(productId) {
    cart = cart.filter((i) => i.productId !== productId);
    saveCart();
    renderCart();
  }

  function clearCart() {
    cart = [];
    saveCart();
    renderCart();
  }

  function renderCheckoutSummary() {
    const rows = cart.map((item) => {
      const p = products.find((x) => x.id === item.productId);
      if (!p) return '';
      return `<div class="summary-row"><span>${escapeHtml(p.name)} x ${item.qty}</span><span>${fmt(p.price * item.qty)}</span></div>`;
    }).join('');
    checkoutSummary.innerHTML = rows + `<div class="summary-row total"><span>Total</span><span>${fmt(cartTotalValue())}</span></div>`;
  }

  async function loadProducts() {
    try {
      const res = await fetch('/api/products');
      if (!res.ok) throw new Error('Error al cargar productos');
      products = await res.json();
      syncCartWithProducts();
      populateBrandFilter();
      renderProducts();
      renderCart();
    } catch (err) {
      if (productsGrid) productsGrid.innerHTML = '<div class="loading">No se pudieron cargar los productos. Intenta recargar la página.</div>';
      console.error(err);
    }
  }

  async function submitOrder(e) {
    e.preventDefault();
    checkoutError.textContent = '';
    if (cart.length === 0) {
      checkoutError.textContent = 'Tu carrito está vacío.';
      return;
    }
    const form = e.target;
    const payload = {
      customer: form.customer.value.trim(),
      phone: form.phone.value.trim(),
      email: form.email.value.trim(),
      address: form.address.value.trim(),
      items: cart.map((i) => ({ productId: i.productId, qty: i.qty }))
    };

    const btn = $('submitOrderBtn');
    btn.disabled = true;
    btn.textContent = 'Enviando...';
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo crear el pedido');
      clearCart();
      closeCheckout();
      closeCart();
      form.reset();
      openSuccess(data.order && data.order.id);
      await loadProducts(); // refrescar stock
    } catch (err) {
      checkoutError.textContent = err.message || 'Error al enviar el pedido';
    } finally {
      btn.disabled = false;
      btn.textContent = 'Confirmar pedido';
    }
  }

  // Events
  const on = (id, evt, fn) => { const el = $(id); if (el) el.addEventListener(evt, fn); };
  on('openCartBtn', 'click', openCart);
  on('closeCartBtn', 'click', closeCart);
  if (drawerOverlay) drawerOverlay.addEventListener('click', closeCart);
  on('clearCartBtn', 'click', clearCart);
  on('checkoutBtn', 'click', () => { closeCart(); openCheckout(); });
  on('closeCheckoutBtn', 'click', closeCheckout);
  if (checkoutOverlay) checkoutOverlay.addEventListener('click', (e) => { if (e.target === checkoutOverlay) closeCheckout(); });
  on('closeSuccessBtn', 'click', closeSuccess);
  if (successOverlay) successOverlay.addEventListener('click', (e) => { if (e.target === successOverlay) closeSuccess(); });
  const checkoutForm = $('checkoutForm');
  if (checkoutForm) checkoutForm.addEventListener('submit', submitOrder);
  if (searchInput) searchInput.addEventListener('input', renderProducts);
  if (brandFilter) brandFilter.addEventListener('change', renderProducts);
  if (genderFilter) genderFilter.addEventListener('change', renderProducts);
  if (stockFilter) stockFilter.addEventListener('change', renderProducts);
  if (sortFilter) sortFilter.addEventListener('change', renderProducts);
  const year = $('year'); if (year) year.textContent = String(new Date().getFullYear());

  // Budget filters
  const budgetFilters = document.getElementById('budgetFilters');
  function syncBudgetChips() {
    if (!budgetFilters) return;
    budgetFilters.querySelectorAll('.budget-chip').forEach((btn) => {
      const min = btn.dataset.min === '' ? null : Number(btn.dataset.min);
      const max = btn.dataset.max === '' ? null : Number(btn.dataset.max);
      const active = min === budgetMin && max === budgetMax;
      btn.classList.toggle('active', active);
    });
  }
  if (budgetFilters) {
    budgetFilters.addEventListener('click', (e) => {
      const btn = e.target.closest('.budget-chip');
      if (!btn) return;
      budgetMin = btn.dataset.min === '' ? null : Number(btn.dataset.min);
      budgetMax = btn.dataset.max === '' ? null : Number(btn.dataset.max);
      syncBudgetChips();
      renderProducts();
    });
    syncBudgetChips();
  }

  // Social proof notifications
  function ensureToastWrap() {
    let wrap = document.querySelector('.toast-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'toast-wrap';
      document.body.appendChild(wrap);
    }
    return wrap;
  }

  function showToast(title, text, time) {
    const wrap = ensureToastWrap();
    const el = document.createElement('div');
    el.className = 'toast';
    el.innerHTML = `<div class="toast-title">${escapeHtml(title)}</div><div class="toast-text">${escapeHtml(text)}</div><div class="toast-time">${escapeHtml(time)}</div>`;
    wrap.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 5000);
  }

  function startSocialProof() {
    const people = [
      'Camila','Valentina','Fernanda','Javiera','Constanza','Antonia','Sofía','Martina','Daniela','Francisca',
      'Matías','Sebastián','Nicolás','Benjamín','Felipe','Joaquín','Diego','Cristóbal','Tomás','Ignacio'
    ];
    const cities = [
      'Santiago','Viña del Mar','Concepción','Antofagasta','Temuco','Rancagua','La Serena','Valparaíso',
      'Puerto Montt','Iquique','Coquimbo','Talca','Arica','Copiapó','Chillán','Osorno','Punta Arenas','Curicó'
    ];
    const actions = [
      { title: 'Actividad reciente', verb: 'agregó', suffix: 'al carrito.' },
      { title: 'Compra reciente', verb: 'compró', suffix: '' }
    ];
    const tick = () => {
      if (!products.length) return;
      const p = products[Math.floor(Math.random() * products.length)];
      const n = people[Math.floor(Math.random() * people.length)];
      const c = cities[Math.floor(Math.random() * cities.length)];
      const a = actions[Math.floor(Math.random() * actions.length)];
      const msg = a.verb === 'compró'
        ? `${n} de ${c} compró "${p.name}".`
        : `${n} de ${c} agregó "${p.name}" al carrito.`;
      showToast(a.title, msg, 'Hace un momento');
    };
    setTimeout(tick, 8000);
    setInterval(tick, 30000);
  }

  // Init
  renderCart();
  loadProducts().then(() => startSocialProof());
})();
