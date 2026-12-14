'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Dialog, Icon, cx } from '@/ui';
import type { PlanStep } from '@/lib/chat/client';
import { CreatingImage } from '@/components/images/CreatingImage';

type Picture = NonNullable<PlanStep['images']>[number];

/** The picture someone chose to change with its Change button. */
export interface PictureToChange {
  imageId: string;
  index: number;
  thumbUrl: string;
  /** 1-based, as people count ("picture 2"). */
  number: number;
}

/** "1:1" → "1 / 1" for the space kept while a picture is coming. */
const aspect = (ratio?: string) => (ratio && /^\d+:\d+$/.test(ratio) ? ratio.replace(':', ' / ') : '1 / 1');

/**
 * Copy a picture to the clipboard as a PNG. The clipboard item is made straight away with a
 * promise of the picture (Safari only allows writing during the click). Returns false where the
 * browser can't copy pictures.
 */
export async function copyPicture(url: string): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  const png = fetch(url, { credentials: 'include' })
    .then((r) => {
      if (!r.ok) throw new Error('not found');
      return r.blob();
    })
    .then((b) => (b.type === 'image/png' ? b : toPng(b)));
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch {
    return false;
  }
}

async function toPng(blob: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(blob);
  const c = document.createElement('canvas');
  c.width = bmp.width;
  c.height = bmp.height;
  c.getContext('2d')!.drawImage(bmp, 0, 0);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('png'))), 'image/png'));
}

/**
 * The pictures of an image step, right in the chat (v2): a place for each while they are coming,
 * then the pictures, each with Copy, Download and Change. Click one to see it large. More options
 * (shape, variations, editing part of it) stay in AI Image.
 */
export function ChatPictures({
  step,
  onChange,
  since,
}: {
  step: PlanStep;
  /** When the answer started (for the percentage while pictures are made). */
  since?: string;
  /** Change this picture: the composer asks what to change. Left out where changing isn't possible. */
  onChange?: (p: PictureToChange) => void;
}) {
  const pics = step.images ?? [];
  const [open, setOpen] = useState<Picture | null>(null);
  if (!pics.length) return null;
  const single = pics.length === 1;
  const done = pics.some((p) => p.status === 'done');
  const label = (p: Picture) => (single ? step.title : `${step.title}, picture ${p.index + 1}`);

  return (
    <div className="cpx">
      <ul className={cx('cpx-grid', single ? 'one' : 'many')} aria-label="Pictures">
        {pics.map((p) => (
          <li key={p.index} className="cpx-item">
            {p.status === 'done' && p.url ? (
              <>
                <button
                  type="button"
                  className="cpx-pic"
                  style={{
                    aspectRatio: p.width && p.height ? `${p.width} / ${p.height}` : aspect(step.ratio),
                  }}
                  onClick={() => setOpen(p)}
                  aria-label={`See ${label(p)} larger`}
                >
                  {/* Authenticated same-origin picture; next/image would need its own loader. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={single ? p.url : (p.thumbUrl ?? p.url)} alt={label(p)} loading="lazy" />
                  <span className="cpx-zoom" aria-hidden>
                    <Icon name="maximize-2" size={14} />
                  </span>
                </button>
                <PictureActions
                  p={p}
                  name={label(p)}
                  studio={step.href}
                  onChange={
                    onChange && step.imageId
                      ? () =>
                          onChange({
                            imageId: step.imageId!,
                            index: p.index,
                            thumbUrl: p.thumbUrl ?? p.url!,
                            number: p.index + 1,
                          })
                      : undefined
                  }
                />
              </>
            ) : p.status === 'waiting' ? (
              <CreatingImage
                className="cpx-making"
                style={{ aspectRatio: aspect(step.ratio) }}
                label={step.detail.startsWith('Changing') ? 'Changing image' : 'Creating image'}
                since={since}
                ready={pics.filter((x) => x.status === 'done').length}
                total={pics.length}
              />
            ) : (
              <div className="cpx-wait cpx-bad" style={{ aspectRatio: aspect(step.ratio) }}>
                <Icon name="circle-alert" size={20} />
                <span>This one didn’t come out</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      <Dialog
        open={open !== null}
        title={open ? label(open) : ''}
        width={960}
        onClose={() => setOpen(null)}
        className="cpx-dialog"
      >
        {open?.url && (
          <div className="cpx-large">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={open.url} alt={label(open)} />
            <PictureActions
              p={open}
              name={label(open)}
              studio={step.href}
              onChange={
                onChange && step.imageId
                  ? () => {
                      const p = open;
                      setOpen(null);
                      onChange({
                        imageId: step.imageId!,
                        index: p.index,
                        thumbUrl: p.thumbUrl ?? p.url!,
                        number: p.index + 1,
                      });
                    }
                  : undefined
              }
            />
          </div>
        )}
      </Dialog>
    </div>
  );
}

function PictureActions({
  p,
  name,
  onChange,
  studio,
}: {
  p: Picture;
  name: string;
  onChange?: () => void;
  /** AI Image for this batch (shape, variations, edit part of it). */
  studio?: string | null;
}) {
  const [copy, setCopy] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const flash = (s: 'done' | 'failed') => {
    setCopy(s);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopy('idle'), s === 'done' ? 1600 : 4000);
  };
  return (
    <div className="cpx-actions" role="group" aria-label={`What to do with ${name}`}>
      {/* Icons only; each name is its label and shows as a tooltip on hover or focus. */}
      <button
        type="button"
        className={cx('cpx-act', copy === 'done' && 'done')}
        onClick={async () => flash((await copyPicture(p.url!)) ? 'done' : 'failed')}
      >
        <Icon name={copy === 'done' ? 'check' : 'copy'} size={16} />
        <span className="cpx-tip">{copy === 'done' ? 'Copied' : 'Copy'}</span>
      </button>
      <a className="cpx-act" href={`${p.url}?download=1`} download>
        <Icon name="download" size={16} />
        <span className="cpx-tip">Download</span>
      </a>
      {onChange && (
        <button type="button" className="cpx-act" onClick={onChange}>
          <Icon name="wand-sparkles" size={16} />
          <span className="cpx-tip">Change</span>
        </button>
      )}
      {studio && (
        <Link className="cpx-act" href={studio} aria-label="Open in AI Image">
          <Icon name="sliders-horizontal" size={16} />
          <span className="cpx-tip">Open in AI Image</span>
        </Link>
      )}
      {copy === 'failed' && (
        <span className="cpx-note" role="status">
          This browser can’t copy pictures. Use Download instead.
        </span>
      )}
    </div>
  );
}
