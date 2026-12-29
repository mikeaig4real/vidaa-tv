import { useState, useCallback } from 'preact/hooks';
import { readStore, writeStore } from '../services/storage.js';
import { setTelemetryEnabled } from '../services/telemetry.js';

const SETTINGS_KEY = 'settings';
const DEFAULTS = {
  autoplayNext: true,
  telemetry: true,
  includeTestMatrix: true,
  catalogMode: 'auto',          // 'auto' | 'mock' | 'tmdb' | 'jellyfin'
  preferredBackend: 'open-hls', // 'open-hls' | 'local' | 'demo-mp4'
  tmdbKey: '',
  localBaseUrl: '',             // empty = same origin as server.mjs
  jellyfinUrl: '',
  jellyfinApiKey: '',
  jellyfinUserId: ''
};

export function useSettings() {
  const [settings, setSettings] = useState(() => {
    const saved = readStore(SETTINGS_KEY, {});
    const merged = { ...DEFAULTS, ...saved };
    setTelemetryEnabled(merged.telemetry);
    return merged;
  });

  const updateSetting = useCallback((patch) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeStore(SETTINGS_KEY, next);
      setTelemetryEnabled(next.telemetry);
      return next;
    });
  }, []);

  return { settings, updateSetting };
}
