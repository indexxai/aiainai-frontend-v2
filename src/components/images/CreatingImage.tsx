'use client';
import { useState, useSyncExternalStore, type CSSProperties } from 'react';
import { cx } from '@/ui';
import './creating-image.css';

/** About how long one picture takes, in seconds (sets how fast the estimate climbs). */
const SECONDS_PER_PICTURE = 18;
/** The estimate never says 100% before the pictures are really there. */
const MAX_ESTIMATE = 99;

/**
 * How far along a batch probably is. The image models don't report progress, so this is
 * estimated from the time since it started: quick at first, slowing down as it nears the end.
 * Pictures that are already ready count for their share.
 */
export function estimatePercent(seconds: number, ready = 0, total = 1): number {
  const count = Math.max(1, total);
  const est = 100 * (1 - Math.exp(-Math.max(0, seconds) / (SECONDS_PER_PICTURE * count)));
  const floor = (100 * Math.min(ready, count)) / count;
  return Math.max(1, Math.min(MAX_ESTIMATE, Math.round(Math.max(est, floor))));
}

/** A clock that ticks four times a second (the same value between ticks, as React needs). */
const TICK_MS = 250;
const tick = (onTick: () => void) => {
  const t = setInterval(onTick, TICK_MS);
  return () => clearInterval(t);
};
const still = () => () => {};
const clockNow = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
// The server can't know the browser's time: it (and the first render in the browser) shows the
// percentage without the time, so both match, then the clock takes over.
const noClock = () => null;

const toTime = (since?: string | number | Date) => {
  if (since === undefined) return undefined;
  const t = new Date(since).getTime();
  return Number.isFinite(t) ? t : undefined;
};

/**
 * The "Creating image" placeholder: a grid of dots with a blue glow drifting through it and a
 * percentage in the corner. `compact` is for small thumbnails (no title); `idle` is a picture
 * waiting its turn (dim dots, no percentage).
 */
export function CreatingImage({
  label = 'Creating image',
  since,
  ready = 0,
  total = 1,
  compact,
  idle,
  className,
  style,
}: {
  label?: string;
  /** When it started (so the percentage carries on after a reload). Defaults to when it appeared. */
  since?: string | number | Date;
  /** Pictures in the batch already finished, and how many there are. */
  ready?: number;
  total?: number;
  compact?: boolean;
  idle?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const [start] = useState(() => {
    const t = toTime(since);
    // A start in the future (clocks that disagree) counts from now.
    return t !== undefined && t <= Date.now() ? t : Date.now();
  });
  const now = useSyncExternalStore(idle ? still : tick, clockNow, noClock);
  const pct = estimatePercent(now === null ? 0 : (now - start) / 1000, ready, total);
  // The glow grows as it gets closer to done.
  const glow = { '--ci-p': (idle ? 0 : pct) / 100 } as CSSProperties;

  return (
    <div
      className={cx('ci', compact && 'compact', idle && 'idle', className)}
      style={{ ...style, ...glow }}
      role={idle ? undefined : 'progressbar'}
      aria-label={idle ? undefined : label}
      aria-valuemin={idle ? undefined : 0}
      aria-valuemax={idle ? undefined : 100}
      aria-valuenow={idle ? undefined : pct}
    >
      <span className="ci-dots" aria-hidden="true" />
      {!idle && <span className="ci-dots ci-glow" aria-hidden="true" />}
      {!compact && <span className="ci-label">{idle ? 'Waiting its turn' : label}</span>}
      {!idle && (
        <span className="ci-pct" aria-hidden="true">
          {pct}%
        </span>
      )}
    </div>
  );
}
