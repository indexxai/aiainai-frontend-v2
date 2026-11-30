'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api, type Schemas } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { KIND_LIST, KINDS, kindOf, type AppKind } from '@/lib/apps/kinds';
import { Button, Dialog, Field, Icon, Tabs } from '@/ui';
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
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setOpen(false);
    setName('');
    setError('');
  };
  const create = async () => {
    if (!name.trim()) return setError(`Give the ${info.noun} a name.`);
    setBusy(true);
    const { data, error: err } = await api.POST('/api/apps', { body: { name: name.trim(), kind } });
    setBusy(false);
    if (!data) return setError(toApiError(err).message);
    close();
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
        <Button variant="primary" icon="plus" onClick={() => setOpen(true)}>
          {kind === 'mobile' ? 'New mobile app' : 'New website'}
        </Button>
      </div>
      <Tabs
        label="What to build"
        items={KIND_LIST.map((k) => ({ value: k.kind, label: k.title, icon: k.icon }))}
        value={kind}
        onChange={pick}
      />
      {shown.length === 0 ? (
        <div className="apl-empty">
          <Icon name={info.icon} size={28} />
          <b>{info.emptyTitle}</b>
          <span>{info.emptyHint}</span>
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            {kind === 'mobile' ? 'Build your first mobile app' : 'Build your first website'}
          </Button>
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
      <Dialog
        open={open}
        title={info.dialogTitle}
        description="Give it a name, then tell Jack what to build."
        width={480}
        onClose={close}
        footer={
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" icon={info.icon} loading={busy} onClick={() => void create()}>
              {kind === 'mobile' ? 'Create mobile app' : 'Create website'}
            </Button>
          </>
        }
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <Field
            label="Name"
            placeholder={info.namePlaceholder}
            value={name}
            maxLength={120}
            error={error || undefined}
            autoFocus
            onChange={(e) => {
              setName(e.target.value);
              setError('');
            }}
          />
        </form>
      </Dialog>
    </div>
  );
}
