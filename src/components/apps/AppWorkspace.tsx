'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { api } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import { buildApp, followBuild, type AppData } from '@/lib/apps/build';
import { KINDS, kindOf } from '@/lib/apps/kinds';
import { buildPreview, languageOf, resolvePage, sortPaths } from '@/lib/apps/preview';
import { imageFiles, loadPictures, uploadImage, withPictures } from '@/lib/apps/images';
import { AttachButton, AttachedStrip, useAttachments } from './AttachImages';
import { guideFor, type Stage } from '@/lib/apps/guide';
import { planApp, recallIdea, rememberIdea, saveBrief, takePlanError, type Brief } from '@/lib/apps/plan';
import { Bunny } from './Bunny';
import { CreditsShort, useBuildCredits } from './BuildCredits';
import { PLAN_NAMES } from '@/components/billing/checkout';
import { PlanReview } from './PlanReview';
import { PublishPanel } from './PublishPanel';
import { visitUrl } from '@/lib/apps/publish';
import { usePublishHost } from '@/lib/apps/usePublishHost';
import { VoiceField } from '@/components/voice/Voice';
import { Banner, Button, Icon, cx, type IconName } from '@/ui';
import { thoughtLine } from '@/lib/apps/thinking';
import './apps.css';
import './studio.css';

type Device = 'desktop' | 'tablet' | 'phone';
const DEVICES: { id: Device; icon: IconName; label: string }[] = [
  { id: 'desktop', icon: 'monitor', label: 'Computer' },
  { id: 'tablet', icon: 'tablet', label: 'Tablet' },
  { id: 'phone', icon: 'smartphone', label: 'Phone' },
];

type LiveStep = {
  request: string;
  note: string;
  changed: string[];
  removed: string[];
  running: boolean;
  /** Pictures attached to the request (their paths). */
  images?: string[];
};

/**
 * One app: files and code on the left, the running result on the right, the change history
 * underneath, and a box to tell Jack what to build next. Files appear as Jack finishes them.
 */
