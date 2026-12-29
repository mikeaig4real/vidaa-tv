/**
 * Event-driven playback option builders shared by PlayerView and DrawerPanel.
 * Tracks are NEVER hardcoded — populated strictly from live hls.js / <video> events.
 */
export const SPEED_OPTIONS = [
  { id: '0.5', label: '0.5×', value: 0.5 },
  { id: '0.75', label: '0.75×', value: 0.75 },
  { id: '1', label: 'Normal', value: 1 },
  { id: '1.25', label: '1.25×', value: 1.25 },
  { id: '1.5', label: '1.5×', value: 1.5 },
  { id: '2', label: '2×', value: 2 }
];

export const DEFAULT_AUDIO_OPTIONS = [];
export const DEFAULT_QUALITY_OPTIONS = [{ id: 'auto', label: 'Auto', sub: 'Adaptive ABR', levelIndex: -1 }];
export const DEFAULT_SUBTITLE_OPTIONS = [{ id: 'off', label: 'Off', sub: 'No captions', trackIndex: -1, origin: 'none' }];

export function mapQualityLevels(levels) {
  const out = [{ id: 'auto', label: 'Auto', sub: 'Adaptive ABR', levelIndex: -1 }];
  if (!Array.isArray(levels) || levels.length === 0) return out;
  levels
    .map((lv, idx) => ({
      id: `lvl-${idx}`,
      label: lv.height ? `${lv.height}p` : `Level ${idx + 1}`,
      sub: [lv.videoCodec || 'H.264', lv.bitrate ? `${Math.round(lv.bitrate / 1000)} kbps` : ''].filter(Boolean).join(' · '),
      levelIndex: idx,
      height: lv.height || 0
    }))
    .sort((a, b) => b.height - a.height)
    .forEach((item) => out.push(item));
  return out;
}

export function mapAudioTracks(tracks) {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];
  return tracks.map((t, idx) => ({
    id: `audio-${idx}`,
    label: t.name || t.lang || `Track ${idx + 1}`,
    sub: t.lang ? String(t.lang).toUpperCase() : 'Audio',
    trackIndex: idx
  }));
}

export function mapSubtitleTracks(hlsTracks, textTracks, externalSubs) {
  const out = [{ id: 'off', label: 'Off', sub: 'No captions', trackIndex: -1, origin: 'none' }];

  if (Array.isArray(hlsTracks) && hlsTracks.length > 0) {
    hlsTracks.forEach((t, idx) => {
      out.push({
        id: `hls-sub-${idx}`,
        label: t.name || t.lang || `Subtitle ${idx + 1}`,
        sub: t.lang ? String(t.lang).toUpperCase() : 'HLS',
        trackIndex: idx,
        origin: 'hls'
      });
    });
  }

  if (Array.isArray(externalSubs) && externalSubs.length > 0) {
    externalSubs.forEach((sub, idx) => {
      out.push({
        id: sub.id || `ext-sub-${idx}`,
        label: sub.label || sub.lang || `Subtitle ${idx + 1}`,
        sub: sub.lang ? String(sub.lang).toUpperCase() : 'VTT',
        trackIndex: idx,
        origin: 'ext'
      });
    });
  } else if (textTracks && textTracks.length > 0) {
    for (let i = 0; i < textTracks.length; i += 1) {
      const tt = textTracks[i];
      out.push({
        id: `dom-sub-${i}`,
        label: tt.label || tt.language || `Subtitle ${i + 1}`,
        sub: tt.language ? String(tt.language).toUpperCase() : 'CC',
        trackIndex: i,
        origin: 'dom'
      });
    }
  }

  return out;
}

export function formatClock(sec) {
  if (!sec || isNaN(sec) || !isFinite(sec)) return '0:00';
  const total = Math.max(0, Math.floor(sec));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const sStr = s < 10 ? '0' + s : String(s);
  if (h > 0) {
    const mStr = m < 10 ? '0' + m : String(m);
    return `${h}:${mStr}:${sStr}`;
  }
  return `${m}:${sStr}`;
}
