import { BrandMark } from './Icon.jsx';

const NAV_ITEMS = [
  { id: 'home', label: 'Home' },
  { id: 'movies', label: 'Movies' },
  { id: 'shows', label: 'TV Shows' },
  { id: 'mylist', label: 'My List' },
  { id: 'search', label: 'Search' },
  { id: 'settings', label: 'Settings' }
];

export function TopNav({
  activeTab,
  isNavFocused,
  navIndex,
  domFsUseful,
  onSelectTab,
  onRightAction
}) {
  const rightLabel = domFsUseful ? 'Full screen' : 'TV Mode';

  return (
    <header class="topbar">
      <button
        type="button"
        class={`brand-btn${isNavFocused && navIndex === 0 ? ' is-focused' : ''}`}
        onClick={() => onSelectTab('home')}
      >
        <BrandMark />
      </button>

      <nav class="nav-capsule glass-surface glass-static" aria-label="Main navigation">
        {NAV_ITEMS.map((item, idx) => {
          const isActive = activeTab === item.id;
          const isFocused = isNavFocused && navIndex === idx + 1;
          return (
            <button
              key={item.id}
              type="button"
              class={`nav-tab${isActive ? ' nav-tab--active' : ''}${isFocused ? ' is-focused' : ''}`}
              onClick={() => onSelectTab(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        class={`fs-btn glass-surface glass-static${isNavFocused && navIndex === NAV_ITEMS.length + 1 ? ' is-focused' : ''}`}
        onClick={onRightAction}
      >
        {rightLabel}
      </button>
    </header>
  );
}

export const TOP_NAV_TAB_IDS = NAV_ITEMS.map((x) => x.id);
export const TOP_NAV_COUNT = NAV_ITEMS.length + 2;
