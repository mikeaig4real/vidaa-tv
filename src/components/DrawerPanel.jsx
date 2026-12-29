import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './Icon.jsx';

/**
 * Reusable right-side slide-over drawer with deterministic D-pad auto-scrolling
 * (Chrome 74 safe: direct scrollTop math, flex min-height: 0).
 */
export function DrawerPanel({
  title,
  subtitle,
  items,
  focusIndex,
  footerHint = 'Back to return',
  onBack,
  onSelect
}) {
  const bodyRef = useRef(null);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    if (focusIndex <= 0) {
      body.scrollTop = 0;
      return;
    }
    const el = body.children[focusIndex];
    if (!el) return;
    const pad = 12;
    const top = el.offsetTop;
    const bottom = top + el.offsetHeight;
    const viewTop = body.scrollTop;
    const viewBottom = viewTop + body.clientHeight;
    if (top - pad < viewTop) {
      body.scrollTop = Math.max(0, top - pad);
    } else if (bottom + pad > viewBottom) {
      body.scrollTop = bottom + pad - body.clientHeight;
    }
  }, [focusIndex, title, items.length]);

  return (
    <div class="drawer-backdrop" onClick={onBack}>
      <aside class="drawer-panel glass-surface glass-static" onClick={(e) => e.stopPropagation()} aria-label={title}>
        <div class="drawer-header">
          <button
            type="button"
            class={`sq-back${focusIndex === -1 ? ' is-focused' : ''}`}
            onClick={onBack}
            aria-label="Back"
          >
            <Icon name="back" size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <h2 class="drawer-title">{title}</h2>
            {subtitle ? <div class="drawer-subtitle">{subtitle}</div> : null}
          </div>
        </div>

        <div class="drawer-body" ref={bodyRef}>
          {items.map((item, idx) => {
            const focused = focusIndex === idx;
            return (
              <button
                key={item.id}
                type="button"
                disabled={!!item.disabled}
                class={`drawer-item${focused ? ' is-focused' : ''}${item.disabled ? ' drawer-item--disabled' : ''}`}
                onClick={() => !item.disabled && onSelect && onSelect(item, idx)}
              >
                <div>
                  <div class="drawer-item__label">{item.label}</div>
                  {item.sub ? <div class="drawer-item__sub">{item.sub}</div> : null}
                </div>
                <div class="drawer-item__right">
                  {typeof item.toggle === 'boolean' ? (
                    <span class="toggle-wrap">
                      <span class={`toggle-state-label${item.toggle ? ' toggle-state-label--on' : ''}`}>
                        {item.toggle ? 'ON' : 'OFF'}
                      </span>
                      <span class={`toggle-track${item.toggle ? ' toggle-track--on' : ''}`}>
                        <span class="toggle-knob" />
                      </span>
                    </span>
                  ) : null}
                  {item.value ? <span>{item.value}</span> : null}
                  {item.hasArrow ? <Icon name="chevRight" size={16} /> : null}
                  {item.selected ? <Icon name="check" size={18} /> : null}
                </div>
              </button>
            );
          })}
        </div>

        <div class="drawer-footer">{footerHint}</div>
      </aside>
    </div>
  );
}
