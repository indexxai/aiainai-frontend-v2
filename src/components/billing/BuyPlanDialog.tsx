'use client';
import { useState } from 'react';
import { Banner, Button, Dialog, Icon } from '@/ui';
import { PLAN_NAMES, PLANS, startCheckout, usd, type PaidPlan, type PlanKey } from './checkout';
import './plans.css';

export interface PlanOffer {
  plan: PaidPlan;
  cents: number;
  credits: number;
  upgrade: boolean;
}

const n = (x: number) => x.toLocaleString('en-US');

/**
 * "Get Jack Personal" / "Upgrade to Jack Plus": the confirm step before Stripe, and "You already
 * started paying" when a payment page for the same plan is still open. Used on Plans and in the builder.
 */
export function BuyPlanDialog({
  offer,
  offers,
  current,
  spendable,
  fresh = false,
  returnTo,
  backTo,
  onPick,
  onOwned,
}: {
  /** The plan to confirm; null keeps the dialog closed. */
  offer: PlanOffer | null;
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
  /** They already have it (another tab bought it): say so. */
  onOwned: (message: string) => void;
}) {
  const [openCheckout, setOpenCheckout] = useState<{ offer: PlanOffer; url: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async (o: PlanOffer, again = fresh) => {
    setPaying(true);
    setError(null);
    const r = await startCheckout({ kind: 'plan', plan: o.plan }, again, returnTo);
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

  return (
    <>
      <Dialog
        open={!!offer}
        title={
          offer
            ? offer.upgrade
              ? `Upgrade to ${PLANS[offer.plan].name}`
              : `Get ${PLANS[offer.plan].name}`
            : ''
        }
        description="One payment. Nothing renews, and you’re never charged again."
        width={520}
        onClose={() => !paying && onPick(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => onPick(null)} disabled={paying}>
              Cancel
            </Button>
            <Button variant="primary" icon="lock" loading={paying} onClick={() => offer && void pay(offer)}>
              {offer ? `Pay ${usd(offer.cents)} with Stripe` : 'Pay'}
            </Button>
          </>
        }
      >
        {offer && (
          <div className="pl-offer">
            <div className="pl-lines">
              <div>
                <span>
                  {offer.upgrade
                    ? `${PLANS[offer.plan].name}, upgrade from ${PLAN_NAMES[current]}`
                    : `${PLANS[offer.plan].name}, plan for life`}
                </span>
                <b>{usd(offer.cents)}.00</b>
              </div>
              <div className="muted">
                <span>{n(offer.credits)} credits</span>
                <span>included</span>
              </div>
              <div className="total">
                <span>Total today</span>
                <b>{usd(offer.cents)}.00 USD</b>
              </div>
            </div>
            <ul className="pl-points">
              <li>
                <Icon name="check" size={16} />
                Your plan starts the moment the payment goes through.
              </li>
              <li>
                <Icon name="check" size={16} />
                {spendable > 0
                  ? `The ${n(spendable)} credits you have now stay. ${n(offer.credits)} more are added.`
                  : `${n(offer.credits)} credits are added.`}
              </li>
              <li>
                <Icon name="receipt" size={16} />
                Stripe emails you a receipt, and it stays in Billing.
              </li>
              {offer.plan === 'pro' && offers.some((o) => o.plan === 'plus') && (
                <li>
                  <Icon name="arrow-up" size={16} />
                  <span>
                    Want more credits?{' '}
                    <button
                      type="button"
                      className="pl-link"
                      onClick={() => onPick(offers.find((o) => o.plan === 'plus') ?? null)}
                    >
                      Switch to Plus
                    </button>
                    : {usd(offers.find((o) => o.plan === 'plus')!.cents)},{' '}
                    {n(offers.find((o) => o.plan === 'plus')!.credits)} credits.
                  </span>
                </li>
              )}
            </ul>
            {error && <Banner tone="warning">{error}</Banner>}
            <p className="pl-small">
              {returnTo
                ? `You’ll pay on Stripe’s secure page, then come straight back to your ${backTo ?? 'project'}.`
                : 'You’ll pay on Stripe’s secure page, then come straight back here.'}{' '}
              Charged in US dollars; your bank may convert it and add a fee.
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
