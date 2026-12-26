import React from 'react';

/**
 * Editorial & hardware-toned shimmer skeleton blocks honoring prefers-reduced-motion.
 */
export function SkeletonLine({ className = '', dark = false }) {
  return (
    <span
      aria-hidden="true"
      className={`sd-skel block ${dark ? 'sd-skel-dark' : ''} ${className}`}
    />
  );
}

export function HardwareDeckSkeleton({ rows = 6 }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading benchmarks">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="hw-well space-y-2.5 p-3">
            <div className="flex items-center justify-between">
              <SkeletonLine dark className="h-3 w-20" />
              <SkeletonLine dark className="h-3 w-10" />
            </div>
            <SkeletonLine dark className="h-4 w-3/4" />
            <SkeletonLine dark className="h-6 w-20" />
          </div>
        ))}
      </div>
      <div className="divide-y divide-[#23211E] border-t border-[#2B2926]">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-2 py-3">
            <SkeletonLine dark className="h-3 w-5 shrink-0" />
            <SkeletonLine dark className="h-5 w-5 shrink-0 rounded-[3px]" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonLine dark className="h-3.5 w-2/5" />
              <SkeletonLine dark className="h-2.5 w-1/4" />
            </div>
            <SkeletonLine dark className="hidden h-3 w-24 md:block" />
            <SkeletonLine dark className="h-4 w-12 shrink-0" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function BriefingSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading brief">
      <SkeletonLine className="h-7 w-11/12" />
      <SkeletonLine className="h-7 w-3/5" />
      <div className="space-y-2.5 pt-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-start gap-3 border-t pt-2.5" style={{ borderColor: 'var(--sd-rule-faint)' }}>
            <SkeletonLine className="h-3.5 w-5 shrink-0" />
            <div className="flex-1 space-y-1.5">
              <SkeletonLine className="h-3.5 w-full" />
              <SkeletonLine className="h-3.5 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NewsSkeleton({ rows = 3 }) {
  return (
    <div className="divide-y" style={{ borderColor: 'var(--sd-rule-soft)' }} aria-busy="true" aria-label="Loading news dispatches">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="space-y-2.5 py-4 first:pt-2" style={{ borderColor: 'var(--sd-rule-soft)' }}>
          <div className="flex items-center justify-between gap-3">
            <SkeletonLine className="h-3 w-40" />
            <SkeletonLine className="h-4 w-16" />
          </div>
          <div className="flex items-start gap-3">
            <div className="flex-1 space-y-2">
              <SkeletonLine className="h-5 w-11/12" />
              <SkeletonLine className="h-5 w-2/3" />
              <SkeletonLine className="h-3.5 w-4/5" />
            </div>
            <SkeletonLine className="h-[64px] w-[96px] shrink-0 sm:h-[78px] sm:w-[120px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CompactRowsSkeleton({ rows = 6 }) {
  return (
    <div className="divide-y py-1" style={{ borderColor: 'var(--sd-rule-faint)' }} aria-busy="true" aria-label="Loading list">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-2.5 py-2.5">
          <SkeletonLine className="h-3 w-5 shrink-0" />
          <SkeletonLine className="h-4 w-4 shrink-0 rounded-[3px]" />
          <div className="flex-1 space-y-1.5">
            <SkeletonLine className="h-3.5 w-3/5" />
            <SkeletonLine className="h-1.5 w-full" />
          </div>
          <SkeletonLine className="h-3.5 w-10 shrink-0" />
        </div>
      ))}
    </div>
  );
}
