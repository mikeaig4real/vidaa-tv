import { useEffect, useRef } from 'preact/hooks';

/**
 * Capture-phase remote keydown hook. Keeps latest handler in a ref so we never
 * thrash window event listeners on focus changes.
 */
export function useRemoteKeys(handler) {
  const ref = useRef(handler);
  ref.current = handler;

  useEffect(() => {
    function onKeyDown(e) {
      if (ref.current) {
        ref.current(e, e.keyCode || e.which || 0);
      }
    }
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
