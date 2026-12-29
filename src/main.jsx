import { render } from 'preact';
import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/detail.css';
import './styles/player.css';
import { App } from './app.jsx';
import { sendTelemetry } from './services/telemetry.js';

window.addEventListener('error', (ev) => {
  sendTelemetry('error', {
    source: ev.filename || 'window',
    lineno: ev.lineno || 0,
    message: ev.message || 'Unhandled error'
  });
});

render(<App />, document.getElementById('app'));
