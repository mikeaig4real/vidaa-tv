import { Icon } from './Icon.jsx';

/**
 * Reusable centered confirmation dialog matching screenshot 7 (Leave playback?).
 */
export function ConfirmModal({
  title,
  subtitle,
  body,
  primaryLabel,
  secondaryLabel,
  focusIndex,
  footerHint = 'Back to return',
  onPrimary,
  onSecondary,
  onBack
}) {
  return (
    <div class="modal-backdrop" onClick={onBack || onPrimary}>
      <div class="modal-card glass-surface glass-static" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <div class="drawer-header" style={{ marginBottom: '14px', paddingBottom: '12px' }}>
          <button
            type="button"
            class={`sq-back${focusIndex === -1 ? ' is-focused' : ''}`}
            onClick={onBack || onPrimary}
            aria-label="Back"
          >
            <Icon name="back" size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <h2 class="drawer-title">{title}</h2>
            {subtitle ? <div class="drawer-subtitle">{subtitle}</div> : null}
          </div>
        </div>

        <p class="modal-copy">{body}</p>

        <div class="modal-actions">
          <button
            type="button"
            class={`pill-btn pill-btn--primary${focusIndex === 0 ? ' is-focused' : ''}`}
            onClick={onPrimary}
          >
            {primaryLabel}
          </button>
          <button
            type="button"
            class={`pill-btn${focusIndex === 1 ? ' is-focused' : ''}`}
            onClick={onSecondary}
          >
            {secondaryLabel}
          </button>
        </div>

        <div class="drawer-footer">{footerHint}</div>
      </div>
    </div>
  );
}
