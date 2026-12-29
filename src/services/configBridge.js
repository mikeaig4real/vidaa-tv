/**
 * Config bridge supporting all 3 zero-typing flows:
 *  1. LAN phone pairing (GET /api/pair?code=XXXX)
 *  2. Client-side #setup=<base64url-json> hash fragment import (works on GitHub/Cloudflare Pages)
 *  3. Optional PC drop-in file (GET /api/local-config -> git-ignored config.local.json)
 */
const ALLOWED_KEYS = [
  'tmdbKey',
  'jellyfinUrl',
  'jellyfinApiKey',
  'jellyfinUserId',
  'localBaseUrl',
  'catalogMode',
  'preferredBackend',
  'includeTestMatrix',
  'autoplayNext',
  'telemetry'
];

export function sanitizeSettingsPatch(raw) {
  const patch = {};
  if (!raw || typeof raw !== 'object') return patch;
  ALLOWED_KEYS.forEach((k) => {
    if (typeof raw[k] !== 'undefined' && raw[k] !== null) {
      if (k === 'includeTestMatrix' || k === 'autoplayNext' || k === 'telemetry') {
        patch[k] = !!raw[k];
      } else {
        patch[k] = String(raw[k]).trim();
      }
    }
  });
  return patch;
}

function base64UrlDecode(str) {
  let b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
  while (b64.length % 4 !== 0) b64 += '=';
  const bin = atob(b64);
  try {
    // Handle UTF-8 safely on Chrome 74
    const escaped = bin.split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('');
    return decodeURIComponent(escaped);
  } catch (e) {
    return bin;
  }
}

/**
 * Reads and immediately clears #setup=<base64url-json> from the URL bar.
 * Hash fragments are never sent to servers/CDNs.
 */
export function consumeSetupHash() {
  try {
    const hash = window.location.hash || '';
    const prefix = '#setup=';
    if (hash.indexOf(prefix) !== 0) return null;
    const encoded = hash.slice(prefix.length);
    if (!encoded) return null;
    const parsed = JSON.parse(base64UrlDecode(encoded));
    const patch = sanitizeSettingsPatch(parsed);
    if (window.history && typeof window.history.replaceState === 'function') {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } else {
      window.location.hash = '';
    }
    return Object.keys(patch).length > 0 ? patch : null;
  } catch (e) {
    return null;
  }
}

export function generatePairCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function pollPairingCode(baseUrl, code) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  return fetch(`${base}/api/pair?code=${encodeURIComponent(code)}`).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }).then((json) => {
    if (json && json.pending === false && json.settings) {
      return sanitizeSettingsPatch(json.settings);
    }
    return null;
  });
}

export function fetchLocalConfig(baseUrl) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  return fetch(`${base}/api/local-config`).then((res) => {
    if (res.status === 404) throw new Error('No config.local.json found on PC');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }).then((json) => {
    if (!json || !json.settings) throw new Error('Empty config file');
    return sanitizeSettingsPatch(json.settings);
  });
}

export function fetchServerInfo(baseUrl) {
  const base = (baseUrl || '').replace(/\/+$/, '');
  return fetch(`${base}/api/info`).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  });
}
