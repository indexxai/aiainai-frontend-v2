'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge, Banner, Button, Icon } from '@/ui';
import { api, type Schemas } from '@/lib/api/client';
import { formatDay } from '@/lib/credits';
import { useShellCrumbs } from '@/components/shell/crumbs';
import { PLAN_NAMES, usd, type PlanKey } from './checkout';
import './billing.css';

type Result = Schemas['CheckoutResultDto'];

const n = (x: number) => x.toLocaleString('en-US');
/** How long "Confirming…" waits before saying it's taking longer than usual. */
const SLOW_MS = 60_000;

/**
 * Back from Stripe: confirm the payment (the webhook may not have arrived yet), then say what
 * it gave. Safe to refresh or leave: the payment is applied either way.
 */
export function PaymentReturn({
  sessionId,
  returnTo,
}: {
  sessionId: string | null;
  /** The project the payment started from (Websites & apps): the way back to it. */
  returnTo?: string | null;
}) {
  const pathname = usePathname();
  // indexx Pay checkouts carry our own ipgw_ reference; everything else came back from Stripe.
  const provider = sessionId?.startsWith('ipgw_') ? 'indexx Pay' : 'Stripe';
  const router = useRouter();
  useShellCrumbs({
    path: pathname,
    items: [
      { label: 'Settings', href: '/settings' },
      { label: 'Billing and usage', href: '/settings/billing' },
      { label: 'Payment' },
    ],
    back: '/settings/billing',
  });
  const [result, setResult] = useState<Result | null>(null);
  const [balance, setBalance] = useState<number | null>(null);
  const [slow, setSlow] = useState(false);
  const [lost, setLost] = useState(false);
  /** "Check again" bumps this to ask once more straight away. */
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!sessionId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const started = Date.now();
    const run = async () => {
      const { data } = await api.POST('/api/billing/checkout/{id}/confirm', {
        params: { path: { id: sessionId } },
      });
      if (stopped) return;
      if (!data) return setLost(true);
      setLost(false);
      setResult(data);
      if (data.status === 'pending') {
        const late = Date.now() - started > SLOW_MS;
        if (late) setSlow(true);
        timer = setTimeout(() => void run(), late ? 10_000 : 2_000);
        return;
      }
      if (data.status === 'paid') {
        const s = await api.GET('/api/billing/summary');
        if (!stopped && s.data) setBalance(s.data.credits.spendable);
        router.refresh(); // the sidebar's plan and credits
      }
    };
    void run();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [sessionId, router, attempt]);

  const again = () => setAttempt((a) => a + 1);

  if (!sessionId)
    return (
      <Shell>
        <h1 className="pr-title">No payment to check</h1>
        <p className="pr-text">This page shows a payment when you come back from checkout.</p>
        <Link href="/settings/billing" className="as-btn secondary pill">
          Go to billing
        </Link>
      </Shell>
    );

  const status = result?.status ?? 'checking';

  if (status === 'paid' && result) {
    const plan = result.kind === 'plan' ? result.plan : null;
    return (
      <Shell>
        <span className="pr-icon ok">
          <Icon name="check" size={20} label="Paid" />
        </span>
        <div className="pr-head">
          <h1 className="pr-title big">
            {plan && plan !== 'free'
              ? result.paidUntil
                ? `You’re on ${PLAN_NAMES[plan]} until ${formatDay(result.paidUntil)}`
                : `You’re on ${PLAN_NAMES[plan]}`
              : `${n(result.credits)} credits added`}
          </h1>
          <p className="pr-text">
            {plan
              ? result.credits > 0
                ? `${n(result.credits)} credits were added${balance !== null ? `, so you have ${n(balance)}` : ''}. Plan credits refill every month while it’s paid up. It doesn’t renew by itself; we remind you before it ends.`
                : 'Your plan now runs longer. It doesn’t renew by itself; we remind you before it ends.'
              : `${n(result.credits)} credits were added${balance !== null ? `. You now have ${n(balance)} credits` : ''}. They roll over until you use them.`}
          </p>
        </div>
        <dl className="pr-rows">
          <div>
            <dt>Paid</dt>
            <dd className="mono">{usd(result.amountCents)} USD</dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{formatDay(new Date().toISOString())}</dd>
          </div>
          <div>
            <dt>Receipt</dt>
            <dd>
              {result.receiptUrl ? (
                <a href={result.receiptUrl} target="_blank" rel="noreferrer">
                  View receipt
                </a>
              ) : (
                `Emailed to you by ${provider}`
              )}
            </dd>
          </div>
        </dl>
        <div className="pr-btns">
          {returnTo ? (
            <Link href={`${returnTo}?paid=${plan ?? 'topup'}`} className="as-btn primary pill">
              Back to your project
              <Icon name="arrow-right" size={16} />
            </Link>
          ) : (
            <Link href="/" className="as-btn primary pill">
              <Icon name="sparkles" size={16} />
              Ask Jack something
            </Link>
          )}
          <Link href="/settings/billing" className="as-btn secondary pill">
            See billing
          </Link>
        </div>
      </Shell>
    );
  }

  if (status === 'refunded' && result)
    return (
      <Shell>
        <span className="pr-icon">
          <Icon name="rotate-ccw" size={20} />
        </span>
        <h1 className="pr-title">We refunded this payment</h1>
        <p className="pr-text">
          {result.note ?? 'The money is on its way back to your card.'} Refunds take 5–10 days to show.
        </p>
        <Link href="/settings/billing" className="as-btn secondary pill">
          See billing
        </Link>
      </Shell>
    );

  if (status === 'failed' || status === 'unpaid')
    return (
      <Shell>
        <span className="pr-icon">
          <Icon name={status === 'failed' ? 'circle-alert' : 'x'} size={20} />
        </span>
        <h1 className="pr-title">
          {status === 'failed' ? 'Your payment didn’t go through' : 'Payment not finished'}
        </h1>
        <p className="pr-text">
          {status === 'failed'
            ? 'Your bank turned it down, so nothing changed and nothing was charged.'
            : 'The payment page closed before paying. Nothing was charged.'}
        </p>
        <div className="pr-btns">
          <Link
            href={
              returnTo ?? (result?.kind === 'topup' ? '/settings/billing?topup=1' : '/settings/billing/plans')
            }
            className="as-btn primary pill"
          >
            Try again
          </Link>
          <Link href="/settings/billing" className="as-btn secondary pill">
            See billing
          </Link>
        </div>
      </Shell>
    );

  const what =
    result?.kind === 'plan'
      ? `Turning on ${PLAN_NAMES[result.product as PlanKey] ?? 'your plan'}`
      : 'Adding your credits';
  return (
    <div className="pr-wrap">
      <section className="bl-card pr-card" aria-labelledby="pr-wait" aria-live="polite">
        <span className="pr-icon">
          <Icon name="loader-circle" size={20} className="pr-spin" label="Working" />
        </span>
        <div className="pr-head">
          <h1 id="pr-wait" className="pr-title">
            {slow ? 'This is taking longer than usual' : 'Confirming your payment…'}
          </h1>
          <p className="pr-text">
            {slow
              ? `If ${provider} charged you, it appears here on its own, usually within a few minutes. You don’t need to pay again.`
              : `Checking with ${provider} and adding it to your account. This usually takes a few seconds.`}
          </p>
        </div>
        <ol className="pr-steps">
          <li>
            <Badge tone="info">Waiting</Badge>
            <span>
              {result?.amountCents
                ? `${provider} is confirming your ${usd(result.amountCents)} payment`
                : `Checking with ${provider}`}
            </span>
          </li>
          <li>
            <Badge tone="neutral" icon="clock">
              Next
            </Badge>
            <span>{what}</span>
          </li>
        </ol>
        {lost && (
          <Banner tone="warning" actionLabel="Check again" onAction={again}>
            We couldn’t reach the server just now. Your payment is safe either way.
          </Banner>
        )}
        <div className="pr-note">
          <Icon name="shield-check" size={16} />
          <span>Please don’t pay again. Closing or refreshing this page is safe: it’s added either way.</span>
        </div>
        {slow && (
          <div className="pr-btns">
            <Button variant="secondary" size="sm" icon="refresh-cw" onClick={again}>
              Check again
            </Button>
            <Link className="as-btn ghost sm" href="/help">
              <Icon name="circle-help" size={16} />
              Get help
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="pr-wrap">
      <section className="bl-card pr-card">{children}</section>
    </div>
  );
}