export function AppWorkspace({
  initial,
  returned,
}: {
  initial: AppData;
  /** Back from paying (pro, plus or topup) or from cancelling on Stripe's page. */
  returned?: { paid?: string; cancelled?: boolean };
}) {
  const [app, setApp] = useState(initial);
  const credits = useBuildCredits(initial.id);
  /** Where the paused card is, so it can be brought into view. */
  const pausedCard = useRef<HTMLDivElement>(null);
  const [paidNote, setPaidNote] = useState<{ tone: 'success' | 'neutral'; text: string } | null>(() =>
    returned?.cancelled
      ? { tone: 'neutral', text: 'Payment cancelled. Nothing was charged.' }
      : returned?.paid
        ? {
            tone: 'success',
            text:
              returned.paid === 'pro' || returned.paid === 'plus'
                ? `You’re on ${PLAN_NAMES[returned.paid]}. Its credits were added, so you can carry on.`
                : 'Credits added, so you can carry on.',
          }
        : null,
  );
  useEffect(() => {
    if (returned?.paid || returned?.cancelled) window.history.replaceState(null, '', `/apps/${initial.id}`);
  }, [returned, initial.id]);
  const kind = kindOf(app.kind);
  const info = KINDS[kind];
  const [files, setFiles] = useState<Record<string, string>>(() => toMap(initial.files));
  const [done, setDone] = useState<Record<string, string>>(() => toMap(initial.files));
  const [selected, setSelected] = useState(initial.files[0]?.path ?? '');
  const [writing, setWriting] = useState<string | null>(null);
  /** The file being written is being edited in place (only its changed parts are sent). */
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  // The idea typed on the home page is still there if the plan could not be made (e.g. no credits).
  const [request, setRequest] = useState(() => (initial.files.length ? '' : recallIdea(initial.id)));
  // Opened (or reloaded) while Jack is still building it, e.g. from another tab: show it as running and
  // pick up the result when it is done, so nobody presses Build again or edits half-written files.
  const stillBuilding = (a: AppData) =>
    a.status === 'building' && Date.now() - new Date(a.updatedAt).getTime() < 5 * 60_000;
  const [resumed, setResumed] = useState(() => stillBuilding(initial));
  const [live, setLive] = useState<LiveStep | null>(() =>
    resumed ? { request: 'Your last request', note: '', changed: [], removed: [], running: true } : null,
  );
  const [error, setError] = useState('');
  const [reply, setReply] = useState('');
  const attach = useAttachments();
  const [uploading, setUploading] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [tab, setTab] = useState<'code' | 'preview'>(initial.files.length ? 'preview' : 'code');
  const [brief, setBrief] = useState<Brief | null>(initial.brief ?? null);
  const [planning, setPlanning] = useState(false);
  const [changes, setChanges] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [pub, setPub] = useState(false);
  const host = usePublishHost();
  const [device, setDevice] = useState<Device>('desktop');
  const [reload, setReload] = useState(0);
  const abort = useRef<AbortController | null>(null);
  /** Following a build with check-ins (its stream was cut, or the page opened mid-build). */
  const following = useRef(false);
  /** What Jack is doing now, in plain words ("Checking every page…"). */
  const [step, setStep] = useState('');
  /** When the build being followed started (after a reload the clock carries on from there). */
  const [since, setSince] = useState<number | null>(null);
  /** What Jack is thinking before he writes (the latest part), so the first minute is not a still spinner. */
  const [thinking, setThinking] = useState('');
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
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !pub && setFull(false);
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [full, pub]);

  useEffect(() => () => abort.current?.abort(), []);

  const paths = useMemo(() => sortPaths(Object.keys(files)), [files]);
  const [page, setPage] = useState<string | null>(null);
  const [linkNote, setLinkNote] = useState('');
  const doneFiles = useMemo(() => Object.entries(done).map(([path, content]) => ({ path, content })), [done]);
  // Pictures the person uploaded, as data: URLs: the preview runs in a sealed frame that can't
  // fetch them, so they are put straight into the page.
  const [pictures, setPictures] = useState<Record<string, string>>({});
  const assetKey = (app.assets ?? []).map((x) => x.path).join('|');
  useEffect(() => {
    let gone = false;
    void loadPictures(app.id, app.assets ?? [], pictures).then((p) => {
      if (!gone) setPictures((cur) => ({ ...cur, ...p }));
    });
    return () => {
      gone = true;
    };
    // Only when the list of pictures changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app.id, assetKey]);
  const html = useMemo(() => {
    const page0 = buildPreview(doneFiles, page ?? undefined);
    return page0 ? withPictures(page0, pictures) : page0;
  }, [doneFiles, page, pictures]);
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
  /** An uploaded picture picked in the file list (shown, not edited). */
  const picture =
    files[selected] === undefined ? (app.assets ?? []).find((x) => x.path === selected) : undefined;
  const dirty = draft !== null && draft !== (done[selected] ?? '');

  const select = (p: string) => {
    setSelected(p);
    setDraft(null);
    setTab('code');
  };

  const start = async (given?: string, opts: { resume?: boolean } = {}) => {
    const sending = opts.resume || given !== undefined ? [] : attach.picks;
    const typed = opts.resume ? 'Finish building' : (given ?? request).trim();
    const text =
      typed ||
      (sending.length
        ? sending.length === 1
          ? 'Use this picture where it fits best.'
          : 'Use these pictures where they fit best.'
        : '');
    if (!text || building || uploading) return;
    setError('');
    // Pictures go up first; the request then names them, so Jack sees and uses them.
    const images: string[] = [];
    if (sending.length) {
      setUploading(true);
      for (const pic of sending) {
        const r = await uploadImage(app.id, pic);
        if (!r.ok) {
          setUploading(false);
          return setError(r.message);
        }
        images.push(r.asset.path);
        setPictures((p) => ({ ...p, [r.asset.path]: pic.url }));
        setApp((a) => ({ ...a, assets: [...(a.assets ?? []), r.asset] }));
      }
      setUploading(false);
      attach.clear();
    }
    setReply('');
    setDraft(null);
    setRequest('');
    setLive({ request: text, note: '', changed: [], removed: [], running: true, images });
    let said = '';
    let touched = false;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setStep('');
    setThinking('');
    // A new build: its clock starts now, not when an earlier (followed) build started.
    setSince(null);
    const outcome = await buildApp(
      app.id,
      opts.resume ? { resume: true } : { request: text, ...(images.length ? { images } : {}) },
      ctrl.signal,
      {
        onStep: (t) => {
          setStep(t);
          setThinking('');
        },
        onThinking: (t) => setThinking((x) => (x + t).slice(-800)),
        onNote: (t) => {
          said += t;
          setLive((s) => s && { ...s, note: s.note + t });
        },
        onFileEdit: (p) => {
          setWriting(p);
          setEditing(true);
        },
        onFileStart: (p) => {
          setWriting(p);
          setEditing(false);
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
        // Jack tried to write over an uploaded picture: it was kept, nothing to worry about.
        onFileSkipped: (p, reason) => !p.startsWith('images/') && setError(`${p} was skipped: ${reason}`),
      },
    );
    // The stream was cut (proxies end long requests) or went silent: Jack is still building on the
    // server, so carry on following it with short check-ins. No reload needed.
    if (outcome.kind === 'lost') {
      await followAlong(ctrl, { said, given, text, resume: !!opts.resume });
      return;
    }
    abort.current = null;
    setWriting(null);
    setLive(null);
    setStep('');
    const noCredits = outcome.kind === 'error' && outcome.code === 'insufficient_credits';
    if (!touched && !noCredits)
      setReply(said.trim() || 'Jack did not change any files. Try describing the app in a bit more detail.');
    if (outcome.kind === 'done' || outcome.kind === 'error') {
      setApp(outcome.app);
      setFiles(toMap(outcome.app.files));
      setDone(toMap(outcome.app.files));
      setSelected((s) =>
        outcome.app.files.some((f) => f.path === s) ? s : (outcome.app.files[0]?.path ?? ''),
      );
      // Out of credits is not an error to show in red: the build pauses (or the change waits) and
      // the card says what it needs.
      if (noCredits) {
        if (outcome.app.status !== 'paused' && !opts.resume && given === undefined) setRequest(text);
        if (outcome.app.files.length) setTab('preview');
      } else if (outcome.kind === 'error') setError(outcome.app.error ?? 'Building stopped.');
      else setTab('preview');
    } else if (outcome.kind === 'request-failed') {
      setError(outcome.error.message);
    } else {
      void refresh();
    }
    void credits.refresh();
    router.refresh(); // the sidebar's credits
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
    void credits.refresh();
    return true;
  };

  /** The person asked for something different: Jack updates the plan (their first idea stays the base). */
  const revise = async (change: string): Promise<boolean> => {
    // Jack's update starts from the saved plan, so name, colour and page edits made here are saved first.
    if (brief) await saveBrief(app.id, brief);
    const idea = recallIdea(app.id) || brief?.summary || '';
    const all = [...changes, change];
    // Keep the newest changes when there are many: the oldest are already in the saved plan.
    const head = `${idea.slice(0, 1800)}\n\nChange wanted: `;
    const kept: string[] = [];
    for (const c of [...all].reverse()) {
      if (head.length + [c, ...kept].join('; ').length > 3900) break;
      kept.unshift(c);
    }
    const request = `${head}${(kept.length ? kept : [change.slice(0, 3900 - head.length)]).join('; ')}`;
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

  /**
   * Follows a build with short check-ins until it ends: when the stream was cut, or when the page
   * opens (or reloads) while Jack is still building. Shows what is being written as it goes, and the
   * result at the end, just like the stream.
   */
  const followAlong = async (
    ctrl: AbortController,
    from: { said?: string; given?: string; text?: string; resume?: boolean } = {},
  ) => {
    abort.current = ctrl;
    following.current = true;
    let seen: string | null = null;
    let writingNow: string | null = null;
    const last = await followBuild(app.id, ctrl.signal, async (s) => {
      const p = s.progress;
      if (p) {
        setSince(new Date(p.startedAt).getTime());
        if (p.step) setStep(p.step);
        setThinking(p.thinking ?? '');
        if (p.note) setLive((l) => l && { ...l, note: p.note });
        if (p.path) {
          const path = p.path;
          // Same file as the stream was writing: keep whichever copy is further along.
          setFiles((f) => ({
            ...f,
            [path]: path === writingNow && (f[path]?.length ?? 0) > p.text.length ? f[path]! : p.text,
          }));
          if (path !== writingNow) {
            setSelected(path);
            setTab('code');
          }
        }
        writingNow = p.path;
        setWriting(p.path);
      }
      // A file was saved since the last look: get the app to show it (the preview uses saved files).
      const key = s.files.map((f) => `${f.path}:${f.size}`).join('|');
      if (seen !== null && key !== seen && s.status === 'building') {
        const { data } = await api.GET('/api/apps/{id}', { params: { path: { id: app.id } } });
        if (data) {
          const saved = toMap(data.files);
          setDone(saved);
          setFiles((f) => ({
            ...saved,
            ...(writingNow && f[writingNow] !== undefined ? { [writingNow]: f[writingNow]! } : {}),
          }));
          const before = new Set((seen ?? '').split('|'));
          const changed = s.files.filter((f) => !before.has(`${f.path}:${f.size}`)).map((f) => f.path);
          setLive((l) => l && { ...l, changed: [...new Set([...l.changed, ...changed])] });
        }
      }
      seen = key;
    });
    following.current = false;
    if (ctrl.signal.aborted) return; // the page closed
    abort.current = null;
    const { data } = await api.GET('/api/apps/{id}', { params: { path: { id: app.id } } });
    setWriting(null);
    setLive(null);
    setStep('');
    setResumed(false);
    if (!data) {
      setError('We couldn’t reach Jack. Your finished files are saved; open this page again in a moment.');
      return;
    }
    setApp(data);
    setFiles(toMap(data.files));
    setDone(toMap(data.files));
    setSelected((x) => (data.files.some((f) => f.path === x) ? x : (data.files[0]?.path ?? '')));
    if (!last && data.status === 'building') {
      setError('Jack stopped answering on this build. Finished files are saved; ask again to carry on.');
      return;
    }
    const noCredits = data.status === 'paused';
    if (noCredits) {
      if (data.files.length) setTab('preview');
    } else if (data.status === 'failed' || data.status === 'stopped') {
      if (data.error) setError(data.error);
    } else if (data.files.length) setTab('preview');
    const step = data.steps.at(-1);
    if (from.text !== undefined && data.status === 'ready' && !step && !from.resume)
      setReply(
        from.said?.trim() || 'Jack did not change any files. Try describing the app in a bit more detail.',
      );
    void credits.refresh();
    router.refresh(); // the sidebar's credits
  };

  // Opened (or reloaded) while Jack is still building: follow it to the end.
  useEffect(() => {
    if (!resumed) return;
    const ctrl = new AbortController();
    void followAlong(ctrl);
    return () => ctrl.abort();
    // Only when the page opens on a running build.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The first plan failed on the home page (e.g. the model did not answer): say why, once.
  useEffect(() => {
    const why = takePlanError(app.id);
    if (why) queueMicrotask(() => setError(why));
  }, [app.id]);

  const stop = async () => {
    // Following with check-ins: keep following, so the page shows the build stopping.
    if (!following.current) abort.current?.abort();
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
  // Keep the newest message in view: always when a step starts or ends, and while Jack writes
  // as long as the person hasn't scrolled up to read.
  const msgs = useRef<HTMLDivElement>(null);
  const turns = steps.length;
  useEffect(() => {
    const el = msgs.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, building, reply, error]);
  useEffect(() => {
    const el = msgs.current;
    if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) el.scrollTop = el.scrollHeight;
  }, [live?.note, live?.changed.length, writing, step]);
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
          {device === 'desktop' ? (
            <ComputerFrame key={reload} title={`${app.name} preview`} html={html} />
          ) : (
            <iframe
              key={reload}
              className="apw-frame apw-dev"
              data-device={device}
              title={`${app.name} preview`}
              sandbox="allow-scripts allow-forms allow-modals"
              srcDoc={html}
            />
          )}
        </div>
      )
    ) : building && !writing ? (
      <div className="apw-blank apw-blank-think">
        <ThinkingStages fresh noun={info.noun} thinking={thinking} since={since} big />
      </div>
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
    <span className="jk-device" role="group" aria-label="Screen size">
      {(full ? DEVICES : DEVICES.filter((d) => d.id !== 'tablet')).map((d) => (
        <button key={d.id} type="button" aria-pressed={device === d.id} onClick={() => setDevice(d.id)}>
          {d.label}
        </button>
      ))}
    </span>
  );

  const router = useRouter();
  const startOver = async () => {
    await api.DELETE('/api/apps/{id}', { params: { path: { id: app.id } } });
    router.push(kind === 'mobile' ? '/apps?tab=mobile' : '/apps');
    router.refresh();
  };

  // Kept in this browser only: the server renders without it, and so does the first render here.
  const idea = useSyncExternalStore(
    noSubscribe,
    () => recallIdea(app.id),
    () => '',
  );
  const noun = info.noun;
  const est = credits.estimate;
  const balance = est?.balance ?? 0;
  const paused = app.status === 'paused' && !!app.pending && !building;
  /** Building the plan costs more than the account has (checked before anything is charged). */
  const shortToBuild = !!est && !hasFiles && est.build > balance;
  const finishCost = est?.finish ?? null;
  const shortToFinish = paused && hasFiles && finishCost !== null && finishCost > balance;
  // A build that just paused: bring its card (and the way to carry on) into view.
  useEffect(() => {
    if (paused) pausedCard.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [paused, est?.finish]);
  const shortForChange =
    !!est && hasFiles && !paused && !building && !!request.trim() && est.change > balance;
  /** A smaller first build: the first page and Contact (or the first two pages). */
  const smaller = (() => {
    if (!brief || brief.pages.length < 3 || !est) return undefined;
    const contact = brief.pages.find((p) => /contact/i.test(p.name));
    const keep = [brief.pages[0]!, contact ?? brief.pages[1]!].filter((p, i, a) => a.indexOf(p) === i);
    const ratio = (6000 + 2500 * keep.length) / (6000 + 2500 * brief.pages.length);
    return {
      label: `Start with ${keep.map((p) => p.name).join(' and ')}. Add pages later.`,
      credits: Math.max(1, Math.round(est.build * ratio)),
      onClick: () => {
        const names = new Set(keep.map((p) => p.name));
        const next = {
          ...brief,
          pages: keep,
          ...(brief.sections ? { sections: brief.sections.filter((x) => names.has(x.page)) } : {}),
        };
        setBrief(next);
        void saveBrief(app.id, next).then((r) => {
          if (r.ok) setApp(r.app);
          void credits.refresh();
        });
      },
    };
  })();
  // Suggestions Jack can really carry out, chosen for this project (a page it does not have yet, etc.).
  const suggestions = (() => {
    const have = (re: RegExp) => (brief?.pages ?? []).some((p) => re.test(p.name));
    const bg = brief?.look.colors[0]?.hex ?? '#ffffff';
    const dark =
      parseInt(bg.slice(1, 3), 16) + parseInt(bg.slice(3, 5), 16) + parseInt(bg.slice(5, 7), 16) < 300;
    if (kind === 'mobile')
      return [
        dark ? 'Use a light theme' : 'Use a dark theme',
        'Use a different colour',
        'Add a Settings screen',
      ];
    return [
      !have(/gallery|work|projects|portfolio/i)
        ? 'Add a gallery page'
        : !have(/faq|questions/i)
          ? 'Add an FAQ page'
          : 'Add a reviews page',
      'Make the heading bigger',
      dark ? 'Use a light theme' : 'Use a dark theme',
    ];
  })();

  /** What Jack tells the person after the first build, from the plan they approved. */
  const firstDone = brief
    ? [
        `Planned the ${kind === 'mobile' ? 'screens' : 'pages'}`,
        `Chose the look: ${brief.look.mood}`,
        'Wrote the words and example text',
        ...(brief.features[0] ? [`Added: ${brief.features[0].toLowerCase()}`] : []),
      ]
    : [];

  const top = (
    <header className="jk-top">
      <div className="jk-crumbs">
        <Link href={kind === 'mobile' ? '/apps?tab=mobile' : '/apps'}>Websites &amp; apps</Link>
        <span aria-hidden="true">/</span>
        <b>{app.name}</b>
        {hasFiles && !building && (
          <span className="jk-saved">
            <Icon name="check" size={14} /> Saved
          </span>
        )}
      </div>
      <div className="jk-top-actions">
        <Bunny guide={guide} />
        {hasFiles && !building && (
          <>
            <a className="jk-pill" href={`/api/apps/${app.id}/zip`} download>
              <Icon name="download" size={16} />
              Download .zip
            </a>
            {app.live?.online && (
              <a
                className="jk-live-chip"
                href={visitUrl(app.live.path, host)}
                target="_blank"
                rel="noopener noreferrer"
                title="Open your live site"
              >
                Live
              </a>
            )}
            <button type="button" className="jk-pill" onClick={() => setFull(true)}>
              See it full screen
              <Icon name="arrow-right" size={18} />
            </button>
            <button
              type="button"
              className="jk-pill jk-pill-main"
              onClick={() => setPub(true)}
              disabled={paused}
              title={paused ? 'Finish building first' : undefined}
            >
              {paused
                ? 'Put it online · finish first'
                : app.live?.online
                  ? app.live.behind
                    ? 'Update it online'
                    : 'Your link'
                  : 'Put it online'}
              {!paused && <Icon name="arrow-right" size={18} />}
            </button>
          </>
        )}
      </div>
    </header>
  );

  const banners = (
    <>
      {paidNote && (
        <Banner tone={paidNote.tone} onDismiss={() => setPaidNote(null)}>
          {paidNote.text}
        </Banner>
      )}
      {error && <Banner tone="danger">{error}</Banner>}
      {reply && !error && (
        <Banner tone="neutral" icon="sparkles">{`Jack replied but didn't write any files: ${reply}`}</Banner>
      )}
    </>
  );

  /* Before anything is built: the plan, or a simple box to start. */
  if (!hasFiles && !building) {
    return (
      <div className="jk-work jk-work-plain">
        {top}
        <div className="jk-plain">
          {banners}
          {stage === 'plan' && brief ? (
            <PlanReview
              brief={brief}
              noun={noun}
              idea={idea}
              busy={planning}
              onChange={setBrief}
              onBuild={() => void buildFromPlan()}
              onRevise={revise}
              onStartOver={() => void startOver()}
              cost={est?.build}
              short={
                shortToBuild && est ? (
                  <CreditsShort
                    appId={app.id}
                    noun={noun}
                    needed={est.build}
                    balance={balance}
                    billing={credits.billing}
                    title={`This ${noun} needs about ${est.build.toLocaleString('en-US')} credits`}
                    text={`You have ${balance.toLocaleString('en-US')}. Nothing was charged, and this plan is saved here for when you’re ready.`}
                    smaller={kind === 'website' ? smaller : undefined}
                    onOwned={(m) => {
                      setPaidNote({ tone: 'neutral', text: m });
                      void credits.refresh();
                    }}
                  />
                ) : undefined
              }
            />
          ) : (
            <form
              className="jk-box jk-start-box"
              onSubmit={(e) => {
                e.preventDefault();
                void makePlan(request);
              }}
            >
              <textarea
                aria-label="Describe what you want to make"
                rows={3}
                maxLength={4000}
                autoFocus
                disabled={planning}
                placeholder={info.askPlaceholder}
                value={request}
                onChange={(e) => setRequest(e.target.value)}
              />
              <div className="jk-box-row">
                <span>{planning ? 'Jack is working out what you need…' : ''}</span>
                <button type="submit" className="jk-pill jk-pill-main" disabled={planning || !request.trim()}>
                  Plan it
                  <Icon name="arrow-right" size={18} />
                </button>
              </div>
            </form>
          )}
        </div>
        {full && null}
      </div>
    );
  }

  const stepNow = full ? 3 : 2;
  const STEPS = ['Describe', 'Build', 'Preview', 'Put online'];

  return (
    <div className="jk-work">
      {top}
      {banners}
      <div className="jk-split">
        <aside className="jk-chat" aria-label="Chat with Jack">
          <div className="jk-msgs" aria-live="polite" ref={msgs}>
            {steps.map((s, i) => (
              <div key={i} className="jk-turn">
                <div className="jk-msg-you">
                  {(s.images?.length ?? 0) > 0 && (
                    <span className="jk-msg-pics">
                      {s.images!.map((p) =>
                        pictures[p] ? (
                          // eslint-disable-next-line @next/next/no-img-element -- the person's own picture
                          <img key={p} src={pictures[p]} alt="" />
                        ) : (
                          <span key={p} className="jk-msg-pic-wait" />
                        ),
                      )}
                    </span>
                  )}
                  {i === 0 && idea ? idea : s.request}
                </div>
                <div className="jk-msg">
                  <span className="jk-avatar" aria-hidden="true">
                    J
                  </span>
                  <div>
                    {s.running ? (
                      <>
                        <p>
                          <Icon name="loader-circle" size={14} className="as-spin" />{' '}
                          {step ? <span className="jk-step">{step} · </span> : null}
                          {writing
                            ? `${editing ? 'Editing' : 'Writing'} ${writing}…`
                            : s.changed.length
                              ? 'Working on it…'
                              : 'Planning it…'}
                          <BuildClock size={writing ? (files[writing]?.length ?? 0) : 0} since={since} />
                        </p>
                        {!writing && !s.changed.length && (
                          <ThinkingStages
                            fresh={!Object.keys(done).length}
                            noun={info.noun}
                            thinking={thinking}
                            since={since}
                          />
                        )}
                      </>
                    ) : i === 0 && brief ? (
                      <>
                        <p>I understood: {brief.summary} I built it.</p>
                        <ul className="jk-done">
                          {firstDone.map((d) => (
                            <li key={d}>
                              <Icon name="check" size={14} />
                              {d}
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : (
                      <p>{s.note || 'Done.'}</p>
                    )}
                    {(s.changed.length > 0 || s.removed.length > 0) && (
                      <div className="jk-files">
                        {s.changed.map((p) => (
                          <button key={p} type="button" onClick={() => files[p] !== undefined && select(p)}>
                            {p}
                          </button>
                        ))}
                        {s.removed.map((p) => (
                          <span key={p} className="jk-gone">
                            {p} removed
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {paused && hasFiles && (
              <div className="jk-turn">
                <div className="jk-msg">
                  <span className="jk-avatar" aria-hidden="true">
                    J
                  </span>
                  <div>
                    <p>
                      {shortToFinish
                        ? 'I ran out of credits before finishing.'
                        : 'Ready to finish your ' + noun + '.'}{' '}
                      Everything so far is saved. What’s left:
                    </p>
                    <ul className="cr-todo">
                      {app.pending!.what.map((w) => (
                        <li key={w}>
                          <Icon name="circle-pause" size={14} />
                          {w}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <div ref={pausedCard} />
                {shortToFinish && finishCost !== null ? (
                  <CreditsShort
                    variant="stack"
                    appId={app.id}
                    noun={noun}
                    needed={finishCost}
                    balance={balance}
                    billing={credits.billing}
                    title="You ran out of credits halfway"
                    text={`Finishing needs about ${finishCost.toLocaleString('en-US')} more credits, and Jack carries on from where it stopped.`}
                    onOwned={(m) => setPaidNote({ tone: 'neutral', text: m })}
                  />
                ) : (
                  <section className="cr-stack" aria-label="Finish building">
                    <h3>Ready to finish {app.name}</h3>
                    <button
                      type="button"
                      className="jk-pill jk-pill-main"
                      onClick={() => void start(undefined, { resume: true })}
                    >
                      Finish building
                      {finishCost ? ` · about ${finishCost.toLocaleString('en-US')} credits` : ''}
                    </button>
                    <p className="cr-small">
                      Only what’s missing is built. The parts you already have aren’t charged again.
                    </p>
                  </section>
                )}
              </div>
            )}
            {!building && hasFiles && !paused && (
              <div className="jk-msg">
                <span className="jk-avatar" aria-hidden="true">
                  J
                </span>
                <p>
                  Your {noun} is ready.{' '}
                  {kind === 'mobile' ? 'Tap around the phone on the right.' : 'Look at it on the right.'} Want
                  to change anything? Tell me, or tap a suggestion.
                </p>
              </div>
            )}
          </div>
          <form
            className="jk-compose"
            data-drop={dropping || undefined}
            onSubmit={(e) => {
              e.preventDefault();
              if (!building && !shortForChange && !shortToFinish) void start();
            }}
            onDragOver={(e) => {
              if (building || !Array.from(e.dataTransfer.types).includes('Files')) return;
              e.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={(e) => {
              setDropping(false);
              const files = imageFiles(e.dataTransfer.files);
              if (!files.length || building) return;
              e.preventDefault();
              void attach.add(files);
            }}
          >
            {shortForChange && est && (
              <CreditsShort
                variant="inline"
                appId={app.id}
                noun={noun}
                needed={est.change}
                balance={balance}
                billing={credits.billing}
                title={`This change needs about ${est.change.toLocaleString('en-US')} credits.`}
                text={`You have ${balance.toLocaleString('en-US')}. Your text is kept; send it once you have credits.`}
                onOwned={(m) => setPaidNote({ tone: 'neutral', text: m })}
              />
            )}
            {!building && !paused && (
              <div className="jk-suggest">
                {suggestions.map((t) => (
                  <button key={t} type="button" onClick={() => setRequest(t)}>
                    {t}
                  </button>
                ))}
              </div>
            )}
            <AttachedStrip picks={attach.picks} onRemove={attach.remove} reading={attach.reading} />
            {attach.error && (
              <p className="jk-attach-err" role="alert">
                {attach.error}
              </p>
            )}
            <div className="jk-input">
              <AttachButton
                disabled={building || shortToFinish || uploading}
                onFiles={(f) => void attach.add(f)}
              />
              <textarea
                aria-label="Tell Jack what to change"
                rows={1}
                maxLength={4000}
                disabled={building || shortToFinish}
                placeholder={
                  building
                    ? 'Jack is working…'
                    : uploading
                      ? 'Sending your pictures…'
                      : shortToFinish
                        ? 'Add credits to keep building'
                        : attach.picks.length
                          ? 'Where should it go? (e.g. the hero)'
                          : 'Tell Jack what to change'
                }
                value={request}
                onChange={(e) => setRequest(e.target.value)}
                onPaste={(e) => {
                  const files = imageFiles(e.clipboardData.files);
                  if (!files.length) return;
                  e.preventDefault();
                  void attach.add(files);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (!building && (request.trim() || attach.picks.length) && !shortForChange) void start();
                  }
                }}
              />
              {building ? (
                <button type="button" className="jk-send" aria-label="Stop" onClick={() => void stop()}>
                  <Icon name="square" size={16} />
                </button>
              ) : (
                <button
                  type="submit"
                  className="jk-send"
                  aria-label="Send"
                  disabled={
                    (!request.trim() && !attach.picks.length) ||
                    shortForChange ||
                    shortToFinish ||
                    uploading ||
                    attach.reading
                  }
                >
                  <Icon name="send" size={16} />
                </button>
              )}
            </div>
          </form>
        </aside>

        <section className="jk-stage" aria-label="Your project">
          <div className="jk-stagebar">
            <ol className="jk-steps" aria-label="Where you are">
              {STEPS.map((t, i) => (
                <li
                  key={t}
                  data-done={i < stepNow - 1 || (i === 3 && !!app.live?.online)}
                  data-now={i === stepNow - 1}
                >
                  {i === 3 && !building ? (
                    <button type="button" className="jk-step-btn" onClick={() => setPub(true)}>
                      {app.live?.online ? '✓ ' : '4 '}
                      {t}
                    </button>
                  ) : (
                    <>
                      {i < stepNow - 1 ? '✓ ' : `${i + 1} `}
                      {t}
                    </>
                  )}
                </li>
              ))}
            </ol>
            <div className="jk-stagebar-right">
              {kind === 'mobile' && tab !== 'code' && <span>Tap the screen. It works like a real app.</span>}
              {tab !== 'code' && deviceButtons}
              {hasBackend && <span>Front end only; backend/ is in the zip</span>}
              <Button
                size="sm"
                variant="ghost"
                icon="refresh-cw"
                disabled={!html}
                onClick={() => setReload((n) => n + 1)}
              >
                Reload
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setTab(tab === 'code' ? 'preview' : 'code')}>
                {tab === 'code' ? 'Back to preview' : 'Code (for developers)'}
              </Button>
            </div>
          </div>
          {paused && hasFiles && (
            <div className="cr-strip" role="status">
              <Icon name="circle-pause" size={16} />
              <span>Not finished yet. Jack still has to: {app.pending!.what.join(', ').toLowerCase()}.</span>
            </div>
          )}
          <div className="jk-stage-body">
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
                  {(app.assets ?? []).map((a) => (
                    <li key={a.path}>
                      <button
                        className="apw-file"
                        aria-current={a.path === selected}
                        title={a.name}
                        onClick={() => select(a.path)}
                      >
                        <Icon name="image" size={14} />
                        <span>{a.path}</span>
                      </button>
                    </li>
                  ))}
                </ul>
                <div className="apw-editor">
                  <div className="apw-editor-bar">
                    <span>
                      {selected
                        ? `${selected} · ${picture ? 'Picture' : languageOf(selected)}`
                        : 'No file open'}
                    </span>
                    <span className="apw-editor-actions">
                      {dirty && (
                        <Button size="sm" variant="primary" onClick={() => void save()}>
                          Save
                        </Button>
                      )}
                      {selected && !building && !picture && (
                        <Button size="sm" variant="ghost" icon="trash-2" onClick={() => void remove()}>
                          Delete
                        </Button>
                      )}
                    </span>
                  </div>
                  {picture ? (
                    <div className="apw-picture">
                      {/* eslint-disable-next-line @next/next/no-img-element -- the person's own picture */}
                      <img src={pictures[picture.path]} alt={picture.name} />
                      <p>
                        {picture.name}
                        {picture.width ? ` · ${picture.width}×${picture.height}` : ''} ·{' '}
                        {Math.max(1, Math.round(picture.size / 1024))} KB. Ask Jack to use it anywhere, by its
                        name or by attaching it again.
                      </p>
                    </div>
                  ) : (
                    <textarea
                      className="apw-text"
                      spellCheck={false}
                      aria-label={selected ? `Code of ${selected}` : 'Code'}
                      value={shown}
                      readOnly={building || !selected}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  )}
                </div>
              </section>
            ) : (
              screen()
            )}
          </div>
        </section>
      </div>

      {full && (
        <div className="apf" role="dialog" aria-modal="true" aria-label="Full screen preview">
          <div className="apf-bar">
            <button type="button" className="jk-pill" onClick={() => setFull(false)}>
              <Icon name="arrow-left" size={16} />
              Back to editing
            </button>
            <span className="apf-title">{app.name}</span>
            <span className="apf-right">
              <Bunny guide={guide} />
              <a className="jk-pill" href={`/api/apps/${app.id}/zip`} download>
                <Icon name="download" size={16} />
                Download .zip
              </a>
              <button type="button" className="jk-pill jk-pill-main" onClick={() => setPub(true)}>
                {app.live?.online ? 'Your link' : 'Put it online'}
                <Icon name="arrow-right" size={18} />
              </button>
            </span>
          </div>
          {kind === 'website' && <div className="apf-devrow">{deviceButtons}</div>}
          <div className="apf-body">{screen(true)}</div>
        </div>
      )}
      {pub && <PublishPanel app={app} noun={noun} onApp={(a) => setApp(a)} onClose={() => setPub(false)} />}
    </div>
  );
}

const toMap = (files: { path: string; content: string }[]) =>
  Object.fromEntries(files.map((f) => [f.path, f.content]));

/**
 * How long this build has been running and how much of the current file is written, so a big site
 * that takes a few minutes never looks frozen. Mounted while a build runs, so it starts at zero.
 */
function BuildClock({ size, since }: { size: number; since?: number | null }) {
  const secs = Math.floor(useElapsed(since));
  const clock = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
  return (
    <>
      <span className="jk-clock">
        {' '}
        · {clock}
        {size > 0 ? ` · ${size < 1024 ? `${size} B` : `${Math.round(size / 1024)} KB`}` : ''}
      </span>
      {secs >= 60 && (
        <span className="jk-clock-note">
          Bigger websites take a few minutes. Keep this page open; files appear as each one is finished.
        </span>
      )}
    </>
  );
}

/** For values read once from this browser's storage, which nothing here changes while open. */
const noSubscribe = () => () => {};

/**
 * Seconds since `since` (or since this was first on screen), ticking every second. Counting starts
 * after the page is on screen: the server's render and the browser's first one both show 0 (a page
 * opened mid-build is rendered on the server too, and the two must match).
 */
function useElapsed(since: number | null | undefined): number {
  const [clock, setClock] = useState<{ first: number; now: number } | null>(null);
  useEffect(() => {
    const tick = () =>
      setClock((c) => {
        const now = Date.now();
        return { first: c?.first ?? now, now };
      });
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, []);
  if (!clock) return 0;
  const start = since && since < clock.first ? since : clock.first;
  return Math.max(0, (clock.now - start) / 1000);
}

/** What Jack works through before he writes, and roughly when (seconds into the build). */
const STAGES = {
  fresh: [
    { at: 0, text: 'Reading your plan' },
    { at: 8, text: 'Choosing colours and fonts' },
    { at: 22, text: 'Sketching the layout of each {part}' },
    { at: 40, text: 'Writing the words and example text' },
    { at: 60, text: 'Getting ready to write the code' },
  ],
  change: [
    { at: 0, text: 'Reading your request' },
    { at: 6, text: 'Looking through the current files' },
    { at: 15, text: 'Working out the change' },
    { at: 30, text: 'Getting ready to write it' },
  ],
};

/**
 * The first minute of a new site is Jack thinking: no code yet. This shows where he is (by time,
 * and his own latest thought when the model shares it) so the page never looks stuck.
 */
function ThinkingStages({
  fresh,
  noun,
  thinking,
  since,
  big,
}: {
  fresh: boolean;
  noun: string;
  thinking: string;
  since?: number | null;
  big?: boolean;
}) {
  const secs = useElapsed(since);
  const stages = fresh ? STAGES.fresh : STAGES.change;
  const current = stages.reduce((n, s, i) => (secs >= s.at ? i : n), 0);
  const thought = thoughtLine(thinking);
  return (
    <div className={cx('jk-think', big && 'big')} role="status" aria-live="polite">
      {big && (
        <p className="jk-think-title">
          Jack is designing your {noun}. The code starts appearing in about a minute.
        </p>
      )}
      <ol>
        {stages.map((s, i) => (
          <li key={s.text} className={i < current ? 'done' : i === current ? 'now' : undefined}>
            <Icon
              name={i < current ? 'check' : i === current ? 'loader-circle' : 'circle'}
              size={14}
              className={i === current ? 'as-spin' : undefined}
            />
            {s.text.replace('{part}', noun === 'website' ? 'page' : 'screen')}
          </li>
        ))}
      </ol>
      {thought && (
        <p className="jk-think-now">
          <Icon name="sparkles" size={14} /> {thought}
        </p>
      )}
    </div>
  );
}

/** How wide "Computer" is drawn: a common laptop width, scaled down to fit the panel. */
const COMPUTER_WIDTH = 1280;

/**
 * The "Computer" preview: the site laid out at a real computer's width and scaled to fit, so a
 * narrow panel doesn't show the phone layout (a menu button instead of the links).
 */
function ComputerFrame({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = size && size.w < COMPUTER_WIDTH ? size.w / COMPUTER_WIDTH : 1;
  const width = size && scale === 1 ? size.w : COMPUTER_WIDTH;
  return (
    <div ref={box} className="apw-computer">
      {size && (
        <iframe
          className="apw-frame apw-dev"
          data-device="desktop"
          title={title}
          sandbox="allow-scripts allow-forms allow-modals"
          srcDoc={html}
          style={{
            width,
            height: size.h / scale,
            transform: scale === 1 ? undefined : `scale(${scale})`,
            transformOrigin: '0 0',
          }}
        />
      )}
    </div>
  );
}
