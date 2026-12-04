'use client';
import { useState } from 'react';
import type { Brief } from '@/lib/apps/plan';
import { THEMES, activeTheme, onColor, withTheme } from '@/lib/apps/themes';
import { Button, Icon } from '@/ui';

const QUICK = [
  'Use different colours',
  'Make it more playful',
  'Make it more professional',
  'Add a pricing page',
  'Keep it simpler',
];

/**
 * Jack's plan in plain words, for the person to check before anything is built. A live sketch shows
 * the look as they change it; ready-made looks are one tap; anything else they say in their words.
 */
export function PlanReview({
  brief,
  noun,
  busy,
  onChange,
  onBuild,
  onRevise,
}: {
  brief: Brief;
  noun: string;
  busy: boolean;
  onChange: (b: Brief) => void;
  onBuild: () => void;
  onRevise: (change: string) => Promise<boolean>;
}) {
  const [asking, setAsking] = useState(false);
  const [change, setChange] = useState('');
  const [updated, setUpdated] = useState('');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const phone = noun === 'mobile app';
  const [bg, main, second, ink] = brief.look.colors.map((c) => c.hex);
  const bgc = bg ?? '#ffffff';
  const mainc = main ?? '#4f46e5';
  const text = onColor(bgc);

  const setColor = (i: number, hex: string) =>
    onChange({
      ...brief,
      look: { ...brief.look, colors: brief.look.colors.map((c, j) => (j === i ? { ...c, hex } : c)) },
    });

  const send = (text: string, done?: () => void) => {
    if (!text.trim() || busy) return;
    void onRevise(text.trim()).then((ok) => {
      if (!ok) return;
      done?.();
      setUpdated(text.trim());
    });
  };

  const current = activeTheme(brief);

  return (
    <section className="apq" aria-label="Jack's plan">
      <header className="apq-head">
        <span className="apq-eyebrow">
          <Icon name="sparkles" size={14} /> Step 1 of 2 · Check Jack’s plan for your {noun}
        </span>
        <label className="apq-namebox">
          <input
            className="apq-name"
            aria-label="Name"
            value={brief.name}
            maxLength={60}
            onChange={(e) => onChange({ ...brief, name: e.target.value })}
          />
          <Icon name="pencil" size={16} />
        </label>
        <p className="apq-summary">{brief.summary}</p>
        <div className="apq-glance">
          <span>
            <Icon name="users" size={15} />
            <b>For</b> {brief.audience}
          </span>
          <span>
            <Icon name="arrow-right" size={15} />
            <b>Goal</b> {brief.goal}
          </span>
        </div>
      </header>

      <div className="apq-layout">
        <div className="apq-main">
          <div className="apq-card">
            <h3>
              <Icon name="layout-dashboard" size={16} /> {phone ? 'Screens' : 'Pages'}
            </h3>
            <ol className="apq-steps">
              {brief.pages.map((p, i) => (
                <li key={p.name}>
                  <span className="apq-num">{i + 1}</span>
                  <div>
                    <b>{p.name}</b>
                    <span>{p.what}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="apq-card">
            <h3>
              <Icon name="check" size={16} /> What people can do
            </h3>
            <ul className="apq-ticks">
              {brief.features.map((f) => (
                <li key={f}>
                  <Icon name="check" size={14} />
                  {f}
                </li>
              ))}
            </ul>
          </div>

          {brief.questions.length > 0 && (
            <div className="apq-card apq-q">
              <h3>
                <Icon name="wand-sparkles" size={16} /> Jack would love to know
              </h3>
              {brief.questions.map((q) => (
                <form
                  key={q}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const a = answers[q] ?? '';
                    send(`${q} ${a}`, () => setAnswers((m) => ({ ...m, [q]: '' })));
                  }}
                >
                  <label>{q}</label>
                  <div className="apq-answer">
                    <input
                      value={answers[q] ?? ''}
                      maxLength={200}
                      placeholder="Type your answer (or skip, Jack will use examples)"
                      onChange={(e) => setAnswers((m) => ({ ...m, [q]: e.target.value }))}
                    />
                    <Button variant="secondary" type="submit" disabled={busy || !(answers[q] ?? '').trim()}>
                      Send
                    </Button>
                  </div>
                </form>
              ))}
            </div>
          )}
        </div>

        <aside className="apq-side">
          <div className="apq-card">
            <h3>
              <Icon name="palette" size={16} /> How it will look
            </h3>
            <div
              className="apq-sketch"
              data-phone={phone}
              style={{ background: bgc, color: text }}
              aria-label="A small sketch of the look"
              role="img"
            >
              <div className="apq-sk-nav">
                <i style={{ background: mainc }} />
                <b>{brief.name || 'Your name'}</b>
                <span style={{ background: second ?? mainc }} />
                <span style={{ background: second ?? mainc }} />
              </div>
              <div className="apq-sk-hero">
                <strong style={{ color: ink && onColor(bgc) === '#14141a' ? ink : text }}>
                  {brief.name || 'Your name'}
                </strong>
                <em style={{ background: mainc, color: onColor(mainc) }}>Get started</em>
              </div>
              <div className="apq-sk-cards">
                <u style={{ background: second ?? mainc, opacity: 0.35 }} />
                <u style={{ background: mainc, opacity: 0.25 }} />
                <u style={{ background: second ?? mainc, opacity: 0.35 }} />
              </div>
            </div>
            <p className="apq-mood">
              {brief.look.mood}. {brief.look.style}.
            </p>
            <p className="apq-label">Pick a ready-made look</p>
            <div className="apq-themes" role="radiogroup" aria-label="Ready-made looks">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={current === t.id}
                  className="apq-theme"
                  onClick={() => onChange(withTheme(brief, t.id))}
                >
                  <span>
                    {t.colors.map(([n, h]) => (
                      <i key={n} style={{ background: h }} />
                    ))}
                  </span>
                  {t.name}
                </button>
              ))}
            </div>
            <details className="apq-fine">
              <summary>Fine-tune colours</summary>
              <div className="apq-colors">
                {brief.look.colors.map((c, i) => (
                  <label key={`${c.name}${i}`} className="apq-color">
                    <input
                      type="color"
                      value={c.hex}
                      aria-label={`${c.name} colour`}
                      onChange={(e) => setColor(i, e.target.value)}
                    />
                    <span>{c.name}</span>
                  </label>
                ))}
              </div>
            </details>
          </div>
        </aside>
      </div>

      {brief.assumptions.length > 0 && (
        <details className="apq-notes">
          <summary>Choices Jack made for you ({brief.assumptions.length})</summary>
          <ul>
            {brief.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </details>
      )}

      {asking && (
        <form
          className="apq-ask"
          onSubmit={(e) => {
            e.preventDefault();
            send(change, () => {
              setAsking(false);
              setChange('');
            });
          }}
        >
          <label htmlFor="apq-change">What should be different?</label>
          <div className="apq-quick">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setChange((c) => (c ? `${c}, ${q.toLowerCase()}` : q))}
              >
                {q}
              </button>
            ))}
          </div>
          <textarea
            id="apq-change"
            rows={3}
            maxLength={1500}
            autoFocus
            placeholder="Say it in your own words, e.g. make it greener and add a gallery page"
            value={change}
            onChange={(e) => setChange(e.target.value)}
          />
          <div className="apq-actions">
            <Button variant="ghost" onClick={() => setAsking(false)} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              icon="refresh-cw"
              type="submit"
              loading={busy}
              disabled={!change.trim()}
            >
              Update the plan
            </Button>
          </div>
        </form>
      )}

      {!asking && updated && (
        <p className="apq-updated" role="status">
          <Icon name="check" size={14} /> Plan updated:{' '}
          {updated.length > 90 ? `${updated.slice(0, 90)}…` : updated}
        </p>
      )}

      {!asking && (
        <div className="apq-bar">
          <span>Happy with it? Jack builds it in about a minute.</span>
          <div className="apq-actions">
            <Button variant="secondary" icon="pencil" onClick={() => setAsking(true)} disabled={busy}>
              Change something
            </Button>
            <Button variant="primary" icon="sparkles" onClick={onBuild} disabled={busy}>
              Looks good, build it
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
