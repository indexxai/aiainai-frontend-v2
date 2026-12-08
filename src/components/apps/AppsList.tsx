'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { api, type Schemas } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { KIND_LIST, KINDS, kindOf, type AppKind } from '@/lib/apps/kinds';
import { planApp, nameFromIdea, rememberIdea, rememberPlanError } from '@/lib/apps/plan';
import { VoiceControl, VoiceError, appendSpoken } from '@/components/voice/Voice';
import { useVoiceTyping } from '@/lib/voice/useVoiceTyping';
import { shownAddress } from '@/lib/apps/publish';
import { guideFor } from '@/lib/apps/guide';
import { useShellCrumbs } from '@/components/shell/crumbs';
import { Bunny } from './Bunny';
import { usePublishHost } from '@/lib/apps/usePublishHost';
import { Banner, Button, Dialog, Icon, IconButton } from '@/ui';
import { imageFiles, uploadImage } from '@/lib/apps/images';
import { AttachButton, AttachedStrip, useAttachments } from './AttachImages';
import './apps.css';
import './studio.css';

type AppSummary = Schemas['AppSummaryDto'];

const STATUS: Record<string, string> = {
  idle: 'Draft',
  building: 'Building…',
  ready: 'Ready',
  stopped: 'Stopped',
  failed: 'Failed',
};

