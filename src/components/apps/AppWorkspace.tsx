'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { buildApp, type AppData } from '@/lib/apps/build';
import { KINDS, kindOf } from '@/lib/apps/kinds';
import { buildPreview, languageOf, resolvePage, sortPaths } from '@/lib/apps/preview';
import { guideFor, type Stage } from '@/lib/apps/guide';
import { planApp, recallIdea, rememberIdea, saveBrief, type Brief } from '@/lib/apps/plan';
import { Bunny } from './Bunny';
import { PlanReview } from './PlanReview';
import { VoiceField } from '@/components/voice/Voice';
import { Banner, Button, Icon, type IconName } from '@/ui';
import './apps.css';

type Device = 'desktop' | 'tablet' | 'phone';
const DEVICES: { id: Device; icon: IconName; label: string }[] = [
  { id: 'desktop', icon: 'monitor', label: 'Computer' },
  { id: 'tablet', icon: 'tablet', label: 'Tablet' },
  { id: 'phone', icon: 'smartphone', label: 'Phone' },
];

type LiveStep = { request: string; note: string; changed: string[]; removed: string[]; running: boolean };

/**
 * One app: files and code on the left, the running result on the right, the change history
 * underneath, and a box to tell Jack what to build next. Files appear as Jack finishes them.
 */
