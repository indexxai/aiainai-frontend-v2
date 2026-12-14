'use client';
import { useJack } from '@/lib/assistant';
import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Icon, cx } from '@/ui';
import type { IconName } from '@/ui/icons';
import type { ChatMessage } from '@/lib/chat/client';
import type { Live } from '@/lib/chat/useChatThread';
import { Markdown } from './Markdown';
import { PlanCards } from './JackPlan';
import { AskJack } from './AskJack';
import type { PictureToChange } from './ChatPictures';
import { AgentAvatar } from '@/components/jack/AgentAvatar';
import { KIND_ICON, fileUrl } from '@/lib/files/files';
import { JACKS } from '@/lib/jack';
import { useSpace } from '@/lib/space-context';
import { planText } from '@/lib/plan-names';

export interface AnswerActions {
  latest: boolean;
  busy: boolean;
  onRegenerate: (model?: string) => void;
  onContinue: () => void;
  onFeedback: (v: 'up' | 'down' | null) => void;
  /** Forget something Jack remembered from the message before this answer. */
  onForget?: (memoryId: string) => void;
  /** A purchase, email or event Jack asked about was approved or rejected. */
  onActionChanged?: () => void;
  /** A picture's Change button: ask what to change in the composer. */
  onChangePicture?: (p: PictureToChange) => void;
  /** Ask Jack: send a follow-up about this answer now. */
  onAsk?: (text: string) => void;
  /** Ask Jack: put a follow-up in the message box to finish. */
  onDraft?: (text: string) => void;
  /** When plan credits come back, for the "not enough credits" card. */
  resetsOn?: string;
}

/** An icon under a message, with its name in a tooltip above it on hover or keyboard focus. */
function ActionButton({
  icon,
  label,
  pressed,
  disabled,
  onClick,
}: {
  icon: IconName;
  label: string;
  pressed?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className="as-iconbtn sm ch-act"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
      <span className="ch-tip" aria-hidden="true">
        {label}
      </span>
    </button>
  );
}

function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <ActionButton
      icon={done ? 'check' : 'copy'}
      label={done ? 'Copied' : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        } catch {
          // clipboard blocked; nothing to do
        }
      }}
    />
  );
}

