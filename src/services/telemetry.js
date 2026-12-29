/**
 * Lightweight POST /log client matching server.mjs telemetry format.
 */
const ENDPOINT = '/log';
let enabled = true;

export function setTelemetryEnabled(flag) {
  enabled = !!flag;
}

export function sendTelemetry(type, payload, useBeacon) {
  if (!enabled) return;
  const body = JSON.stringify({
    type: type || 'app',
    app: 'vidaa-tv',
    clientTime: new Date().toISOString(),
    ...payload
  });

  if (useBeacon && navigator && typeof navigator.sendBeacon === 'function') {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(ENDPOINT, blob)) return;
    } catch (e) {}
  }

  try {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', ENDPOINT, true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.timeout = 4000;
    xhr.send(body);
  } catch (e2) {}
}
