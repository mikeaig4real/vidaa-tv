import { isDomFullscreenUseful } from '../tv/fullscreen.js';

export function LegendBar() {
  const showFs = isDomFullscreenUseful();
  return (
    <footer class="legend-bar">
      <div class="legend-group">
        <span class="legend-item"><span class="key-cap key-cap--arrows">▲▼◄►</span>Move</span>
        <span class="legend-item"><span class="key-cap">OK</span>Open</span>
        <span class="legend-item"><span class="key-cap">Back</span>Return</span>
        {showFs ? (
          <span class="legend-item"><span class="key-cap key-cap--red">Red</span>Fullscreen</span>
        ) : null}
        <span class="legend-item"><span class="key-cap key-cap--green">Green</span>Search</span>
        <span class="legend-item"><span class="key-cap key-cap--yellow">Yellow</span>My List</span>
      </div>
      <div class="legend-group">
        <span class="muted">VIDAA TV · Odin/74</span>
      </div>
    </footer>
  );
}
