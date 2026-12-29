import { sendTelemetry } from '../services/telemetry.js';

export function isFullscreen() {
  return !!(document.fullscreenElement || document.webkitFullscreenElement);
}

/**
 * Only show DOM 'Full screen' button where it can actually remove browser chrome
 * (i.e. NOT inside a chromeless Odin TV launcher tile that already fills the screen).
 */
export function isDomFullscreenUseful() {
  const canReq = !!(
    document.fullscreenEnabled ||
    document.webkitFullscreenEnabled
  );
  if (!canReq) return false;
  const ua = (navigator && navigator.userAgent) || '';
  const isOdinTile = /Odin\//i.test(ua) && !/TvBrowser/i.test(ua);
  if (isOdinTile) return false;
  if (isFullscreen()) return true;
  if (window.screen && window.innerWidth >= window.screen.width && window.innerHeight >= window.screen.height) {
    return false;
  }
  return true;
}

function baseDiag(targetEl, fallbackVideoEl) {
  const target = targetEl || document.documentElement;
  const video = fallbackVideoEl || null;
  return {
    fullscreenEnabled: !!document.fullscreenEnabled,
    webkitFullscreenEnabled: !!document.webkitFullscreenEnabled,
    isFullscreenNow: isFullscreen(),
    hasRootReq: !!(document.documentElement && typeof document.documentElement.requestFullscreen === 'function'),
    hasRootWkReq: !!(document.documentElement && typeof document.documentElement.webkitRequestFullscreen === 'function'),
    hasVideoWkReq: !!(video && typeof video.webkitRequestFullscreen === 'function'),
    hasVideoEnter: !!(video && typeof video.webkitEnterFullscreen === 'function'),
    targetTag: target && target.tagName ? target.tagName : 'UNKNOWN',
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    screen: `${window.screen ? window.screen.width : 0}x${window.screen ? window.screen.height : 0}`
  };
}

function tryEnterOn(el, methodName, diag, onDone) {
  if (!el || typeof el[methodName] !== 'function') return false;
  try {
    // Call synchronously with NO options object (Odin/74 rejects { navigationUI })
    const res = el[methodName]();
    if (res && typeof res.then === 'function') {
      res.then(
        () => {
          sendTelemetry('fullscreen', { ...diag, action: 'enter', method: methodName, ok: true });
          if (onDone) onDone(true);
        },
        (err) => {
          sendTelemetry('fullscreen', {
            ...diag,
            action: 'enter',
            method: methodName,
            ok: false,
            errName: err && err.name ? err.name : 'Reject',
            errMessage: err && err.message ? err.message : String(err)
          });
          if (onDone) onDone(false);
        }
      );
    } else {
      sendTelemetry('fullscreen', { ...diag, action: 'enter', method: methodName, ok: true, sync: true });
      if (onDone) onDone(true);
    }
    return true;
  } catch (err) {
    sendTelemetry('fullscreen', {
      ...diag,
      action: 'enter',
      method: methodName,
      ok: false,
      errName: err && err.name ? err.name : 'Throw',
      errMessage: err && err.message ? err.message : String(err)
    });
    return false;
  }
}

/**
 * MUST be called synchronously inside a click / keydown handler.
 * Calls onResult(enteredOrExitedBoolean) if an async fallback completes.
 */
export function toggleFullscreen(targetEl, fallbackVideoEl, onResult) {
  const diag = baseDiag(targetEl, fallbackVideoEl);

  if (isFullscreen()) {
    try {
      const fn = document.exitFullscreen ? 'exitFullscreen' : (document.webkitExitFullscreen ? 'webkitExitFullscreen' : null);
      if (fn) {
        const res = document[fn]();
        if (res && typeof res.then === 'function') {
          res.then(
            () => {
              sendTelemetry('fullscreen', { ...diag, action: 'exit', method: fn, ok: true });
              if (onResult) onResult(false);
            },
            (err) => {
              sendTelemetry('fullscreen', {
                ...diag,
                action: 'exit',
                method: fn,
                ok: false,
                errName: err && err.name ? err.name : 'Reject',
                errMessage: err && err.message ? err.message : String(err)
              });
              if (onResult) onResult(false);
            }
          );
          return true;
        }
        sendTelemetry('fullscreen', { ...diag, action: 'exit', method: fn, ok: true, sync: true });
        if (onResult) onResult(false);
        return true;
      }
    } catch (err) {
      sendTelemetry('fullscreen', {
        ...diag,
        action: 'exit',
        ok: false,
        errName: err && err.name ? err.name : 'Throw',
        errMessage: err && err.message ? err.message : String(err)
      });
    }
    return false;
  }

  const root = targetEl || document.documentElement;
  if (tryEnterOn(root, 'requestFullscreen', diag, (ok) => {
    if (!ok && fallbackVideoEl) {
      const fbOk = tryEnterOn(fallbackVideoEl, 'webkitRequestFullscreen', diag, onResult) ||
        tryEnterOn(fallbackVideoEl, 'webkitEnterFullscreen', diag, onResult);
      if (!fbOk && onResult) onResult(false);
    } else if (onResult) {
      onResult(ok);
    }
  })) return true;

  if (tryEnterOn(root, 'webkitRequestFullscreen', diag, onResult)) return true;
  if (fallbackVideoEl && tryEnterOn(fallbackVideoEl, 'webkitRequestFullscreen', diag, onResult)) return true;
  if (fallbackVideoEl && tryEnterOn(fallbackVideoEl, 'webkitEnterFullscreen', diag, onResult)) return true;

  sendTelemetry('fullscreen', { ...diag, action: 'enter', ok: false, errName: 'Unavailable', errMessage: 'No fullscreen method found' });
  if (onResult) onResult(false);
  return false;
}

export function onFullscreenChange(cb) {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
  };
}
