'use client';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useJack } from '@/lib/assistant';
import type { ChatMessage } from '@/lib/chat/client';
import { Icon, cx } from '@/ui';
import { askJackGuide, type GuideItem } from './askJack';
import type { PictureToChange } from './ChatPictures';

export interface AskJackActions {
  /** Send a message to Jack now. */
  onAsk: (text: string) => void;
  /** Put text in the message box for the person to finish. */
  onDraft: (text: string) => void;
  onChangePicture?: (p: PictureToChange) => void;
}

/** Room the popup needs above the button before it opens below instead. */
const ROOM_ABOVE = 380;
/** Space kept between the popup and the screen's edges. */
const EDGE = 12;

/**
 * The Jack mark under the latest answer. It opens a short guide of what to do next with this
 * answer, worked out from what is in it (pictures, a doc, code, an email draft, dates…).
 */
export function AskJack({
  m,
  busy,
  actions,
}: {
  m: Pick<ChatMessage, 'content' | 'plan'>;
  busy: boolean;
  actions: AskJackActions;
}) {
  const jack = useJack();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [below, setBelow] = useState(false);
  const [shift, setShift] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const guide = useMemo(() => askJackGuide(m, jack.name), [m, jack.name]);

  // Open above the button, or below it when it is near the top of the screen.
  useLayoutEffect(() => {
    if (!open || !button.current) return;
    const area = button.current.closest('.ct-scroll')?.getBoundingClientRect().top ?? 0;
    setBelow(button.current.getBoundingClientRect().top - area < ROOM_ABOVE);
    // Keep a little space from the screen's edges (phones).
    const r = panel.current?.getBoundingClientRect();
    if (r) {
      const right = r.right - shift - (window.innerWidth - EDGE);
      const left = EDGE - (r.left - shift);
      setShift(left > 0 ? left : right > 0 ? -right : 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Keep the whole guide in view.
  useEffect(() => {
    if (open) panel.current?.scrollIntoView?.({ block: 'nearest' });
  }, [open, below]);

  // Close on a click outside or Escape; start with the first suggestion focused.
  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLButtonElement>('.aj-item')?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = (it: GuideItem) => {
    setOpen(false);
    const d = it.do;
    if (d.kind === 'ask') actions.onAsk(d.text);
    else if (d.kind === 'draft') actions.onDraft(d.text);
    else if (d.kind === 'open') router.push(d.href);
    else
      actions.onChangePicture?.({
        imageId: d.imageId,
        index: d.index,
        thumbUrl: d.thumbUrl,
        number: d.index + 1,
      });
  };

  // Arrow keys move between suggestions.
  const onListKey = (e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...(panel.current?.querySelectorAll<HTMLButtonElement>('.aj-item') ?? [])];
    const at = all.indexOf(document.activeElement as HTMLButtonElement);
    const next = all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1)) % all.length];
    next?.focus();
    e.preventDefault();
  };

  // Sending needs Jack to be free; opening a page or changing the box doesn't.
  const blocked = (it: GuideItem) => busy && it.do.kind === 'ask';

  return (
    <div className="aj" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={cx('as-iconbtn sm ch-yays aj-btn', open && 'on')}
        aria-label={`Ask ${jack.name}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((o) => !o)}
      >
        <span className="ch-yays-ic" aria-hidden="true" />
        {!open && (
          <span className="aj-tip" aria-hidden="true">
            Ask {jack.name}
          </span>
        )}
      </button>
      {open && (
        <div
          ref={panel}
          className={cx('aj-pop', below && 'below')}
          style={shift ? { marginLeft: shift } : undefined}
          role="dialog"
          aria-labelledby={titleId}
          onKeyDown={onListKey}
        >
          <div className="aj-head">
            <span className="aj-mark" aria-hidden="true">
              <span className="ch-yays-ic" />
            </span>
            <span className="aj-head-text">
              <b id={titleId}>Ask {jack.name}</b>
              <span>{guide.summary}</span>
            </span>
            <button
              type="button"
              className="aj-x"
              aria-label="Close"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              <Icon name="x" size={14} />
            </button>
          </div>
          {guide.note && (
            <p className="aj-note">
              <Icon name="hand" size={14} />
              <span>{guide.note}</span>
            </p>
          )}
          <ul className="aj-list">
            {guide.items.map((it) => (
              <li key={it.id}>
                <button
                  type="button"
                  className="aj-item"
                  data-kind={it.do.kind}
                  disabled={blocked(it)}
                  onClick={() => pick(it)}
                >
                  <span className="aj-ic">
                    <Icon name={it.icon} size={16} />
                  </span>
                  <span className="aj-text">
                    <span className="aj-label">{it.label}</span>
                    <span className="aj-hint">{it.hint}</span>
                  </span>
                  <Icon
                    name={
                      it.do.kind === 'ask' ? 'arrow-up' : it.do.kind === 'open' ? 'arrow-right' : 'pencil'
                    }
                    size={14}
                    className="aj-go"
                  />
                </button>
              </li>
            ))}
          </ul>
          <p className="aj-foot">
            {busy
              ? `${jack.name} is still answering. You can send these when the answer is done.`
              : 'Tap one to send it to ' +
                jack.name +
                '. The ones with ✎ go in the message box for you to finish.'}
          </p>
        </div>
      )}
    </div>
  );
}
