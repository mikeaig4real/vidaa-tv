const PATHS = {
  brand: (
    <path d="M12 2L4 21l4.2-2.2L12 9.4l3.8 9.4L20 21L12 2z" fill="#38bdf8" />
  ),
  play: <path d="M8 5v14l11-7z" fill="currentColor" />,
  pause: <path d="M6 5h4v14H6zm8 0h4v14h-4z" fill="currentColor" />,
  back: (
    <path
      d="M19 12H5m6-6l-6 6 6 6"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  skipBack: (
    <path
      d="M5 10V4M5 10h6M5.8 10A7.5 7.5 0 1 1 5 15.2"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  skipFwd: (
    <path
      d="M19 10V4M19 10h-6M18.2 10A7.5 7.5 0 1 0 19 15.2"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  subtitles: (
    <g
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linejoin="round"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 11h4M13 11h4M7 15h10" stroke-linecap="round" />
    </g>
  ),
  settings: (
    <g
      fill="none"
      stroke="currentColor"
      stroke-width="1.9"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33h.01a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82v.01a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </g>
  ),
  fullscreen: (
    <path
      d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  check: (
    <path
      d="M5 12.5l4.5 4.5L19 7.5"
      fill="none"
      stroke="currentColor"
      stroke-width="2.4"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  chevRight: (
    <path
      d="M9 6l6 6-6 6"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  chevDown: (
    <path
      d="M6 9l6 6 6-6"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  ),
  plus: (
    <path
      d="M12 5v14M5 12h14"
      fill="none"
      stroke="currentColor"
      stroke-width="2.2"
      stroke-linecap="round"
    />
  ),
  search: (
    <g
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-4-4" />
    </g>
  ),
  starFull: (
    <path
      d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"
      fill="#ffffff"
    />
  ),
  starEmpty: (
    <path
      d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9L12 2.5z"
      fill="none"
      stroke="#9ca3af"
      stroke-width="1.6"
    />
  ),
};

export function Icon({ name, size = 18 }) {
  const isStrokeIcon =
    name === "back" ||
    name === "skipBack" ||
    name === "skipFwd" ||
    name === "subtitles" ||
    name === "settings" ||
    name === "fullscreen" ||
    name === "check" ||
    name === "chevRight" ||
    name === "chevDown" ||
    name === "plus" ||
    name === "search" ||
    name === "starEmpty";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      data-stroke={isStrokeIcon ? "true" : undefined}
      style={{
        display: "block",
        flexShrink: 0,
        width: `${size}px`,
        height: `${size}px`,
      }}
      aria-hidden="true"
    >
      {PATHS[name] || null}
    </svg>
  );
}

export function BrandMark({ compact }) {
  return (
    <span class="brand-mark">
      <Icon name="brand" size={compact ? 18 : 20} />
      <span
        class="brand-name"
        style={compact ? { fontSize: "15px" } : undefined}
      >
        VIDAA
      </span>
      <span class="brand-tv-pill">TV</span>
    </span>
  );
}

export function StarRating({ ratingPct }) {
  const filled = Math.round(((ratingPct || 0) / 100) * 5);
  return (
    <span class="stars" aria-label={`${filled} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Icon key={n} name={n <= filled ? "starFull" : "starEmpty"} size={14} />
      ))}
    </span>
  );
}
