'use client';
import { useJack } from '@/lib/assistant';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Banner } from '@/ui';
import { Composer } from '@/components/composer/Composer';
import { useShellCrumbs } from '@/components/shell/crumbs';
import type { ChatDetail } from '@/lib/chat/client';
import { useChatThread } from '@/lib/chat/useChatThread';
import { takeDraft } from '@/lib/draft';
import { AUTO, nameOf, type ModelMenu } from '@/lib/models';
import { PlanPanel, planStatus } from './JackPlan';
import { AnswerMessage, UserMessage } from './MessageView';
import type { PictureToChange } from './ChatPictures';
import { Icon, cx } from '@/ui';
import { api } from '@/lib/api/client';
import './chat.css';

const NEAR_BOTTOM_PX = 160;
/** Kept in this browser so Jack's plan panel stays open (or closed) from one chat to the next. */
export const PLAN_KEY = 'aiainai-plan-open';

/** One conversation: messages, the streaming answer, and the follow-up box. */
export function ChatThread({
  detail,
  menu,
  resetsOn,
}: {
  detail: ChatDetail;
  menu: ModelMenu;
  resetsOn?: string;
}) {
  const jack = useJack();
  const router = useRouter();
  const pathname = usePathname();
  const thread = useChatThread(detail, () => router.refresh());
  const { state, running } = thread;
  const usable = (key: string) => key === AUTO || menu.models.some((m) => m.key === key && !m.locked);
  const [model, setModel] = useState(usable(detail.chat.model) ? detail.chat.model : menu.selected);
  const scroller = useRef<HTMLDivElement>(null);
  // Apps Jack may use in this chat (Connectors chip); saved on the chat.
  const [appsOff, setAppsOff] = useState<string[]>(detail.chat.appsOff ?? []);
  const stick = useRef(true);
  // A picture whose Change button was pressed: the next message says what to change in it.
  const [changing, setChanging] = useState<PictureToChange | null>(null);
  const [focusKey, setFocusKey] = useState(0);
  // The message box's text, so Ask Jack can start a message for the person to finish.
  const [draftText, setDraftText] = useState('');

  // Jack's plan (the panel on the right): closed until the person opens it; remembered here.
  const [planOpen, setPlanOpen] = useState(false);
  const setPlanSaved = (v: boolean) => {
    setPlanOpen(v);
    try {
      localStorage.setItem(PLAN_KEY, v ? 'open' : 'closed');
    } catch {
      // storage blocked: still opens and closes for this visit
    }
  };
  useEffect(() => {
    // Read after the first render (the server can't see this browser's choice).
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem(PLAN_KEY) === 'open') setPlanOpen(true);
    } catch {
      // storage blocked: the panel starts closed
    }
  }, []);
  const status = planStatus(state.messages, state.live?.modelName ?? null);
  const planButton = useMemo(
    () => (
      <button
        type="button"
        className={cx('as-iconbtn ct-plan-btn', planOpen && 'on')}
        aria-pressed={planOpen}
        aria-label={`${planOpen ? 'Hide' : 'Show'} ${jack.name}’s plan${status === 'working' ? ` (${jack.name} is working)` : status === 'waiting' ? ' (waiting for your OK)' : ''}`}
        data-tip={`${planOpen ? 'Hide' : 'Show'} ${jack.name}’s plan`}
        onClick={() => {
          setPlanOpen(!planOpen);
          try {
            localStorage.setItem(PLAN_KEY, planOpen ? 'closed' : 'open');
          } catch {
            // storage blocked
          }
        }}
      >
        <Icon name="panel-left" size={20} className="ct-plan-ic" />
        {!planOpen && status !== 'ready' && <span className={cx('ct-plan-dot', status)} aria-hidden />}
      </button>
    ),
    [planOpen, status, jack.name],
  );

  // In a project: Projects / the project / this chat, and back goes to the project.
  const project = detail.project;
  useShellCrumbs({
    actions: planButton,
    path: pathname,
    items: project
      ? [
          { label: 'Projects', href: '/projects' },
          { label: project.name, href: `/projects/${project.id}` },
          { label: state.chat.title },
        ]
      : [{ label: `${jack.name}`, href: '/' }, { label: state.chat.title }],
    back: project ? `/projects/${project.id}` : '/',
  });

  // A first message handed over from Home or the new-chat screen.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const draft = takeDraft(detail.chat.id);
    if (draft) void thread.send(draft.text, draft.model, draft.files ?? []);
    // run once for this chat
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Follow the answer as it is written, unless the person scrolled up to read.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [state.messages]);

  const lastId = state.messages[state.messages.length - 1]?.id;
  const lastAnswer = [...state.messages].reverse().find((m) => m.role === 'assistant');
  const outOfCredits = lastAnswer?.status === 'failed' && lastAnswer.error?.code === 'insufficient_credits';

  return (
    <div className="ct-wrap">
      <div className="ct">
        <div
          className="ct-scroll"
          ref={scroller}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
          }}
        >
          <div className="ct-col ct-messages" role="log" aria-live="polite" aria-relevant="additions">
            {state.messages.length === 0 && !running && (
              <p className="ct-empty">Tell {jack.name} what you need to start this conversation.</p>
            )}
            {state.messages.map((m) =>
              m.role === 'user' ? (
                <UserMessage key={m.id} m={m} />
              ) : (
                <AnswerMessage
                  key={m.id}
                  m={m}
                  live={state.live?.messageId === m.id ? state.live : null}
                  actions={{
                    latest: m.id === lastId,
                    busy: running,
                    resetsOn,
                    onRegenerate: (key) => {
                      if (key) setModel(key);
                      stick.current = true;
                      void thread.regenerate(m.id, key ?? (usable(model) ? model : undefined));
                    },
                    onContinue: () => {
                      stick.current = true;
                      void thread.continueAnswer(m.id);
                    },
                    onFeedback: (v) => void thread.feedback(m.id, v),
                    onForget: (memoryId) => void thread.forget(m.id, memoryId),
                    onActionChanged: () => void thread.refreshPlans(),
                    onChangePicture: (p) => {
                      setChanging(p);
                      setFocusKey((k) => k + 1);
                    },
                    onAsk: (text) => {
                      if (running) return;
                      stick.current = true;
                      void thread.send(text, model, []);
                    },
                    onDraft: (text) => {
                      // Keep anything already typed; add the start of the new message after it.
                      if (text) setDraftText((cur) => (cur.trim() ? `${cur.trimEnd()}\n${text}` : text));
                      setFocusKey((k) => k + 1);
                    },
                  }}
                />
              ),
            )}
          </div>
        </div>

        <div className="ct-bottom">
          <div className="ct-col">
            {state.notice && (
              <Banner tone="danger" onDismiss={thread.dismissNotice}>
                {state.notice.message}
              </Banner>
            )}
            <Composer
              menu={menu}
              model={model}
              onModelChange={setModel}
              rows={1}
              placeholder={
                outOfCredits
                  ? 'You’re out of credits'
                  : running
                    ? `${jack.name} is answering…`
                    : changing
                      ? 'What should change? For example: make the background white'
                      : `Reply to ${jack.name}…`
              }
              focusKey={focusKey}
              text={draftText}
              onTextChange={setDraftText}
              above={
                changing && (
                  <div className="ct-changing">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={changing.thumbUrl} alt="" />
                    <span className="ct-changing-text">
                      <span className="ct-changing-title">Changing picture {changing.number}</span>
                      <span className="ct-changing-hint">
                        Say what to change. {jack.name} keeps the rest the same.
                      </span>
                    </span>
                    <button
                      type="button"
                      className="ct-changing-x"
                      aria-label="Don’t change this picture"
                      onClick={() => setChanging(null)}
                    >
                      <Icon name="x" size={14} />
                    </button>
                  </div>
                )
              }
              label="Message"
              running={running}
              onStop={thread.stop}
              attachments
              apps={{
                off: appsOff,
                onChange: (off) => {
                  setAppsOff(off);
                  void api.PATCH('/api/chats/{id}', {
                    params: { path: { id: detail.chat.id } },
                    body: { appsOff: off },
                  });
                },
              }}
              onSend={(text, files) => {
                if (running) return false;
                // Changing a picture needs words saying what to change.
                if (changing && !text.trim()) return false;
                stick.current = true;
                void thread.send(text, model, files, changing ?? undefined);
                setChanging(null);
              }}
            />
            <p className="ct-note">
              {outOfCredits
                ? 'You can still read and copy this chat.'
                : `${model === AUTO ? 'Auto picks the model for each message' : `${nameOf(menu, model)} answers your next message`}. Answers can be wrong — check important facts.`}
            </p>
          </div>
        </div>
      </div>
      {planOpen && (
        <PlanPanel
          messages={state.messages}
          liveModel={state.live?.modelName ?? null}
          onClose={() => setPlanSaved(false)}
        />
      )}
    </div>
  );
}
