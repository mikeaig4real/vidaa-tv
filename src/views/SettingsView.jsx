import { useEffect, useRef, useState } from 'preact/hooks';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { fetchLocalConfig, fetchServerInfo, generatePairCode, pollPairingCode } from '../services/configBridge.js';
import { KEYS, isBackKey } from '../tv/keys.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const CATALOG_MODES = ['auto', 'mock', 'tmdb', 'jellyfin'];
const CATALOG_LABELS = {
  auto: 'Auto (Jellyfin → TMDB → Demo)',
  mock: 'Offline Demo',
  tmdb: 'TMDB v3',
  jellyfin: 'Jellyfin'
};

const BACKEND_MODES = ['open-hls', 'local', 'jellyfin', 'demo-mp4'];
const BACKEND_LABELS = {
  'open-hls': 'Open HLS (Mux)',
  local: 'Local server.mjs (media/)',
  jellyfin: 'Jellyfin (HLS / Direct)',
  'demo-mp4': 'Direct MP4'
};

export function SettingsView({
  settings,
  activeCatalogLabel,
  localCount,
  remoteCode,
  remoteConnected,
  isNavFocused,
  onFocusNav,
  onUpdateSetting,
  onResetSettings,
  onClearLibrary,
  onNotify
}) {
  const [idx, setIdx] = useState(0);
  const [modalMode, setModalMode] = useState(null); // null | 'clear' | 'reset' | 'pair' | 'remote'
  const [modalFocus, setModalFocus] = useState(0);
  const [pairCode, setPairCode] = useState('');
  const [pairUrl, setPairUrl] = useState('');
  const [pairStatus, setPairStatus] = useState('Waiting for phone...');
  const scrollerRef = useRef(null);
  const listRef = useRef(null);

  const pairBase = (settings.localBaseUrl || '').replace(/\/+$/, '');

  // Poll server.mjs every 2s while pairing modal is open
  useEffect(() => {
    if (modalMode !== 'pair' || !pairCode) return undefined;
    let cancelled = false;
    setPairStatus('Waiting for phone...');

    fetchServerInfo(pairBase)
      .then((info) => {
        if (cancelled) return;
        const host = pairBase || (info && info.lanIps && info.lanIps[0] ? `http://${info.lanIps[0]}:${info.port || 8088}` : window.location.origin);
        setPairUrl(`${host}/pair.html?code=${pairCode}`);
      })
      .catch(() => {
        if (!cancelled) {
          const fallbackHost = pairBase || window.location.origin;
          setPairUrl(`${fallbackHost}/pair.html?code=${pairCode}`);
        }
      });

    const timer = setInterval(() => {
      pollPairingCode(pairBase, pairCode)
        .then((patch) => {
          if (cancelled || !patch) return;
          onUpdateSetting(patch);
          setModalMode(null);
          if (onNotify) onNotify('Settings received from phone!');
        })
        .catch(() => {
          if (!cancelled) setPairStatus('Cannot reach server.mjs — check Local server URL');
        });
    }, 2000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [modalMode, pairCode, pairBase, onUpdateSetting, onNotify]);

  function openPairModal() {
    const code = generatePairCode();
    setPairCode(code);
    setPairUrl(`${pairBase || window.location.origin}/pair.html?code=${code}`);
    setModalMode('pair');
    setModalFocus(0);
  }

  function handleImportFromPc() {
    fetchLocalConfig(pairBase)
      .then((patch) => {
        onUpdateSetting(patch);
        if (onNotify) onNotify('Imported settings from config.local.json');
      })
      .catch((err) => {
        if (onNotify) onNotify(err && err.message ? err.message : 'Import failed');
      });
  }

  function cycleCatalog() {
    const cur = CATALOG_MODES.indexOf(settings.catalogMode || 'auto');
    onUpdateSetting({ catalogMode: CATALOG_MODES[(cur + 1) % CATALOG_MODES.length] });
  }

  function cycleBackend() {
    const cur = BACKEND_MODES.indexOf(settings.preferredBackend || 'open-hls');
    onUpdateSetting({ preferredBackend: BACKEND_MODES[(cur + 1) % BACKEND_MODES.length] });
  }

  function promptValue(label, current, onSave) {
    if (typeof window.prompt !== 'function') return;
    const val = window.prompt(label, current || '');
    if (val !== null) onSave(val.trim());
  }

  const rows = [
    {
      id: 'phoneRemote',
      label: 'Phone / Laptop Live Remote',
      desc: `Code: ${remoteCode || '----'} · Live Search typing + touch D-pad via /remote.html`,
      value: remoteConnected ? 'Connected ●' : 'Ready',
      action: () => {
        fetchServerInfo(pairBase)
          .then((info) => {
            const host = pairBase || (info && info.lanIps && info.lanIps[0] ? `http://${info.lanIps[0]}:${info.port || 8088}` : window.location.origin);
            setPairUrl(`${host}/remote.html?code=${remoteCode}`);
          })
          .catch(() => {
            setPairUrl(`${pairBase || window.location.origin}/remote.html?code=${remoteCode}`);
          });
        setModalMode('remote');
      }
    },
    {
      id: 'pairPhone',
      label: 'Pair from phone (LAN — zero typing)',
      desc: 'Open pair.html on your phone to paste TMDB / Jellyfin keys straight to this TV.',
      value: 'Pair now',
      action: openPairModal
    },
    {
      id: 'importPc',
      label: 'Import from PC (config.local.json)',
      desc: 'One-click import of git-ignored config.local.json served by server.mjs.',
      value: 'Import',
      action: handleImportFromPc
    },
    {
      id: 'catalogMode',
      label: 'Catalog source',
      desc: `Active: ${activeCatalogLabel}. Press OK to cycle.`,
      value: CATALOG_LABELS[settings.catalogMode] || 'Auto',
      action: cycleCatalog
    },
    {
      id: 'preferredBackend',
      label: 'Default playback backend',
      desc: `Local media/ files detected: ${localCount}. Press OK to cycle.`,
      value: BACKEND_LABELS[settings.preferredBackend] || 'Open HLS (Mux)',
      action: cycleBackend
    },
    {
      id: 'localBaseUrl',
      label: 'Local server URL (optional)',
      desc: 'Blank = same origin. Set http://<PC_IP>:8088 when hosted on Cloudflare/GitHub Pages.',
      value: settings.localBaseUrl || 'Same origin',
      action: () => promptValue('Enter local server.mjs URL (blank for same origin):', settings.localBaseUrl, (v) => onUpdateSetting({ localBaseUrl: v }))
    },
    {
      id: 'tmdbKey',
      label: 'TMDB v3 API key',
      desc: 'Stored only in this TV\'s localStorage (never committed to git).',
      value: settings.tmdbKey ? 'Configured ✓' : 'Not set',
      action: () => promptValue('Enter TMDB v3 API key (leave blank to clear):', settings.tmdbKey, (v) => onUpdateSetting({ tmdbKey: v }))
    },
    {
      id: 'jellyfinUrl',
      label: 'Jellyfin server URL',
      desc: 'Example: http://192.168.1.50:8096',
      value: settings.jellyfinUrl || 'Not set',
      action: () => promptValue('Enter Jellyfin server URL (blank to clear):', settings.jellyfinUrl, (v) => onUpdateSetting({ jellyfinUrl: v }))
    },
    {
      id: 'jellyfinApiKey',
      label: 'Jellyfin API key (optional)',
      desc: 'Stored only in localStorage on this TV.',
      value: settings.jellyfinApiKey ? 'Configured ✓' : 'Not set',
      action: () => promptValue('Enter Jellyfin API key (blank to clear):', settings.jellyfinApiKey, (v) => onUpdateSetting({ jellyfinApiKey: v }))
    },
    {
      id: 'autoplay',
      label: 'Autoplay next episode',
      desc: 'Used by TV series playback settings.',
      toggle: settings.autoplayNext,
      action: () => onUpdateSetting({ autoplayNext: !settings.autoplayNext })
    },
    {
      id: 'includeTestMatrix',
      label: 'Include failover test mirrors',
      desc: 'Adds 404/timeout/HLS/MP4 test sources in Source / Server. Turn off once real sources are set.',
      toggle: settings.includeTestMatrix !== false,
      action: () => onUpdateSetting({ includeTestMatrix: settings.includeTestMatrix === false })
    },
    {
      id: 'telemetry',
      label: 'PC dev logger (POST /log)',
      desc: 'Send runtime events and errors to server.mjs while developing.',
      toggle: settings.telemetry,
      action: () => onUpdateSetting({ telemetry: !settings.telemetry })
    },
    {
      id: 'probe',
      label: 'Open DevProbe diagnostics',
      desc: 'Launch /probe.html hardware & keyCode tester.',
      value: '/probe.html',
      action: () => { window.location.href = '/probe.html'; }
    },
    {
      id: 'resetDefaults',
      label: 'Reset settings to defaults',
      desc: 'Restores catalog, backend, toggles, and clears saved API keys/URLs (keeps My List).',
      value: 'Reset defaults',
      action: () => { setModalMode('reset'); setModalFocus(0); }
    },
    {
      id: 'clear',
      label: 'Clear My List & Continue watching',
      desc: 'Remove saved local items and watch progress from this TV.',
      value: 'Clear library',
      action: () => { setModalMode('clear'); setModalFocus(0); }
    }
  ];

  // Deterministic D-pad auto-scroll (instant scrollTop, clears TopNav & LegendBar)
  useEffect(() => {
    const scroller = scrollerRef.current;
    const list = listRef.current;
    if (!scroller || !list) return;
    if (idx === 0) {
      scroller.scrollTop = 0;
      return;
    }
    const rowEl = list.children[idx];
    if (!rowEl) return;
    const top = list.offsetTop + rowEl.offsetTop;
    const bottom = top + rowEl.offsetHeight;
    const viewTop = scroller.scrollTop + 92;
    const viewBottom = scroller.scrollTop + scroller.clientHeight - 86;
    const maxScroll = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    if (top < viewTop) scroller.scrollTop = Math.max(0, top - 98);
    else if (bottom > viewBottom) scroller.scrollTop = Math.min(maxScroll, bottom - scroller.clientHeight + 92);
  }, [idx]);

  useRemoteKeys((e, kc) => {
    if (modalMode === 'pair' || modalMode === 'remote') {
      if (kc === KEYS.OK || isBackKey(kc)) { setModalMode(null); e.preventDefault(); }
      return;
    }
    if (modalMode) {
      if (kc === KEYS.UP) setModalFocus((f) => Math.max(-1, f - 1));
      else if (kc === KEYS.DOWN) setModalFocus((f) => Math.min(1, f + 1));
      else if (kc === KEYS.OK) {
        if (modalFocus === 1) {
          if (modalMode === 'reset') onResetSettings();
          else onClearLibrary();
        }
        setModalMode(null);
      } else if (isBackKey(kc)) setModalMode(null);
      else return;
      e.preventDefault();
      return;
    }

    if (isNavFocused) return;
    if (kc === KEYS.UP) {
      if (idx === 0) onFocusNav();
      else setIdx(idx - 1);
    } else if (kc === KEYS.DOWN) setIdx((i) => Math.min(rows.length - 1, i + 1));
    else if (kc === KEYS.OK) rows[idx].action();
    else return;
    e.preventDefault();
  });

  return (
    <div class="settings-wrap" ref={scrollerRef}>
      <h2 class="settings-heading">Settings</h2>
      <div class="settings-list" ref={listRef}>
        {rows.map((row, i) => (
          <button
            key={row.id}
            type="button"
            class={`settings-row${!isNavFocused && i === idx ? ' is-focused' : ''}`}
            onClick={row.action}
          >
            <div>
              <div class="settings-row__label">{row.label}</div>
              <div class="settings-row__desc">{row.desc}</div>
            </div>
            {typeof row.toggle === 'boolean' ? (
              <span class="toggle-wrap">
                <span class={`toggle-state-label${row.toggle ? ' toggle-state-label--on' : ''}`}>
                  {row.toggle ? 'ON' : 'OFF'}
                </span>
                <span class={`toggle-track${row.toggle ? ' toggle-track--on' : ''}`}>
                  <span class="toggle-knob" />
                </span>
              </span>
            ) : (
              <span class="settings-row__value">{row.value}</span>
            )}
          </button>
        ))}
      </div>

      {modalMode === 'remote' ? (
        <div class="modal-backdrop" onClick={() => setModalMode(null)}>
          <div class="modal-card glass-surface glass-static" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Phone or Laptop Remote">
            <h2 class="drawer-title" style={{ marginBottom: '6px' }}>Phone / Laptop Remote</h2>
            <p class="modal-copy" style={{ marginBottom: '12px' }}>
              Open this URL on your phone or laptop for live Search typing, D-pad, and media controls:
            </p>
            <div style={{ padding: '12px', borderRadius: '8px', background: '#181b21', border: '1px solid rgba(255,255,255,0.14)', textAlign: 'center', marginBottom: '12px' }}>
              <div style={{ fontSize: '36px', fontWeight: '800', letterSpacing: '6px', color: '#ffffff' }}>{remoteCode}</div>
              <div style={{ fontSize: '12px', color: '#93c5fd', wordBreak: 'break-all', marginTop: '6px' }}>{pairUrl}</div>
            </div>
            <div style={{ fontSize: '12px', color: remoteConnected ? '#4ade80' : 'rgba(255,255,255,0.65)', marginBottom: '14px', textAlign: 'center' }}>
              {remoteConnected ? 'Live bridge connected — ready to type!' : 'Waiting for server.mjs live stream...'}
            </div>
            <button type="button" class="pill-btn pill-btn--primary is-focused" style={{ width: '100%' }} onClick={() => setModalMode(null)}>
              Close
            </button>
          </div>
        </div>
      ) : null}

      {modalMode === 'pair' ? (
        <div class="modal-backdrop" onClick={() => setModalMode(null)}>
          <div class="modal-card glass-surface glass-static" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Pair from phone">
            <h2 class="drawer-title" style={{ marginBottom: '6px' }}>Pair from phone</h2>
            <p class="modal-copy" style={{ marginBottom: '12px' }}>
              Open this URL on your phone (same Wi-Fi/hotspot), paste your keys, and tap <strong>Send to TV</strong>:
            </p>
            <div style={{ padding: '12px', borderRadius: '8px', background: '#181b21', border: '1px solid rgba(255,255,255,0.14)', textAlign: 'center', marginBottom: '12px' }}>
              <div style={{ fontSize: '36px', fontWeight: '800', letterSpacing: '6px', color: '#ffffff' }}>{pairCode}</div>
              <div style={{ fontSize: '12px', color: '#93c5fd', wordBreak: 'break-all', marginTop: '6px' }}>{pairUrl}</div>
            </div>
            <div style={{ fontSize: '12px', color: 'rgba(255,255,255,0.65)', marginBottom: '14px', textAlign: 'center' }}>
              {pairStatus}
            </div>
            <button type="button" class="pill-btn pill-btn--primary is-focused" style={{ width: '100%' }} onClick={() => setModalMode(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      {modalMode === 'reset' ? (
        <ConfirmModal
          title="Reset settings to defaults?"
          subtitle="VIDAA TV"
          body="This restores default app preferences and clears saved API keys/URLs. Your My List and Continue watching are kept."
          primaryLabel="Cancel"
          secondaryLabel="Reset settings"
          focusIndex={modalFocus}
          onPrimary={() => setModalMode(null)}
          onSecondary={() => { onResetSettings(); setModalMode(null); }}
          onBack={() => setModalMode(null)}
        />
      ) : null}

      {modalMode === 'clear' ? (
        <ConfirmModal
          title="Clear local data?"
          subtitle="VIDAA TV"
          body="This removes your My List and Continue watching progress stored on this TV."
          primaryLabel="Cancel"
          secondaryLabel="Clear data"
          focusIndex={modalFocus}
          onPrimary={() => setModalMode(null)}
          onSecondary={() => { onClearLibrary(); setModalMode(null); }}
          onBack={() => setModalMode(null)}
        />
      ) : null}
    </div>
  );
}
