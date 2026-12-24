import React, { useEffect, useState } from 'react';

/**
 * Image component with clean fallback icon when a remote thumbnail 404s (e.g. expired ytimg pl_c URLs).
 */
const MediaThumb = React.memo(function MediaThumb({
  src,
  alt = '',
  className = '',
  fallbackClassName = '',
  fallback = null,
  width,
  height,
  loading,
  decoding = 'async',
  onBroken
}) {
  const [failedSrc, setFailedSrc] = useState(null);
  const broken = !src || failedSrc === src;

  useEffect(() => {
    if (src && failedSrc && failedSrc !== src) {
      setFailedSrc(null);
    }
  }, [src, failedSrc]);

  if (broken) {
    return (
      <span className={fallbackClassName || className} aria-hidden="true">
        {fallback}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding={decoding}
      className={className}
      onError={() => {
        setFailedSrc(src);
        onBroken?.(src);
      }}
    />
  );
});

export default MediaThumb;
