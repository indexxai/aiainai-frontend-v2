'use client';
import { useState } from 'react';
import { Banner, Button, Dialog, Icon } from '@/ui';
import { formatDay } from '@/lib/credits';
import { PLAN_NAMES, PLANS, startCheckout, usd, usd2, type PlanKey, type PlanOffer } from './checkout';
import { INDEXX_PAY_SUPPORTS, IndexxPayMark, providerName, type CheckoutProvider } from './provider';
import './plans.css';

export type { PlanOffer } from './checkout';

const n = (x: number) => x.toLocaleString('en-US');
const TERM = { month: 'a month', year: 'a year' } as const;

/** "Get Jack Plus for a month", "Add a year of Jack Power", "Upgrade to Jack Power". */
export function offerTitle(o: PlanOffer) {
  const name = PLANS[o.plan].name;
  if (o.kind === 'upgrade') return `Upgrade to ${name}`;
  if (o.kind === 'renew') return `Add ${TERM[o.interval]} of ${name}`;
  return `Get ${name} for ${TERM[o.interval]}`;
}

/**
 * The confirm step before Stripe, and "You already started paying" when a payment page for the
 * same thing is still open. Used on Plans, on Billing and in the builder.
 */
export function BuyPlanDialog({
  offer,
  provider,
  offers,
  current,
  spendable,
  fresh = false,
  returnTo,
  backTo,
  onPick,
  onOwned,
}: {
  /** What to confirm; null keeps the dialog closed. */
  offer: PlanOffer | null;
  /** Who takes the payment (from the billing summary); Stripe when not known. */
  provider?: CheckoutProvider;
  offers: PlanOffer[];
  current: PlanKey;
  spendable: number;
  /** Start a new payment page instead of going back to an open one (after a cancel). */
  fresh?: boolean;
  /** A project to come back to after paying. */
  returnTo?: string;
  /** What that project is, for the small print ("website", "app"). */
  backTo?: string;
  onPick: (offer: PlanOffer | null) => void;
  /** They can't buy it any more (another tab changed their plan): say so. */
  onOwned: (message: string) => void;
}) {
  const [openCheckout, setOpenCheckout] = useState<{ offer: PlanOffer; url: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async (o: PlanOffer, again = fresh) => {
    setPaying(true);
    setError(null);
    const r = await startCheckout({ kind: 'plan', plan: o.plan, interval: o.interval }, again, returnTo);
    if (r.kind === 'left') return; // the browser is on its way to Stripe
    setPaying(false);
    if (r.kind === 'open') {
      onPick(null);
      setOpenCheckout({ offer: o, url: r.url });
    } else if (r.alreadyOwned) {
      onPick(null);
      onOwned(r.message);
    } else setError(r.message);
  };

  const plus =
    offer?.plan === 'pro' && offer.kind === 'buy'
      ? offers.find((o) => o.plan === 'plus' && o.interval === offer.interval)
      : undefined;
  const until = offer ? formatDay(offer.until) : '';

  return (
    <>
      <Dialog
        open={!!offer}
        title={offer ? offerTitle(offer) : ''}
        description="One payment. It doesn’t renew by itself, and we remind you before it ends."
        width={520}
        onClose={() => !paying && onPick(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => onPick(null)} disabled={paying}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon={provider === 'indexx_pay' ? undefined : 'lock'}
              loading={paying}
              onClick={() => offer && void pay(offer)}
            >
              {provider === 'indexx_pay' && !paying && <IndexxPayMark />}
              {offer ? `Pay ${usd(offer.cents)} with ${providerName(provider)}` : 'Pay'}
            </Button>
          </>
        }
      >
        {offer && (
          <div className="pl-offer">
            <div className="pl-lines">
              <div>
                <span>
                  {offer.kind === 'upgrade'
                    ? `${PLANS[offer.plan].name} until ${until}, from ${PLAN_NAMES[current]}`
                    : `${PLANS[offer.plan].name}, ${offer.interval === 'year' ? '1 year' : '1 month'}${offer.kind === 'renew' ? ' more' : ''}`}
                </span>
                <b>{usd2(offer.cents)}</b>
              </div>
              <div className="muted">
                <span>
                  {offer.kind === 'upgrade'
                    ? `${n(offer.credits)} more credits now, then ${n(offer.monthlyCredits)} every month`
                    : offer.kind === 'renew'
                      ? `${n(offer.monthlyCredits)} credits every month, as now`
                      : `${n(offer.monthlyCredits)} credits now, then every month`}
                </span>
                <span>until {until}</span>
              </div>
              <div className="total">
                <span>Total today</span>
                <b>{usd2(offer.cents)} USD</b>
              </div>
            </div>
            <ul className="pl-points">
              <li>
                <Icon name="check" size={16} />
                {offer.kind === 'upgrade'
                  ? `Power starts the moment the payment goes through, and runs until ${until}, when Plus would have ended. You pay only the difference for that time.`
                  : offer.kind === 'renew'
                    ? `Your plan now runs until ${until}.`
                    : 'Your plan starts the moment the payment goes through.'}
              </li>
              <li>
                <Icon name="zap" size={16} />
                {offer.kind === 'buy' && spendable > 0
                  ? 'Credits you bought stay. Monthly credits refill on the same day each month; unused ones end with the month.'
                  : 'Monthly credits refill on the same day each month; unused ones end with the month. Credits you buy never do.'}
              </li>
              <li>
                <Icon name="bell" size={16} />
                No automatic charges. We remind you before {until}; pay again to keep the plan.
              </li>
              <li>
                <Icon name="receipt" size={16} />
                {providerName(provider)} emails you a receipt, and it stays in Billing.
              </li>
              {plus && (
                <li>
                  <Icon name="arrow-up" size={16} />
                  <span>
                    Want more credits?{' '}
                    <button type="button" className="pl-link" onClick={() => onPick(plus)}>
                      Switch to Power
                    </button>
                    : {usd(plus.cents)} for {TERM[plus.interval]}, {n(plus.monthlyCredits)} credits every
                    month.
                  </span>
                </li>
              )}
            </ul>
            {error && <Banner tone="warning">{error}</Banner>}
            <p className="pl-small">
              {returnTo
                ? `You’ll pay on ${providerName(provider)}’s secure page, then come straight back to your ${backTo ?? 'project'}.`
                : `You’ll pay on ${providerName(provider)}’s secure page, then come straight back here.`}{' '}
              Charged in US dollars; your bank may convert it and add a fee.
              {provider === 'indexx_pay' && ` ${INDEXX_PAY_SUPPORTS}`}
            </p>
          </div>
        )}
      </Dialog>

      <Dialog
        open={!!openCheckout}
        title="You already started paying"
        description={
          openCheckout
            ? `A payment page for ${PLANS[openCheckout.offer.plan].name} is still open. Carry on there, so you’re only charged once.`
            : ''
        }
        width={480}
        onClose={() => !paying && setOpenCheckout(null)}
        footer={
          <>
            <Button
              variant="ghost"
              loading={paying}
              onClick={() => openCheckout && void pay(openCheckout.offer, true)}
            >
              Start over
            </Button>
            <Button
              variant="primary"
              iconRight="arrow-right"
              onClick={() => openCheckout && window.location.assign(openCheckout.url)}
            >
              Continue paying
            </Button>
          </>
        }
      >
        {error && <Banner tone="warning">{error}</Banner>}
      </Dialog>
    </>
  );
}
