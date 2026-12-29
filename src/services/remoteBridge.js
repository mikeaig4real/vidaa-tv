/**
 * Zero-dependency SSE remote client (EventSource is native in Chrome 74 / Odin 74).
 * Connects the TV to server.mjs /api/remote/stream?code=XXXX for:
 *  - Live phone/laptop typing into Search
 *  - Touch D-pad / media key dispatch (synthesizes window keydown using existing KEYS map)
 *  - Tab switching & instant sanitized settings updates
 */
import { readStore, writeStore } from './storage.js';
import { sanitizeSettingsPatch } from './configBridge.js';

const CODE_KEY = 'remote_code';

export function getOrCreateRemoteCode() {
  const existing = readStore(CODE_KEY, '');
  if (/^[0-9]{4,6}$/.test(String(existing || ''))) return String(existing);
  const code = String(Math.floor(1000 + Math.random() * 9000));
  writeStore(CODE_KEY, code);
  return code;
}

export function dispatchRemoteKey(keyCode) {
  const kc = Number(keyCode) || 0;
  if (!kc) return;
  try {
    const ev = document.createEvent('Event');
    ev.initEvent('keydown', true, true);
    ev.keyCode = kc;
    ev.which = kc;
    window.dispatchEvent(ev);
  } catch (e) {
    try {
      window.dispatchEvent(new KeyboardEvent('keydown', { keyCode: kc, which: kc, bubbles: true, cancelable: true }));
    } catch (e2) {}
  }
}

export function connectRemoteBridge(baseUrl, code, handlers) {
  if (typeof window.EventSource !== 'function' || !code) {
    return { close: () => {} };
  }
  const base = (baseUrl || '').replace(/\/+$/, '');
  const h = handlers || {};
  let es = null;
  let closed = false;

  try {
    es = new window.EventSource(`${base}/api/remote/stream?code=${encodeURIComponent(code)}`);
    es.onopen = () => {
      if (!closed && h.onStatus) h.onStatus(true);
    };
    es.onerror = () => {
      if (!closed && h.onStatus) h.onStatus(false);
    };
    es.onmessage = (ev) => {
      if (closed || !ev || !ev.data) return;
      let msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (e) {
        return;
      }
      if (!msg || !msg.action) return;
      if (msg.action === 'key' && msg.keyCode) {
        dispatchRemoteKey(msg.keyCode);
      } else if (msg.action === 'text' && h.onText) {
        h.onText(typeof msg.value === 'string' ? msg.value : '', msg.mode || 'replace');
      } else if (msg.action === 'tab' && msg.tab && h.onTab) {
        h.onTab(String(msg.tab));
      } else if (msg.action === 'settings' && msg.settings && h.onSettings) {
        const patch = sanitizeSettingsPatch(msg.settings);
        if (Object.keys(patch).length > 0) h.onSettings(patch);
      }
    };
  } catch (err) {
    if (h.onStatus) h.onStatus(false);
  }

  return {
    close() {
      closed = true;
      if (es) {
        try { es.close(); } catch (e) {}
        es = null;
      }
    }
  };
}
