import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { CreatingImage, estimatePercent } from './CreatingImage';

describe('estimatePercent', () => {
  it('climbs fast at first, then slows, and stays under 100', () => {
    const at = [0, 5, 10, 20, 40, 120, 3600].map((s) => estimatePercent(s));
    expect(at[0]).toBe(1);
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThanOrEqual(at[i - 1]!);
    expect(at[2]).toBeGreaterThan(30);
    expect(at[2]).toBeLessThan(60);
    expect(at.at(-1)).toBe(99);
  });

  it('takes longer for more pictures, and counts the ones already ready', () => {
    expect(estimatePercent(20, 0, 4)).toBeLessThan(estimatePercent(20, 0, 1));
    expect(estimatePercent(1, 2, 4)).toBe(50);
    expect(estimatePercent(1, 4, 4)).toBe(99);
  });

  it('copes with odd input', () => {
    expect(estimatePercent(-5)).toBe(1);
    expect(estimatePercent(10, 0, 0)).toBe(estimatePercent(10, 0, 1));
  });
});

describe('CreatingImage', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('shows the title and a percentage that goes up over time', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T10:00:00Z'));
    render(<CreatingImage since="2026-12-14T10:00:00Z" />);
    const bar = screen.getByRole('progressbar', { name: 'Creating image' });
    const first = Number(bar.getAttribute('aria-valuenow'));
    expect(bar.textContent).toBe(`Creating image${first}%`);
    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    const later = Number(bar.getAttribute('aria-valuenow'));
    expect(later).toBeGreaterThan(first);
    expect(bar.textContent).toContain(`${later}%`);
  });

  it('carries on from when it started (after a reload)', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-14T10:00:30Z'));
    render(<CreatingImage since="2026-12-14T10:00:00Z" />);
    expect(Number(screen.getByRole('progressbar').getAttribute('aria-valuenow'))).toBe(estimatePercent(30));
  });

  it('a picture waiting its turn has no percentage; compact has no title', () => {
    const { container, rerender } = render(<CreatingImage idle />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(container.textContent).toBe('Waiting its turn');
    rerender(<CreatingImage compact label="Creating image 2" />);
    const bar = screen.getByRole('progressbar', { name: 'Creating image 2' });
    expect(bar.textContent).toMatch(/^\d+%$/);
  });
});
