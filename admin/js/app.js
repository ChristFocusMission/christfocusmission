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
      username: 'admin',
      email: 'admin@christfocusmission.org',
      aliases: ['admin', 'david', 'david@christfocusmission.org', 'admin@christfocusmission.org'],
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
      username: 'nelson',
      email: 'nelsonrichard094@gmail.com',
      aliases: ['nelson', 'nelsonrichard', 'nelsonrichard094', 'nelsonrichard094@gmail.com'],
      phone: '',
      role: 'Admin',
      status: 'active',
      productAccess: {
        'product-crm': true,
        'product-kingdavid-students': true
      }
    }
  ];

  var DEFAULT_PASSWORDS = {
    'user-1': 'cfmAdmin2026!',
    'user-nelson': 'nels@2026'
  };

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyAyoxnt1x07052JMsHxlNpQlMWJpvOeNis',
    authDomain: 'cfmcrm.firebaseapp.com',
    projectId: 'cfmcrm',
    storageBucket: 'cfmcrm.firebasestorage.app',
    messagingSenderId: '870114446681',
    appId: '1:870114446681:web:c4b46027cb81c22e5e1048'
  };

  var FALLBACK_ADMINS = [
    {
      id: 'user-1',
      username: 'admin',
      email: 'admin@christfocusmission.org',
      aliases: ['admin', 'david', 'david@christfocusmission.org', 'admin@christfocusmission.org'],
      password: 'cfmAdmin2026!',
      name: 'Pastor David',
      role: 'admin',
      active: true
    },
    {
      id: 'user-nelson',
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
    var email = String(user.email || '').trim();
    var username = String(user.username || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
    if (!username) username = CFMAuth.usernameFromEmail(email);
    var aliases = Array.isArray(user.aliases) ? user.aliases.map(function (alias) {
      return String(alias || '').trim().toLowerCase();
    }).filter(Boolean) : [];
    [username, email.toLowerCase()].forEach(function (alias) {
      if (alias && aliases.indexOf(alias) === -1) aliases.push(alias);
    });
    var next = {
      id: user.id || uid('user'),
      name: String(user.name || '').trim(),
      username: username,
      email: email,
      aliases: aliases,
      phone: String(user.phone || '').trim(),
      role: role,
      status: user.status === 'inactive' ? 'inactive' : 'active',
      productAccess: access,
      createdAt: user.createdAt || nowIso(),
      updatedAt: user.updatedAt || nowIso()
    };
    if (user.passwordHash && user.passwordSalt) {
      next.passwordHash = String(user.passwordHash);
      next.passwordSalt = String(user.passwordSalt);
      next.passwordAlgo = user.passwordAlgo || CFMAuth.ALGO;
      next.passwordUpdatedAt = user.passwordUpdatedAt || next.updatedAt;
    }
    return next;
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
          ensureSeedUsers();
          return parsed;
        }
      }
    } catch (err) {
      console.warn('Could not read admin portal records:', err);
    }
    var seeded = defaultState();
    state.products = seeded.products;
    state.users = seeded.users;
    saveState();
    return { products: state.products, users: state.users, seeded: true };
  }

  function ensureSeedUsers() {
    var changed = false;
    DEFAULT_USERS.forEach(function (seed) {
      var exists = state.users.some(function (user) {
        return user.id === seed.id || (user.email && user.email.toLowerCase() === seed.email.toLowerCase());
      });
      if (!exists) {
        state.users.push(normalizeUser(seed, state.products));
        changed = true;
      }
    });
    if (changed) saveState();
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

  function publicUser(user) {
    return CFMAuth.stripPlaintext(user);
  }

  function saveState() {
    state.users = state.users.map(publicUser);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 2,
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

  function portalLoginUsers() {
    return state.users.map(function (user) {
      return {
        id: user.id,
        name: user.name,
        username: user.username,
        email: user.email,
        aliases: user.aliases,
        role: user.role === 'Admin' ? 'admin' : 'crm',
        active: user.status === 'active',
        passwordHash: user.passwordHash,
        passwordSalt: user.passwordSalt,
        passwordAlgo: user.passwordAlgo
      };
    });
  }

  function findStoredUser(list, candidate) {
    if (!candidate) return null;
    return (list || []).find(function (user) {
      return (candidate.id && user.id === candidate.id) ||
        (candidate.email && user.email && user.email.toLowerCase() === String(candidate.email).toLowerCase()) ||
        (candidate.username && user.username && user.username.toLowerCase() === String(candidate.username).toLowerCase());
    }) || null;
  }

  async function matchLogin(input, password) {
    var portalUsers = portalLoginUsers();
    var crmUsers = crmDirectory();
    var pools = [portalUsers, crmUsers, FALLBACK_ADMINS];
    for (var p = 0; p < pools.length; p += 1) {
      var users = pools[p];
      for (var i = 0; i < users.length; i += 1) {
        var user = users[i];
        if (!CFMAuth.identityMatches(user, input)) continue;
        var storedPortal = findStoredUser(state.users, user);
        if (storedPortal && storedPortal.status === 'inactive') return null;
        if (user.active === false || user.status === 'inactive') continue;
        var storedCrm = findStoredUser(crmUsers, user);
        var credentialUser = user;
        if (storedPortal && CFMAuth.hasHash(storedPortal)) credentialUser = storedPortal;
        else if (storedCrm && CFMAuth.hasCredential(storedCrm)) credentialUser = storedCrm;
        if (await CFMAuth.verifyPassword(password, credentialUser)) {
          return {
            id: (storedPortal && storedPortal.id) || user.id,
            name: (storedPortal && storedPortal.name) || user.name,
            username: (storedPortal && storedPortal.username) || user.username,
            email: (storedPortal && storedPortal.email) || user.email,
            role: (storedPortal && storedPortal.role === 'Admin') || String(user.role || '').toLowerCase() === 'admin' ? 'admin' : (user.role || 'crm')
          };
        }
        if (CFMAuth.hasHash(credentialUser)) return null;
      }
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
      var passwordPill = CFMAuth.hasHash(user)
        ? '<span class="pill pill-on password-status">Password set</span>'
        : '<span class="pill pill-off password-status">No password</span>';
      return (
        '<tr>' +
          '<td data-label="User">' +
            '<div class="user-name">' + escapeHtml(user.name) + '</div>' +
            '<div class="user-meta">' + escapeHtml(user.username ? user.username + ' · ' : '') + escapeHtml(user.email) + (user.phone ? ' · ' + escapeHtml(user.phone) : '') + '</div>' +
            passwordPill +
          '</td>' +
          '<td data-label="Role">' + rolePill(user.role) + '</td>' +
          '<td data-label="Status">' + statusPill + '</td>' +
          '<td data-label="Product access"><div class="access-list">' + access + '</div></td>' +
          '<td data-label="Actions">' +
            '<div class="row-actions">' +
              '<button class="btn btn-ghost btn-sm" type="button" data-edit-user="' + escapeHtml(user.id) + '">Edit</button>' +
              '<button class="btn btn-secondary btn-sm" type="button" data-reset-password="' + escapeHtml(user.id) + '">Set / Reset Password</button>' +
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

  function setPasswordVisible(inputId, buttonId, visible) {
    var input = $(inputId);
    var button = $(buttonId);
    if (!input) return;
    input.type = visible ? 'text' : 'password';
    if (button) button.textContent = visible ? 'Hide' : 'Show';
  }

  function togglePasswordVisible(inputId, buttonId) {
    var input = $(inputId);
    if (!input) return;
    setPasswordVisible(inputId, buttonId, input.type === 'password');
  }

  async function copyPasswordValue(inputId) {
    var input = $(inputId);
    var value = input ? input.value : '';
    if (!value) {
      toast('Generate or enter a password first');
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        input.type = 'text';
        input.select();
        document.execCommand('copy');
      }
      toast('Password copied');
    } catch (err) {
      toast('Could not copy the password');
    }
  }

  function fillGeneratedPassword(passwordId, confirmId, toggleId, confirmToggleId) {
    var generated = CFMAuth.generatePassword(14);
    $(passwordId).value = generated;
    if ($(confirmId)) $(confirmId).value = generated;
    setPasswordVisible(passwordId, toggleId, true);
    if (confirmId) setPasswordVisible(confirmId, confirmToggleId, true);
    toast('Strong password generated');
  }

  function openUserModal(user) {
    $('user-modal-title').textContent = user ? 'Edit user' : 'Add user';
    $('user-id').value = user ? user.id : '';
    $('user-name').value = user ? user.name : '';
    $('user-email').value = user ? user.email : '';
    $('user-username').value = user ? user.username : '';
    $('user-phone').value = user ? user.phone : '';
    $('user-role').value = user ? user.role : 'Staff';
    $('user-status').value = user ? user.status : 'active';
    $('user-password').value = '';
    $('user-password-confirm').value = '';
    $('user-password').required = !user;
    $('user-password-confirm').required = !user;
    $('user-password-fields').classList.toggle('hidden', !!user);
    setPasswordVisible('user-password', 'btn-toggle-user-password', false);
    setPasswordVisible('user-password-confirm', 'btn-toggle-user-password-confirm', false);
    fillAccessGrid(user ? user.productAccess : {});
    openModal('user-modal');
    $('user-name').focus();
  }

  function openPasswordModal(user) {
    if (!user) return;
    $('password-user-id').value = user.id;
    $('password-user-label').textContent = 'Set a new login password for ' + user.name + ' (' + (user.username || user.email) + ').';
    $('reset-password').value = '';
    $('reset-password-confirm').value = '';
    setPasswordVisible('reset-password', 'btn-toggle-reset-password', false);
    setPasswordVisible('reset-password-confirm', 'btn-toggle-reset-password-confirm', false);
    openModal('password-modal');
    $('reset-password').focus();
  }

  function validatePasswordPair(password, confirm) {
    if (!password || password.length < 8) return 'Password must be at least 8 characters.';
    if (password !== confirm) return 'Passwords do not match.';
    return '';
  }

  function crmRoleFor(user) {
    return user.role === 'Admin' ? 'admin' : 'crm';
  }

  function crmRecordFromPortalUser(user) {
    return CFMAuth.stripPlaintext({
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      aliases: user.aliases,
      phone: user.phone,
      role: crmRoleFor(user),
      title: user.role,
      active: user.status === 'active',
      passwordHash: user.passwordHash,
      passwordSalt: user.passwordSalt,
      passwordAlgo: user.passwordAlgo,
      passwordUpdatedAt: user.passwordUpdatedAt,
      updatedAt: user.updatedAt,
      createdAt: user.createdAt
    });
  }

  function syncCrmLocalUser(user, remove) {
    var users = crmDirectory().slice();
    var idx = users.findIndex(function (item) {
      return item.id === user.id ||
        (item.email && user.email && item.email.toLowerCase() === user.email.toLowerCase()) ||
        (item.username && user.username && item.username.toLowerCase() === user.username.toLowerCase());
    });
    if (remove) {
      if (idx !== -1 && user.id !== 'user-1' && user.id !== 'user-nelson') {
        users.splice(idx, 1);
      }
    } else if (idx === -1) {
      users.push(crmRecordFromPortalUser(user));
    } else {
      users[idx] = Object.assign({}, users[idx], crmRecordFromPortalUser(user), { id: users[idx].id || user.id });
      delete users[idx].password;
    }
    localStorage.setItem(CRM_USERS_KEY, JSON.stringify(users.map(CFMAuth.stripPlaintext)));
  }

  function initFirebase() {
    try {
      if (typeof firebase === 'undefined') return null;
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CONFIG);
      return firebase.firestore();
    } catch (err) {
      console.warn('Firebase is unavailable for admin password sync:', err);
      return null;
    }
  }

  async function syncFirebaseUser(user, remove) {
    var db = initFirebase();
    if (!db) return false;
    try {
      var docId = user.id;
      var snapshot = await db.collection('cfm_users').where('email', '==', user.email).limit(1).get();
      if (!snapshot.empty) docId = snapshot.docs[0].id;
      var ref = db.collection('cfm_users').doc(docId);
      if (remove) {
        if (user.id !== 'user-1' && user.id !== 'user-nelson') await ref.delete();
        return true;
      }
      var payload = crmRecordFromPortalUser(user);
      payload.password = firebase.firestore.FieldValue.delete();
      await ref.set(payload, { merge: true });
      return true;
    } catch (err) {
      console.warn('Could not sync hashed password to Firebase:', err);
      return false;
    }
  }

  function withTimeout(promise, ms) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = setTimeout(function () {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      }, ms);
      promise.then(function (value) {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(value);
        }
      }).catch(function () {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(false);
        }
      });
    });
  }

  function persistUserCredentials(user, remove) {
    syncCrmLocalUser(user, remove);
    withTimeout(syncFirebaseUser(user, remove), 2500);
  }

  async function migrateAndSeedPasswords(parsed) {
    var sourceUsers = parsed && Array.isArray(parsed.users) ? parsed.users : [];
    var changed = false;
    for (var i = 0; i < state.users.length; i += 1) {
      var user = state.users[i];
      var original = sourceUsers.find(function (item) { return item.id === user.id; }) || {};
      if (CFMAuth.hasHash(user)) {
        if (original.password) changed = true;
        continue;
      }
      var fallback = original.password || DEFAULT_PASSWORDS[user.id] || '';
      if (!fallback) {
        var crmMatch = findStoredUser(crmDirectory(), user);
        if (crmMatch && crmMatch.password) fallback = crmMatch.password;
        if (crmMatch && CFMAuth.hasHash(crmMatch)) {
          user.passwordHash = crmMatch.passwordHash;
          user.passwordSalt = crmMatch.passwordSalt;
          user.passwordAlgo = crmMatch.passwordAlgo || CFMAuth.ALGO;
          user.passwordUpdatedAt = crmMatch.passwordUpdatedAt || nowIso();
          changed = true;
          continue;
        }
      }
      if (!fallback) continue;
      var hashed = await CFMAuth.applyPassword(user, fallback);
      state.users[i] = normalizeUser(hashed, state.products);
      changed = true;
    }
    if (changed) saveState();
    for (var j = 0; j < state.users.length; j += 1) {
      if (CFMAuth.hasHash(state.users[j])) syncCrmLocalUser(state.users[j], false);
    }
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
        users: state.users.map(publicUser)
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
        ensureSeedUsers();
        migrateAndSeedPasswords(parsed).then(function () {
          saveState();
          renderAll();
          toast('Backup imported');
        });
        return;
      } catch (err) {
        toast('Could not import that backup file');
      }
    };
    reader.readAsText(file);
  }

  function bindEvents() {
    $('login-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var error = $('login-error');
      var matched = await matchLogin($('login-username').value, $('login-password').value);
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
    $('btn-cancel-password').addEventListener('click', function () {
      closeModal('password-modal');
    });
    $('btn-toggle-user-password').addEventListener('click', function () {
      togglePasswordVisible('user-password', 'btn-toggle-user-password');
    });
    $('btn-toggle-user-password-confirm').addEventListener('click', function () {
      togglePasswordVisible('user-password-confirm', 'btn-toggle-user-password-confirm');
    });
    $('btn-toggle-reset-password').addEventListener('click', function () {
      togglePasswordVisible('reset-password', 'btn-toggle-reset-password');
    });
    $('btn-toggle-reset-password-confirm').addEventListener('click', function () {
      togglePasswordVisible('reset-password-confirm', 'btn-toggle-reset-password-confirm');
    });
    $('btn-generate-user-password').addEventListener('click', function () {
      fillGeneratedPassword('user-password', 'user-password-confirm', 'btn-toggle-user-password', 'btn-toggle-user-password-confirm');
    });
    $('btn-generate-reset-password').addEventListener('click', function () {
      fillGeneratedPassword('reset-password', 'reset-password-confirm', 'btn-toggle-reset-password', 'btn-toggle-reset-password-confirm');
    });
    $('btn-copy-user-password').addEventListener('click', function () {
      copyPasswordValue('user-password');
    });
    $('btn-copy-reset-password').addEventListener('click', function () {
      copyPasswordValue('reset-password');
    });
    $('user-email').addEventListener('blur', function () {
      if (!$('user-id').value && !$('user-username').value) {
        $('user-username').value = CFMAuth.usernameFromEmail($('user-email').value);
      }
    });
    $('btn-add-product').addEventListener('click', function () {
      openProductModal(null);
    });
    $('btn-cancel-product').addEventListener('click', function () {
      closeModal('product-modal');
    });

    $('user-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var id = $('user-id').value;
      var existing = id ? state.users.find(function (user) { return user.id === id; }) : null;
      var payload = normalizeUser({
        id: id || uid('user'),
        name: $('user-name').value,
        username: $('user-username').value,
        email: $('user-email').value,
        phone: $('user-phone').value,
        role: $('user-role').value,
        status: $('user-status').value,
        productAccess: collectAccessFromForm(),
        passwordHash: existing ? existing.passwordHash : undefined,
        passwordSalt: existing ? existing.passwordSalt : undefined,
        passwordAlgo: existing ? existing.passwordAlgo : undefined,
        passwordUpdatedAt: existing ? existing.passwordUpdatedAt : undefined,
        createdAt: existing ? existing.createdAt : nowIso(),
        updatedAt: nowIso()
      }, state.products);
      if (!payload.name || !payload.email) {
        toast('Name and email are required');
        return;
      }
      var duplicate = state.users.some(function (user) {
        return (user.email.toLowerCase() === payload.email.toLowerCase() || user.username === payload.username) && user.id !== payload.id;
      });
      if (duplicate) {
        toast('That email or username is already in the directory');
        return;
      }
      if (!id) {
        var passwordError = validatePasswordPair($('user-password').value, $('user-password-confirm').value);
        if (passwordError) {
          toast(passwordError);
          return;
        }
        payload = normalizeUser(await CFMAuth.applyPassword(payload, $('user-password').value), state.products);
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
        toast('User added with a login password');
      }
      saveState();
      persistUserCredentials(payload, false);
      closeModal('user-modal');
      renderAll();
    });

    $('password-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var id = $('password-user-id').value;
      var target = state.users.find(function (user) { return user.id === id; });
      if (!target) return;
      var passwordError = validatePasswordPair($('reset-password').value, $('reset-password-confirm').value);
      if (passwordError) {
        toast(passwordError);
        return;
      }
      var updated = normalizeUser(await CFMAuth.applyPassword(target, $('reset-password').value), state.products);
      updated.updatedAt = nowIso();
      state.users = state.users.map(function (user) {
        return user.id === id ? updated : user;
      });
      saveState();
      persistUserCredentials(updated, false);
      closeModal('password-modal');
      renderAll();
      toast('Password updated for ' + updated.name);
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
      var resetId = event.target.getAttribute('data-reset-password');
      var toggleId = event.target.getAttribute('data-toggle-user');
      var removeId = event.target.getAttribute('data-remove-user');
      if (editId) {
        openUserModal(state.users.find(function (user) { return user.id === editId; }));
      }
      if (resetId) {
        openPasswordModal(state.users.find(function (user) { return user.id === resetId; }));
      }
      if (toggleId) {
        var toggled = null;
        state.users = state.users.map(function (user) {
          if (user.id !== toggleId) return user;
          user.status = user.status === 'active' ? 'inactive' : 'active';
          user.updatedAt = nowIso();
          toggled = user;
          return user;
        });
        saveState();
        if (toggled) persistUserCredentials(toggled, false);
        renderAll();
        toast('User status updated');
      }
      if (removeId) {
        var target = state.users.find(function (user) { return user.id === removeId; });
        if (!target) return;
        if (!window.confirm('Remove ' + target.name + ' from the directory?')) return;
        state.users = state.users.filter(function (user) { return user.id !== removeId; });
        saveState();
        persistUserCredentials(target, true);
        renderAll();
        toast('User removed');
      }
    });

    $('users-body').addEventListener('change', function (event) {
      var userId = event.target.getAttribute('data-access-user');
      var productId = event.target.getAttribute('data-access-product');
      if (!userId || !productId) return;
      var accessUser = null;
      state.users = state.users.map(function (user) {
        if (user.id !== userId) return user;
        user.productAccess[productId] = event.target.checked;
        user.updatedAt = nowIso();
        accessUser = user;
        return user;
      });
      if (accessUser) persistUserCredentials(accessUser, false);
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

  async function init() {
    var parsed = loadState();
    await migrateAndSeedPasswords(parsed);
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
