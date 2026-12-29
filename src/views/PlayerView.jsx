import { useEffect, useRef, useState } from 'preact/hooks';
import { BrandMark, Icon } from '../components/Icon.jsx';
import { DrawerPanel } from '../components/DrawerPanel.jsx';
import { ConfirmModal } from '../components/ConfirmModal.jsx';
import { resolvePlaybackSources } from '../services/player/resolver.js';
import { createPlaybackController } from '../services/player/engine.js';
import {
  DEFAULT_QUALITY_OPTIONS,
  DEFAULT_SUBTITLE_OPTIONS,
  SPEED_OPTIONS,
  formatClock,
  mapAudioTracks,
  mapQualityLevels,
  mapSubtitleTracks
} from '../services/player/options.js';
import { parseEmbedMessage, withStartAtParam } from '../services/player/progress.js';
import { isCustomPlayerKind } from '../services/catalog/types.js';
import { sendTelemetry } from '../services/telemetry.js';
import { KEYS, isBackKey } from '../tv/keys.js';
import { isDomFullscreenUseful, toggleFullscreen } from '../tv/fullscreen.js';
import { useRemoteKeys } from '../tv/useRemoteKeys.js';

const OSD_MAX = 5;

function sourceStatusText(src) {
  if (src.status === 'active') return 'Active';
  if (src.status === 'testing') return 'Testing...';
  if (src.status === 'failed') return src.failReason ? `Failed · ${src.failReason}` : 'Failed';
  return 'Ready';
}

