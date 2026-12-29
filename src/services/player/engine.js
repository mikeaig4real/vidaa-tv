import Hls from 'hls.js';
import { recordHostFailure, recordHostSuccess } from './resolver.js';
import { sendTelemetry } from '../telemetry.js';

const WATCHDOG_TIMEOUT_MS = 8000;

function mapHlsFailureReason(data) {
  if (!data) return 'Stream error';
  const code = data.response && data.response.code ? Number(data.response.code) : 0;
  if (code === 404) return 'HTTP 404';
  if (code >= 400) return `HTTP ${code}`;
  if (data.details && String(data.details).toLowerCase().indexOf('timeout') >= 0) return 'Timeout';
  if (data.type === Hls.ErrorTypes.NETWORK_ERROR) return 'CORS/Network';
  if (data.type === Hls.ErrorTypes.MEDIA_ERROR) return 'Media decode';
  return data.details || 'Playback error';
}

/**
 * Stateful playback controller wrapping hls.js v1.4.14 + native <video>.
 * Supports:
 *  - loadBestSource(sources, startAtSec) with 8000ms startup watchdog & auto-failover
 *  - switchSource(sourceId) preserving playback timestamp & resetting track state
 *  - Bounded recovery on transient media errors (recoverMediaError / swapAudioCodec)
 */
