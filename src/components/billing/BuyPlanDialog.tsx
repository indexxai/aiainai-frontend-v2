'use client';
import { useState } from 'react';
import { Banner, Button, Dialog, Icon } from '@/ui';
import { formatDay } from '@/lib/credits';
import { PLAN_NAMES, PLANS, startCheckout, usd, usd2, type PlanKey, type PlanOffer } from './checkout';
import { startSubscription } from './subscriptions';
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
  subscribe = false,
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
  /** Offer "Renew automatically" (indexx Pay subscriptions) next to paying once; it's the default. */
  subscribe?: boolean;
}) {
  // "Pay once" picked for this plan and term; another plan opens on "Renew automatically" again.
  const offerKey = offer ? `${offer.plan}|${offer.interval}` : null;
  const [onceFor, setOnceFor] = useState<string | null>(null);
  const once = onceFor !== null && onceFor === offerKey;
  const setOnce = (v: boolean) => setOnceFor(v ? offerKey : null);
  const canAuto = subscribe && !!offer && offer.kind !== 'upgrade';
  const auto = canAuto && !once;
  const price = offer ? PLANS[offer.plan][offer.interval] : 0;
  const every = offer?.interval ?? 'month';
  const [openCheckout, setOpenCheckout] = useState<{ offer: PlanOffer; url: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async (o: PlanOffer, again = fresh) => {
    setPaying(true);
    setError(null);
    if (auto) {
      const r = await startSubscription(o.plan, o.interval);
      if (r.kind === 'error') {
        setPaying(false);
        setError(r.message);
      }
      return;
    }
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
        description={
          auto
            ? 'Renews automatically. Cancel, change plan or update your card any time on Manage plan.'
            : 'One payment. It doesn’t renew by itself, and we remind you before it ends.'
        }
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
              {!offer
                ? 'Pay'
                : auto
                  ? `Subscribe for ${usd(price)} a ${every}`
                  : `Pay ${usd(offer.cents)} with ${providerName(provider)}`}
            </Button>
          </>
        }
      >
        {offer && (
          <div className="pl-offer">
            {canAuto && (
              <div className="pl-choices" role="radiogroup" aria-label="How to pay">
                <label className={`pl-choice${auto ? ' on' : ''}`}>
                  <input type="radio" name="pl-how" checked={auto} onChange={() => setOnce(false)} />
                  <span>
                    <b>
                      Renew automatically: {usd(price)} a {every}
                    </b>
                    <small>Card or PayPal. Cancel any time.</small>
                  </span>
                </label>
                <label className={`pl-choice${!auto ? ' on' : ''}`}>
                  <input type="radio" name="pl-how" checked={!auto} onChange={() => setOnce(true)} />
                  <span>
                    <b>
                      Pay once: {usd(offer.cents)} for {offer.interval === 'year' ? 'one year' : 'one month'}
                    </b>
                    <small>Any method, incl. Venmo, bank, Zelle or wire. Nothing renews.</small>
                  </span>
                </label>
              </div>
            )}
            {!auto && (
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
            )}
            {auto && (
              <div className="pl-lines">
                <div>
                  <span>
                    {PLANS[offer.plan].name}, every {every}
                  </span>
                  <b>{usd2(price)}</b>
                </div>
                <div className="muted">
                  <span>{n(offer.monthlyCredits)} credits every month</span>
                  <span>until you cancel</span>
                </div>
                <div className="total">
                  <span>
                    {offer.kind === 'renew' ? 'First charge when your paid time ends' : 'Total today'}
                  </span>
                  <b>{offer.kind === 'renew' ? '' : `${usd2(price)} USD`}</b>
                </div>
              </div>
            )}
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
                {auto
                  ? `Charged every ${every} until you cancel. Cancel, change plan or update your card on Manage plan.`
                  : `No automatic charges. We remind you before ${until}; pay again to keep the plan.`}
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
