(function () {
  'use strict';

  var STORAGE_KEY = 'inventory-products:v1';
  var LOW_STOCK_THRESHOLD = 5;

  var products = loadProducts();
  var editingId = null;

  var els = {
    form: document.getElementById('productForm'),
    name: document.getElementById('productName'),
    category: document.getElementById('productCategory'),
    price: document.getElementById('productPrice'),
    qty: document.getElementById('productQty'),
    submit: document.getElementById('submitBtn'),
    cancelEdit: document.getElementById('cancelEdit'),
    formTitle: document.getElementById('formTitle'),
    message: document.getElementById('formMessage'),
    search: document.getElementById('searchInput'),
    categoryFilter: document.getElementById('categoryFilter'),
    searchMessage: document.getElementById('searchMessage'),
    body: document.getElementById('productBody'),
    table: document.getElementById('productTable'),
    empty: document.getElementById('emptyState'),
    statProducts: document.getElementById('statProducts'),
    statUnits: document.getElementById('statUnits'),
    statValue: document.getElementById('statValue'),
    statLow: document.getElementById('statLow'),
    clear: document.getElementById('clearBtn'),
    exportBtn: document.getElementById('exportBtn'),
    modal: document.getElementById('editModal'),
    editForm: document.getElementById('editForm'),
    editName: document.getElementById('editName'),
    editCategory: document.getElementById('editCategory'),
    editPrice: document.getElementById('editPrice'),
    editQty: document.getElementById('editQty'),
    editMessage: document.getElementById('editMessage'),
    editCancel: document.getElementById('editCancel')
  };

  /* ---------- Storage ---------- */

  function loadProducts() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isValid).map(function (p) {
        return {
          id: p.id || createId(),
          name: p.name,
          category: p.category,
          price: Number(p.price),
          qty: Math.round(Number(p.qty)),
          addedAt: p.addedAt || new Date().toISOString()
        };
      });
    } catch (err) {
      return [];
    }
  }

  function saveProducts() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
    } catch (err) {
      showMessage('Could not save — browser storage may be full.', 'error');
    }
  }

  function isValid(p) {
    return p && typeof p.name === 'string' && p.name.trim() !== '' &&
      isFinite(Number(p.price)) && Number(p.price) >= 0 &&
      isFinite(Number(p.qty)) && Number(p.qty) >= 0;
  }

  function createId() {
    return 'prd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- Rendering ---------- */

  function money(value) {
    return '\u20A6' + Number(value).toLocaleString('en-NG', {
      minimumFractionDigits: 2, maximumFractionDigits: 2
    });
  }

  function filteredProducts() {
    var term = els.search.value.trim().toLowerCase();
    var category = els.categoryFilter.value;
    return products.filter(function (p) {
      var matchName = !term || p.name.toLowerCase().indexOf(term) !== -1 ||
        p.category.toLowerCase().indexOf(term) !== -1;
      var matchCategory = !category || p.category === category;
      return matchName && matchCategory;
    });
  }

  function renderAll() {
    renderStats();
    renderTable();
  }

  function renderStats() {
    var units = 0;
    var value = 0;
    var low = 0;
    products.forEach(function (p) {
      units += p.qty;
      value += p.qty * p.price;
      if (p.qty <= LOW_STOCK_THRESHOLD) low += 1;
    });

    els.statProducts.textContent = String(products.length);
    els.statUnits.textContent = String(units);
    els.statValue.textContent = money(value);
    els.statLow.textContent = String(low);
  }

  function renderTable() {
    if (!products.length) {
      els.empty.classList.remove('hidden');
      els.table.classList.add('hidden');
      els.body.innerHTML = '';
      setSearchMessage('');
      return;
    }

    var rows = filteredProducts();

    if (!rows.length) {
      els.empty.classList.add('hidden');
      els.table.classList.add('hidden');
      els.body.innerHTML = '';
      setSearchMessage('No products match your search.', 'error');
      return;
    }

    setSearchMessage(rows.length + ' of ' + products.length + ' product' +
      (products.length === 1 ? '' : 's') + ' shown.');

    els.empty.classList.add('hidden');
    els.table.classList.remove('hidden');

    els.body.innerHTML = rows.map(function (p) {
      var low = p.qty <= LOW_STOCK_THRESHOLD;
      var stockClass = stockState(p.qty);
      return '' +
        '<tr data-id="' + escapeAttr(p.id) + '">' +
          '<td class="name-cell">' + escapeHtml(p.name) + '</td>' +
          '<td class="col-cat"><span class="cat-chip">' + escapeHtml(p.category) + '</span></td>' +
          '<td class="num">' + money(p.price) + '</td>' +
          '<td class="num"><span class="stock-pill ' + stockClass + '">' + p.qty + (low ? ' \u26a0\ufe0f' : '') + '</span></td>' +
          '<td class="num">' + money(p.price * p.qty) + '</td>' +
          '<td class="col-added">' + escapeHtml(formatDate(p.addedAt)) + '</td>' +
          '<td class="actions">' +
            '<button type="button" class="icon-btn" data-action="edit" title="Edit" aria-label="Edit ' + escapeAttr(p.name) + '">\u270e</button> ' +
            '<button type="button" class="icon-btn del" data-action="delete" title="Delete" aria-label="Delete ' + escapeAttr(p.name) + '">\u2715</button>' +
          '</td>' +
        '</tr>';
    }).join('');
  }

  function stockState(qty) {
    if (qty === 0) return 'out';
    if (qty <= LOW_STOCK_THRESHOLD) return 'low';
    return '';
  }

  function setSearchMessage(text, type) {
    els.searchMessage.textContent = text || '';
    els.searchMessage.className = 'message' + (text ? ' show ' + (type || 'success') : '');
  }

  function formatDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('en-NG', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (err) {
      return '\u2014';
    }
  }

  /* ---------- Add / Edit ---------- */

  els.form.addEventListener('submit', function (event) {
    event.preventDefault();
    clearMessage(els.message);

    var name = els.name.value.trim();
    var price = Number(els.price.value);
    var qty = Number(els.qty.value);

    if (!name) {
      showMessage('Enter a product name.', 'error');
      els.name.focus();
      return;
    }
    if (name.length > 80) {
      showMessage('Product name is too long (max 80 characters).', 'error');
      els.name.focus();
      return;
    }
    if (!isFinite(price) || price < 0) {
      showMessage('Enter a valid price of 0 or more.', 'error');
      els.price.focus();
      return;
    }
    if (!isFinite(qty) || qty < 0 || !Number.isInteger(qty)) {
      showMessage('Quantity must be a whole number of 0 or more.', 'error');
      els.qty.focus();
      return;
    }

    var duplicate = products.find(function (p) {
      return p.name.toLowerCase() === name.toLowerCase() && p.id !== editingId;
    });
    if (duplicate) {
      showMessage('"' + name + '" already exists — edit that entry instead.', 'error');
      return;
    }

    if (editingId) {
      var target = products.find(function (p) { return p.id === editingId; });
      if (target) {
        target.name = name;
        target.category = els.category.value;
        target.price = price;
        target.qty = qty;
        showMessage('Updated ' + name + '.', 'success');
      }
      exitEditMode();
    } else {
      products.unshift({
        id: createId(),
        name: name,
        category: els.category.value,
        price: price,
        qty: qty,
        addedAt: new Date().toISOString()
      });
      showMessage('Added ' + name + ' (' + qty + ' in stock).', 'success');
    }

    els.form.reset();
    saveProducts();
    renderAll();
    els.name.focus();
  });

  els.body.addEventListener('click', function (event) {
    var button = event.target.closest('button[data-action]');
    if (!button) return;
    var row = button.closest('tr');
    var id = row && row.getAttribute('data-id');
    if (!id) return;

    if (button.getAttribute('data-action') === 'delete') {
      deleteProduct(id);
    } else {
      openEdit(id);
    }
  });

  function deleteProduct(id) {
    var target = products.find(function (p) { return p.id === id; });
    if (!target) return;
    if (!window.confirm('Delete "' + target.name + '" from the inventory?')) return;
    products = products.filter(function (p) { return p.id !== id; });
    if (editingId === id) exitEditMode();
    saveProducts();
    renderAll();
    showMessage('Deleted ' + target.name + '.', 'success');
  }

  function openEdit(id) {
    var target = products.find(function (p) { return p.id === id; });
    if (!target) return;
    editingId = id;
    els.editName.value = target.name;
    els.editCategory.value = target.category;
    els.editPrice.value = String(target.price);
    els.editQty.value = String(target.qty);
    clearMessage(els.editMessage);
    els.modal.classList.add('show');
    els.editName.focus();
  }

  function closeEdit() {
    els.modal.classList.remove('show');
    editingId = null;
  }

  els.editCancel.addEventListener('click', closeEdit);
  els.modal.addEventListener('click', function (event) {
    if (event.target === els.modal) closeEdit();
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && els.modal.classList.contains('show')) closeEdit();
  });

  els.editForm.addEventListener('submit', function (event) {
    event.preventDefault();
    clearMessage(els.editMessage);

    var target = products.find(function (p) { return p.id === editingId; });
    if (!target) { closeEdit(); return; }

    var name = els.editName.value.trim();
    var price = Number(els.editPrice.value);
    var qty = Number(els.editQty.value);

    if (!name) { showEditMessage('Enter a product name.', 'error'); return; }
    if (!isFinite(price) || price < 0) { showEditMessage('Enter a valid price.', 'error'); return; }
    if (!isFinite(qty) || qty < 0 || !Number.isInteger(qty)) {
      showEditMessage('Quantity must be a whole number.', 'error');
      return;
    }

    target.name = name;
    target.category = els.editCategory.value;
    target.price = price;
    target.qty = qty;
    saveProducts();
    closeEdit();
    renderAll();
    showMessage('Updated ' + name + '.', 'success');
  });

  function exitEditMode() {
    editingId = null;
    els.submit.textContent = 'Add product';
    els.formTitle.textContent = 'Add a product';
    els.cancelEdit.classList.add('hidden');
    els.form.reset();
  }

  els.cancelEdit.addEventListener('click', function () {
    exitEditMode();
    clearMessage(els.message);
  });

  /* ---------- Search / filter ---------- */

  els.search.addEventListener('input', renderTable);
  els.categoryFilter.addEventListener('change', renderTable);

  /* ---------- Bulk actions ---------- */

  els.clear.addEventListener('click', function () {
    if (!products.length) { showMessage('There is nothing to clear.', 'error'); return; }
    if (!window.confirm('Delete all ' + products.length + ' product(s)? This cannot be undone.')) return;
    products = [];
    exitEditMode();
    els.search.value = '';
    els.categoryFilter.value = '';
    saveProducts();
    renderAll();
    showMessage('Inventory cleared.', 'success');
  });

  els.exportBtn.addEventListener('click', function () {
    if (!products.length) { showMessage('Add at least one product before exporting.', 'error'); return; }
    var payload = {
      exportedAt: new Date().toISOString(),
      productCount: products.length,
      totalValue: products.reduce(function (sum, p) { return sum + p.price * p.qty; }, 0),
      products: products
    };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'inventory-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showMessage('Exported ' + products.length + ' product(s).', 'success');
  });

  /* ---------- Helpers ---------- */

  function showMessage(text, type) {
    setMessage(els.message, text, type);
  }

  function showEditMessage(text, type) {
    setMessage(els.editMessage, text, type);
  }

  function setMessage(el, text, type) {
    el.textContent = text;
    el.className = 'message show ' + type;
  }

  function clearMessage(el) {
    el.textContent = '';
    el.className = 'message';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function escapeAttr(str) { return escapeHtml(str); }

  /* ---------- Init ---------- */

  renderAll();
})();
