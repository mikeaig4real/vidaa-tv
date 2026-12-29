/**
 * Safe versioned localStorage adapter. UI never touches window.localStorage directly.
 */
const PREFIX = 'vidaa_tv_v1:';

export function readStore(key, fallback) {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch (err) {
    return fallback;
  }
}

export function writeStore(key, value) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value));
    return true;
  } catch (err) {
    return false;
  }
}

export function removeStore(key) {
  try {
    window.localStorage.removeItem(PREFIX + key);
  } catch (err) {}
}

export function clearAllStore() {
  try {
    const keys = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.indexOf(PREFIX) === 0) keys.push(k);
    }
    keys.forEach((k) => window.localStorage.removeItem(k));
  } catch (err) {}
}