export function createPlaybackController(videoEl, callbacks) {
  const cb = callbacks || {};
  let sources = [];
  let activeIndex = -1;
  let activeHls = null;
  let watchdogTimer = null;
  let destroyed = false;
  let attemptToken = 0;

  function cloneSources() {
    return sources.map((s) => ({ ...s }));
  }

  function emitSources() {
    if (cb.onSourcesUpdate) cb.onSourcesUpdate(cloneSources(), activeIndex);
  }

  function clearWatchdog() {
    if (watchdogTimer) {
      clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  }

  function teardownMedia() {
    clearWatchdog();
    if (activeHls) {
      try { activeHls.destroy(); } catch (e) {}
      activeHls = null;
    }
    if (videoEl) {
      videoEl.oncanplay = null;
      videoEl.onloadedmetadata = null;
      videoEl.onerror = null;
      try {
        videoEl.pause();
        videoEl.removeAttribute('src');
        videoEl.load();
      } catch (e2) {}
    }
  }

  function markPendingAsReady() {
    sources.forEach((s, idx) => {
      if (idx !== activeIndex && (s.status === 'pending' || s.status === 'testing')) {
        s.status = 'ready';
      }
    });
  }

  function getBufferedEnd() {
    try {
      if (videoEl && videoEl.buffered && videoEl.buffered.length > 0) {
        return Math.round(videoEl.buffered.end(videoEl.buffered.length - 1) * 10) / 10;
      }
    } catch (e) {}
    return 0;
  }

  function getStats() {
    const levelIdx = activeHls ? (activeHls.loadLevel >= 0 ? activeHls.loadLevel : activeHls.currentLevel) : -1;
    const levels = activeHls && activeHls.levels ? activeHls.levels : [];
    const activeLvl = levelIdx >= 0 && levels[levelIdx] ? levels[levelIdx] : null;
    return {
      engine: activeHls ? 'hls.js' : 'native',
      bufferedEnd: getBufferedEnd(),
      videoWidth: videoEl ? (videoEl.videoWidth || 0) : 0,
      videoHeight: videoEl ? (videoEl.videoHeight || 0) : 0,
      readyState: videoEl ? videoEl.readyState : 0,
      levelCount: levels.length,
      currentLevel: activeHls ? activeHls.currentLevel : -1,
      loadLevel: activeHls ? activeHls.loadLevel : -1,
      activeHeight: activeLvl ? (activeLvl.height || 0) : 0,
      activeBitrateKbps: activeLvl && activeLvl.bitrate ? Math.round(activeLvl.bitrate / 1000) : 0,
      bandwidthKbps: activeHls && activeHls.bandwidthEstimate ? Math.round(activeHls.bandwidthEstimate / 1000) : 0
    };
  }

  function tryCandidate(idx, startAtSec, autoAdvance) {
    if (destroyed) return;
    const candidate = sources[idx];
    if (!candidate) {
      if (cb.onAllFailed) cb.onAllFailed(cloneSources());
      return;
    }

    attemptToken += 1;
    const myToken = attemptToken;
    teardownMedia();
    activeIndex = idx;
    candidate.status = 'testing';
    candidate.failReason = null;
    emitSources();

    const posLabel = `${idx + 1} of ${sources.length}`;
    if (cb.onStatus) cb.onStatus(`Trying Mirror ${posLabel}: ${candidate.label}...`);
    sendTelemetry('failover', {
      eventName: 'attempt',
      sourceId: candidate.id,
      label: candidate.label,
      kind: candidate.kind,
      attempt: idx + 1,
      total: sources.length,
      startAt: Math.floor(startAtSec || 0)
    });

    if (cb.onTracksReset) cb.onTracksReset();

    // Embed sources mount in PlayerView iframe without video element engine
    if (candidate.kind === 'embed') {
      candidate.status = 'active';
      markPendingAsReady();
      emitSources();
      if (cb.onActive) cb.onActive(candidate, getStats());
      return;
    }

    if (!videoEl) return;

    let succeeded = false;
    let mediaRecoveryStage = 0; // 0=none, 1=recoverMediaError, 2=swapAudioCodec+recover

    function failCandidate(reason) {
      if (destroyed || attemptToken !== myToken || succeeded) return;
      clearWatchdog();
      candidate.status = 'failed';
      candidate.failReason = reason || 'Failed';
      recordHostFailure(candidate.url, candidate.failReason);
      sendTelemetry('failover', {
        eventName: 'failed',
        sourceId: candidate.id,
        label: candidate.label,
        reason: candidate.failReason
      });
      teardownMedia();
      emitSources();

      if (autoAdvance) {
        let nextIdx = -1;
        for (let i = idx + 1; i < sources.length; i += 1) {
          if (sources[i].status !== 'failed') { nextIdx = i; break; }
        }
        if (nextIdx >= 0) {
          tryCandidate(nextIdx, startAtSec, true);
        } else if (cb.onAllFailed) {
          cb.onAllFailed(cloneSources());
        }
      } else if (cb.onSingleFailed) {
        cb.onSingleFailed(candidate, reason);
      }
    }

    function markSuccess() {
      if (destroyed || attemptToken !== myToken || succeeded) return;
      succeeded = true;
      clearWatchdog();
      candidate.status = 'active';
      candidate.failReason = null;
      recordHostSuccess(candidate.url);
      markPendingAsReady();
      emitSources();
      sendTelemetry('failover', {
        eventName: 'selected',
        sourceId: candidate.id,
        label: candidate.label,
        kind: candidate.kind
      });
      if (cb.onActive) cb.onActive(candidate, getStats());
    }

    // 8000ms startup watchdog cleared on canplay / first fragment loaded
    watchdogTimer = setTimeout(() => {
      failCandidate('Timeout');
    }, WATCHDOG_TIMEOUT_MS);

    videoEl.oncanplay = () => {
      markSuccess();
    };

    if (candidate.kind === 'hls' && Hls.isSupported()) {
      const hls = new Hls({
        enableWorker: true,
        startPosition: startAtSec && startAtSec >= 5 ? startAtSec : -1,
        abrEwmaDefaultEstimate: 2000000,
        maxBufferHole: 0.5,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        maxBufferSize: 30 * 1000 * 1000
      });
      activeHls = hls;

      hls.on(Hls.Events.FRAG_LOADED, () => {
        if (attemptToken === myToken) clearWatchdog();
      });

      hls.on(Hls.Events.MANIFEST_PARSED, (ev, data) => {
        if (destroyed || attemptToken !== myToken) return;
        if (cb.onLevels && data && data.levels) cb.onLevels(data.levels);
        if (cb.onAudioTracks && hls.audioTracks) cb.onAudioTracks(hls.audioTracks);
        if (cb.onSubtitleTracks && hls.subtitleTracks) cb.onSubtitleTracks(hls.subtitleTracks);
        try {
          const p = videoEl.play();
          if (p && typeof p['catch'] === 'function') p['catch'](() => {});
        } catch (e) {}
      });

      hls.on(Hls.Events.AUDIO_TRACKS_UPDATED, (ev, data) => {
        if (!destroyed && attemptToken === myToken && cb.onAudioTracks && data && data.audioTracks) {
          cb.onAudioTracks(data.audioTracks);
        }
      });

      hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (ev, data) => {
        if (!destroyed && attemptToken === myToken && cb.onSubtitleTracks && data && data.subtitleTracks) {
          cb.onSubtitleTracks(data.subtitleTracks);
        }
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (ev, data) => {
        if (!destroyed && attemptToken === myToken && cb.onLevelSwitched) {
          cb.onLevelSwitched(data ? data.level : -1, getStats());
        }
      });

      hls.on(Hls.Events.ERROR, (ev, data) => {
        if (destroyed || attemptToken !== myToken || !data) return;
        if (!data.fatal) {
          sendTelemetry('player', {
            eventName: 'nonfatal_error',
            sourceId: candidate.id,
            errorType: data.type,
            details: data.details
          });
          return;
        }

        // Recover once/twice on recoverable media decode errors
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveryStage < 2) {
          mediaRecoveryStage += 1;
          if (cb.onStatus) cb.onStatus('Recovering media decoder...');
          try {
            if (mediaRecoveryStage === 1) {
              hls.recoverMediaError();
            } else {
              hls.swapAudioCodec();
              hls.recoverMediaError();
            }
            return;
          } catch (recErr) {}
        }

        failCandidate(mapHlsFailureReason(data));
      });

      hls.loadSource(candidate.url);
      hls.attachMedia(videoEl);
    } else {
      // Direct MP4 / native HLS fallback (intentionally omit crossorigin)
      videoEl.removeAttribute('crossorigin');
      videoEl.onloadedmetadata = () => {
        if (destroyed || attemptToken !== myToken) return;
        if (startAtSec && startAtSec >= 5) {
          try {
            const target = isFinite(videoEl.duration) && videoEl.duration > 0
              ? Math.min(startAtSec, Math.max(0, videoEl.duration - 2))
              : startAtSec;
            videoEl.currentTime = target;
          } catch (e) {}
        }
        try {
          const p = videoEl.play();
          if (p && typeof p['catch'] === 'function') p['catch'](() => {});
        } catch (e2) {}
      };
      videoEl.onerror = () => {
        const err = videoEl.error;
        const reason = err && err.code === 4 ? 'Media decode' : 'CORS/Network';
        failCandidate(reason);
      };
      videoEl.src = candidate.url;
      videoEl.load();
    }
  }

  return {
    loadBestSource(inputSources, startAtSec) {
      sources = (inputSources || []).map((s) => ({ ...s, status: 'pending', failReason: null }));
      activeIndex = -1;
      emitSources();
      if (sources.length === 0) {
        if (cb.onAllFailed) cb.onAllFailed([]);
        return;
      }
      tryCandidate(0, startAtSec || 0, true);
    },
    switchSource(sourceId, resumeAtSec) {
      const idx = sources.findIndex((s) => s.id === sourceId);
      if (idx < 0) return false;
      const curTime = typeof resumeAtSec === 'number' ? resumeAtSec : (videoEl ? videoEl.currentTime || 0 : 0);
      tryCandidate(idx, curTime, false);
      return true;
    },
    setQuality(levelIndex, immediate) {
      if (!activeHls) return;
      if (immediate) activeHls.currentLevel = levelIndex;
      else activeHls.loadLevel = levelIndex; // smooth next-segment switch on NT72671D
    },
    setAudioTrack(trackIndex) {
      if (activeHls && trackIndex >= 0) activeHls.audioTrack = trackIndex;
    },
    setSubtitleTrack(trackIndex) {
      if (activeHls) activeHls.subtitleTrack = trackIndex;
    },
    getStats,
    getSources: cloneSources,
    getHls: () => activeHls,
    cleanup() {
      destroyed = true;
      attemptToken += 1;
      teardownMedia();
    }
  };
}
