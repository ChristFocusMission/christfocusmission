/**
 * Christ Focus Mission Admin Portal
 * Static GitHub Pages app: records persist in localStorage with JSON/CSV backup.
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'cfm_admin_portal_v1';
  var SESSION_KEY = 'cfm_admin_portal_session';
  var CRM_USERS_KEY = 'cfm_fundraising_users_local';
  var CRM_SESSION_KEY = 'cfm_auth_session';

  var DEFAULT_PRODUCTS = [
    {
      id: 'product-crm',
      name: 'CRM',
      url: '/crm/',
      description: 'Fundraising leads, donor pipeline, and partner stewardship for Christ Focus Mission.',
      active: true
    },
    {
      id: 'product-kingdavid-students',
      name: 'King David Music Class – Attendance & Fees',
      url: '/kingdavid/students',
      description: 'Student roster, class attendance, and fee records for King David Music Class.',
      active: true
    }
  ];

  var DEFAULT_USERS = [
    {
      id: 'user-1',
      name: 'Pastor David',
      email: 'admin@christfocusmission.org',
      phone: '+91 98401 23456',
      role: 'Admin',
      status: 'active',
      productAccess: {
        'product-crm': true,
        'product-kingdavid-students': true
      }
    },
    {
      id: 'user-nelson',
      name: 'Nelson Richard',
      email: 'nelsonrichard094@gmail.com',
      phone: '',
      role: 'Admin',
      status: 'active',
      productAccess: {
        'product-crm': true,
        'product-kingdavid-students': true
      }
    }
  ];

  var FALLBACK_ADMINS = [
    {
      username: 'admin',
      email: 'admin@christfocusmission.org',
      aliases: ['admin', 'david', 'david@christfocusmission.org', 'admin@christfocusmission.org'],
      password: 'cfmAdmin2026!',
      name: 'Pastor David',
      role: 'admin',
      active: true
    },
    {
      username: 'nelson',
      email: 'nelsonrichard094@gmail.com',
      aliases: ['nelson', 'nelsonrichard', 'nelsonrichard094', 'nelsonrichard094@gmail.com'],
      password: 'nels@2026',
      name: 'Nelson Richard',
      role: 'admin',
      active: true
    }
  ];

  var state = {
    products: [],
    users: [],
    currentUser: null,
    panel: 'launchpad'
  };

  function $(id) {
    return document.getElementById(id);
  }

  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message) {
    var el = $('toast');
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () {
      el.classList.remove('show');
    }, 2400);
  }

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeProduct(product) {
    return {
      id: product.id || uid('product'),
      name: String(product.name || '').trim(),
      url: String(product.url || '').trim(),
      description: String(product.description || '').trim(),
      active: product.active !== false,
      createdAt: product.createdAt || nowIso(),
      updatedAt: product.updatedAt || nowIso()
    };
  }

  function emptyAccess(products) {
    var access = {};
    (products || state.products).forEach(function (product) {
      access[product.id] = false;
    });
    return access;
  }

  function normalizeUser(user, products) {
    var access = emptyAccess(products);
    var incoming = user.productAccess && typeof user.productAccess === 'object' ? user.productAccess : {};
    Object.keys(access).forEach(function (id) {
      access[id] = incoming[id] === true;
    });
    Object.keys(incoming).forEach(function (id) {
      if (!(id in access)) access[id] = incoming[id] === true;
    });
    var role = user.role === 'Teacher' || user.role === 'Staff' || user.role === 'Admin' ? user.role : 'Staff';
    return {
      id: user.id || uid('user'),
      name: String(user.name || '').trim(),
      email: String(user.email || '').trim(),
      phone: String(user.phone || '').trim(),
      role: role,
      status: user.status === 'inactive' ? 'inactive' : 'active',
      productAccess: access,
      createdAt: user.createdAt || nowIso(),
      updatedAt: user.updatedAt || nowIso()
    };
  }

  function defaultState() {
    var products = DEFAULT_PRODUCTS.map(function (product) {
      return normalizeProduct(product);
    });
    var users = DEFAULT_USERS.map(function (user) {
      return normalizeUser(user, products);
    });
    return { products: products, users: users };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products) && Array.isArray(parsed.users)) {
          state.products = parsed.products.map(normalizeProduct);
          state.users = parsed.users.map(function (user) {
            return normalizeUser(user, state.products);
          });
          ensureSeedProducts();
          return;
        }
      }
    } catch (err) {
      console.warn('Could not read admin portal records:', err);
    }
    var seeded = defaultState();
    state.products = seeded.products;
    state.users = seeded.users;
    saveState();
  }

  function ensureSeedProducts() {
    var changed = false;
    DEFAULT_PRODUCTS.forEach(function (seed) {
      var exists = state.products.some(function (product) {
        return product.id === seed.id;
      });
      if (!exists) {
        state.products.push(normalizeProduct(seed));
        changed = true;
      }
    });
    if (changed) saveState();
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1,
      savedAt: nowIso(),
      products: state.products,
      users: state.users
    }));
  }

  function readJson(key, store) {
    try {
      var raw = (store || localStorage).getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function crmDirectory() {
    var stored = readJson(CRM_USERS_KEY, localStorage);
    if (Array.isArray(stored) && stored.length) return stored;
    return FALLBACK_ADMINS;
  }

  function matchLogin(input, password) {
    var needle = String(input || '').trim().toLowerCase();
    var secret = String(password || '');
    var trimmed = secret.trim();
    var users = crmDirectory().concat(FALLBACK_ADMINS);
    for (var i = 0; i < users.length; i += 1) {
      var user = users[i];
      if (user.active === false) continue;
      var username = String(user.username || '').toLowerCase();
      var email = String(user.email || '').toLowerCase();
      var aliases = Array.isArray(user.aliases) ? user.aliases : [];
      var aliasHit = aliases.some(function (alias) {
        return String(alias || '').toLowerCase() === needle;
      });
      var identityHit = username === needle || email === needle || aliasHit;
      var passwordHit = user.password === secret || user.password === trimmed;
      if (identityHit && passwordHit) return user;
    }
    return null;
  }

  function isAdminAccount(user) {
    return user && String(user.role || '').toLowerCase() === 'admin';
  }

  function saveSession(user, remember) {
    var payload = JSON.stringify({
      name: user.name,
      email: user.email,
      username: user.username,
      role: 'Admin'
    });
    sessionStorage.setItem(SESSION_KEY, payload);
    if (remember) localStorage.setItem(SESSION_KEY, payload);
    else localStorage.removeItem(SESSION_KEY);
  }

  function clearSession() {
    sessionStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(SESSION_KEY);
  }

  function restoreSession() {
    var session = readJson(SESSION_KEY, sessionStorage) || readJson(SESSION_KEY, localStorage);
    if (session && session.role === 'Admin') {
      state.currentUser = session;
      return true;
    }
    var crmSession = readJson(CRM_SESSION_KEY, localStorage) || readJson(CRM_SESSION_KEY, sessionStorage);
    if (crmSession && isAdminAccount(crmSession) && crmSession.active !== false) {
      state.currentUser = {
        name: crmSession.name,
        email: crmSession.email,
        username: crmSession.username,
        role: 'Admin'
      };
      return true;
    }
    return false;
  }

  function showApp(signedIn) {
    $('login-screen').classList.toggle('hidden', signedIn);
    $('app-shell').classList.toggle('hidden', !signedIn);
    if (signedIn && state.currentUser) {
      $('header-user-name').textContent = state.currentUser.name || 'Administrator';
      $('header-user-role').textContent = 'Admin';
    }
  }

  function setPanel(name) {
    state.panel = name;
    document.querySelectorAll('.nav-tabs button').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-panel') === name);
    });
    document.querySelectorAll('.panel').forEach(function (panel) {
      panel.classList.toggle('active', panel.id === 'panel-' + name);
    });
  }

  function productById(id) {
    return state.products.find(function (product) {
      return product.id === id;
    });
  }

  function userHasAccess(user, productId) {
    return !!(user.productAccess && user.productAccess[productId]);
  }

  function renderSummary() {
    var total = state.users.length;
    var active = state.users.filter(function (user) {
      return user.status === 'active';
    }).length;
    var cards = [
      { label: 'Total users', value: total, hint: 'Directory records' },
      { label: 'Active users', value: active, hint: 'Currently enabled' }
    ];
    state.products.forEach(function (product) {
      var count = state.users.filter(function (user) {
        return user.status === 'active' && userHasAccess(user, product.id);
      }).length;
      cards.push({
        label: product.name,
        value: count,
        hint: 'Active users with access'
      });
    });
    $('summary-cards').innerHTML = cards.map(function (card) {
      return (
        '<article class="stat-card">' +
          '<div class="label">' + escapeHtml(card.label) + '</div>' +
          '<div class="value">' + escapeHtml(card.value) + '</div>' +
          '<div class="hint">' + escapeHtml(card.hint) + '</div>' +
        '</article>'
      );
    }).join('');
  }

  function productCardHtml(product, launchpad) {
    var status = product.active
      ? '<span class="pill pill-on">Active</span>'
      : '<span class="pill pill-off">Inactive</span>';
    var openBtn = product.active
      ? '<a class="btn btn-primary btn-sm" href="' + escapeHtml(product.url) + '">Open product</a>'
      : '<span class="btn btn-ghost btn-sm" aria-disabled="true">Unavailable</span>';
    var manage = launchpad
      ? ''
      : (
        '<button class="btn btn-ghost btn-sm" type="button" data-edit-product="' + escapeHtml(product.id) + '">Edit</button>' +
        '<button class="btn btn-ghost btn-sm" type="button" data-toggle-product="' + escapeHtml(product.id) + '">' +
          (product.active ? 'Deactivate' : 'Activate') +
        '</button>'
      );
    return (
      '<article class="product-card' + (product.active ? '' : ' inactive') + '">' +
        '<div class="product-top">' +
          '<h3>' + escapeHtml(product.name) + '</h3>' +
          status +
        '</div>' +
        '<p>' + escapeHtml(product.description || 'No description yet.') + '</p>' +
        '<div class="product-url">' + escapeHtml(product.url) + '</div>' +
        '<div class="product-actions">' + openBtn + manage + '</div>' +
      '</article>'
    );
  }

  function renderLaunchpad() {
    var grid = $('launchpad-grid');
    if (!state.products.length) {
      grid.innerHTML = '<div class="empty card"><h3>No products yet</h3><p>Add a product in the catalog to populate the launchpad.</p></div>';
      return;
    }
    grid.innerHTML = state.products.map(function (product) {
      return productCardHtml(product, true);
    }).join('');
  }

  function renderCatalog() {
    var grid = $('catalog-grid');
    if (!state.products.length) {
      grid.innerHTML = '<div class="empty card"><h3>No products yet</h3><p>Add the first Christ Focus Mission product.</p></div>';
      return;
    }
    grid.innerHTML = state.products.map(function (product) {
      return productCardHtml(product, false);
    }).join('');
  }

  function fillProductFilter() {
    var select = $('filter-product');
    var current = select.value;
    select.innerHTML = '<option value="">All products</option>' + state.products.map(function (product) {
      return '<option value="' + escapeHtml(product.id) + '">' + escapeHtml(product.name) + '</option>';
    }).join('');
    select.value = current;
  }

  function filteredUsers() {
    var query = ($('user-search').value || '').trim().toLowerCase();
    var productId = $('filter-product').value;
    var role = $('filter-role').value;
    var status = $('filter-status').value;
    return state.users.filter(function (user) {
      var haystack = [user.name, user.email, user.phone].join(' ').toLowerCase();
      if (query && haystack.indexOf(query) === -1) return false;
      if (role && user.role !== role) return false;
      if (status && user.status !== status) return false;
      if (productId && !userHasAccess(user, productId)) return false;
      return true;
    });
  }

  function rolePill(role) {
    var cls = role === 'Admin' ? 'pill-admin' : role === 'Teacher' ? 'pill-teacher' : 'pill-staff';
    return '<span class="pill ' + cls + '">' + escapeHtml(role) + '</span>';
  }

  function renderUsers() {
    fillProductFilter();
    var users = filteredUsers();
    var body = $('users-body');
    var empty = $('users-empty');
    if (!users.length) {
      body.innerHTML = '';
      empty.classList.remove('hidden');
      return;
    }
    empty.classList.add('hidden');
    body.innerHTML = users.map(function (user) {
      var access = state.products.map(function (product) {
        var checked = userHasAccess(user, product.id) ? ' checked' : '';
        return (
          '<label class="access-chip">' +
            '<input type="checkbox" data-access-user="' + escapeHtml(user.id) + '" data-access-product="' + escapeHtml(product.id) + '"' + checked + '>' +
            escapeHtml(product.name) +
          '</label>'
        );
      }).join('');
      var statusPill = user.status === 'active'
        ? '<span class="pill pill-on">Active</span>'
        : '<span class="pill pill-off">Inactive</span>';
      return (
        '<tr>' +
          '<td data-label="User">' +
            '<div class="user-name">' + escapeHtml(user.name) + '</div>' +
            '<div class="user-meta">' + escapeHtml(user.email) + (user.phone ? ' · ' + escapeHtml(user.phone) : '') + '</div>' +
          '</td>' +
          '<td data-label="Role">' + rolePill(user.role) + '</td>' +
          '<td data-label="Status">' + statusPill + '</td>' +
          '<td data-label="Product access"><div class="access-list">' + access + '</div></td>' +
          '<td data-label="Actions">' +
            '<div class="row-actions">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-edit-user="' + escapeHtml(user.id) + '">Edit</button>' +
              '<button class="btn btn-ghost btn-sm" type="button" data-toggle-user="' + escapeHtml(user.id) + '">' +
                (user.status === 'active' ? 'Deactivate' : 'Activate') +
              '</button>' +
              '<button class="btn btn-danger btn-sm" type="button" data-remove-user="' + escapeHtml(user.id) + '">Remove</button>' +
            '</div>' +
          '</td>' +
        '</tr>'
      );
    }).join('');
  }

  function renderAll() {
    renderSummary();
    renderLaunchpad();
    renderCatalog();
    renderUsers();
  }

  function openModal(id) {
    $(id).classList.add('open');
  }

  function closeModal(id) {
    $(id).classList.remove('open');
  }

  function fillAccessGrid(selected) {
    var grid = $('user-access-grid');
    if (!state.products.length) {
      grid.innerHTML = '<p class="help">Add a product first to grant access.</p>';
      return;
    }
    grid.innerHTML = state.products.map(function (product) {
      var checked = selected && selected[product.id] ? ' checked' : '';
      return (
        '<label class="check-item">' +
          '<input type="checkbox" name="product-access" value="' + escapeHtml(product.id) + '"' + checked + '>' +
          escapeHtml(product.name) +
        '</label>'
      );
    }).join('');
  }

  function openUserModal(user) {
    $('user-modal-title').textContent = user ? 'Edit user' : 'Add user';
    $('user-id').value = user ? user.id : '';
    $('user-name').value = user ? user.name : '';
    $('user-email').value = user ? user.email : '';
    $('user-phone').value = user ? user.phone : '';
    $('user-role').value = user ? user.role : 'Staff';
    $('user-status').value = user ? user.status : 'active';
    fillAccessGrid(user ? user.productAccess : {});
    openModal('user-modal');
    $('user-name').focus();
  }

  function openProductModal(product) {
    $('product-modal-title').textContent = product ? 'Edit product' : 'Add product';
    $('product-id').value = product ? product.id : '';
    $('product-name').value = product ? product.name : '';
    $('product-url').value = product ? product.url : '';
    $('product-description').value = product ? product.description : '';
    $('product-active').checked = product ? product.active : true;
    openModal('product-modal');
    $('product-name').focus();
  }

  function collectAccessFromForm() {
    var access = emptyAccess();
    document.querySelectorAll('#user-access-grid input[name="product-access"]').forEach(function (input) {
      access[input.value] = input.checked;
    });
    return access;
  }

  function downloadFile(filename, content, type) {
    var blob = new Blob([content], { type: type });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function csvEscape(value) {
    var text = String(value == null ? '' : value);
    if (/[",\n]/.test(text)) return '"' + text.replace(/"/g, '""') + '"';
    return text;
  }

  function exportJson() {
    downloadFile(
      'christ-focus-mission-admin-backup.json',
      JSON.stringify({
        exportedAt: nowIso(),
        organization: 'Christ Focus Mission',
        products: state.products,
        users: state.users
      }, null, 2),
      'application/json'
    );
    toast('JSON backup downloaded');
  }

  function exportCsv() {
    var headers = ['Name', 'Email', 'Phone', 'Role', 'Status'].concat(state.products.map(function (product) {
      return product.name;
    }));
    var rows = [headers.map(csvEscape).join(',')];
    state.users.forEach(function (user) {
      var cols = [user.name, user.email, user.phone, user.role, user.status];
      state.products.forEach(function (product) {
        cols.push(userHasAccess(user, product.id) ? 'Yes' : 'No');
      });
      rows.push(cols.map(csvEscape).join(','));
    });
    downloadFile('christ-focus-mission-admin-users.csv', rows.join('\n'), 'text/csv');
    toast('CSV export downloaded');
  }

  function importJsonFile(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var parsed = JSON.parse(String(reader.result || ''));
        if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.users)) {
          throw new Error('Backup must include products and users.');
        }
        state.products = parsed.products.map(normalizeProduct);
        state.users = parsed.users.map(function (user) {
          return normalizeUser(user, state.products);
        });
        ensureSeedProducts();
        saveState();
        renderAll();
        toast('Backup imported');
      } catch (err) {
        toast('Could not import that backup file');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    $('login-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var error = $('login-error');
      var matched = matchLogin($('login-username').value, $('login-password').value);
      if (!matched) {
        error.textContent = 'Invalid username, email, or password.';
        error.classList.remove('hidden');
        return;
      }
      if (!isAdminAccount(matched)) {
        error.textContent = 'This portal is limited to Christ Focus Mission administrators.';
        error.classList.remove('hidden');
        return;
      }
      error.classList.add('hidden');
      state.currentUser = {
        name: matched.name,
        email: matched.email,
        username: matched.username,
        role: 'Admin'
      };
      saveSession(state.currentUser, $('login-remember').checked);
      showApp(true);
      renderAll();
      toast('Welcome, ' + (matched.name || 'Administrator'));
    });

    $('btn-logout').addEventListener('click', function () {
      clearSession();
      state.currentUser = null;
      showApp(false);
    });

    document.querySelectorAll('.nav-tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setPanel(btn.getAttribute('data-panel'));
      });
    });

    $('btn-add-user').addEventListener('click', function () {
      openUserModal(null);
    });
    $('btn-cancel-user').addEventListener('click', function () {
      closeModal('user-modal');
    });
    $('btn-add-product').addEventListener('click', function () {
      openProductModal(null);
    });
    $('btn-cancel-product').addEventListener('click', function () {
      closeModal('product-modal');
    });

    $('user-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var id = $('user-id').value;
      var payload = normalizeUser({
        id: id || uid('user'),
        name: $('user-name').value,
        email: $('user-email').value,
        phone: $('user-phone').value,
        role: $('user-role').value,
        status: $('user-status').value,
        productAccess: collectAccessFromForm(),
        createdAt: id ? undefined : nowIso(),
        updatedAt: nowIso()
      }, state.products);
      if (!payload.name || !payload.email) {
        toast('Name and email are required');
        return;
      }
      var duplicate = state.users.some(function (user) {
        return user.email.toLowerCase() === payload.email.toLowerCase() && user.id !== payload.id;
      });
      if (duplicate) {
        toast('That email is already in the directory');
        return;
      }
      if (id) {
        state.users = state.users.map(function (user) {
          if (user.id !== id) return user;
          payload.createdAt = user.createdAt;
          return payload;
        });
        toast('User updated');
      } else {
        state.users.push(payload);
        toast('User added');
      }
      saveState();
      closeModal('user-modal');
      renderAll();
    });

    $('product-form').addEventListener('submit', function (event) {
      event.preventDefault();
      var id = $('product-id').value;
      var payload = normalizeProduct({
        id: id || uid('product'),
        name: $('product-name').value,
        url: $('product-url').value,
        description: $('product-description').value,
        active: $('product-active').checked,
        createdAt: id ? undefined : nowIso(),
        updatedAt: nowIso()
      });
      if (!payload.name || !payload.url) {
        toast('Name and URL are required');
        return;
      }
      if (id) {
        state.products = state.products.map(function (product) {
          if (product.id !== id) return product;
          payload.createdAt = product.createdAt;
          return payload;
        });
        toast('Product updated');
      } else {
        state.products.push(payload);
        state.users = state.users.map(function (user) {
          user.productAccess[payload.id] = user.role === 'Admin';
          return user;
        });
        toast('Product added');
      }
      saveState();
      closeModal('product-modal');
      renderAll();
    });

    $('users-body').addEventListener('click', function (event) {
      var editId = event.target.getAttribute('data-edit-user');
      var toggleId = event.target.getAttribute('data-toggle-user');
      var removeId = event.target.getAttribute('data-remove-user');
      if (editId) {
        openUserModal(state.users.find(function (user) { return user.id === editId; }));
      }
      if (toggleId) {
        state.users = state.users.map(function (user) {
          if (user.id !== toggleId) return user;
          user.status = user.status === 'active' ? 'inactive' : 'active';
          user.updatedAt = nowIso();
          return user;
        });
        saveState();
        renderAll();
        toast('User status updated');
      }
      if (removeId) {
        var target = state.users.find(function (user) { return user.id === removeId; });
        if (!target) return;
        if (!window.confirm('Remove ' + target.name + ' from the directory?')) return;
        state.users = state.users.filter(function (user) { return user.id !== removeId; });
        saveState();
        renderAll();
        toast('User removed');
      }
    });

    $('users-body').addEventListener('change', function (event) {
      var userId = event.target.getAttribute('data-access-user');
      var productId = event.target.getAttribute('data-access-product');
      if (!userId || !productId) return;
      state.users = state.users.map(function (user) {
        if (user.id !== userId) return user;
        user.productAccess[productId] = event.target.checked;
        user.updatedAt = nowIso();
        return user;
      });
      saveState();
      renderSummary();
      toast(event.target.checked ? 'Product access granted' : 'Product access revoked');
    });

    $('catalog-grid').addEventListener('click', function (event) {
      var editId = event.target.getAttribute('data-edit-product');
      var toggleId = event.target.getAttribute('data-toggle-product');
      if (editId) {
        openProductModal(productById(editId));
      }
      if (toggleId) {
        state.products = state.products.map(function (product) {
          if (product.id !== toggleId) return product;
          product.active = !product.active;
          product.updatedAt = nowIso();
          return product;
        });
        saveState();
        renderAll();
        toast('Product status updated');
      }
    });

    ['user-search', 'filter-product', 'filter-role', 'filter-status'].forEach(function (id) {
      $(id).addEventListener('input', renderUsers);
      $(id).addEventListener('change', renderUsers);
    });

    $('btn-export-json').addEventListener('click', exportJson);
    $('btn-export-csv').addEventListener('click', exportCsv);
    $('btn-import-json').addEventListener('click', function () {
      var file = $('import-json').files && $('import-json').files[0];
      if (!file) {
        toast('Choose a JSON backup file first');
        return;
      }
      if (!window.confirm('Importing replaces the users and products stored in this browser. Continue?')) return;
      importJsonFile(file);
    });

    document.querySelectorAll('.modal-backdrop').forEach(function (backdrop) {
      backdrop.addEventListener('click', function (event) {
        if (event.target === backdrop) backdrop.classList.remove('open');
      });
    });
  }

  function init() {
    loadState();
    bindEvents();
    if (restoreSession()) {
      showApp(true);
      renderAll();
    } else {
      showApp(false);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
