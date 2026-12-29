import { useState, useCallback } from 'preact/hooks';
import { readStore, writeStore, removeStore } from '../services/storage.js';
import { setTelemetryEnabled } from '../services/telemetry.js';

const SETTINGS_KEY = 'settings';
export const DEFAULT_SETTINGS = Object.freeze({
  autoplayNext: true,
  telemetry: true,
  includeTestMatrix: true,
  catalogMode: 'auto',          // 'auto' | 'mock' | 'tmdb' | 'jellyfin'
  preferredBackend: 'open-hls', // 'open-hls' | 'local' | 'jellyfin' | 'demo-mp4'
  tmdbKey: '',
  localBaseUrl: '',             // empty = same origin as server.mjs
  jellyfinUrl: '',
  jellyfinApiKey: '',
  jellyfinUserId: ''
});

export function useSettings() {
  const [settings, setSettings] = useState(() => {
    const saved = readStore(SETTINGS_KEY, {});
    const merged = { ...DEFAULT_SETTINGS, ...saved };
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

  const resetSettings = useCallback(() => {
    removeStore(SETTINGS_KEY);
    const next = { ...DEFAULT_SETTINGS };
    setTelemetryEnabled(next.telemetry);
    setSettings(next);
  }, []);

  return { settings, updateSetting, resetSettings };
}
