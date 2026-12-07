'use client';
import type { ReactNode } from 'react';
import { useRef, useState } from 'react';
import type { Brief } from '@/lib/apps/plan';
import { FEELINGS, activeFeeling, withFeeling } from '@/lib/apps/themes';
import { Icon } from '@/ui';

type Field = 'name' | 'audience' | 'pages' | 'sections';

/**
 * Step 2 of the design: Jack says back what he understood, in four short rows with a Change link
 * each, then lets the person pick a feeling. Anything else they can say in their own words.
 */
export function PlanReview({
  brief,
  noun,
  idea,
  busy,
  onChange,
  onBuild,
  onRevise,
  onStartOver,
  short,
  cost,
}: {
  brief: Brief;
  noun: string;
  idea: string;
  busy: boolean;
  onChange: (b: Brief) => void;
  onBuild: () => void;
  onRevise: (change: string) => Promise<boolean>;
  onStartOver: () => void;
  /** Not enough credits to build this: the card that says so, shown above the buttons. */
  short?: ReactNode;
  /** About what building costs, when there aren't enough credits for it. */
  cost?: number;
}) {
  const [editing, setEditing] = useState<Field | null>(null);
  const [draft, setDraft] = useState('');
  const [say, setSay] = useState('');
  const [updated, setUpdated] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const feelings = useRef<HTMLDivElement>(null);
  const feeling = activeFeeling(brief);
  const feelingLabel = FEELINGS.find((f) => f.id === feeling)?.label ?? brief.look.mood;
  const pages = brief.pages.map((p) => p.name).join(', ');
  const typeLabel = brief.look.fonts
    ? {
        serif: 'classic serif type',
        sans: 'clean modern type',
        rounded: 'soft rounded type',
        mono: 'techy mono type',
      }[brief.look.fonts]
    : undefined;
  const topLabel = brief.look.layout
    ? {
        split: 'headline beside a picture',
        center: 'centred headline',
        'left-visual': 'picture on the left',
        poster: 'big poster headline',
      }[brief.look.layout]
    : undefined;
  const sections = (brief.sections ?? [])
    .filter((s) => brief.pages.some((p) => p.name.toLowerCase() === s.page.toLowerCase()))
    .map((s) => `${s.page}: ${s.blocks.join(', ')}`)
    .join('  ·  ');

  const rows: { key: Field | 'look'; label: string; value: string }[] = [
    { key: 'name', label: 'Making', value: `A ${noun} called ${brief.name}` },
    { key: 'audience', label: 'For', value: brief.audience },
    { key: 'pages', label: noun === 'mobile app' ? 'Screens' : 'Pages', value: pages },
    ...(sections ? [{ key: 'sections' as const, label: 'Inside', value: sections }] : []),
    { key: 'look', label: 'Look', value: [feelingLabel, typeLabel, topLabel].filter(Boolean).join(' · ') },
  ];

  const startEdit = (key: Field | 'look') => {
    if (key === 'look') return feelings.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setEditing(key);
    setDraft(key === 'name' ? brief.name : key === 'audience' ? brief.audience : pages);
  };
  const saveEdit = () => {
    const v = draft.trim();
    if (v && editing === 'name') onChange({ ...brief, name: v.slice(0, 60) });
    if (v && editing === 'audience') onChange({ ...brief, audience: v.slice(0, 300) });
    if (v && editing === 'pages') {
      const typed = v
        .split(/\s*(?:,|&|\+|;|\band\b)\s*/i)
        .map((x) => x.trim().replace(/\s+(?:pages?|screens?)$/i, ''))
        .filter(Boolean);
      const names = typed
        .filter((n, k) => typed.findIndex((m) => m.toLowerCase() === n.toLowerCase()) === k)
        .slice(0, 8);
      if (names.length)
        onChange({
          ...brief,
          sections: names.map((n) => ({
            page: n.slice(0, 40),
            blocks: brief.sections?.find((s) => s.page.toLowerCase() === n.toLowerCase())?.blocks ?? [
              'Content for this page',
            ],
          })),
          pages: names.map((n) => ({
            name: n.slice(0, 60),
            what:
              brief.pages.find((p) => p.name.toLowerCase() === n.toLowerCase())?.what ??
              `The ${n.toLowerCase()} ${noun === 'mobile app' ? 'screen' : 'page'}`,
          })),
        });
    }
    setEditing(null);
  };

  const send = (text: string, done?: () => void) => {
    if (!text.trim() || busy) return;
    void onRevise(text.trim()).then((ok) => {
      if (!ok) return;
      done?.();
      setUpdated(text.trim());
    });
  };

  return (
    <section className="jk-start" aria-label="What Jack understood">
      {idea && <div className="jk-you">{idea.length > 300 ? `${idea.slice(0, 300)}…` : idea}</div>}

      <div className="jk-say">
        <span className="jk-avatar" aria-hidden="true">
          J
        </span>
        <p>Got it. Before I build, here is what I understood. Tell me if anything is wrong.</p>
      </div>

      <dl className="jk-rows">
        {rows.map((r) => (
          <div key={r.key} className="jk-row">
            <div className="jk-row-main">
              <dt>{r.label}</dt>
              {editing === r.key ? (
                <form
                  className="jk-edit"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit();
                  }}
                >
                  <input
                    autoFocus
                    aria-label={r.label}
                    value={draft}
                    maxLength={r.key === 'audience' ? 300 : 160}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
                  />
                  <button type="submit" className="jk-pill jk-pill-sm">
                    Save
                  </button>
                </form>
              ) : (
                <dd>{r.value}</dd>
              )}
            </div>
            {editing !== r.key && r.key !== 'sections' && (
              <button type="button" className="jk-link" onClick={() => startEdit(r.key)}>
                Change
              </button>
            )}
          </div>
        ))}
      </dl>

      {brief.questions.map((q) => (
        <div key={q} className="jk-say">
          <span className="jk-avatar" aria-hidden="true">
            J
          </span>
          <form
            className="jk-ask"
            onSubmit={(e) => {
              e.preventDefault();
              send(`${q} ${answers[q] ?? ''}`, () => setAnswers((m) => ({ ...m, [q]: '' })));
            }}
          >
            <p>{q}</p>
            <div className="jk-inline">
              <input
                value={answers[q] ?? ''}
                maxLength={200}
                aria-label={q}
                placeholder="Type your answer, or skip and I will use examples"
                onChange={(e) => setAnswers((m) => ({ ...m, [q]: e.target.value }))}
              />
              <button
                type="submit"
                className="jk-pill jk-pill-sm"
                disabled={busy || !(answers[q] ?? '').trim()}
              >
                Send
              </button>
            </div>
          </form>
        </div>
      ))}

      <div className="jk-say" ref={feelings}>
        <span className="jk-avatar" aria-hidden="true">
          J
        </span>
        <p>Pick the feeling you want. You can change it later.</p>
      </div>
      <div className="jk-chips" role="radiogroup" aria-label="Feeling">
        {FEELINGS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={feeling === f.id}
            className="jk-chip"
            onClick={() => onChange(withFeeling(brief, f.id))}
          >
            <i style={{ background: f.dot }} />
            {f.label}
          </button>
        ))}
      </div>

      {updated && (
        <p className="jk-updated" role="status">
          <Icon name="check" size={14} /> Updated:{' '}
          {updated.length > 90 ? `${updated.slice(0, 90)}…` : updated}
        </p>
      )}

      {short}
      <div className="jk-actions">
        <button type="button" className="jk-pill jk-pill-main" onClick={onBuild} disabled={busy || !!short}>
          {short && cost
            ? `Build my ${noun} · needs about ${cost.toLocaleString('en-US')} credits`
            : `Looks right, build my ${noun}`}
          {!short && <Icon name="arrow-right" size={18} />}
        </button>
        <button type="button" className="jk-pill" onClick={onStartOver} disabled={busy}>
          Start over
        </button>
      </div>

      <form
        className="jk-tell"
        onSubmit={(e) => {
          e.preventDefault();
          send(say, () => setSay(''));
        }}
      >
        <input
          aria-label="Tell Jack what to change"
          value={say}
          maxLength={1500}
          disabled={busy}
          placeholder={
            busy
              ? 'Jack is updating the plan…'
              : 'Something else? Tell Jack in your own words, e.g. add a gallery page'
          }
          onChange={(e) => setSay(e.target.value)}
        />
        <button type="submit" className="jk-pill jk-pill-sm" disabled={busy || !say.trim()}>
          Update
        </button>
      </form>
    </section>
  );
}
