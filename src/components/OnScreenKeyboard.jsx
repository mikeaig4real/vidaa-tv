/**
 * Full-width 4-row horizontal TV keyboard:
 *  Row 1 (13): A-M
 *  Row 2 (13): N-Z
 *  Row 3 (11): 0-9 + wide Space
 *  Row 4 (2):  Delete | Clear
 */
export const OSK_ROWS = [
  ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M'],
  ['N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z'],
  ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'SPACE'],
  ['DEL', 'CLEAR']
];

export function OnScreenKeyboard({ isFocused, rowIdx, colIdx, onKey }) {
  return (
    <div class="osk-wide glass-surface glass-static" aria-label="On-screen keyboard">
      {OSK_ROWS.map((row, r) => (
        <div class="osk-row" key={r}>
          {row.map((label, c) => {
            const focused = isFocused && r === rowIdx && c === colIdx;
            const cls =
              'osk-key' +
              (label === 'SPACE' ? ' osk-key--space' : '') +
              (r === 3 ? ' osk-key--action' : '') +
              (focused ? ' is-focused' : '');
            return (
              <button
                key={label}
                type="button"
                class={cls}
                onClick={() => onKey(label)}
              >
                {label === 'SPACE' ? 'Space' : label === 'DEL' ? 'Delete' : label === 'CLEAR' ? 'Clear' : label}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
