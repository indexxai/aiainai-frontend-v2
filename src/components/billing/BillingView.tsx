'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge, Banner, Button, Dialog, Icon, Tabs, cx, type IconName } from '@/ui';
import { api, type Schemas } from '@/lib/api/client';
import { formatDay } from '@/lib/credits';
import { useShellCrumbs } from '@/components/shell/crumbs';
import { BuyPlanDialog } from './BuyPlanDialog';
import { CreditsBanner } from './CreditsBanner';
import { PlanReminder, planReminder } from './PlanReminder';
import { planText } from '@/lib/plan-names';
import { PACKS, PLANS, REMIND_DAYS, daysLeft, startCheckout, usd, type PlanOffer } from './checkout';
import { INDEXX_PAY_SUPPORTS, IndexxPayMark, providerName } from './provider';
import { openManage } from './subscriptions';
import './billing.css';

type Summary = Schemas['BillingSummaryDto'];
type History = Schemas['HistoryDto'];
type Payments = Schemas['PaymentsDto'];
type Item = Schemas['HistoryItemDto'];

const TOOL_ICONS: Record<string, IconName> = {
  chat: 'message-square',
  docs: 'file-text',
  image: 'image',
  research: 'globe',
  team: 'users',
  files: 'folder',
};

const STATUS: Record<Item['status'], { label: string; tone: 'success' | 'danger' | 'neutral' }> = {
  charged: { label: 'Charged', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'neutral' },
  failed: { label: 'Failed · not charged', tone: 'danger' },
  added: { label: 'Added', tone: 'success' },
  expired: { label: 'Expired', tone: 'neutral' },
};

const PAY_STATUS: Record<
  Schemas['PaymentItemDto']['status'],
  { label: string; tone: 'success' | 'danger' | 'neutral' | 'warning'; icon?: IconName }
> = {
  paid: { label: 'Paid', tone: 'success' },
  refunded: { label: 'Refunded', tone: 'neutral', icon: 'rotate-ccw' },
  partly_refunded: { label: 'Partly refunded', tone: 'neutral', icon: 'rotate-ccw' },
  failed: { label: 'Didn’t go through', tone: 'danger' },
  disputed: { label: 'Under review', tone: 'warning', icon: 'shield-alert' },
};

