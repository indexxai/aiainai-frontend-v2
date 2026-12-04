'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { Guide } from '@/lib/apps/guide';

/** The bunny: tap it for what to do next. A small popup under the button, closed by Esc or a click outside. */
export function Bunny({ guide }: { guide: Guide }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', away);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);

  return (
    <span className="bny" ref={box}>
      <button
        type="button"
        className="bny-btn"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="bny-ic" aria-hidden="true" />
        What’s next?
      </button>
      {open && (
        <div className="bny-pop" id={id} role="dialog" aria-label="What to do next">
          <span className="bny-label">What to do next</span>
          <b className="bny-head">{guide.head}</b>
          <ol className="bny-steps">
            {guide.steps.map((s, i) => (
              <li key={i}>
                <span className="bny-n">{i + 1}</span>
                {s}
              </li>
            ))}
          </ol>
          {guide.foot && <p className="bny-foot">{guide.foot}</p>}
          <button type="button" className="bny-ok" onClick={() => setOpen(false)}>
            Got it
          </button>
        </div>
      )}
    </span>
  );
}
