import { Component } from 'preact';
import { sendTelemetry } from '../services/telemetry.js';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    sendTelemetry('error', {
      source: 'ErrorBoundary',
      message: error ? String(error.message || error) : 'Unknown render error'
    });
  }

  render() {
    if (this.state.error) {
      return (
        <div class="error-fallback">
          <h1 style={{ margin: '0 0 12px 0' }}>Something went wrong</h1>
          <p class="muted" style={{ margin: '0 0 24px 0' }}>
            {String(this.state.error.message || this.state.error)}
          </p>
          <button
            type="button"
            class="pill-btn pill-btn--primary is-focused"
            onClick={() => window.location.reload()}
          >
            Reload VIDAA TV
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
