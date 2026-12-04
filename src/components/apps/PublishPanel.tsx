'use client';
import { useEffect, useRef, useState } from 'react';
import type { AppData } from '@/lib/apps/build';
import {
  addressOf,
  putOnline,
  shownAddress,
  slugify,
  takeOffline,
  validSlug,
  visitUrl,
  type Address,
} from '@/lib/apps/publish';
import { usePublishHost } from '@/lib/apps/usePublishHost';
import { Banner, Icon } from '@/ui';
import './studio.css';

const WORK = ['Packing up your files', 'Setting up your address', 'Going live'];

/**
 * "Put it online": the app gets its own address, jackai.si/<you>/<project>, and anyone with the link
 * can open it. Shown before the first time (pick the project name), while it goes live, and after
 * (copy the link, visit it, update it, take it offline).
 */
export function PublishPanel({
  app,
  noun,
  onApp,
  onClose,
}: {
  app: AppData;
  noun: string;
  onApp: (a: AppData) => void;
  onClose: () => void;
}) {
  const live = app.live;
  const [addr, setAddr] = useState<Address | null>(null);
  const [slug, setSlug] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  useEffect(() => {
    if (live) return;
    let off = false;
    void addressOf(app.id).then((r) => {
      if (off || !r.ok) return;
      setAddr(r.value);
      setSlug(r.value.slug);
    });
    return () => {
      off = true;
    };
  }, [app.id, live]);

  const host = usePublishHost();
  const owner = live?.handle ?? addr?.handle ?? 'you';
  const fixed = !!live || !!addr?.fixed;
  const slugOk = fixed || validSlug(slug);
  const path = live?.path ?? `/${owner}/${slug || '…'}`;
  const online = !!live?.online;

  const go = async () => {
    if (busy) return;
    setBusy(true);
    setError('');
    setStage(0);
    const tick = setInterval(() => setStage((s) => Math.min(s + 1, WORK.length - 1)), 450);
    const [r] = await Promise.all([putOnline(app.id, fixed ? undefined : slug), wait(1300)]);
    clearInterval(tick);
    setBusy(false);
    if (r.ok) onApp(r.value);
    else setError(r.error.message);
  };

  const off = async () => {
    setBusy(true);
    setError('');
    const r = await takeOffline(app.id);
    setBusy(false);
    if (r.ok) onApp(r.value);
    else setError(r.error.message);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(visitUrl(path, host));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Copy didn’t work here. Select the address and copy it yourself.');
    }
  };

  return (
    <div className="apf jk-pub" role="dialog" aria-modal="true" aria-label="Put it online">
      <div className="apf-bar">
        <button ref={closeRef} type="button" className="jk-pill" disabled={busy} onClick={onClose}>
          <Icon name="arrow-left" size={16} />
          Back to editing
        </button>
        <span className="apf-title">{app.name}</span>
        <span className="apf-right" />
      </div>

      <div className="jk-pub-body">
        <ol className="jk-steps jk-pub-steps" aria-label="Where you are">
          <li data-done="true">✓ Describe</li>
          <li data-done="true">✓ Build</li>
          <li data-done="true">✓ Preview</li>
          <li data-now="true">4 Put online</li>
        </ol>

        {busy ? (
          <section className="jk-pub-card" aria-live="polite">
            <span className="jk-pub-dot" data-state="work">
              <Icon name="loader-circle" size={20} className="as-spin" />
            </span>
            <h1>Putting your {noun} online…</h1>
            <ul className="jk-pub-work">
              {WORK.map((w, i) => (
                <li key={w} data-done={i < stage} data-now={i === stage}>
                  {i < stage ? (
                    <Icon name="check" size={14} />
                  ) : i === stage ? (
                    <Icon name="loader-circle" size={14} className="as-spin" />
                  ) : (
                    <span className="jk-pub-pending" aria-hidden="true" />
                  )}
                  {w}
                </li>
              ))}
            </ul>
          </section>
        ) : online ? (
          <section className="jk-pub-card">
            <span className="jk-pub-dot" data-state="live">
              <Icon name="check" size={20} />
            </span>
            <h1>Your {noun} is online</h1>
            <p className="jk-pub-sub">Anyone with this link can open it.</p>
            <div className="jk-pub-url" aria-label="Your address">
              <Icon name="globe" size={18} />
              <span data-testid="live-address">{shownAddress(path, host)}</span>
            </div>
            <div className="jk-pub-actions">
              <button type="button" className="jk-pill jk-pill-main" onClick={() => void copy()}>
                <Icon name={copied ? 'check' : 'copy'} size={16} />
                {copied ? 'Copied' : 'Copy link'}
              </button>
              <a className="jk-pill" href={visitUrl(path, host)} target="_blank" rel="noopener noreferrer">
                Visit it
                <Icon name="external-link" size={16} />
              </a>
            </div>
            {live?.behind && (
              <div className="jk-pub-behind">
                <p>
                  <b>You changed things since.</b> Visitors still see the older version.
                </p>
                <button type="button" className="jk-pill jk-pill-sm jk-pill-main" onClick={() => void go()}>
                  Update the live {noun}
                </button>
              </div>
            )}
            <p className="jk-pub-meta">
              Version {live?.version}
              {live?.publishedAt ? ` · updated ${new Date(live.publishedAt).toLocaleString()}` : ''}
            </p>
            <button type="button" className="jk-link" onClick={() => void off()}>
              Take it offline
            </button>
          </section>
        ) : (
          <section className="jk-pub-card">
            <span className="jk-pub-dot" data-state="idle">
              <Icon name={live ? 'cloud-off' : 'rocket'} size={20} />
            </span>
            <h1>{live ? `Your ${noun} is offline` : `Put your ${noun} online`}</h1>
            <p className="jk-pub-sub">
              {live
                ? 'Nobody can open it right now. Your address is saved, so it comes back at the same link.'
                : 'It gets its own address that anyone can open. You can change it and update it any time.'}
            </p>
            <label className="jk-pub-field">
              <span>Your address</span>
              <div className="jk-pub-input" data-bad={!slugOk}>
                <Icon name="globe" size={18} />
                <span className="jk-pub-prefix">
                  {host}/{owner}/
                </span>
                {fixed ? (
                  <b>{live?.slug ?? addr?.slug}</b>
                ) : (
                  <input
                    aria-label="Project name in the address"
                    value={slug}
                    maxLength={40}
                    spellCheck={false}
                    autoComplete="off"
                    onChange={(e) => setSlug(typed(e.target.value))}
                  />
                )}
              </div>
              {!fixed && !slugOk && <small>Use 3 to 40 letters, numbers or hyphens.</small>}
            </label>
            {error && <Banner tone="danger">{error}</Banner>}
            <button
              type="button"
              className="jk-pill jk-pill-main"
              disabled={!slugOk || (!fixed && !addr)}
              onClick={() => void go()}
            >
              {live ? 'Put it online again' : 'Put it online'}
              <Icon name="arrow-right" size={18} />
            </button>
            <p className="jk-pub-meta">Anyone with the link can see it. It isn’t listed anywhere.</p>
          </section>
        )}
        {error && (online || busy) && <Banner tone="danger">{error}</Banner>}
      </div>
    </div>
  );
}

/** While typing: lowercase, no spaces or symbols, one hyphen at a time (a trailing one is fine). */
const typed = (v: string) =>
  v
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-/, '')
    .slice(0, 40);

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
