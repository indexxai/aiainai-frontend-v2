'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type Schemas } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { KIND_LIST, KINDS, kindOf, type AppKind } from '@/lib/apps/kinds';
import { planApp, nameFromIdea, rememberIdea } from '@/lib/apps/plan';
import { VoiceField } from '@/components/voice/Voice';
import { Banner, Button, Icon, Tabs } from '@/ui';
import './apps.css';

type AppSummary = Schemas['AppSummaryDto'];

const STATUS: Record<string, string> = {
  idle: 'Empty',
  building: 'Building…',
  ready: 'Ready',
  stopped: 'Stopped',
  failed: 'Failed',
};

/** Websites and mobile apps Jack has built in this space, one tab for each. */
export function AppsList({ apps, initialKind = 'website' }: { apps: AppSummary[]; initialKind?: AppKind }) {
  const router = useRouter();
  const [kind, setKind] = useState<AppKind>(initialKind);
  const info = KINDS[kind];
  const shown = apps.filter((a) => kindOf(a.kind) === kind);
  const pick = (value: string) => {
    const next = kindOf(value);
    setKind(next);
    window.history.replaceState(null, '', next === 'mobile' ? '/apps?tab=mobile' : '/apps');
  };
  const [idea, setIdea] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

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
    await planApp(data.id, text);
    // If the plan fails (for example no credits left), the project still opens with the idea filled in.
    router.push(`/apps/${data.id}`);
    router.refresh();
  };

  return (
    <div className="apl">
      <div className="apl-head">
        <div>
          <h1 className="title-lg">{info.title}</h1>
          <p className="apl-sub">{info.sub}</p>
        </div>
      </div>
      <Tabs
        label="What to build"
        items={KIND_LIST.map((k) => ({ value: k.kind, label: k.title, icon: k.icon }))}
        value={kind}
        onChange={pick}
      />
      <form
        className="apw-ask apl-ask"
        data-empty="true"
        data-busy={busy}
        onSubmit={(e) => {
          e.preventDefault();
          void begin();
        }}
      >
        <label className="apw-ask-title" htmlFor="apl-idea">
          <Icon name="sparkles" size={18} />
          {busy ? 'Jack is working out what you need…' : info.ask}
        </label>
        <VoiceField value={idea} onChange={setIdea} maxLength={4000} className="apw-ask-voice">
          <textarea
            id="apl-idea"
            className="apw-prompt"
            rows={3}
            maxLength={4000}
            autoFocus
            disabled={busy}
            placeholder={info.askPlaceholder}
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void begin();
              }
            }}
          />
        </VoiceField>
        {error && <Banner tone="danger">{error}</Banner>}
        <div className="apw-ask-row">
          <span className="apw-ideas">
            {info.ideas.map((i) => (
              <button key={i} type="button" className="apw-idea" onClick={() => setIdea(i)}>
                {i}
              </button>
            ))}
          </span>
          <Button variant="primary" icon="sparkles" type="submit" loading={busy} disabled={!idea.trim()}>
            Build it
          </Button>
        </div>
      </form>
      {shown.length === 0 ? (
        <div className="apl-empty">
          <Icon name={info.icon} size={28} />
          <b>{info.emptyTitle}</b>
          <span>{info.emptyHint}</span>
        </div>
      ) : (
        <ul className="apl-grid">
          {shown.map((a) => (
            <li key={a.id}>
              <Link href={`/apps/${a.id}`} className="apl-card">
                <span className="apl-name">
                  <Icon name={info.icon} size={18} />
                  {a.name}
                </span>
                <span className="apl-meta">
                  {STATUS[a.status] ?? a.status} · {a.fileCount} {a.fileCount === 1 ? 'file' : 'files'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
