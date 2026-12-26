import React from 'react';

/**
 * Tactile Braun/TE mechanical toggle switch with clear ON/OFF state & AA contrast.
 */
const SwitchToggle = React.memo(function SwitchToggle({
  checked,
  onChange,
  label,
  tone = 'accent' // 'accent' | 'ink' | 'positive'
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={label}
      data-checked={checked ? 'true' : 'false'}
      data-tone={tone}
      onClick={() => onChange?.(!checked)}
      className="sd-switch shrink-0"
    >
      <span className="sd-switch-thumb" aria-hidden="true" />
    </button>
  );
});

export default SwitchToggle;
