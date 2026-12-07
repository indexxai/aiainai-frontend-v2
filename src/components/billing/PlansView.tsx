'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge, Banner, Button, Dialog, Icon, Tabs, cx, type IconName } from '@/ui';
import { formatDay } from '@/lib/credits';
import { useShellCrumbs } from '@/components/shell/crumbs';
import { PACKS, PLAN_NAMES, PLANS, startCheckout, usd, type PaidPlan, type PlanKey } from './checkout';
import './plans.css';

type Tab = 'personal' | 'business';

export interface PlanOffer {
  plan: PaidPlan;
  cents: number;
  credits: number;
  upgrade: boolean;
}

const n = (x: number) => x.toLocaleString('en-US');
const RANK: Record<PlanKey, number> = { free: 0, pro: 1, plus: 2 };

const PERSONAL: Array<{
  key: PlanKey;
  blurb: string;
  features: [IconName, string][];
  main?: boolean;
}> = [
  {
    key: 'free',
    blurb: 'Try Jack on everyday tasks with Auto and the fast AIs.',
    features: [
      ['zap', '100 credits every month'],
      ['sparkles', 'Auto and the fast AIs'],
      ['message-square', 'Chat, Docs, Images and Research'],
      ['hard-drive', '1 GB of storage'],
    ],
  },
  {
    key: 'pro',
    main: true,
    blurb: 'Every AI, Jack’s browser, Wallet and apps. Yours for life.',
    features: [
      ['zap', '2,000 credits included, once'],
      ['brain', 'Every model, incl. GPT, Claude Opus and Gemini Pro'],
      ['globe', 'Jack’s browser, Wallet and apps'],
      ['hard-drive', '20 GB of storage'],
      ['circle-check', 'No renewals. The plan never runs out'],
    ],
  },
  {
    key: 'plus',
    blurb: 'For people who rely on Jack all day. Yours for life.',
    features: [
      ['zap', '7,500 credits included, once'],
      ['check', 'Everything in Personal'],
      ['star', 'The most credits for each dollar'],
      ['circle-check', 'No renewals. The plan never runs out'],
    ],
  },
];

const BUSINESS = [
  {
    key: 'team',
    name: 'Captain Jack Team',
    blurb: 'Captain Jack and his crew of agents run the busywork of your business.',
    price: '$100',
    per: '/ workspace a month',
    features: [
      ['bot', 'Up to 10 agents besides Captain Jack'],
      ['users', 'Shared workspace for your team'],
      ['shield-check', 'Choose which AIs may see company data'],
      ['receipt', 'Central billing and usage controls'],
    ] as [IconName, string][],
  },
  {
    key: 'enterprise',
    name: 'Captain Jack Enterprise',
    blurb: 'Custom crews, pricing and controls for larger companies.',
    price: 'Custom',
    per: 'by agreement',
    features: [
      ['check', 'Everything in Team'],
      ['scale', 'Custom pricing and usage pools'],
      ['lock', 'Governance, security and compliance'],
    ] as [IconName, string][],
  },
];

