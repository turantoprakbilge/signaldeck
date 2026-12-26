import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Keeps a conditionally shown component mounted long enough for its CSS exit
 * animation to play, while staying interruptible if re-opened mid-exit.
 *
 * Returns `{ mounted, state }` where `state` is `'open' | 'closing'`.
 */
export function useAnimatedPresence(open, exitDurationMs = 200) {
  const [mounted, setMounted] = useState(Boolean(open));
  const [state, setState] = useState(open ? 'open' : 'closing');
  const timerRef = useRef(null);

  useEffect(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (open) {
      setMounted(true);
      setState('open');
      return undefined;
    }

    if (!mounted) {
      setState('closing');
      return undefined;
    }

    setState('closing');
    const wait = prefersReducedMotion() ? Math.min(exitDurationMs, 110) : exitDurationMs;
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      setMounted(false);
    }, wait);

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [open, mounted, exitDurationMs]);

  return { mounted, state };
}
