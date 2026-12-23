import React, { useEffect, useState } from 'react';

/**
 * Crisp ceramic-backed official logo badge with automatic 3-stage fallback:
 *  stage 0 -> primary src
 *  stage 1 -> fallbackSrc
 *  stage 2 -> crisp color monogram
 */
export default function BrandLogo({
  src,
  fallbackSrc,
  label = '?',
  color = '#FF4D1C',
  size = 18,
  darkBadge = false,
  className = ''
}) {
  const [stage, setStage] = useState(0);

  useEffect(() => {
    setStage(0);
  }, [src, fallbackSrc]);

  const activeSrc =
    stage === 0 ? src || fallbackSrc : stage === 1 ? fallbackSrc : null;

  const monogram = String(label || '?')
    .replace(/[^A-Za-z0-9]/g, '')
    .slice(0, size >= 20 ? 2 : 1)
    .toUpperCase() || '?';

  const boxStyle = { width: size, height: size };

  if (!activeSrc) {
    return (
      <span
        style={{
          ...boxStyle,
          backgroundColor: color,
          color: '#0E0E0D',
          fontSize: Math.max(8, Math.round(size * 0.48))
        }}
        className={`inline-flex shrink-0 items-center justify-center rounded-[3px] font-mono font-bold leading-none ${className}`}
        title={label}
      >
        {monogram}
      </span>
    );
  }

  return (
    <span
      style={boxStyle}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[3px] border p-[2px] ${
        darkBadge
          ? 'border-white/20 bg-[#151412]'
          : 'border-black/15 bg-[#FAF7F0]'
      } ${className}`}
      title={label}
    >
      <img
        src={activeSrc}
        alt={label}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="h-full w-full object-contain"
        onError={() => {
          if (stage === 0 && fallbackSrc && activeSrc !== fallbackSrc) {
            setStage(1);
          } else {
            setStage(2);
          }
        }}
      />
    </span>
  );
}