/** "Plans": Free, Personal and Plus, bought once and kept for life; an upgrade pays the difference. */
export function PlansView({
  current,
  offers,
  boughtAt,
  mode,
  spendable,
  initialTab,
  cancelled = false,
  buy,
}: {
  current: PlanKey;
  offers: PlanOffer[];
  boughtAt: string | null;
  /** Stripe, the local stand-in, or off. */
  mode: 'live' | 'sample' | 'off';
  spendable: number;
  initialTab: Tab;
  /** Came back from Stripe without paying. */
  cancelled?: boolean;
  /** Open "Get …" for this plan straight away (after signing up from the pricing page). */
  buy?: PaidPlan;
}) {
  const pathname = usePathname();
  const router = useRouter();
  useShellCrumbs({
    path: pathname,
    items: [
      { label: 'Settings', href: '/settings' },
      { label: 'Billing and usage', href: '/settings/billing' },
      { label: 'Plans' },
    ],
    back: '/settings/billing',
  });
  const [tab, setTab] = useState<Tab>(initialTab);
  // Here to buy (from the pricing page): open "Get …" straight away.
  const [confirm, setConfirm] = useState<PlanOffer | null>(() =>
    buy && mode !== 'off' ? (offers.find((o) => o.plan === buy) ?? null) : null,
  );
  const [openCheckout, setOpenCheckout] = useState<{ offer: PlanOffer; url: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'neutral' | 'warning' | 'success'; text: string } | null>(
    cancelled
      ? { tone: 'neutral', text: 'Payment cancelled. Nothing was charged.' }
      : buy && !offers.some((o) => o.plan === buy)
        ? {
            tone: 'neutral',
            text: `You already have ${PLAN_NAMES[current]}, which includes ${PLAN_NAMES[buy]}.`,
          }
        : mode === 'off'
          ? { tone: 'warning', text: 'Payments are paused for a moment. Please try again later.' }
          : null,
  );

  // Back from Stripe without paying, or here to buy: tidy the address.
  useEffect(() => {
    if (cancelled || buy)
      window.history.replaceState(null, '', initialTab === 'business' ? '?tab=business' : pathname);
  }, [cancelled, buy, initialTab, pathname]);

  // After cancelling on Stripe's page, that page is still open there: start a new one instead.
  const pay = async (offer: PlanOffer, fresh = cancelled) => {
    setPaying(true);
    setError(null);
    const r = await startCheckout({ kind: 'plan', plan: offer.plan }, fresh);
    if (r.kind === 'left') return; // the browser is on its way to Stripe
    setPaying(false);
    if (r.kind === 'open') {
      setConfirm(null);
      setOpenCheckout({ offer, url: r.url });
    } else if (r.alreadyOwned) {
      setConfirm(null);
      setMessage({ tone: 'neutral', text: r.message });
      router.refresh();
    } else setError(r.message);
  };

  const pick = (t: string) => {
    const next = t === 'business' ? 'business' : 'personal';
    setTab(next);
    window.history.replaceState(null, '', next === 'business' ? '?tab=business' : pathname);
  };

  const title =
    current === 'plus'
      ? 'You have the top plan'
      : current === 'pro'
        ? 'You own Jack Personal'
        : 'Pay once. Keep it for life.';
  const sub =
    current === 'plus'
      ? 'Nothing more to unlock. When you run low, add credits: they roll over until you use them.'
      : current === 'pro'
        ? `${boughtAt ? `Bought on ${formatDay(boughtAt)}. ` : ''}Move up to Plus by paying only the difference.`
        : 'No subscription and no monthly charge. Each plan comes with credits, and you can top up any time.';

  return (
    <div className="pl">
      <div className="pl-head">
        <h1 className="pl-title">{title}</h1>
        <p className="pl-sub">{sub}</p>
      </div>
      {message && (
        <Banner tone={message.tone} className="pl-banner" onDismiss={() => setMessage(null)}>
          {message.text}
        </Banner>
      )}
      <Tabs
        variant="segmented"
        className="pl-tabs"
        label="Plan type"
        value={tab}
        onChange={pick}
        items={[
          { value: 'personal', label: 'Personal' },
          { value: 'business', label: 'Business' },
        ]}
      />

      {tab === 'personal' ? (
        <div
          key="personal"
          role="tabpanel"
          aria-label="Personal plans"
          className="pl-cards"
          style={{ ['--n' as string]: 3 }}
        >
          {PERSONAL.map((p, i) => {
            const isCurrent = p.key === current;
            const below = RANK[p.key] < RANK[current];
            const offer = offers.find((o) => o.plan === p.key);
            const list = p.key === 'free' ? 0 : PLANS[p.key].cents;
            return (
              <section
                key={p.key}
                className={cx(
                  'pl-card',
                  (offer ? p.main || offer.upgrade : isCurrent) && 'main',
                  isCurrent && 'current',
                )}
                style={{ ['--i' as string]: i }}
                aria-labelledby={`pl-${p.key}`}
              >
                <div className="pl-name">
                  <h2 id={`pl-${p.key}`}>{PLAN_NAMES[p.key]}</h2>
                  {isCurrent ? (
                    <Badge tone="success" icon="check">
                      {p.key === 'free' ? 'Current' : 'Yours for life'}
                    </Badge>
                  ) : offer?.upgrade ? (
                    <Badge icon={false}>Upgrade</Badge>
                  ) : p.main && current === 'free' ? (
                    <Badge icon={false}>Recommended</Badge>
                  ) : null}
                </div>

                <div className="pl-price">
                  <b>{offer ? usd(offer.cents) : usd(list)}</b>
                  <span>
                    {p.key === 'free' ? (
                      'forever'
                    ) : offer?.upgrade ? (
                      <>
                        <s>{usd(list)}</s> minus the {usd(list - offer.cents)} you paid
                      </>
                    ) : isCurrent && boughtAt ? (
                      `paid on ${formatDay(boughtAt)}`
                    ) : (
                      'one-time payment'
                    )}
                  </span>
                </div>
                <p className="pl-blurb">
                  {offer?.upgrade
                    ? `${n(offer.credits)} more credits, so you’ve had Plus’s full ${n(PLANS[offer.plan].credits)}.`
                    : isCurrent && p.key !== 'free'
                      ? `${n(spendable)} credits left. Top-ups roll over.`
                      : p.blurb}
                </p>

                {offer ? (
                  <Button
                    className="pl-cta"
                    variant={p.main || offer.upgrade ? 'primary' : 'secondary'}
                    disabled={mode === 'off'}
                    onClick={() => {
                      setError(null);
                      setConfirm(offer);
                    }}
                  >
                    {offer.upgrade
                      ? `Upgrade to ${p.key === 'plus' ? 'Plus' : 'Personal'} for ${usd(offer.cents)}`
                      : `Get ${p.key === 'plus' ? 'Plus' : 'Personal'} for ${usd(offer.cents)}`}
                  </Button>
                ) : isCurrent ? (
                  <Button className="pl-cta" disabled>
                    Your current plan
                  </Button>
                ) : (
                  <Button className="pl-cta" variant="ghost" disabled>
                    {below ? 'Included in your plan' : 'Not available'}
                  </Button>
                )}

                <ul className="pl-feats">
                  {p.features.map(([icon, t]) => (
                    <li key={t}>
                      <Icon name={icon} size={18} />
                      {t}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      ) : (
        <div
          key="business"
          role="tabpanel"
          aria-label="Business plans"
          className="pl-cards"
          style={{ ['--n' as string]: 2 }}
        >
          {BUSINESS.map((p, i) => (
            <section
              key={p.key}
              className="pl-card"
              style={{ ['--i' as string]: i }}
              aria-labelledby={`pl-${p.key}`}
            >
              <div className="pl-name">
                <h2 id={`pl-${p.key}`}>{p.name}</h2>
                <Badge icon={false}>Coming soon</Badge>
              </div>
              <div className="pl-price">
                <b>{p.price}</b>
                <span>{p.per}</span>
              </div>
              <p className="pl-blurb">{p.blurb}</p>
              <Button className="pl-cta" disabled>
                Coming soon
              </Button>
              <ul className="pl-feats">
                {p.features.map(([icon, t]) => (
                  <li key={t}>
                    <Icon name={icon} size={18} />
                    {t}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {tab === 'personal' && (
        <div className="pl-packs">
          <span className="pl-packs-label">{current === 'free' ? 'Or just add credits' : 'Add credits'}</span>
          {PACKS.map((p) => (
            <Link key={p.id} href={`/settings/billing?topup=${p.id}`} className="pl-pack">
              <Icon name="zap" size={16} />
              {n(p.credits)} for {p.price}
            </Link>
          ))}
        </div>
      )}

      <p className="pl-foot">
        <Icon name="lock" size={14} /> Paid securely with Stripe; your card never reaches us. Prices in US
        dollars; your bank may add a conversion fee. Plans are bought for your Personal space.{' '}
        <Link href="/settings/billing">See billing and usage</Link>
      </p>

      <Dialog
        open={!!confirm}
        title={
          confirm
            ? confirm.upgrade
              ? `Upgrade to ${PLANS[confirm.plan].name}`
              : `Get ${PLANS[confirm.plan].name}`
            : ''
        }
        description="One payment. Nothing renews, and you’re never charged again."
        width={520}
        onClose={() => !paying && setConfirm(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirm(null)} disabled={paying}>
              Cancel
            </Button>
            <Button
              variant="primary"
              icon="lock"
              loading={paying}
              onClick={() => confirm && void pay(confirm)}
            >
              {confirm ? `Pay ${usd(confirm.cents)} with Stripe` : 'Pay'}
            </Button>
          </>
        }
      >
        {confirm && (
          <div className="pl-confirm">
            <div className="pl-lines">
              <div>
                <span>
                  {confirm.upgrade
                    ? `${PLANS[confirm.plan].name}, upgrade from ${PLAN_NAMES[current]}`
                    : `${PLANS[confirm.plan].name}, plan for life`}
                </span>
                <b>{usd(confirm.cents)}.00</b>
              </div>
              <div className="muted">
                <span>{n(confirm.credits)} credits</span>
                <span>included</span>
              </div>
              <div className="total">
                <span>Total today</span>
                <b>{usd(confirm.cents)}.00 USD</b>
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
                  ? `The ${n(spendable)} credits you have now stay. ${n(confirm.credits)} more are added.`
                  : `${n(confirm.credits)} credits are added.`}
              </li>
              <li>
                <Icon name="receipt" size={16} />
                Stripe emails you a receipt, and it stays in Billing.
              </li>
              {confirm.plan === 'pro' && offers.some((o) => o.plan === 'plus') && (
                <li>
                  <Icon name="arrow-up" size={16} />
                  <span>
                    Want more credits?{' '}
                    <button
                      type="button"
                      className="pl-link"
                      onClick={() => setConfirm(offers.find((o) => o.plan === 'plus') ?? null)}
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
              You’ll pay on Stripe’s secure page, then come straight back here. Charged in US dollars; your
              bank may convert it and add a fee.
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
    </div>
  );
}
