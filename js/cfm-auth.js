/**
 * Christ Focus Mission shared password helpers.
 * Stores salted SHA-256 hashes only. Plaintext passwords are never written to storage.
 */
(function (global) {
  'use strict';

  var ALGO = 'sha256-salt';

  function toHex(buffer) {
    return Array.prototype.map.call(new Uint8Array(buffer), function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
  }

  function randomSalt() {
    var bytes = new Uint8Array(16);
    if (global.crypto && global.crypto.getRandomValues) {
      global.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    return toHex(bytes);
  }

  async function sha256Hex(text) {
    if (!global.crypto || !global.crypto.subtle || !global.TextEncoder) {
      throw new Error('Secure password hashing is not available in this browser.');
    }
    var data = new TextEncoder().encode(String(text));
    var digest = await global.crypto.subtle.digest('SHA-256', data);
    return toHex(digest);
  }

  function hasHash(user) {
    return !!(user && user.passwordHash && user.passwordSalt);
  }

  function hasCredential(user) {
    return hasHash(user) || !!(user && user.password);
  }

  function stripPlaintext(user) {
    if (!user || typeof user !== 'object') return user;
    var next = {};
    Object.keys(user).forEach(function (key) {
      if (key !== 'password') next[key] = user[key];
    });
    return next;
  }

  async function hashPassword(password) {
    var secret = String(password || '');
    var salt = randomSalt();
    var hash = await sha256Hex(salt + ':' + secret);
    return {
      passwordSalt: salt,
      passwordHash: hash,
      passwordAlgo: ALGO,
      passwordUpdatedAt: new Date().toISOString()
    };
  }

  async function applyPassword(user, password) {
    var creds = await hashPassword(password);
    var next = stripPlaintext(user || {});
    next.passwordSalt = creds.passwordSalt;
    next.passwordHash = creds.passwordHash;
    next.passwordAlgo = creds.passwordAlgo;
    next.passwordUpdatedAt = creds.passwordUpdatedAt;
    return next;
  }

  async function verifyPassword(password, user) {
    if (!user) return false;
    var secret = String(password || '');
    var trimmed = secret.trim();
    if (hasHash(user)) {
      var hashed = await sha256Hex(user.passwordSalt + ':' + secret);
      if (hashed === user.passwordHash) return true;
      if (trimmed !== secret) {
        var hashedTrimmed = await sha256Hex(user.passwordSalt + ':' + trimmed);
        if (hashedTrimmed === user.passwordHash) return true;
      }
      return false;
    }
    if (user.password) {
      return user.password === secret || user.password === trimmed;
    }
    return false;
  }

  async function migrateUser(user, fallbackPlaintext) {
    if (!user || typeof user !== 'object') return user;
    if (hasHash(user)) return stripPlaintext(user);
    var source = user.password || fallbackPlaintext || '';
    if (!source) return stripPlaintext(user);
    return applyPassword(user, source);
  }

  function identityMatches(user, input) {
    if (!user) return false;
    var needle = String(input || '').trim().toLowerCase();
    if (!needle) return false;
    var username = String(user.username || '').toLowerCase();
    var email = String(user.email || '').toLowerCase();
    var aliases = Array.isArray(user.aliases) ? user.aliases : [];
    if (username && username === needle) return true;
    if (email && email === needle) return true;
    return aliases.some(function (alias) {
      return String(alias || '').toLowerCase() === needle;
    });
  }

  function generatePassword(length) {
    var size = Math.max(12, Number(length) || 14);
    var lowers = 'abcdefghijkmnopqrstuvwxyz';
    var uppers = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    var digits = '23456789';
    var symbols = '!@#$%&*?';
    var all = lowers + uppers + digits + symbols;
    var picks = [
      lowers.charAt(randIndex(lowers.length)),
      uppers.charAt(randIndex(uppers.length)),
      digits.charAt(randIndex(digits.length)),
      symbols.charAt(randIndex(symbols.length))
    ];
    while (picks.length < size) {
      picks.push(all.charAt(randIndex(all.length)));
    }
    for (var i = picks.length - 1; i > 0; i -= 1) {
      var j = randIndex(i + 1);
      var tmp = picks[i];
      picks[i] = picks[j];
      picks[j] = tmp;
    }
    return picks.join('');
  }

  function randIndex(max) {
    if (global.crypto && global.crypto.getRandomValues) {
      var buf = new Uint32Array(1);
      global.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  function usernameFromEmail(email) {
    var local = String(email || '').split('@')[0] || 'user';
    return local.toLowerCase().replace(/[^a-z0-9._-]/g, '') || 'user';
  }

  async function migrateUsers(users, fallbackById) {
    var list = Array.isArray(users) ? users : [];
    var next = [];
    for (var i = 0; i < list.length; i += 1) {
      var user = list[i];
      var fallback = fallbackById && user && user.id ? fallbackById[user.id] : '';
      next.push(await migrateUser(user, fallback));
    }
    return next;
  }

  global.CFMAuth = {
    ALGO: ALGO,
    hasHash: hasHash,
    hasCredential: hasCredential,
    stripPlaintext: stripPlaintext,
    hashPassword: hashPassword,
    applyPassword: applyPassword,
    verifyPassword: verifyPassword,
    migrateUser: migrateUser,
    migrateUsers: migrateUsers,
    identityMatches: identityMatches,
    generatePassword: generatePassword,
    usernameFromEmail: usernameFromEmail
  };
})(window);
