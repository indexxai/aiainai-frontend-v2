'use client';
import { useRef, useState } from 'react';
import { Icon } from '@/ui';
import { IMAGE_TYPES, MAX_IMAGES, prepareImage, type PickedImage } from '@/lib/apps/images';

/** Pictures chosen for the next message: add (from the button, a paste or a drop), remove, clear. */
export function useAttachments() {
  const [picks, setPicks] = useState<PickedImage[]>([]);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const add = async (files: File[]) => {
    if (!files.length) return;
    setError('');
    const room = MAX_IMAGES - picks.length;
    if (room <= 0) return setError(`Up to ${MAX_IMAGES} pictures in one message.`);
    if (files.length > room)
      setError(`Up to ${MAX_IMAGES} pictures in one message; the first ${room} were added.`);
    setReading(true);
    const ready: PickedImage[] = [];
    for (const f of files.slice(0, room)) {
      try {
        ready.push(await prepareImage(f));
      } catch (e) {
        setError((e as Error).message);
      }
    }
    setReading(false);
    setPicks((p) => [...p, ...ready].slice(0, MAX_IMAGES));
  };
  return {
    picks,
    error,
    setError,
    reading,
    add,
    remove: (id: string) => setPicks((p) => p.filter((x) => x.id !== id)),
    clear: () => setPicks([]),
  };
}

/** "Add pictures": opens the file picker (several at once). */
export function AttachButton({
  onFiles,
  disabled,
  className,
}: {
  onFiles: (files: File[]) => void;
  disabled?: boolean;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        className={className ?? 'jk-attach'}
        aria-label="Add pictures"
        title="Add pictures (or paste or drop them here)"
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <Icon name="image-plus" size={18} />
      </button>
      <input
        ref={input}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => {
          onFiles(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
    </>
  );
}

/** The chosen pictures above the message box, each with a remove button. */
export function AttachedStrip({
  picks,
  onRemove,
  reading,
}: {
  picks: PickedImage[];
  onRemove: (id: string) => void;
  reading?: boolean;
}) {
  if (!picks.length && !reading) return null;
  return (
    <ul className="jk-picks" aria-label="Pictures to send">
      {picks.map((p) => (
        <li key={p.id}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a local data: preview */}
          <img src={p.url} alt={p.name} />
          <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onRemove(p.id)}>
            <Icon name="x" size={12} />
          </button>
        </li>
      ))}
      {reading && (
        <li className="jk-picks-wait" aria-label="Getting the picture ready">
          <Icon name="loader-circle" size={16} className="as-spin" />
        </li>
      )}
    </ul>
  );
}