export function PlayerView({
  item,
  settings,
  savedEntry,
  autoplayNext,
  onToggleAutoplay,
  onSaveProgress,
  onExit
}) {
  const rootRef = useRef(null);
  const videoRef = useRef(null);
  const controllerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const loadStartRef = useRef(0);
  const resumePosRef = useRef(savedEntry ? savedEntry.positionSec : 0);
  const hlsSubsRef = useRef([]);

  const [resolvedSubs, setResolvedSubs] = useState([]);
  const [sourcesState, setSourcesState] = useState([]);
  const [activeSource, setActiveSource] = useState(null);
  const [retryToken, setRetryToken] = useState(0);

  const [loading, setLoading] = useState(true);
  const [loadingLabel, setLoadingLabel] = useState('Resolving sources...');
  const [fatalError, setFatalError] = useState(null);
  const [errorFocus, setErrorFocus] = useState(0);
  const [paused, setPaused] = useState(false);
  const [currentTime, setCurrentTime] = useState(resumePosRef.current);
  const [duration, setDuration] = useState(item.durationSec || 0);
  const [startupMs, setStartupMs] = useState(null);
  const [hudStats, setHudStats] = useState(null);
  const [osdVisible, setOsdVisible] = useState(true);
  const [osdFocus, setOsdFocus] = useState(1);
  const [drawer, setDrawer] = useState(null);
  const [drawerFocus, setDrawerFocus] = useState(0);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveFocus, setLeaveFocus] = useState(0);
  const [hudVisible, setHudVisible] = useState(false);
  const [fillMode, setFillMode] = useState(false);
  const [toast, setToast] = useState('');

  // Event-driven tracks hydrated strictly from live engine events
  const [qualityOptions, setQualityOptions] = useState(DEFAULT_QUALITY_OPTIONS);
  const [audioOptions, setAudioOptions] = useState([]);
  const [subtitleOptions, setSubtitleOptions] = useState(DEFAULT_SUBTITLE_OPTIONS);
  const [selectedLevel, setSelectedLevel] = useState(-1);
  const [selectedAudioIdx, setSelectedAudioIdx] = useState(0);
  const [selectedSpeed, setSelectedSpeed] = useState(1);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState('off');

  const domFsUseful = isDomFullscreenUseful();
  const isCustom = activeSource ? isCustomPlayerKind(activeSource.kind) : true;
  const isHls = !!(activeSource && activeSource.kind === 'hls');

  function showToast(msg) {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(''), 2200);
  }

  function bumpOsd() {
    setOsdVisible(true);
    if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    if (!paused && !drawer && !leaveOpen && !fatalError && isCustom) {
      hideTimerRef.current = setTimeout(() => setOsdVisible(false), 4500);
    }
  }

  function refreshHudStats() {
    if (controllerRef.current) setHudStats(controllerRef.current.getStats());
  }

  function resetTrackState(extSubs) {
    hlsSubsRef.current = [];
    setQualityOptions(DEFAULT_QUALITY_OPTIONS);
    setAudioOptions([]);
    setSubtitleOptions(mapSubtitleTracks(null, null, extSubs || resolvedSubs));
    setSelectedLevel(-1);
    setSelectedAudioIdx(0);
    setSelectedSubtitleId('off');
  }

  // Main resolver + auto-failover lifecycle
  useEffect(() => {
    const resolved = resolvePlaybackSources(item, settings);
    setResolvedSubs(resolved.subtitles);
    setSourcesState(resolved.sources);
    setFatalError(null);
    setLoading(true);
    setLoadingLabel('Resolving playback sources...');
    setStartupMs(null);
    loadStartRef.current = Date.now();
    resetTrackState(resolved.subtitles);

    const video = videoRef.current;
    const ctrl = createPlaybackController(video, {
      onSourcesUpdate(nextSources, actIdx) {
        setSourcesState(nextSources);
        if (actIdx >= 0 && nextSources[actIdx]) setActiveSource(nextSources[actIdx]);
      },
      onStatus(msg) {
        setLoading(true);
        setLoadingLabel(msg);
      },
      onTracksReset() {
        resetTrackState(resolved.subtitles);
      },
      onLevels(levels) {
        setQualityOptions(mapQualityLevels(levels));
      },
      onAudioTracks(tracks) {
        setAudioOptions(mapAudioTracks(tracks));
      },
      onSubtitleTracks(tracks) {
        hlsSubsRef.current = tracks || [];
        setSubtitleOptions(mapSubtitleTracks(tracks, video ? video.textTracks : null, resolved.subtitles));
      },
      onLevelSwitched(level, stats) {
        setHudStats(stats);
        sendTelemetry('player', {
          eventName: 'level_switched',
          level,
          height: stats.activeHeight,
          kbps: stats.activeBitrateKbps
        });
      },
      onActive(candidate, stats) {
        setActiveSource(candidate);
        setHudStats(stats);
        setLoading(false);
        setLoadingLabel('');
        setFatalError(null);
        if (video && candidate.kind !== 'embed' && video.playbackRate !== selectedSpeed) {
          try { video.playbackRate = selectedSpeed; } catch (e) {}
        }
        if (startupMs === null && loadStartRef.current > 0) {
          setStartupMs(Date.now() - loadStartRef.current);
        }
        bumpOsd();
      },
      onSingleFailed(candidate, reason) {
        setLoading(false);
        setLoadingLabel('');
        showToast(`${candidate.label} failed (${reason})`);
        sendTelemetry('failover', { eventName: 'manual_switch_failed', sourceId: candidate.id, reason });
      },
      onAllFailed() {
        setLoading(false);
        setLoadingLabel('');
        setFatalError('All playback sources failed to start. Check your connection or retry.');
        setErrorFocus(0);
      }
    });
    controllerRef.current = ctrl;
    ctrl.loadBestSource(resolved.sources, resumePosRef.current);

    return () => {
      if (video && video.duration > 0) {
        onSaveProgress(item.id, video.currentTime || 0, video.duration);
      }
      ctrl.cleanup();
      controllerRef.current = null;
    };
  }, [item.id, retryToken]);

  // Listen for optional future 'embed' iframe postMessage progress sync (strict Odin/74 guards)
  useEffect(() => {
    if (isCustom) return undefined;
    function onMsg(ev) {
      const parsed = parseEmbedMessage(ev);
      if (parsed && parsed.kind === 'player_event') {
        if (parsed.duration > 0) setDuration(parsed.duration);
        setCurrentTime(parsed.currentTime);
        onSaveProgress(item.id, parsed.currentTime, parsed.duration);
      }
    }
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [isCustom, item.id, onSaveProgress]);

  useEffect(() => {
    if (!hudVisible) return undefined;
    refreshHudStats();
    const id = setInterval(refreshHudStats, 1000);
    return () => clearInterval(id);
  }, [hudVisible]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video || !isCustom) return;
    if (video.paused) {
      try { video.play(); } catch (e) {}
      setPaused(false);
      showToast('Play');
    } else {
      video.pause();
      setPaused(true);
      showToast('Pause');
    }
    bumpOsd();
  }

  function seekBy(deltaSec) {
    const video = videoRef.current;
    if (!video || !isCustom) return;
    const maxTime = duration > 0 ? duration : 99999;
    const next = Math.max(0, Math.min(maxTime, (video.currentTime || 0) + deltaSec));
    video.currentTime = next;
    setCurrentTime(next);
    resumePosRef.current = next;
    showToast(deltaSec > 0 ? `+${deltaSec}s` : `${deltaSec}s`);
    bumpOsd();
  }

  function handleFullscreenOrFill() {
    if (!domFsUseful) {
      const nextFill = !fillMode;
      setFillMode(nextFill);
      showToast(nextFill ? 'Cinema Fill' : 'Fit to screen');
      bumpOsd();
      return;
    }
    toggleFullscreen(rootRef.current, videoRef.current, (entered) => {
      showToast(entered ? 'Full screen' : 'Exited full screen');
    });
    bumpOsd();
  }

  function applySubtitleSelection(entry) {
    setSelectedSubtitleId(entry.id);
    if (controllerRef.current) {
      controllerRef.current.setSubtitleTrack(entry.origin === 'hls' ? entry.trackIndex : -1);
    }
    const video = videoRef.current;
    if (video && video.textTracks) {
      for (let i = 0; i < video.textTracks.length; i += 1) {
        const match = (entry.origin === 'ext' || entry.origin === 'dom') && i === entry.trackIndex;
        video.textTracks[i].mode = match ? 'showing' : 'hidden';
      }
    }
    showToast(`Subtitles: ${entry.label}`);
  }

  function getDrawerConfig() {
    const hasAdaptiveLevels = isHls && qualityOptions.length > 2;
    const hasMultiAudio = isHls && audioOptions.length > 1;
    const hasSubtitles = isCustom && subtitleOptions.length > 1;

    const curQual = qualityOptions.find((q) => q.levelIndex === selectedLevel);
    const qualityValue = !isCustom
      ? 'Hidden'
      : !hasAdaptiveLevels
        ? 'Source default'
        : selectedLevel === -1 && hudStats && hudStats.activeHeight
          ? `Auto (${hudStats.activeHeight}p)`
          : (curQual ? curQual.label : 'Auto');

    const curAudio = audioOptions[selectedAudioIdx] || audioOptions[0];
    const curSpeed = SPEED_OPTIONS.find((s) => s.value === selectedSpeed);
    const curSub = subtitleOptions.find((s) => s.id === selectedSubtitleId) || subtitleOptions[0];

    if (drawer === 'settings') {
      const items = [];
      if (isCustom) {
        items.push({ id: 'quality', label: 'Picture quality', value: qualityValue, hasArrow: hasAdaptiveLevels, disabled: !hasAdaptiveLevels });
        if (hasMultiAudio) {
          items.push({ id: 'audio', label: 'Audio', value: curAudio ? curAudio.label : 'Default', hasArrow: true });
        }
        items.push({ id: 'subtitles', label: 'Subtitles', value: hasSubtitles ? curSub.label : 'None', hasArrow: hasSubtitles, disabled: !hasSubtitles });
        items.push({ id: 'speed', label: 'Playback speed', value: curSpeed ? curSpeed.label : 'Normal', hasArrow: true });
      }
      items.push({ id: 'source', label: 'Source / Server', value: activeSource ? activeSource.label : 'None', hasArrow: true });
      items.push({ id: 'autoplay', label: 'Autoplay next episode', toggle: autoplayNext });
      return { title: 'Playback settings', items };
    }
    if (drawer === 'quality') {
      return {
        title: 'Picture quality',
        items: qualityOptions.map((q) => ({
          id: q.id,
          label: q.label,
          sub: q.sub,
          selected: q.levelIndex === selectedLevel,
          levelIndex: q.levelIndex
        }))
      };
    }
    if (drawer === 'audio') {
      return {
        title: 'Audio',
        items: audioOptions.map((a, idx) => ({
          ...a,
          audioIndex: idx,
          selected: idx === selectedAudioIdx
        }))
      };
    }
    if (drawer === 'subtitles') {
      return {
        title: 'Subtitles',
        items: subtitleOptions.map((s) => ({
          ...s,
          selected: s.id === selectedSubtitleId
        }))
      };
    }
    if (drawer === 'speed') {
      return {
        title: 'Playback speed',
        items: SPEED_OPTIONS.map((s) => ({
          id: s.id,
          label: s.label,
          valueNum: s.value,
          selected: s.value === selectedSpeed
        }))
      };
    }
    if (drawer === 'source') {
      return {
        title: 'Source / Server',
        items: sourcesState.map((s) => ({
          id: s.id,
          label: s.label,
          sub: `${s.kind.toUpperCase()} · ${s.regionOrLang} · ${sourceStatusText(s)}`,
          selected: s.status === 'active',
          disabled: s.status === 'failed',
          sourceId: s.id
        }))
      };
    }
    return null;
  }

  function handleDrawerSelect(entry) {
    if (drawer === 'settings') {
      if (entry.id === 'autoplay') onToggleAutoplay();
      else { setDrawer(entry.id); setDrawerFocus(0); }
      return;
    }
    if (drawer === 'quality') {
      setSelectedLevel(entry.levelIndex);
      if (controllerRef.current) controllerRef.current.setQuality(entry.levelIndex, false);
      showToast(`Quality: ${entry.label}`);
      setDrawer('settings');
      setDrawerFocus(0);
    } else if (drawer === 'audio') {
      setSelectedAudioIdx(entry.audioIndex);
      if (controllerRef.current && typeof entry.trackIndex === 'number') {
        controllerRef.current.setAudioTrack(entry.trackIndex);
      }
      showToast(`Audio: ${entry.label}`);
      setDrawer('settings');
      setDrawerFocus(1);
    } else if (drawer === 'speed') {
      setSelectedSpeed(entry.valueNum);
      if (videoRef.current) videoRef.current.playbackRate = entry.valueNum;
      showToast(`Speed: ${entry.label}`);
      setDrawer('settings');
      setDrawerFocus(0);
    } else if (drawer === 'subtitles') {
      applySubtitleSelection(entry);
      setDrawer('settings');
      setDrawerFocus(0);
    } else if (drawer === 'source') {
      resumePosRef.current = currentTime;
      setLoading(true);
      setLoadingLabel(`Switching to ${entry.label}...`);
      if (controllerRef.current) controllerRef.current.switchSource(entry.sourceId, currentTime);
      setDrawer(null);
    } else {
      setDrawer('settings');
      setDrawerFocus(0);
    }
  }

  function closeDrawer() {
    if (drawer && drawer !== 'settings') {
      setDrawer('settings');
      setDrawerFocus(0);
    } else {
      setDrawer(null);
      bumpOsd();
    }
  }

  function activateOsd(slot) {
    if (slot === -1) { setLeaveOpen(true); setLeaveFocus(0); }
    else if (slot === 0) seekBy(-10);
    else if (slot === 1) togglePlay();
    else if (slot === 2) seekBy(10);
    else if (slot === 3 && isCustom) { setDrawer('subtitles'); setDrawerFocus(0); }
    else if (slot === 4) { setDrawer('settings'); setDrawerFocus(0); }
    else if (slot === 5) handleFullscreenOrFill();
  }

  useRemoteKeys((e, kc) => {
    if (fatalError) {
      if (kc === KEYS.LEFT) setErrorFocus(0);
      else if (kc === KEYS.RIGHT) setErrorFocus(1);
      else if (kc === KEYS.OK) {
        if (errorFocus === 0) {
          resumePosRef.current = currentTime;
          setRetryToken((n) => n + 1);
        } else {
          onExit();
        }
      } else if (isBackKey(kc)) onExit();
      else return;
      e.preventDefault();
      return;
    }

    if (leaveOpen) {
      if (kc === KEYS.UP) setLeaveFocus((f) => Math.max(-1, f - 1));
      else if (kc === KEYS.DOWN) setLeaveFocus((f) => Math.min(1, f + 1));
      else if (kc === KEYS.OK) {
        if (leaveFocus <= 0) { setLeaveOpen(false); bumpOsd(); }
        else { onSaveProgress(item.id, currentTime, duration); onExit(); }
      } else if (isBackKey(kc) || kc === KEYS.KEY_B) {
        setLeaveOpen(false);
        bumpOsd();
      } else return;
      e.preventDefault();
      return;
    }

    if (drawer) {
      const cfg = getDrawerConfig();
      const len = cfg ? cfg.items.length : 0;
      if (kc === KEYS.UP) setDrawerFocus((f) => Math.max(-1, f - 1));
      else if (kc === KEYS.DOWN) setDrawerFocus((f) => Math.min(len - 1, f + 1));
      else if (kc === KEYS.OK) {
        if (drawerFocus === -1) closeDrawer();
        else if (cfg && cfg.items[drawerFocus] && !cfg.items[drawerFocus].disabled) {
          handleDrawerSelect(cfg.items[drawerFocus]);
        }
      } else if (isBackKey(kc) || kc === KEYS.KEY_B) {
        closeDrawer();
      } else return;
      e.preventDefault();
      return;
    }

    if (kc === KEYS.PLAY) {
      if (videoRef.current && isCustom) { try { videoRef.current.play(); } catch (err) {} setPaused(false); showToast('Play'); bumpOsd(); }
      e.preventDefault(); return;
    }
    if (kc === KEYS.PAUSE) {
      if (videoRef.current && isCustom) { videoRef.current.pause(); setPaused(true); showToast('Pause'); bumpOsd(); }
      e.preventDefault(); return;
    }
    if (kc === KEYS.REWIND) { seekBy(-15); e.preventDefault(); return; }
    if (kc === KEYS.FAST_FORWARD) { seekBy(15); e.preventDefault(); return; }
    if (kc === KEYS.STOP) { setLeaveOpen(true); setLeaveFocus(0); e.preventDefault(); return; }
    if (kc === KEYS.INFO) { setHudVisible((v) => !v); e.preventDefault(); return; }
    if (kc === KEYS.SUBTITLE && isCustom) { setDrawer('subtitles'); setDrawerFocus(0); e.preventDefault(); return; }
    if (kc === KEYS.RED) { handleFullscreenOrFill(); e.preventDefault(); return; }
    if (kc === KEYS.KEY_P) { togglePlay(); e.preventDefault(); return; }

    if (isBackKey(kc)) {
      if (!isCustom || !osdVisible) {
        setLeaveOpen(true);
        setLeaveFocus(0);
      } else {
        setOsdVisible(false);
      }
      e.preventDefault();
      return;
    }

    if (!osdVisible) {
      bumpOsd();
      e.preventDefault();
      return;
    }
    if (kc === KEYS.LEFT) setOsdFocus((f) => (f <= 0 ? 0 : f - 1));
    else if (kc === KEYS.RIGHT) setOsdFocus((f) => (f === -1 ? 0 : Math.min(OSD_MAX, f + 1)));
    else if (kc === KEYS.UP) setOsdFocus(-1);
    else if (kc === KEYS.DOWN && osdFocus === -1) setOsdFocus(1);
    else if (kc === KEYS.OK) activateOsd(osdFocus);
    else return;
    bumpOsd();
    e.preventDefault();
  });

  const pct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const drawerCfg = getDrawerConfig();

  return (
    <div class="player-root" ref={rootRef} onMouseMove={bumpOsd}>
      <video
        ref={videoRef}
        class="player-video"
        style={{
          objectFit: fillMode ? 'cover' : 'contain',
          display: isCustom ? 'block' : 'none'
        }}
        playsinline
        onWaiting={() => { if (!fatalError && isCustom) setLoading(true); }}
        onPlaying={() => {
          setLoading(false);
          setLoadingLabel('');
          setPaused(false);
          refreshHudStats();
          bumpOsd();
        }}
        onPause={() => setPaused(true)}
        onLoadedMetadata={(e) => {
          if (isFinite(e.target.duration)) setDuration(e.target.duration);
        }}
        onTimeUpdate={(e) => {
          const t = e.target.currentTime || 0;
          setCurrentTime(t);
          if (Math.floor(t) % 10 === 0 && e.target.duration > 0) {
            onSaveProgress(item.id, t, e.target.duration);
          }
        }}
        onEnded={() => {
          onSaveProgress(item.id, duration, duration);
          showToast('Finished');
          setOsdVisible(true);
          setPaused(true);
        }}
      >
        {resolvedSubs.map((sub) => (
          <track key={sub.id} kind="subtitles" label={sub.label} srcLang={sub.lang} src={sub.url} />
        ))}
      </video>

      {!isCustom && activeSource ? (
        <iframe
          class="player-embed"
          src={withStartAtParam(activeSource.url, resumePosRef.current)}
          allow="autoplay; fullscreen"
          title={item.title}
        />
      ) : null}

      {(osdVisible || loading || fatalError || !isCustom) ? (
        <div class="player-topbar">
          <button
            type="button"
            class={`player-back-btn${osdVisible && !drawer && !leaveOpen && !fatalError && osdFocus === -1 ? ' is-focused' : ''}`}
            onClick={() => { setLeaveOpen(true); setLeaveFocus(0); }}
          >
            <Icon name="back" size={22} />
            <span>Back</span>
          </button>
          <BrandMark compact />
        </div>
      ) : null}

      {loading && isCustom && !fatalError ? (
        <div class="player-spinner-wrap">
          <div class="spinner" />
          {loadingLabel ? <div class="player-spinner-text">{loadingLabel}</div> : null}
        </div>
      ) : null}

      {fatalError ? (
        <div class="player-error-wrap">
          <div class="player-error-card">
            <h2 class="player-error-title">Playback failed</h2>
            <p class="player-error-msg">{fatalError}</p>
            <div class="player-error-actions">
              <button
                type="button"
                class={`pill-btn pill-btn--primary${errorFocus === 0 ? ' is-focused' : ''}`}
                onClick={() => { resumePosRef.current = currentTime; setRetryToken((n) => n + 1); }}
              >
                Retry
              </button>
              <button
                type="button"
                class={`pill-btn${errorFocus === 1 ? ' is-focused' : ''}`}
                onClick={onExit}
              >
                Back
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {hudVisible ? (
        <div class="player-hud">
          <div><strong>{item.title}</strong></div>
          <div>Source: {activeSource ? `${activeSource.label} (${activeSource.kind})` : 'none'}</div>
          <div>Engine: {hudStats ? hudStats.engine : '-'} | Startup: {startupMs !== null ? `${startupMs}ms` : '-'}</div>
          <div>Res: {hudStats ? `${hudStats.videoWidth}x${hudStats.videoHeight}` : '-'} {hudStats && hudStats.activeBitrateKbps ? `@ ${hudStats.activeBitrateKbps} kbps` : ''}</div>
          <div>Buf: {hudStats ? `${hudStats.bufferedEnd}s` : '-'} | BW: {hudStats && hudStats.bandwidthKbps ? `${hudStats.bandwidthKbps} kbps` : '-'}</div>
          <div>Time: {formatClock(currentTime)} / {formatClock(duration)} | {selectedSpeed}× | {fillMode ? 'Cover' : 'Contain'}</div>
        </div>
      ) : null}

      {toast ? <div class="player-toast">{toast}</div> : null}

      {osdVisible && isCustom && !drawer && !leaveOpen && !fatalError ? (
        <div class="player-osd">
          <h2 class="osd-title">{item.title}</h2>
          <div class="osd-times">
            <span>{formatClock(currentTime)}</span>
            <span>{formatClock(duration)}</span>
          </div>
          <div class="osd-track">
            <div class="osd-track-fill" style={{ width: `${pct}%` }} />
            <div class="osd-track-knob" style={{ left: `${pct}%` }} />
          </div>

          <div class="osd-controls">
            <div class="osd-group">
              <button
                type="button"
                class={`osd-sq-btn${osdFocus === 0 ? ' is-focused' : ''}`}
                onClick={() => seekBy(-10)}
                aria-label="Back 10 seconds"
              >
                <Icon name="skipBack" size={34} />
                <span class="osd-skip-num">10</span>
              </button>
              <button
                type="button"
                class={`osd-sq-btn osd-sq-btn--main${osdFocus === 1 ? ' is-focused' : ''}`}
                onClick={togglePlay}
                aria-label={paused ? 'Play' : 'Pause'}
              >
                <Icon name={paused ? 'play' : 'pause'} size={32} />
              </button>
              <button
                type="button"
                class={`osd-sq-btn${osdFocus === 2 ? ' is-focused' : ''}`}
                onClick={() => seekBy(10)}
                aria-label="Forward 10 seconds"
              >
                <Icon name="skipFwd" size={34} />
                <span class="osd-skip-num">10</span>
              </button>
            </div>

            <div class="osd-group">
              <button
                type="button"
                class={`osd-action-btn${osdFocus === 3 ? ' is-focused' : ''}`}
                onClick={() => { setDrawer('subtitles'); setDrawerFocus(0); }}
              >
                <Icon name="subtitles" size={28} />
                <span>Subtitles</span>
              </button>
              <button
                type="button"
                class={`osd-action-btn${osdFocus === 4 ? ' is-focused' : ''}`}
                onClick={() => { setDrawer('settings'); setDrawerFocus(0); }}
              >
                <Icon name="settings" size={28} />
                <span>Settings</span>
              </button>
              <button
                type="button"
                class={`osd-action-btn${osdFocus === 5 ? ' is-focused' : ''}`}
                onClick={handleFullscreenOrFill}
              >
                <Icon name="fullscreen" size={28} />
                <span>{domFsUseful ? 'Full screen' : (fillMode ? 'Fit' : 'Cinema Fill')}</span>
              </button>
            </div>
          </div>

          <div class="osd-hints">
            <span>Arrows Navigate · OK Select · Back Hide controls</span>
            <span>Play/Pause · RW/FF ±15s · INFO HUD · SUB Captions</span>
          </div>
        </div>
      ) : null}

      {drawerCfg ? (
        <DrawerPanel
          title={drawerCfg.title}
          subtitle={item.title}
          items={drawerCfg.items}
          focusIndex={drawerFocus}
          footerHint="Back to return"
          onBack={closeDrawer}
          onSelect={handleDrawerSelect}
        />
      ) : null}

      {leaveOpen ? (
        <ConfirmModal
          title="Leave playback?"
          subtitle={item.title}
          body="Return to browsing? Your progress is saved."
          primaryLabel="Keep watching"
          secondaryLabel="Back to TV"
          focusIndex={leaveFocus}
          footerHint="Back to return"
          onPrimary={() => { setLeaveOpen(false); bumpOsd(); }}
          onSecondary={() => { onSaveProgress(item.id, currentTime, duration); onExit(); }}
          onBack={() => { setLeaveOpen(false); bumpOsd(); }}
        />
      ) : null}
    </div>
  );
}