/** Websites and mobile apps Jack has built in this space, one tab for each. */
export function AppsList({ apps, initialKind = 'website' }: { apps: AppSummary[]; initialKind?: AppKind }) {
  const router = useRouter();
  const host = usePublishHost();
  const [kind, setKind] = useState<AppKind>(initialKind);
  /** The project the person asked to delete (they confirm first). */
  const [doomed, setDoomed] = useState<AppSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [gone, setGone] = useState<string[]>([]);
  const pathname = usePathname();
  // "What's next?" lives in the top bar, like on the other steps.
  const actions = useMemo(() => <Bunny guide={guideFor('describe', kind)} />, [kind]);
  useShellCrumbs({ path: pathname, items: [{ label: 'Websites & apps' }], actions });
  const info = KINDS[kind];
  const shown = apps.filter((a) => kindOf(a.kind) === kind && !gone.includes(a.id));
  const pick = (value: string) => {
    const next = kindOf(value);
    setKind(next);
    window.history.replaceState(null, '', next === 'mobile' ? '/apps?tab=mobile' : '/apps');
  };
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // Pictures for the new project ("use my logo"): sent before the plan, so the plan says where they go.
  const attach = useAttachments();
  const [dropping, setDropping] = useState(false);
  const remove = async () => {
    if (!doomed) return;
    setDeleting(true);
    const { error: err } = await api.DELETE('/api/apps/{id}', { params: { path: { id: doomed.id } } });
    setDeleting(false);
    if (err) return setError(toApiError(err).message);
    setGone((g) => [...g, doomed.id]);
    setDoomed(null);
    router.refresh();
  };
  const voice = useVoiceTyping((said) => setIdea((cur) => appendSpoken(cur, said, 4000)));

  /** One sentence is enough: make the project, let Jack plan it in plain words, then open it. */
  const begin = async () => {
    const text = idea.trim();
    if (!text || busy) return;
    setError('');
    setBusy(true);
    const { data, error: err } = await api.POST('/api/apps', { body: { name: nameFromIdea(text), kind } });
    if (!data) {
      setBusy(false);
      return setError(toApiError(err).message);
    }
    rememberIdea(data.id, text);
    for (const pic of attach.picks) {
      const up = await uploadImage(data.id, pic);
      if (!up.ok) {
        // The project is there; the picture can be added again in its chat.
        rememberPlanError(data.id, `${pic.name} couldn’t be added: ${up.message}`);
        break;
      }
    }
    const planned = await planApp(data.id, text);
    if (!planned.ok) rememberPlanError(data.id, planned.error.message);
    // If the plan fails (for example no credits left), the project still opens with the idea filled in.
    router.push(`/apps/${data.id}`);
    router.refresh();
  };

  return (
    <div className="jk-home">
      <h1>What do you want to make?</h1>
      <p className="jk-home-sub">
        Describe it in your own words. Jack builds it and shows you the result. No coding.
      </p>

      <form
        className="jk-box"
        data-busy={busy}
        data-drop={dropping || undefined}
        onSubmit={(e) => {
          e.preventDefault();
          void begin();
        }}
        onDragOver={(e) => {
          if (busy || !Array.from(e.dataTransfer.types).includes('Files')) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={() => setDropping(false)}
        onDrop={(e) => {
          setDropping(false);
          const files = imageFiles(e.dataTransfer.files);
          if (!files.length || busy) return;
          e.preventDefault();
          void attach.add(files);
        }}
      >
        <textarea
          id="apl-idea"
          aria-label="Describe what you want to make"
          rows={3}
          maxLength={4000}
          autoFocus
          disabled={busy}
          placeholder={
            busy
              ? 'Jack is working out what you need…'
              : kind === 'mobile'
                ? 'A habit tracker with a weekly view and an evening reminder'
                : 'A website for my bakery with a menu, opening hours and an order form'
          }
          value={idea}
          onChange={(e) => setIdea(e.target.value)}
          onPaste={(e) => {
            const files = imageFiles(e.clipboardData.files);
            if (!files.length) return;
            e.preventDefault();
            void attach.add(files);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void begin();
            }
          }}
        />
        <AttachedStrip picks={attach.picks} onRemove={attach.remove} reading={attach.reading} />
        {attach.error && (
          <p className="jk-attach-err" role="alert">
            {attach.error}
          </p>
        )}
        {error && <Banner tone="danger">{error}</Banner>}
        <VoiceError voice={voice} />
        <div className="jk-box-row">
          <span className="jk-seg" role="group" aria-label="What to make">
            {KIND_LIST.map((k) => (
              <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => pick(k.kind)}>
                <Icon name={k.icon} size={16} />
                {k.kind === 'mobile' ? 'Mobile app' : 'Website'}
              </button>
            ))}
          </span>
          <span className="jk-box-go">
            <AttachButton disabled={busy} onFiles={(f) => void attach.add(f)} />
            <VoiceControl voice={voice} label="Say it instead of typing" />
            <button
              type="submit"
              className="jk-pill jk-pill-main"
              disabled={busy || attach.reading || !idea.trim()}
            >
              {busy ? 'Working…' : 'Build it'}
              <Icon name="arrow-right" size={18} />
            </button>
          </span>
        </div>
      </form>

      <div className="jk-try">
        <span>Try:</span>
        {TRY[kind].map(([label, text]) => (
          <button key={label} type="button" onClick={() => setIdea(text)}>
            {label}
          </button>
        ))}
      </div>

      <section className="jk-list" aria-label={kind === 'mobile' ? 'Your mobile apps' : 'Your websites'}>
        <h2>{kind === 'mobile' ? 'Your mobile apps' : 'Your websites'}</h2>
        {shown.length === 0 ? (
          <p className="jk-empty">
            {info.emptyTitle}. {info.emptyHint}
          </p>
        ) : (
          <ul>
            {shown.map((a) => (
              <li key={a.id}>
                <Link href={`/apps/${a.id}`} className="jk-item">
                  <span className="jk-thumb">
                    <Icon name={info.icon} size={20} />
                  </span>
                  <span>
                    <b>{a.name}</b>
                    <small>
                      {a.live?.online ? `${shownAddress(a.live.path, host)} · ` : ''}Edited {ago(a.updatedAt)}
                    </small>
                  </span>
                  <span data-on={a.status === 'ready' || !!a.live?.online}>
                    {a.live?.online ? 'Live' : (STATUS[a.status] ?? a.status)}
                  </span>
                </Link>
                <IconButton
                  icon="trash-2"
                  label={`Delete ${a.name}`}
                  size="sm"
                  className="jk-del"
                  onClick={() => setDoomed(a)}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog
        open={!!doomed}
        title={doomed ? `Delete ${doomed.name}?` : ''}
        description={
          doomed?.live?.online
            ? 'Its files and its history go, and its online address stops working. This can’t be undone.'
            : 'Its files and its history go. This can’t be undone.'
        }
        width={440}
        onClose={() => !deleting && setDoomed(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDoomed(null)} disabled={deleting}>
              Keep it
            </Button>
            <Button variant="danger" icon="trash-2" loading={deleting} onClick={() => void remove()}>
              Delete
            </Button>
          </>
        }
      />
    </div>
  );
}

const TRY: Record<AppKind, [string, string][]> = {
  website: [
    ['Bakery website', 'A website for my bakery with a menu, opening hours and an order form'],
    ['Photographer portfolio', 'A portfolio website for a photographer with a gallery and a contact form'],
    ['Booking page', 'A booking page for my salon where people can pick a day and time'],
  ],
  mobile: [
    ['Habit tracker', 'A habit tracker with a weekly view and an evening reminder'],
    ['Recipe app', 'A recipe app where I can save my favourite meals and make a shopping list'],
    ['Expense tracker', 'An app to track what I spend each day and see it by week'],
  ],
};

/** "2 hours ago", "yesterday", "3 days ago". */
function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}
