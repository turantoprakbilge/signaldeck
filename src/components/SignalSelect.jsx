import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { useAnimatedPresence } from '../lib/useAnimatedPresence';

const EXIT_MS = 145;
const MENU_GAP = 5;
const VIEWPORT_PAD = 8;
const MAX_MENU_HEIGHT = 280;

/**
 * Accessible, viewport-aware, animated select dropdown that renders identically
 * on Chromium 134 (Electron 35), Android WebView, and macOS — without relying
 * on limited-availability `appearance: base-select`.
 */
const SignalSelect = React.memo(function SignalSelect({
  id,
  name,
  value,
  options = [],
  onChange,
  tone = 'surface', // 'surface' | 'dark'
  size = 'md', // 'sm' | 'md'
  disabled = false,
  suspended = false,
  title,
  ariaLabel,
  placeholder = 'Select…',
  className = '',
  style,
  menuMinWidth
}) {
  const reactId = useId();
  const triggerId = id || `sd-select-${reactId}`;
  const listboxId = `${triggerId}-listbox`;

  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [coords, setCoords] = useState({
    top: 0,
    left: 0,
    width: 160,
    maxHeight: MAX_MENU_HEIGHT,
    placement: 'bottom'
  });

  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const optionRefs = useRef([]);
  const typeaheadRef = useRef({ buffer: '', timer: null });

  const { mounted, state } = useAnimatedPresence(open, EXIT_MS);

  const normalizedOptions = useMemo(
    () =>
      options.map((opt) =>
        typeof opt === 'string'
          ? { value: opt, label: opt }
          : { value: opt.value, label: opt.label ?? String(opt.value), disabled: Boolean(opt.disabled) }
      ),
    [options]
  );

  const selectedIndex = useMemo(
    () => normalizedOptions.findIndex((opt) => opt.value === value),
    [normalizedOptions, value]
  );
  const selectedOption = selectedIndex >= 0 ? normalizedOptions[selectedIndex] : null;

  const findEnabledIndex = useCallback(
    (start, dir) => {
      const len = normalizedOptions.length;
      if (!len) return -1;
      let idx = start;
      for (let i = 0; i < len; i++) {
        idx = (idx + dir + len) % len;
        if (!normalizedOptions[idx].disabled) return idx;
      }
      return -1;
    },
    [normalizedOptions]
  );

  const openMenu = useCallback(
    (preferredIdx) => {
      if (disabled || normalizedOptions.length === 0) return;
      triggerRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      triggerRef.current?.focus?.({ preventScroll: true });
      const startIdx =
        typeof preferredIdx === 'number' && preferredIdx >= 0 && !normalizedOptions[preferredIdx]?.disabled
          ? preferredIdx
          : selectedIndex >= 0 && !normalizedOptions[selectedIndex]?.disabled
            ? selectedIndex
            : findEnabledIndex(-1, 1);
      setActiveIndex(startIdx);
      setOpen(true);
    },
    [disabled, normalizedOptions, selectedIndex, findEnabledIndex]
  );

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }
  }, []);

  const commitIndex = useCallback(
    (idx) => {
      const opt = normalizedOptions[idx];
      if (!opt || opt.disabled) return;
      if (opt.value !== value) {
        onChange?.(opt.value);
      }
      closeMenu(true);
    },
    [normalizedOptions, value, onChange, closeMenu]
  );

  const handleTypeahead = useCallback(
    (char) => {
      const ta = typeaheadRef.current;
      ta.buffer += char.toLowerCase();
      if (ta.timer) window.clearTimeout(ta.timer);
      ta.timer = window.setTimeout(() => {
        ta.buffer = '';
        ta.timer = null;
      }, 550);
      const match = normalizedOptions.findIndex(
        (opt) => !opt.disabled && opt.label.toLowerCase().startsWith(ta.buffer)
      );
      if (match >= 0) {
        setActiveIndex(match);
        if (!open) setOpen(true);
      }
    },
    [normalizedOptions, open]
  );

  const updatePosition = useCallback((closeIfHidden = false) => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // Close cleanly if the trigger scrolled out of view during scrolling.
    if (closeIfHidden && (rect.bottom < -4 || rect.top > vh + 4 || rect.right < -4 || rect.left > vw + 4)) {
      setOpen(false);
      return;
    }

    const desiredWidth = Math.max(rect.width, menuMinWidth || 0);
    const width = Math.min(desiredWidth, Math.max(120, vw - VIEWPORT_PAD * 2));
    let left = rect.left;
    if (left + width > vw - VIEWPORT_PAD) {
      left = Math.max(VIEWPORT_PAD, vw - VIEWPORT_PAD - width);
    }
    if (left < VIEWPORT_PAD) left = VIEWPORT_PAD;

    const spaceBelow = vh - rect.bottom - MENU_GAP - VIEWPORT_PAD;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PAD;
    const estimatedHeight = Math.min(MAX_MENU_HEIGHT, normalizedOptions.length * 34 + 10);

    const openAbove = spaceBelow < Math.min(estimatedHeight, 160) && spaceAbove > spaceBelow;
    const availSpace = Math.max(48, Math.floor(openAbove ? spaceAbove : spaceBelow));
    const maxHeight = Math.min(MAX_MENU_HEIGHT, availSpace);

    const top = openAbove
      ? Math.max(VIEWPORT_PAD, rect.top - MENU_GAP - Math.min(estimatedHeight, maxHeight))
      : Math.max(VIEWPORT_PAD, Math.min(vh - VIEWPORT_PAD - maxHeight, rect.bottom + MENU_GAP));

    const next = {
      top: Math.round(top),
      left: Math.round(left),
      width: Math.round(width),
      maxHeight: Math.round(maxHeight),
      placement: openAbove ? 'top' : 'bottom'
    };
    setCoords((prev) =>
      prev.top === next.top &&
      prev.left === next.left &&
      prev.width === next.width &&
      prev.maxHeight === next.maxHeight &&
      prev.placement === next.placement
        ? prev
        : next
    );
  }, [menuMinWidth, normalizedOptions.length]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition(false);
  }, [open, updatePosition]);

  // Refine top position once real menu height is measured (especially when flipping above).
  useLayoutEffect(() => {
    if (!open || !mounted) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    if (coords.placement !== 'top') return;
    const tRect = trigger.getBoundingClientRect();
    const mHeight = Math.min(menu.offsetHeight || (menu.scrollHeight + 3), coords.maxHeight);
    const refinedTop = Math.max(VIEWPORT_PAD, Math.round(tRect.top - MENU_GAP - mHeight));
    if (Math.abs(refinedTop - coords.top) > 1) {
      setCoords((prev) => ({ ...prev, top: refinedTop }));
    }
  }, [open, mounted, coords.placement, coords.maxHeight, coords.top]);

  useEffect(() => {
    if (!open) return undefined;
    let rafId = 0;
    const onReflow = (e) => {
      if (e?.type === 'scroll' && menuRef.current?.contains(e.target)) return;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updatePosition(true);
      });
    };
    const onPointerDown = (e) => {
      const target = e.target;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onFocusIn = (e) => {
      const target = e.target;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onWindowBlur = () => setOpen(false);
    const onGlobalKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
      }
    };
    window.addEventListener('resize', onReflow);
    window.addEventListener('scroll', onReflow, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    window.addEventListener('keydown', onGlobalKeyDown, true);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onReflow);
      window.removeEventListener('scroll', onReflow, true);
      window.removeEventListener('blur', onWindowBlur);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
      window.removeEventListener('keydown', onGlobalKeyDown, true);
    };
  }, [open, updatePosition, closeMenu]);

  useEffect(() => {
    optionRefs.current.length = normalizedOptions.length;
  }, [normalizedOptions.length]);

  useEffect(() => {
    if ((suspended || disabled) && open) setOpen(false);
  }, [suspended, disabled, open]);

  useEffect(() => () => {
    if (typeaheadRef.current.timer) window.clearTimeout(typeaheadRef.current.timer);
  }, []);

  // Keep active option visible inside scrollable listbox.
  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const el = optionRefs.current[activeIndex];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [open, activeIndex]);

  const handleKeyDown = (e) => {
    if (disabled) return;

    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        e.nativeEvent?.stopImmediatePropagation?.();
        closeMenu(true);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex : findEnabledIndex(-1, 1));
      else setActiveIndex((prev) => findEnabledIndex(prev, 1));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) openMenu(selectedIndex >= 0 ? selectedIndex : findEnabledIndex(0, -1));
      else setActiveIndex((prev) => findEnabledIndex(prev, -1));
      return;
    }

    if (e.key === 'Home') {
      if (open) {
        e.preventDefault();
        setActiveIndex(findEnabledIndex(-1, 1));
      }
      return;
    }

    if (e.key === 'End') {
      if (open) {
        e.preventDefault();
        setActiveIndex(findEnabledIndex(0, -1));
      }
      return;
    }

    if (e.key === ' ' && open && typeaheadRef.current.buffer) {
      e.preventDefault();
      handleTypeahead(' ');
      return;
    }

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) openMenu();
      else if (activeIndex >= 0) commitIndex(activeIndex);
      return;
    }

    if (e.key === 'Tab' && open) {
      closeMenu(false);
      return;
    }

    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      handleTypeahead(e.key);
    }
  };

  const activeDescendantId =
    open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined;

  return (
    <>
      {name && <input type="hidden" name={name} value={value ?? ''} />}
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={mounted ? listboxId : undefined}
        aria-activedescendant={activeDescendantId}
        aria-label={ariaLabel}
        data-sd-select-open={open ? 'true' : undefined}
        data-tone={tone}
        data-size={size}
        data-state={open ? 'open' : 'closed'}
        disabled={disabled}
        title={title}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={`sd-select-trigger ${className}`}
        style={style}
      >
        <span className="sd-select-value">{selectedOption ? selectedOption.label : placeholder}</span>
        <ChevronDown className="sd-select-chevron" aria-hidden="true" />
      </button>

      {mounted &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            tabIndex={-1}
            data-sd-select-menu="true"
            data-tone={tone}
            data-placement={coords.placement}
            data-state={state}
            aria-labelledby={triggerId}
            aria-hidden={state === 'closing' || undefined}
            className={`sd-select-menu${tone === 'dark' ? ' hw-scroll' : ''}`}
            style={{
              top: coords.top,
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight
            }}
          >
            {normalizedOptions.map((opt, idx) => {
              const selected = opt.value === value;
              const active = idx === activeIndex;
              return (
                <div
                  key={String(opt.value)}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={opt.disabled || undefined}
                  data-selected={selected ? 'true' : undefined}
                  data-active={active ? 'true' : undefined}
                  data-disabled={opt.disabled ? 'true' : undefined}
                  className="sd-select-option"
                  onPointerMove={() => {
                    if (!opt.disabled && activeIndex !== idx) setActiveIndex(idx);
                  }}
                  onPointerDown={(e) => {
                    // Preserve focus on trigger so keyboard flow stays seamless.
                    e.preventDefault();
                  }}
                  onClick={() => commitIndex(idx)}
                >
                  <span className="sd-select-option-label">{opt.label}</span>
                  {selected && <Check className="sd-select-check" aria-hidden="true" />}
                </div>
              );
            })}
          </div>,
          document.body
        )}
    </>
  );
});

export default SignalSelect;