export function UserMessage({ m }: { m: ChatMessage }) {
  return (
    <div className="ch-user">
      {m.changeOf && (
        <div className="ch-change-of">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={m.changeOf.thumbUrl} alt="" />
          <span>Change picture {m.changeOf.index + 1}</span>
        </div>
      )}
      {m.attachments.length > 0 && (
        <ul className="ch-files" aria-label="Attached files">
          {m.attachments.map((f) => (
            <li key={f.id}>
              <a
                className="as-file"
                href={fileUrl(f.id)}
                target="_blank"
                rel="noreferrer"
                title={`Open ${f.name}`}
              >
                <Icon name={KIND_ICON[f.kind]} size={16} />
                <span className="name">{f.name}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
      {m.content && <div className="ch-bubble">{m.content}</div>}
      <div className="ch-actions end">
        <CopyButton text={m.content} label="Copy message" />
      </div>
    </div>
  );
}

/** Answer header (v2): this space's Jack, the model that wrote it, whether Auto chose, and what it cost. */
function AnswerHead({ m, live }: { m: ChatMessage; live: Live | null }) {
  const name = live?.modelName ?? m.modelName;
  const auto = live ? live.auto : m.auto;
  const streaming = m.status === 'streaming';
  const space = useSpace();
  const jack = useJack(space);
  const lead = streaming
    ? name
      ? `Writing with ${name}`
      : m.plan.length
        ? 'Writing…'
        : 'Thinking…'
    : m.status === 'failed'
      ? name && m.content
        ? `Started with ${name}`
        : name
          ? `Tried ${name}`
          : 'Not sent'
      : name;
  return (
    <div className="ch-head">
      <AgentAvatar captain size={24} className="ch-jack" />
      <b>{jack.title}</b>
      {lead && <span className="dot">{lead}</span>}
      {name && auto && <span className="dot">chosen by Auto</span>}
      {m.status === 'complete' && m.credits > 0 && (
        <span className="dot">
          {m.credits} {m.credits === 1 ? 'credit' : 'credits'}
        </span>
      )}
    </div>
  );
}

export function AnswerMessage({
  m,
  live,
  actions,
}: {
  m: ChatMessage;
  live: Live | null;
  actions: AnswerActions;
}) {
  const jack = useJack();
  const streaming = m.status === 'streaming';
  return (
    <div className={cx('ch-answer', streaming && 'streaming')} aria-busy={streaming || undefined}>
      <AnswerHead m={m} live={live} />
      {m.plan.length > 0 && (
        <PlanCards
          steps={m.plan}
          onActionChanged={actions.onActionChanged}
          onChangePicture={actions.onChangePicture}
          since={m.createdAt}
        />
      )}
      {m.content ? (
        <Markdown text={m.content} />
      ) : (
        streaming && (
          <div className="ch-typing" aria-label="Writing">
            <i />
            <i />
            <i />
          </div>
        )
      )}

      {m.learned.length > 0 && (
        <div className="ch-learned">
          <Icon name="brain" size={14} />
          <span>
            {jack.name} remembered:{' '}
            {m.learned.map((l, i) => (
              <span key={l.id}>
                {i > 0 && ' · '}
                {l.text}{' '}
                <button type="button" className="ch-forget" onClick={() => actions.onForget?.(l.id)}>
                  Forget<span className="sr-only"> “{l.text}”</span>
                </button>
              </span>
            ))}
          </span>
          <Link href="/memory" className="ch-forget">
            Memory
          </Link>
        </div>
      )}

      {m.status === 'complete' && (
        <div className="ch-actions">
          <CopyButton text={m.content} label="Copy answer" />
          <ActionButton
            icon="thumbs-up"
            label="Good answer"
            pressed={m.feedback === 'up'}
            onClick={() => actions.onFeedback(m.feedback === 'up' ? null : 'up')}
          />
          <ActionButton
            icon="thumbs-down"
            label="Bad answer"
            pressed={m.feedback === 'down'}
            onClick={() => actions.onFeedback(m.feedback === 'down' ? null : 'down')}
          />
          {actions.latest && (
            <ActionButton
              icon="rotate-ccw"
              label="Regenerate"
              disabled={actions.busy}
              onClick={() => actions.onRegenerate()}
            />
          )}
          {actions.latest && (
            <AskJack
              m={m}
              busy={actions.busy}
              actions={{
                onAsk: (text) => actions.onAsk?.(text),
                onDraft: (text) => actions.onDraft?.(text),
                onChangePicture: actions.onChangePicture,
              }}
            />
          )}
        </div>
      )}

      {m.status === 'stopped' && (
        <div className="ch-card">
          <Icon name="circle-pause" size={18} className="ch-card-ic" />
          <p className="ch-card-txt">
            {m.credits > 0
              ? `You stopped this answer. It used ${m.credits} ${m.credits === 1 ? 'credit' : 'credits'}.`
              : 'You stopped this answer before it started. No credits were used.'}
          </p>
          {actions.latest && (
            <span className="ch-card-btns">
              {m.content && (
                <Button size="sm" icon="play" disabled={actions.busy} onClick={actions.onContinue}>
                  Continue
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                icon="rotate-ccw"
                disabled={actions.busy}
                onClick={() => actions.onRegenerate()}
              >
                Regenerate
              </Button>
            </span>
          )}
        </div>
      )}

      {m.status === 'failed' && <FailedCard m={m} actions={actions} />}
    </div>
  );
}

function FailedCard({ m, actions }: { m: ChatMessage; actions: AnswerActions }) {
  const code = m.error?.code ?? 'service_unavailable';
  if (code === 'insufficient_credits') {
    return (
      <div className="ch-card error">
        <span className="ch-card-badge">
          <Icon name="zap" size={16} />
        </span>
        <div className="ch-card-body">
          <div className="ch-card-title">
            Not enough credits <Badge icon={false}>Usage limit reached</Badge>
          </div>
          <p className="ch-card-txt">
            This answer needs more credits than you have left. Top up
            {actions.resetsOn ? `, or wait until your credits reset on ${actions.resetsOn}` : ''}.
          </p>
        </div>
        <Link href="/settings/billing" className="as-btn primary sm">
          Top up
        </Link>
      </div>
    );
  }
  if (code === 'upgrade_required') {
    return (
      <div className="ch-card error">
        <span className="ch-card-badge">
          <Icon name="lock" size={16} />
        </span>
        <div className="ch-card-body">
          <div className="ch-card-title">{planText(m.error?.message) ?? 'This model is on Jack Plus'}</div>
          <p className="ch-card-txt">Upgrade to use it, or answer with Auto instead.</p>
        </div>
        <span className="ch-card-btns">
          {actions.latest && (
            <Button
              size="sm"
              variant="ghost"
              disabled={actions.busy}
              onClick={() => actions.onRegenerate('auto')}
            >
              Use Auto
            </Button>
          )}
          <Link href="/settings/billing/plans" className="as-btn primary sm">
            Upgrade
          </Link>
        </span>
      </div>
    );
  }
  return (
    <div className="ch-card error">
      <span className="ch-card-badge danger">
        <Icon name="circle-alert" size={16} />
      </span>
      <div className="ch-card-body">
        <div className="ch-card-title">
          The answer didn’t finish{' '}
          <Badge tone="danger" icon={false}>
            Failed
          </Badge>
        </div>
        <p className="ch-card-txt">
          {planText(m.error?.message) ?? 'Something went wrong. No credits were charged.'}
        </p>
      </div>
      {actions.latest && (
        <Button size="sm" icon="rotate-ccw" disabled={actions.busy} onClick={() => actions.onRegenerate()}>
          Retry
        </Button>
      )}
    </div>
  );
}
