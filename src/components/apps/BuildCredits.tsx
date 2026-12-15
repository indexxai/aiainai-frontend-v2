'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, type Schemas } from '@/lib/api/client';
import { BuyPlanDialog, type PlanOffer } from '@/components/billing/BuyPlanDialog';
import { PACKS, PLANS, startCheckout, usd, type PlanKey } from '@/components/billing/checkout';
import { Banner, Icon } from '@/ui';

type Estimate = Schemas['AppEstimateDto'];
type Summary = Schemas['BillingSummaryDto'];

const n = (x: number) => x.toLocaleString('en-US');

/** What building costs here, and what the account has and can buy. Refreshed after each build. */
export function useBuildCredits(appId: string) {
  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [billing, setBilling] = useState<Summary | null>(null);
  const refresh = useCallback(async () => {
    const [e, b] = await Promise.all([
      api.GET('/api/apps/{id}/estimate', { params: { path: { id: appId } } }),
      api.GET('/api/billing/summary'),
    ]);
    if (e.data) setEstimate(e.data);
    if (b.data) setBilling(b.data);
  }, [appId]);
  useEffect(() => {
    // Loading on arrival is the point of this hook.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);
  return { estimate, billing, refresh };
}

/** The smallest pack that covers what's missing (the biggest when nothing does). */
function packFor(missing: number) {
  return PACKS.find((p) => p.credits >= missing) ?? PACKS[PACKS.length - 1]!;
}

/**
 * "Not enough credits" for a build, a paused build or a change: how far off it is, and the ways
 * forward — the next plan (paid once), a credit pack that covers it, or a smaller build.
 * Paying comes back to this project.
 */
export function CreditsShort({
  appId,
  noun,
  needed,
  balance,
  billing,
  title,
  text,
  variant = 'card',
  smaller,
  onOwned,
}: {
  appId: string;
  noun: string;
  needed: number;
  balance: number;
  billing: Summary | null;
  title: string;
  text: string;
  /** card: the plan step · stack: the chat column · inline: under the message box */
  variant?: 'card' | 'stack' | 'inline';
  smaller?: { label: string; credits: number; onClick: () => void };
  onOwned?: (message: string) => void;
}) {
  const [confirm, setConfirm] = useState<PlanOffer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const returnTo = `/apps/${appId}`;
  const offers = billing?.offers ?? [];
  // What adds credits now: Power for the time left when on Plus, else a month of Plus.
  // (Paying for more time on the same plan adds none today, so it isn't offered here.)
  const plan =
    offers.find((o) => o.kind === 'upgrade') ??
    offers.find((o) => o.kind === 'buy' && o.plan === 'pro' && o.interval === 'month');
  const current = (billing?.plan.key ?? 'free') as PlanKey;
  const pack = packFor(Math.max(1, needed - balance));
  const off = billing?.payments === 'off';

  const topUp = async () => {
    setBusy(true);
    setError(null);
    const r = await startCheckout({ kind: 'topup', pack: pack.id }, false, returnTo);
    if (r.kind === 'left') return;
    if (r.kind === 'open') return window.location.assign(r.url);
    setBusy(false);
    setError(r.message);
  };

  const planLabel = plan
    ? plan.kind === 'upgrade'
      ? `Upgrade to ${PLANS[plan.plan].short} for ${usd(plan.cents)}`
      : `Get ${PLANS[plan.plan].short} for ${usd(plan.cents)}`
    : '';
  const planNote = plan
    ? `${n(plan.credits)} credits now${needed > 0 ? `: this ${noun} and about ${Math.max(0, Math.floor(plan.credits / needed) - 1)} more like it` : ''}, then ${n(plan.monthlyCredits)} every month. Doesn’t renew by itself.`
    : '';
  const pct = needed > 0 ? Math.min(100, Math.round((balance / needed) * 100)) : 0;

  const dialog = (
    <BuyPlanDialog
      offer={confirm}
      provider={billing?.checkoutProvider}
      offers={offers}
      current={current}
      spendable={balance}
      returnTo={returnTo}
      backTo={noun}
      onPick={setConfirm}
      onOwned={(m) => onOwned?.(m)}
    />
  );

  if (variant === 'inline')
    return (
      <div className="cr-inline" role="status">
        <div className="cr-inline-head">
          <Icon name="zap" size={16} />
          <span>
            <b>{title}</b> {text}
          </span>
        </div>
        <div className="cr-btns">
          {plan && (
            <button
              type="button"
              className="jk-pill jk-pill-main jk-pill-sm"
              disabled={off}
              onClick={() => setConfirm(plan)}
            >
              {planLabel}
            </button>
          )}
          <button
            type="button"
            className="jk-pill jk-pill-sm"
            disabled={off || busy}
            onClick={() => void topUp()}
          >
            Add {n(pack.credits)} credits for {pack.price}
          </button>
        </div>
        {error && <Banner tone="warning">{error}</Banner>}
        {dialog}
      </div>
    );

  if (variant === 'stack')
    return (
      <section className="cr-stack" aria-label={title}>
        <span className="cr-badge">
          <Icon name="circle-pause" size={14} /> Paused · {n(balance)} credits left
        </span>
        <h3>{title}</h3>
        <p>{text}</p>
        <div className="cr-col">
          {plan && (
            <button
              type="button"
              className="jk-pill jk-pill-main"
              disabled={off}
              onClick={() => setConfirm(plan)}
            >
              {planLabel} · {n(plan.credits)} credits
            </button>
          )}
          <button type="button" className="jk-pill" disabled={off || busy} onClick={() => void topUp()}>
            Add {n(pack.credits)} credits for {pack.price}
          </button>
        </div>
        {off && <p className="cr-small">Payments are paused for a moment. Please try again later.</p>}
        {error && <Banner tone="warning">{error}</Banner>}
        {dialog}
      </section>
    );

  return (
    <section className="cr-card" aria-labelledby="cr-title">
      <div className="cr-head">
        <span className="cr-ic" aria-hidden="true">
          <Icon name="zap" size={18} />
        </span>
        <div>
          <h3 id="cr-title">{title}</h3>
          <p>{text}</p>
        </div>
      </div>
      <div className="cr-meter">
        <div
          className="cr-bar"
          role="meter"
          aria-label="Credits you have, against what this needs"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <i style={{ width: `${pct}%` }} />
        </div>
        <div className="cr-meter-row">
          <span>You have {n(balance)}</span>
          <span>About {n(needed)} needed</span>
        </div>
      </div>
      <div className="cr-options">
        {plan && (
          <div className="cr-opt main">
            <b>{PLANS[plan.plan].name}</b>
            <span className="cr-price">
              {usd(plan.cents)} <small>{plan.kind === 'upgrade' ? 'for the time left' : 'for a month'}</small>
            </span>
            <span className="cr-note">{planNote}</span>
            <button
              type="button"
              className="jk-pill jk-pill-main"
              disabled={off}
              onClick={() => setConfirm(plan)}
            >
              {plan.kind === 'upgrade' ? 'Upgrade' : `Get ${PLANS[plan.plan].short}`}
            </button>
          </div>
        )}
        <div className="cr-opt">
          <b>Add credits</b>
          <span className="cr-price">
            {pack.price} <small>once</small>
          </span>
          <span className="cr-note">
            {n(pack.credits)} credits.{' '}
            {pack.credits + balance >= needed ? `Enough for this ${noun}.` : 'A start.'} They never expire.
          </span>
          <button type="button" className="jk-pill" disabled={off || busy} onClick={() => void topUp()}>
            Add {n(pack.credits)} credits
          </button>
        </div>
        {smaller && (
          <div className="cr-opt">
            <b>Make it smaller</b>
            <span className="cr-price">
              ~{n(smaller.credits)} <small>credits</small>
            </span>
            <span className="cr-note">{smaller.label}</span>
            <button type="button" className="jk-pill" onClick={smaller.onClick}>
              {smaller.credits <= balance ? 'Use the smaller plan' : 'Make it smaller'}
            </button>
          </div>
        )}
      </div>
      {off && <p className="cr-small">Payments are paused for a moment. Please try again later.</p>}
      {error && <Banner tone="warning">{error}</Banner>}
      <p className="cr-small">
        After paying you come straight back here.
        {current === 'free' && billing ? ' Free credits also refill to 100 every month.' : ''}
      </p>
      {dialog}
    </section>
  );
}
