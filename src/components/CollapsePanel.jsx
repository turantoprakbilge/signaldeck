import React, { useEffect, useRef } from 'react';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';

/**
 * Smooth CSS-grid height + opacity expand/collapse container that animates on
 * both open and close across Chromium 134, Android WebView, and macOS.
 */
export default function CollapsePanel({
  open,
  exitDurationMs = 230,
  lazyMount = false,
  className = '',
  children
}) {
  const rootRef = useRef(null);
  const { mounted, state } = useAnimatedPresence(open, exitDurationMs);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    el.inert = !open;
  }, [open, mounted]);

  if (lazyMount && !mounted) return null;

  const isExpanded = lazyMount ? state === 'open' : Boolean(open);

  return (
    <div
      ref={rootRef}
      className={`sd-collapse ${className}`}
      data-state={isExpanded ? 'open' : 'closed'}
      aria-hidden={!open || undefined}
    >
      <div className="sd-collapse-inner">
        {children}
      </div>
    </div>
  );
}