export function AppWorkspace({ initial }: { initial: AppData }) {
  const [app, setApp] = useState(initial);
  const kind = kindOf(app.kind);
  const info = KINDS[kind];
  const [files, setFiles] = useState<Record<string, string>>(() => toMap(initial.files));
  const [done, setDone] = useState<Record<string, string>>(() => toMap(initial.files));
  const [selected, setSelected] = useState(initial.files[0]?.path ?? '');
  const [writing, setWriting] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  // The idea typed on the home page is still there if the plan could not be made (e.g. no credits).
  const [request, setRequest] = useState(() => (initial.files.length ? '' : recallIdea(initial.id)));
  const [live, setLive] = useState<LiveStep | null>(null);
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const [tab, setTab] = useState<'code' | 'preview'>(initial.files.length ? 'preview' : 'code');
  const [brief, setBrief] = useState<Brief | null>(initial.brief ?? null);
  const [planning, setPlanning] = useState(false);
  const [changes, setChanges] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [device, setDevice] = useState<Device>('desktop');
  const [reload, setReload] = useState(0);
  const abort = useRef<AbortController | null>(null);
  const building = live?.running ?? false;
  const stage: Stage = building
    ? 'building'
    : full
      ? 'full'
      : Object.keys(files).length
        ? 'ready'
        : brief
          ? 'plan'
          : 'describe';
  const guide = guideFor(stage, kind);

  useEffect(() => {
    if (!full) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [full]);

  useEffect(() => () => abort.current?.abort(), []);

  const paths = useMemo(() => sortPaths(Object.keys(files)), [files]);
  const [page, setPage] = useState<string | null>(null);
  const [linkNote, setLinkNote] = useState('');
  const doneFiles = useMemo(() => Object.entries(done).map(([path, content]) => ({ path, content })), [done]);
  const html = useMemo(() => buildPreview(doneFiles, page ?? undefined), [doneFiles, page]);
  const shownPage = page && page in done ? page : 'index.html';

  /** Links clicked inside the preview: other pages open here, outside links in a new tab. */
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = e.data as { jack?: number; type?: string; href?: string } | null;
      if (!m || m.jack !== 1 || typeof m.href !== 'string') return;
      if (m.type === 'open') {
        if (/^(https?:)?\/\//i.test(m.href)) window.open(m.href, '_blank', 'noopener,noreferrer');
      } else if (m.type === 'nav') {
        const to = resolvePage(doneFiles, shownPage, m.href);
        if (to) {
          setPage(to === 'index.html' ? null : to);
          setLinkNote('');
        } else setLinkNote(`That link goes to “${m.href}”, which Jack hasn't made yet. Ask Jack to add it.`);
      } else if (m.type === 'missing') {
        setLinkNote('That menu link points to a section that does not exist yet. Ask Jack to add it.');
      }
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [doneFiles, shownPage]);

  useEffect(() => {
    if (!linkNote) return;
    const t = setTimeout(() => setLinkNote(''), 7000);
    return () => clearTimeout(t);
  }, [linkNote]);
  const hasBackend = paths.some((p) => p.startsWith('backend/'));
  const shown = draft ?? files[selected] ?? '';
  const dirty = draft !== null && draft !== (done[selected] ?? '');

  const select = (p: string) => {
    setSelected(p);
    setDraft(null);
    setTab('code');
  };

  const start = async (given?: string) => {
    const text = (given ?? request).trim();
    if (!text || building) return;
    setError('');
    setReply('');
    setDraft(null);
    setRequest('');
    setLive({ request: text, note: '', changed: [], removed: [], running: true });
    let said = '';
    let touched = false;
    const ctrl = new AbortController();
    abort.current = ctrl;
    const outcome = await buildApp(app.id, text, ctrl.signal, {
      onNote: (t) => {
        said += t;
        setLive((s) => s && { ...s, note: s.note + t });
      },
      onFileStart: (p) => {
        setWriting(p);
        setSelected(p);
        setTab('code');
        setFiles((f) => ({ ...f, [p]: '' }));
      },
      onFileDelta: (p, t) => setFiles((f) => ({ ...f, [p]: (f[p] ?? '') + t })),
      onFileEnd: (p, content) => {
        touched = true;
        setWriting(null);
        setFiles((f) => ({ ...f, [p]: content }));
        setDone((d) => ({ ...d, [p]: content }));
        setLive((s) => s && { ...s, changed: s.changed.includes(p) ? s.changed : [...s.changed, p] });
      },
      onFileRemoved: (p) => {
        touched = true;
        const drop = (m: Record<string, string>) =>
          Object.fromEntries(Object.entries(m).filter(([k]) => k !== p));
        setFiles(drop);
        setDone(drop);
        setLive((s) => s && { ...s, removed: [...s.removed, p] });
      },
      onFileSkipped: (p, reason) => setError(`${p} was skipped: ${reason}`),
    });
    abort.current = null;
    setWriting(null);
    setLive(null);
    if (!touched)
      setReply(said.trim() || 'Jack did not change any files. Try describing the app in a bit more detail.');
    if (outcome.kind === 'done' || outcome.kind === 'error') {
      setApp(outcome.app);
      setFiles(toMap(outcome.app.files));
      setDone(toMap(outcome.app.files));
      setSelected((s) =>
        outcome.app.files.some((f) => f.path === s) ? s : (outcome.app.files[0]?.path ?? ''),
      );
      if (outcome.kind === 'error') setError(outcome.app.error ?? 'Building stopped.');
      else setTab('preview');
    } else if (outcome.kind === 'request-failed') {
      setError(outcome.error.message);
    } else {
      void refresh();
    }
  };

  /** Step 1: Jack works out the requirements in plain words. Returns whether a plan came back. */
  const makePlan = async (text: string, remember = true): Promise<boolean> => {
    const idea = text.trim();
    if (!idea || planning) return false;
    setError('');
    setPlanning(true);
    if (remember) rememberIdea(app.id, idea);
    const out = await planApp(app.id, idea);
    setPlanning(false);
    if (!out.ok) {
      setError(out.error.message);
      return false;
    }
    setBrief(out.brief);
    setApp((a) => ({ ...a, name: out.name }));
    setRequest('');
    return true;
  };

  /** The person asked for something different: Jack updates the plan (their first idea stays the base). */
  const revise = async (change: string): Promise<boolean> => {
    const idea = recallIdea(app.id) || brief?.summary || '';
    const all = [...changes, change];
    const request = `${idea.slice(0, 1800)}\n\nChange wanted: ${all.join('; ')}`.slice(0, 3900);
    const ok = await makePlan(request, false);
    if (ok) setChanges(all);
    return ok;
  };

  /** Step 2: build from the approved plan (their colour and name edits are saved first). */
  const buildFromPlan = async () => {
    if (!brief) return;
    const saved = await saveBrief(app.id, brief);
    if (!saved.ok) return setError(saved.error.message);
    setApp(saved.app);
    setTab('preview');
    void start(recallIdea(app.id) || brief.summary);
  };

  const refresh = async () => {
    const { data } = await api.GET('/api/apps/{id}', { params: { path: { id: app.id } } });
    if (!data) return;
    setApp(data);
    setFiles(toMap(data.files));
    setDone(toMap(data.files));
  };

  const stop = async () => {
    abort.current?.abort();
    await api.POST('/api/apps/{id}/stop', { params: { path: { id: app.id } } });
  };

  const save = async () => {
    if (draft === null) return;
    const { data, error: err } = await api.PUT('/api/apps/{id}/files', {
      params: { path: { id: app.id } },
      body: { path: selected, content: draft },
    });
    if (!data) return setError(toApiError(err).message);
    setApp(data);
    setFiles(toMap(data.files));
    setDone(toMap(data.files));
    setDraft(null);
    setError('');
  };

  const remove = async () => {
    if (!selected || !window.confirm(`Delete ${selected}?`)) return;
    const res = await fetch(`/api/apps/${app.id}/files?path=${encodeURIComponent(selected)}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) return setError(toApiError(await res.json().catch(() => null)).message);
    const data = (await res.json()) as AppData;
    setApp(data);
    setFiles(toMap(data.files));
    setDone(toMap(data.files));
    setSelected(data.files[0]?.path ?? '');
    setDraft(null);
  };

  const steps: LiveStep[] = [...app.steps.map((s) => ({ ...s, running: false })), ...(live ? [live] : [])];
  const hasFiles = paths.length > 0;

  /** The running result: a phone frame for apps, a resizable page for websites. */
  const screen = (big = false) =>
    html ? (
      <>
        {(page || linkNote) && (
          <div className="apw-linkbar" role="status">
            {page && (
              <button type="button" onClick={() => setPage(null)}>
                <Icon name="arrow-left" size={14} /> Back to the home page
              </button>
            )}
            {linkNote && <span>{linkNote}</span>}
          </div>
        )}
        {inner(big)}
      </>
    ) : (
      inner(big)
    );

  const inner = (big: boolean) =>
    html ? (
      kind === 'mobile' ? (
        <div className="apw-stage">
          <div className="apw-phone">
            <iframe
              key={reload}
              className="apw-phone-screen"
              title={`${app.name} preview`}
              sandbox="allow-scripts allow-forms allow-modals"
              srcDoc={html}
            />
          </div>
        </div>
      ) : (
        <div className="apw-devwrap" data-big={big}>
          <iframe
            key={reload}
            className="apw-frame apw-dev"
            data-device={device}
            title={`${app.name} preview`}
            sandbox="allow-scripts allow-forms allow-modals"
            srcDoc={html}
          />
        </div>
      )
    ) : (
      <div className="apw-blank">
        <Icon
          name={building ? 'loader-circle' : 'eye'}
          size={24}
          className={building ? 'as-spin' : undefined}
        />
        <span>
          {building
            ? `Jack is building your ${info.noun}. It appears here as soon as the first page is ready.`
            : `Your ${info.noun} appears here as soon as Jack has written its first page.`}
        </span>
      </div>
    );

  const deviceButtons = kind === 'website' && (
    <span className="apw-devices" role="group" aria-label="Screen size">
      {DEVICES.map((d) => (
        <button
          key={d.id}
          type="button"
          className="apw-devbtn"
          aria-pressed={device === d.id}
          aria-label={d.label}
          title={d.label}
          onClick={() => setDevice(d.id)}
        >
          <Icon name={d.icon} size={16} />
        </button>
      ))}
    </span>
  );

  return (
    <div className="apw">
      <div className="apw-head">
        <div className="apw-title">
          <Link className="apw-back" href={kind === 'mobile' ? '/apps?tab=mobile' : '/apps'}>
            <Icon name="arrow-left" size={14} />
            {info.title}
          </Link>
          {stage !== 'plan' && <h1 className="title-md">{app.name}</h1>}
          <span className="apw-meta">
            {hasFiles ? `${paths.length} ${paths.length === 1 ? 'file' : 'files'} · ` : ''}
            {app.credits} credits used
          </span>
        </div>
        <div className="apw-actions">
          <Bunny guide={guide} />
          {hasFiles && !building && (
            <Button variant="secondary" icon="maximize-2" onClick={() => setFull(true)}>
              See it full screen
            </Button>
          )}
          {!hasFiles || building ? (
            <Button variant="secondary" icon="download" disabled>
              Download .zip
            </Button>
          ) : (
            // A plain link: the browser downloads the file, no navigation inside the app.
            <a className="apw-dl" href={`/api/apps/${app.id}/zip`} download>
              <Icon name="download" size={16} />
              Download .zip
            </a>
          )}
        </div>
      </div>

      {error && <Banner tone="danger">{error}</Banner>}
      {reply && !error && (
        <Banner tone="neutral" icon="sparkles">{`Jack replied but didn't write any files: ${reply}`}</Banner>
      )}

      {stage === 'plan' && brief ? (
        <PlanReview
          brief={brief}
          noun={info.noun}
          busy={planning}
          onChange={setBrief}
          onBuild={() => void buildFromPlan()}
          onRevise={revise}
        />
      ) : (
        <form
          className="apw-ask"
          data-empty={!hasFiles}
          data-busy={building || planning}
          onSubmit={(e) => {
            e.preventDefault();
            void (hasFiles ? start() : makePlan(request));
          }}
        >
          <label className="apw-ask-title" htmlFor="apw-ask-input">
            <Icon name="sparkles" size={18} />
            {planning
              ? 'Jack is working out what you need…'
              : building
                ? writing
                  ? `Jack is writing ${writing}…`
                  : 'Jack is working on it…'
                : hasFiles
                  ? 'What should Jack change?'
                  : 'What should Jack build?'}
          </label>
          <VoiceField value={request} onChange={setRequest} maxLength={4000} className="apw-ask-voice">
            <textarea
              id="apw-ask-input"
              className="apw-prompt"
              rows={hasFiles ? 2 : 3}
              maxLength={4000}
              autoFocus
              placeholder={
                hasFiles ? 'e.g. add a dark mode toggle, or make the buttons bigger' : info.askPlaceholder
              }
              value={request}
              disabled={building || planning}
              onChange={(e) => setRequest(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void (hasFiles ? start() : makePlan(request));
                }
              }}
            />
          </VoiceField>
          <div className="apw-ask-row">
            {!hasFiles && !building ? (
              <span className="apw-ideas">
                {info.ideas.map((i) => (
                  <button key={i} type="button" className="apw-idea" onClick={() => setRequest(i)}>
                    {i}
                  </button>
                ))}
              </span>
            ) : (
              <span className="apw-hint">Enter to send · Shift+Enter for a new line</span>
            )}
            {building ? (
              <Button variant="secondary" icon="square" onClick={() => void stop()}>
                Stop
              </Button>
            ) : (
              <Button
                variant="primary"
                icon="send"
                type="submit"
                loading={planning}
                disabled={!request.trim()}
              >
                {hasFiles ? 'Change' : 'Plan it'}
              </Button>
            )}
          </div>
        </form>
      )}

      {(hasFiles || building) && (
        <>
          <div className="apw-tabs" role="tablist">
            {(['preview', 'code'] as const).map((t) => (
              <button
                key={t}
                role="tab"
                aria-selected={tab === t}
                className="apw-tab"
                onClick={() => setTab(t)}
              >
                {t === 'code' ? 'Code (for developers)' : 'Preview'}
              </button>
            ))}
          </div>

          <div className="apw-split apw-one" data-tab={tab}>
            {tab === 'code' ? (
              <section className="apw-code" aria-label="Code">
                <ul className="apw-tree">
                  {paths.length === 0 && <li className="apw-none">No files yet.</li>}
                  {paths.map((p) => (
                    <li key={p}>
                      <button className="apw-file" aria-current={p === selected} onClick={() => select(p)}>
                        <Icon name={writing === p ? 'loader-circle' : 'file-text'} size={14} />
                        <span>{p}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="apw-editor">
                  <div className="apw-editor-bar">
                    <span>{selected ? `${selected} · ${languageOf(selected)}` : 'No file open'}</span>
                    <span className="apw-editor-actions">
                      {dirty && (
                        <Button size="sm" variant="primary" onClick={() => void save()}>
                          Save
                        </Button>
                      )}
                      {selected && !building && (
                        <Button size="sm" variant="ghost" icon="trash-2" onClick={() => void remove()}>
                          Delete
                        </Button>
                      )}
                    </span>
                  </div>
                  <textarea
                    className="apw-text"
                    spellCheck={false}
                    aria-label={selected ? `Code of ${selected}` : 'Code'}
                    value={shown}
                    readOnly={building || !selected}
                    onChange={(e) => setDraft(e.target.value)}
                  />
                </div>
              </section>
            ) : (
              <section className="apw-preview" aria-label="Preview">
                <div className="apw-editor-bar">
                  <span>
                    Preview
                    {hasBackend && (
                      <span className="apw-note"> · front end only; backend/ is in the zip</span>
                    )}
                  </span>
                  <span className="apw-editor-actions">
                    {deviceButtons}
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="refresh-cw"
                      disabled={!html}
                      onClick={() => setReload((n) => n + 1)}
                    >
                      Reload
                    </Button>
                  </span>
                </div>
                {screen()}
              </section>
            )}
          </div>
        </>
      )}

      {(hasFiles || building) && (
        <section className="apw-steps" aria-label="Step by step">
          <h2 className="apw-steps-title">Step by step</h2>
          <ol className="apw-steplist">
            {steps.map((s, i) => (
              <li key={i} className="apw-step" data-running={s.running}>
                <b>{s.request}</b>
                {s.note && <p>{s.note}</p>}
                <span className="apw-chips">
                  {s.changed.map((p) => (
                    <button key={p} className="apw-chip" onClick={() => files[p] !== undefined && select(p)}>
                      {p}
                    </button>
                  ))}
                  {s.removed.map((p) => (
                    <span key={p} className="apw-chip apw-chip-removed">
                      {p} removed
                    </span>
                  ))}
                  {s.running && <span className="apw-chip">writing…</span>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {full && (
        <div className="apf" role="dialog" aria-modal="true" aria-label="Full screen preview">
          <div className="apf-bar">
            <Button variant="ghost" icon="arrow-left" onClick={() => setFull(false)}>
              Back to editing
            </Button>
            <span className="apf-title">{app.name}</span>
            <span className="apf-right">
              {deviceButtons}
              <Bunny guide={guide} />
              <a className="apw-dl" href={`/api/apps/${app.id}/zip`} download>
                <Icon name="download" size={16} />
                Download .zip
              </a>
            </span>
          </div>
          <div className="apf-body">{screen(true)}</div>
        </div>
      )}
    </div>
  );
}

const toMap = (files: { path: string; content: string }[]) =>
  Object.fromEntries(files.map((f) => [f.path, f.content]));
