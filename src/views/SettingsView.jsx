import { useEffect, useRef, useState } from 'preact/hooks';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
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
  isNavFocused,
  onFocusNav,
  onUpdateSetting,
  onResetSettings,
  onClearLibrary
}) {
  const [idx, setIdx] = useState(0);
  const [modalMode, setModalMode] = useState(null); // null | 'clear' | 'reset'
  const [modalFocus, setModalFocus] = useState(0);
  const scrollerRef = useRef(null);
  const listRef = useRef(null);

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
    if (top < viewTop) {
      scroller.scrollTop = Math.max(0, top - 98);
    } else if (bottom > viewBottom) {
      scroller.scrollTop = Math.min(maxScroll, bottom - scroller.clientHeight + 92);
    }
  }, [idx]);

  useRemoteKeys((e, kc) => {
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
