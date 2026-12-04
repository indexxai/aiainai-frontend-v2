'use client';
import { useState } from 'react';
import type { Brief } from '@/lib/apps/plan';
import { Button, Icon } from '@/ui';

/**
 * Jack's plan in plain words, for the person to check before anything is built: what it is, who it
 * is for, the pages, what people can do, the look. Names and colours can be changed right here;
 * anything else, they say in their own words.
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
  const pages = noun === 'mobile app' ? 'Screens' : 'Pages';

  const setColor = (i: number, hex: string) =>
    onChange({
      ...brief,
      look: { ...brief.look, colors: brief.look.colors.map((c, j) => (j === i ? { ...c, hex } : c)) },
    });

  return (
    <section className="apq" aria-label="Jack's plan">
      <header className="apq-head">
        <span className="apq-eyebrow">
          <Icon name="list-checks" size={14} /> Jack’s plan for your {noun}
        </span>
        <input
          className="apq-name"
          aria-label="Name"
          value={brief.name}
          maxLength={60}
          onChange={(e) => onChange({ ...brief, name: e.target.value })}
        />
        <p className="apq-summary">{brief.summary}</p>
      </header>

      <div className="apq-grid">
        <div className="apq-card">
          <h3>Who it is for</h3>
          <p>{brief.audience}</p>
          <h3>What people should do</h3>
          <p>{brief.goal}</p>
        </div>
        <div className="apq-card">
          <h3>{pages}</h3>
          <ul className="apq-list">
            {brief.pages.map((p) => (
              <li key={p.name}>
                <b>{p.name}</b>
                <span>{p.what}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="apq-card">
          <h3>What people can do</h3>
          <ul className="apq-ticks">
            {brief.features.map((f) => (
              <li key={f}>
                <Icon name="check" size={14} />
                {f}
              </li>
            ))}
          </ul>
        </div>
        <div className="apq-card">
          <h3>How it will look</h3>
          <p>
            {brief.look.mood}. {brief.look.style}.
          </p>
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
        </div>
      </div>

      {(brief.assumptions.length > 0 || brief.questions.length > 0) && (
        <div className="apq-notes">
          {brief.assumptions.length > 0 && (
            <div>
              <h3>Choices Jack made for you</h3>
              <ul>
                {brief.assumptions.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </div>
          )}
          {brief.questions.length > 0 && (
            <div>
              <h3>Jack would love to know</h3>
              <ul>
                {brief.questions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
              <p className="apq-hint">Not sure yet? Jack uses believable examples you can replace later.</p>
            </div>
          )}
        </div>
      )}

      {asking && (
        <form
          className="apq-ask"
          onSubmit={(e) => {
            e.preventDefault();
            const text = change.trim();
            if (!text || busy) return;
            void onRevise(text).then((ok) => {
              if (!ok) return;
              setAsking(false);
              setChange('');
              setUpdated(text);
            });
          }}
        >
          <label htmlFor="apq-change">What should be different?</label>
          <textarea
            id="apq-change"
            rows={3}
            maxLength={1500}
            autoFocus
            placeholder="e.g. make it more playful, add a gallery page, use green instead"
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
        <div className="apq-actions">
          <Button variant="secondary" icon="pencil" onClick={() => setAsking(true)} disabled={busy}>
            Change something
          </Button>
          <Button variant="primary" icon="sparkles" onClick={onBuild} disabled={busy}>
            Looks good, build it
          </Button>
        </div>
      )}
    </section>
  );
}