const n = (x: number) => x.toLocaleString('en-US');
const gb = (bytes: number) => {
  const v = bytes / 1024 ** 3;
  return `${Number.isInteger(v) || v >= 10 ? Math.round(v) : v.toFixed(1)} GB`;
};

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  const y = new Date(today);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${time}`;
  return `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${time}`;
}

/** Billing and usage: plan (paid by the month or the year), credits, storage, payments with receipts. */
export function BillingView({
  summary,
  history,
  payments,
  checkout,
  topup,
}: {
  summary: Summary;
  history: History;
  payments: Payments;
  /** Back from Stripe without paying: "cancelled". */
  checkout?: string;
  /** Open "Top up credits" with this pack chosen (from links elsewhere). */
  topup?: string;
}) {
  const pathname = usePathname();
  useShellCrumbs({
    path: pathname,
    items: [{ label: 'Settings', href: '/settings' }, { label: 'Billing and usage' }],
    back: '/settings',
  });
  const [items, setItems] = useState(history.items);
  const [cursor, setCursor] = useState(history.nextCursor);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState('usage');
  const [dialog, setDialog] = useState<'topup' | null>(topup ? 'topup' : null);
  const [buying, setBuying] = useState<PlanOffer | null>(null);
  const [owned, setOwned] = useState<string | null>(null);
  const [pack, setPack] = useState<(typeof PACKS)[number]['id']>(
    PACKS.find((p) => p.id === topup)?.id ?? '1200',
  );
  const [paying, setPaying] = useState(false);
  const [managing, setManaging] = useState(false);
  const sub = summary.subscription ?? null;
  const [payError, setPayError] = useState<string | null>(null);
  const [paid, setPaid] = useState<{ tone: 'success' | 'neutral' | 'warning'; text: string } | null>(
    checkout === 'cancelled' ? { tone: 'neutral', text: 'Payment cancelled. Nothing was charged.' } : null,
  );

  // Tidy the address after arriving from Stripe or a "Top up" link.
  useEffect(() => {
    if (checkout || topup) window.history.replaceState(null, '', pathname);
  }, [checkout, topup, pathname]);

  const buy = async () => {
    setPaying(true);
    setPayError(null);
    const r = await startCheckout({ kind: 'topup', pack }, checkout === 'cancelled');
    if (r.kind === 'left') return;
    // The same pack is already open on Stripe's page: carry on there, so it's paid only once.
    if (r.kind === 'open') return window.location.assign(r.url);
    setPayError(r.message);
    setPaying(false);
  };

  const { plan, credits, storage } = summary;
  const reset = formatDay(plan.periodEnd);
  const planLeft = Math.min(credits.plan, plan.monthlyCredits);
  const pctLeft = plan.monthlyCredits ? Math.round((planLeft / plan.monthlyCredits) * 100) : 0;
  const maxTool = Math.max(1, ...summary.byTool.map((t) => t.credits));
  // The plan card's one button: one more term of the plan they're on, or the way back to a paid plan.
  const next =
    summary.offers.find((o) => o.kind === 'renew' && o.interval === (plan.interval ?? 'month')) ??
    summary.offers.find(
      (o) => o.kind === 'buy' && o.plan === (plan.ended?.plan ?? 'pro') && o.interval === 'month',
    );
  const soon = !!plan.paidUntil && daysLeft(plan.paidUntil) <= REMIND_DAYS;

  const loadMore = async () => {
    if (!cursor) return;
    setLoading(true);
    const { data } = await api.GET('/api/billing/history', { params: { query: { cursor } } });
    setLoading(false);
    if (data) {
      setItems((i) => [...i, ...data.items]);
      setCursor(data.nextCursor);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Date', 'Activity', 'Status', 'Credits'],
      ...items.map((i) => [i.at, planText(i.activity), STATUS[i.status].label, String(i.credits)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `aiainai-credits-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="bl">
      {paid ? (
        <Banner tone={paid.tone} onDismiss={() => setPaid(null)}>
          {paid.text}
        </Banner>
      ) : planReminder(plan.key, plan.paidUntil, plan.ended) ? (
        <PlanReminder plan={plan.key} paidUntil={plan.paidUntil} ended={plan.ended} />
      ) : (
        <CreditsBanner credits={credits} plan={plan.key} />
      )}

      <div className="bl-head">
        <div>
          <h1 className="title-lg bl-title">Billing and usage</h1>
          <p className="bl-sub">Your plan, credits, storage and payments. Plan credits reset on {reset}.</p>
        </div>
        <div className="bl-actions">
          <Link href="/settings/billing/plans" className="as-btn secondary">
            Compare plans
          </Link>
          <Button variant="primary" icon="zap" onClick={() => setDialog('topup')}>
            Top up credits
          </Button>
        </div>
      </div>

      <div className="bl-grid3">
        <section className="bl-card" aria-labelledby="bl-plan">
          <div className="bl-card-top">
            <h2 id="bl-plan" className="bl-ov">
              Plan
            </h2>
            {sub ? (
              <Badge tone={sub.paymentDue ? 'warning' : sub.endsOn ? 'neutral' : 'success'} icon="clock">
                {sub.paymentDue
                  ? 'Payment due'
                  : sub.endsOn
                    ? `Ends ${formatDay(sub.endsOn)}`
                    : `Renews ${formatDay(sub.renewsOn ?? plan.paidUntil ?? '')}`}
              </Badge>
            ) : plan.paidUntil ? (
              <Badge tone={soon ? 'warning' : 'neutral'} icon="clock">
                Until {formatDay(plan.paidUntil)}
              </Badge>
            ) : (
              <Badge tone="success">Active</Badge>
            )}
          </div>
          <div>
            <div className="bl-plan-name">{planText(plan.label)}</div>
            <div className="bl-muted">
              {plan.key === 'free'
                ? 'No charge'
                : sub
                  ? `Renews every ${sub.interval}`
                  : plan.paidUntil
                    ? plan.interval === 'year'
                      ? 'Paid for a year'
                      : 'Paid for a month'
                    : 'Set up by our team'}
              {' · '}
              {n(plan.monthlyCredits)} credits every month
            </div>
          </div>
          <div className="bl-muted sm">
            {plan.key === 'free'
              ? plan.ended
                ? `Your ${planText(plan.ended.label)} plan ended on ${formatDay(plan.ended.at)}.`
                : `Monthly credits renew on ${reset}`
              : sub
                ? sub.paymentDue
                  ? `Your last payment didn’t go through. Update your card or pay another way on Manage plan within 14 days to keep ${planText(plan.label)}.`
                  : sub.endsOn
                    ? `Cancelled: you keep ${planText(plan.label)} until ${formatDay(sub.endsOn)}, then you’re back on Free. Changed your mind? Resume it on Manage plan.`
                    : `Renews automatically on ${formatDay(sub.renewsOn ?? '')} for ${usd(PLANS[sub.plan][sub.interval])}. Cancel, change plan or update your card on Manage plan.`
                : plan.paidUntil
                  ? `Nothing renews by itself: after ${formatDay(plan.paidUntil)} you’re back on Free unless you pay again. We remind you before.`
                  : 'Nothing to pay.'}
          </div>
          <div className="bl-card-btns">
            {sub ? (
              <Button
                variant={sub.paymentDue ? 'primary' : 'secondary'}
                size="sm"
                loading={managing}
                onClick={async () => {
                  setManaging(true);
                  const r = await openManage();
                  if (r.kind === 'error') {
                    setManaging(false);
                    setPaid({ tone: 'warning', text: r.message });
                  }
                }}
              >
                Manage plan
              </Button>
            ) : next && payments.mode !== 'off' ? (
              <Button
                variant={soon || plan.ended ? 'primary' : 'secondary'}
                size="sm"
                onClick={() => setBuying(next)}
              >
                {next.kind === 'renew'
                  ? `Add a ${next.interval} for ${usd(next.cents)}`
                  : `Get ${PLANS[next.plan].short}${plan.ended ? ' back' : ''} for ${usd(next.cents)}`}
              </Button>
            ) : null}
            <Link href="/settings/billing/plans" className="as-btn ghost sm">
              {plan.key === 'pro' && !sub ? 'Upgrade or pay yearly' : 'Compare plans'}
            </Link>
          </div>
        </section>

        <section className="bl-card" aria-labelledby="bl-credits">
          <h2 id="bl-credits" className="bl-ov">
            Credits
          </h2>
          <div className="bl-big-row">
            <span className="bl-big">{n(credits.spendable)}</span>
            <span className="bl-muted">credits available</span>
          </div>
          <div
            className="bl-meter"
            role="meter"
            aria-label="Monthly credits left"
            aria-valuenow={pctLeft}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div style={{ width: `${pctLeft}%` }} />
          </div>
          <div className="bl-kvs">
            <div className="bl-kv">
              <span>Monthly credits · reset {formatDay(plan.periodEnd).replace(/ \d{4}$/, '')}</span>
              <b>
                {n(planLeft)} of {n(plan.monthlyCredits)}
              </b>
            </div>
            <div className="bl-kv">
              <span>Bought credits · never expire</span>
              <b>{n(credits.topup)}</b>
            </div>
            <div className="bl-kv">
              <span>Held for running jobs</span>
              <b>{n(credits.held)}</b>
            </div>
          </div>
        </section>

        <section className="bl-card" aria-labelledby="bl-storage">
          <h2 id="bl-storage" className="bl-ov">
            Storage
          </h2>
          <div className="bl-big-row">
            <span className="bl-big">{gb(storage.usedBytes)}</span>
            <span className="bl-muted">of {gb(storage.limitBytes)}</span>
          </div>
          <div className="bl-meter" aria-hidden>
            <div style={{ width: `${Math.min(100, (storage.usedBytes / storage.limitBytes) * 100)}%` }} />
          </div>
          <div className="bl-kvs">
            <div className="bl-kv">
              <span>Files and uploads</span>
              <b>0 GB</b>
            </div>
            <div className="bl-kv">
              <span>Generated images and exports</span>
              <b>0 GB</b>
            </div>
          </div>
        </section>
      </div>

      <div className="bl-grid2">
        <section className="bl-card" aria-labelledby="bl-tools">
          <div className="bl-card-top">
            <h2 id="bl-tools" className="bl-ov">
              Credits by tool this period
            </h2>
            <span className="bl-muted sm">{n(summary.usedThisPeriod)} used</span>
          </div>
          {summary.byTool.length === 0 ? (
            <p className="bl-muted sm bl-empty">Nothing used yet this period.</p>
          ) : (
            <ul className="bl-tools">
              {summary.byTool.map((t) => (
                <li key={t.tool}>
                  <span className="bl-tool-name">
                    <Icon name={TOOL_ICONS[t.tool] ?? 'sparkles'} size={16} />
                    {t.label}
                  </span>
                  <span className="bl-bar" aria-hidden>
                    <i style={{ width: `${(t.credits / maxTool) * 100}%` }} />
                  </span>
                  <b>{n(t.credits)}</b>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="bl-card" aria-labelledby="bl-pay">
          <h2 id="bl-pay" className="bl-ov">
            Payment
          </h2>
          <div className="bl-pay-empty">
            <span className="bl-pay-ic">
              <Icon name="credit-card" size={18} />
            </span>
            <div>
              <div className="bl-strong">
                {payments.mode === 'off'
                  ? 'Payments are paused'
                  : summary.subscriptions
                    ? `Pay once or subscribe, by ${providerName(summary.checkoutProvider)}`
                    : `One-time payments, by ${providerName(summary.checkoutProvider)}`}
              </div>
              <div className="bl-muted sm">
                {payments.mode === 'off'
                  ? 'Buying plans and credits is paused for a moment. Please try again later.'
                  : summary.subscriptions
                    ? `Pay once for a month or a year, or subscribe so your plan renews automatically (cancel any time on Manage plan). Payment details stay with ${providerName(summary.checkoutProvider)}; receipts go to your email and stay below.${summary.checkoutProvider === 'indexx_pay' ? ` ${INDEXX_PAY_SUPPORTS}` : ''}`
                    : `Every payment is one-time: a plan runs for the month or year you pay for and never renews by itself. Payment details stay with ${providerName(summary.checkoutProvider)}; receipts go to your email and stay below.${summary.checkoutProvider === 'indexx_pay' ? ` ${INDEXX_PAY_SUPPORTS}` : ''}`}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="bl-card bl-history" aria-labelledby="bl-hist">
        <div className="bl-hist-head">
          <h2 id="bl-hist" className="bl-h2">
            History
          </h2>
          <Tabs
            variant="segmented"
            label="History"
            value={tab}
            onChange={setTab}
            items={[
              { value: 'usage', label: 'Usage' },
              { value: 'invoices', label: 'Payments' },
            ]}
          />
          {tab === 'usage' && items.length > 0 && (
            <Button size="sm" variant="ghost" icon="download" onClick={exportCsv}>
              Export CSV
            </Button>
          )}
        </div>
        {tab === 'invoices' ? (
          payments.items.length === 0 ? (
            <p className="bl-muted sm bl-empty">Payments appear here after your first one.</p>
          ) : (
            <div className="bl-table-wrap">
              <table className="bl-table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Item</th>
                    <th scope="col">Status</th>
                    <th scope="col">Note</th>
                    <th scope="col" className="num">
                      Amount
                    </th>
                    <th scope="col">
                      <span className="sr-only">Receipt</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {payments.items.map((p) => (
                    <tr key={p.id}>
                      <td className="muted">{when(p.at)}</td>
                      <td>{planText(p.item)}</td>
                      <td>
                        <Badge tone={PAY_STATUS[p.status].tone} icon={PAY_STATUS[p.status].icon}>
                          {PAY_STATUS[p.status].label}
                        </Badge>
                      </td>
                      <td className="muted">
                        {planText(p.note) ??
                          (p.kind === 'plan'
                            ? [
                                p.monthlyCredits ? `${n(p.monthlyCredits)} credits a month` : null,
                                p.until ? `until ${formatDay(p.until)}` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Plan'
                            : 'Top-up')}
                      </td>
                      <td className="num">
                        {(p.amountCents / 100).toLocaleString('en-US', {
                          style: 'currency',
                          currency: p.currency.toUpperCase(),
                        })}
                      </td>
                      <td>
                        {p.status === 'failed' ? (
                          <Link
                            href={
                              p.kind === 'plan'
                                ? '/settings/billing/plans'
                                : `/settings/billing?topup=${p.product}`
                            }
                          >
                            Try again
                          </Link>
                        ) : p.receiptUrl ? (
                          <a href={p.receiptUrl} target="_blank" rel="noreferrer">
                            Receipt
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : items.length === 0 ? (
          <p className="bl-muted sm bl-empty">No credit activity yet.</p>
        ) : (
          <div className="bl-table-wrap">
            <table className="bl-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Activity</th>
                  <th scope="col">Status</th>
                  <th scope="col" className="num">
                    Credits
                  </th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="muted">{when(i.at)}</td>
                    <td>{planText(i.activity)}</td>
                    <td>
                      <Badge tone={STATUS[i.status].tone}>{STATUS[i.status].label}</Badge>
                    </td>
                    <td className={cx('num', i.credits === 0 && 'muted')}>
                      {i.credits > 0 ? `+${n(i.credits)}` : i.credits < 0 ? `−${n(-i.credits)}` : '0'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {tab === 'usage' && cursor && (
          <Button
            size="sm"
            variant="ghost"
            className="bl-more"
            loading={loading}
            onClick={() => void loadMore()}
          >
            Show more
          </Button>
        )}
      </section>

      <Dialog
        open={dialog === 'topup'}
        title="Top up credits"
        description="One-time payment. Top-up credits never expire and are used after your monthly credits."
        width={480}
        onClose={() => {
          setDialog(null);
          setPayError(null);
        }}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDialog(null)} disabled={paying}>
              Cancel
            </Button>
            <Button variant="primary" iconRight="arrow-right" loading={paying} onClick={() => void buy()}>
              Continue to payment
            </Button>
          </>
        }
      >
        <div className="bl-packs" role="radiogroup" aria-label="Credit pack">
          {PACKS.map((p) => (
            <button
              key={p.id}
              type="button"
              role="radio"
              aria-checked={pack === p.id}
              className={cx('bl-pack', pack === p.id && 'on')}
              onClick={() => setPack(p.id)}
            >
              <span className="bl-pack-dot" aria-hidden />
              <span className="bl-pack-credits">
                <b>{n(p.credits)} credits</b>
                {'note' in p && <small>{p.note}</small>}
              </span>
              <span className="bl-pack-price">{p.price}</span>
            </button>
          ))}
        </div>
        {payError && (
          <Banner tone="warning" className="bl-pay-err">
            {payError}
          </Banner>
        )}
        <p className="bl-muted sm bl-secure">
          {summary.checkoutProvider === 'indexx_pay' ? (
            <IndexxPayMark size={14} />
          ) : (
            <Icon name="lock" size={14} />
          )}{' '}
          Secure payment by {providerName(summary.checkoutProvider)}. You’ll come back here when it’s done.
        </p>
      </Dialog>

      <BuyPlanDialog
        offer={buying}
        provider={summary.checkoutProvider}
        offers={summary.offers}
        current={plan.key}
        spendable={credits.spendable}
        fresh={checkout === 'cancelled'}
        onPick={setBuying}
        onOwned={setOwned}
      />
      {owned && (
        <Banner tone="neutral" onDismiss={() => setOwned(null)}>
          {owned}
        </Banner>
      )}
    </div>
  );
}
