'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Badge, Banner, Button, Icon, Tabs, cx, type IconName } from '@/ui';
import { formatDay } from '@/lib/credits';
import { useShellCrumbs } from '@/components/shell/crumbs';
import { BuyPlanDialog } from './BuyPlanDialog';
import {
  PACKS,
  PLAN_NAMES,
  PLANS,
  REMIND_DAYS,
  daysLeft,
  usd,
  type Interval,
  type PaidPlan,
  type PlanKey,
  type PlanOffer,
} from './checkout';
import './plans.css';
import { INDEXX_PAY_SUPPORTS, IndexxPayMark, providerName, type CheckoutProvider } from './provider';
import { openManage, startSubscription, type SubscriptionShown } from './subscriptions';

type Tab = 'personal' | 'business';

export type { PlanOffer } from './checkout';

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
    blurb: 'Every AI, Jack’s browser, Wallet and apps.',
    features: [
      ['zap', '2,000 credits every month'],
      ['brain', 'Every model, incl. GPT, Claude Opus and Gemini Pro'],
      ['globe', 'Jack’s browser, Wallet and apps'],
      ['hard-drive', '20 GB of storage'],
      ['circle-check', 'Pay by the month or the year. Nothing renews by itself'],
    ],
  },
  {
    key: 'plus',
    blurb: 'For people who rely on Jack all day.',
    features: [
      ['zap', '7,500 credits every month'],
      ['check', 'Everything in Plus'],
      ['star', 'The most credits for each dollar'],
      ['circle-check', 'Pay by the month or the year. Nothing renews by itself'],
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

/**
 * "Plans": Free, Personal and Plus, paid for a month or a year at a time (nothing renews by
 * itself). Paying again adds time; Personal → Plus pays the difference for the time left.
 */
export function PlansView({
  current,
  offers,
  paidUntil,
  interval,
  ended,
  mode,
  provider,
  spendable,
  initialTab,
  cancelled = false,
  buy,
  subscriptions = false,
  subscription = null,
  subscribed = false,
}: {
  current: PlanKey;
  offers: PlanOffer[];
  /** The paid plan runs until here (null: Free, or given by hand). */
  paidUntil: string | null;
  interval: Interval | null;
  /** A paid plan that ran out recently. */
  ended: { plan: PaidPlan; at: string } | null;
  /** Stripe, the local stand-in, or off. */
  mode: 'live' | 'sample' | 'off';
  /** Who takes the payment. */
  provider?: CheckoutProvider;
  spendable: number;
  initialTab: Tab;
  /** Came back from Stripe without paying. */
  cancelled?: boolean;
  /** Open "Get …" for this straight away (after signing up from the pricing page). */
  buy?: { plan: PaidPlan; interval: Interval };
  /** Plans that renew automatically can be started (indexx Pay takes the payments). */
  subscriptions?: boolean;
  /** The plan that renews, if any. */
  subscription?: SubscriptionShown | null;
  /** Back from indexx Pay's sign-up page. */
  subscribed?: boolean;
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
  const [every, setEvery] = useState<Interval>(buy?.interval ?? interval ?? 'month');
  const offerFor = (plan: PaidPlan, i: Interval) =>
    offers.find((o) => o.plan === plan && o.kind === 'upgrade') ??
    offers.find((o) => o.plan === plan && o.interval === i) ??
    null;
  // Here to buy (from the pricing page): open "Get …" straight away.
  const [confirm, setConfirm] = useState<PlanOffer | null>(() =>
    buy && mode !== 'off' ? offerFor(buy.plan, buy.interval) : null,
  );
  const [message, setMessage] = useState<{ tone: 'neutral' | 'warning' | 'success'; text: string } | null>(
    // Back from indexx Pay: only say "renews automatically" when it does (not after a cancel).
    subscribed && !subscription?.endsOn
      ? {
          tone: 'success',
          text: subscription
            ? 'You’re subscribed. Your plan renews automatically; manage it here any time.'
            : 'You’re subscribed. It can take a moment to show here.',
        }
      : cancelled
        ? { tone: 'neutral', text: 'Payment cancelled. Nothing was charged.' }
        : buy && !offerFor(buy.plan, buy.interval)
          ? {
              tone: 'neutral',
              text: `You’re on ${PLAN_NAMES[current]}, which includes ${PLAN_NAMES[buy.plan]}.`,
            }
          : mode === 'off'
            ? { tone: 'warning', text: 'Payments are paused for a moment. Please try again later.' }
            : null,
  );

  // Back from indexx Pay: its message may land a moment after the shopper does.
  useEffect(() => {
    if (!subscribed) return;
    const t = setTimeout(() => router.refresh(), 2500);
    return () => clearTimeout(t);
  }, [subscribed, router]);

  const [going, setGoing] = useState(false);
  const leave = async (to: () => Promise<{ kind: 'left' } | { kind: 'error'; message: string }>) => {
    setGoing(true);
    const r = await to();
    if (r.kind === 'error') {
      setGoing(false);
      setMessage({ tone: 'warning', text: r.message });
    }
  };

  // Back from Stripe without paying, or here to buy: tidy the address.
  useEffect(() => {
    if (cancelled || buy || subscribed)
      window.history.replaceState(null, '', initialTab === 'business' ? '?tab=business' : pathname);
  }, [cancelled, buy, subscribed, initialTab, pathname]);

  const pick = (t: string) => {
    const next = t === 'business' ? 'business' : 'personal';
    setTab(next);
    window.history.replaceState(null, '', next === 'business' ? '?tab=business' : pathname);
  };

  const paid = current !== 'free';
  // A plan that renews: paying again by hand would pay twice.
  const renewing = !!subscription;
  const left = paidUntil ? daysLeft(paidUntil) : null;
  const soon = left !== null && left <= REMIND_DAYS;
  const title = subscription
    ? subscription.paymentDue
      ? `Your ${PLAN_NAMES[subscription.plan]} payment didn’t go through`
      : subscription.endsOn
        ? `Your ${PLAN_NAMES[subscription.plan]} plan ends on ${formatDay(subscription.endsOn)}`
        : `You’re on ${PLAN_NAMES[subscription.plan]}${subscription.renewsOn ? `, renewing ${formatDay(subscription.renewsOn)}` : ''}`
    : ended && !paid
      ? `Your ${PLAN_NAMES[ended.plan]} plan ended on ${formatDay(ended.at)}`
      : paid && paidUntil
        ? soon
          ? `Your ${PLAN_NAMES[current]} plan ends ${left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`}`
          : `You’re on ${PLAN_NAMES[current]} until ${formatDay(paidUntil)}`
        : paid
          ? `You’re on ${PLAN_NAMES[current]}`
          : 'Pay for a month or a year';
  const sub = subscription
    ? subscription.paymentDue
      ? 'Update your card or pay another way within 14 days to keep your plan.'
      : subscription.endsOn
        ? 'You cancelled, so it won’t renew. Resume it any time before then on Manage plan.'
        : `Your plan renews automatically every ${subscription.interval} through indexx Pay. Cancel, change plan or update your card on Manage plan.`
    : ended && !paid
      ? 'Pay for a month or a year to get it back. Credits you bought are still yours.'
      : paid && paidUntil
        ? `Nothing renews by itself. Add a month or a year before ${formatDay(paidUntil)} to keep it${current === 'pro' ? ', or move up to Power for the time left' : ''}.`
        : paid
          ? 'Your plan was set up by our team. When you run low, add credits.'
          : subscriptions
            ? 'Subscribe and it renews automatically (cancel any time), or pay once for a month or a year with nothing renewing.'
            : 'One payment each time: no subscription to cancel and no surprise charges. We remind you before it ends.';

  return (
    <div className="pl">
      <div className="pl-head">
        <h1 className="pl-title">{title}</h1>
        <p className="pl-sub">{sub}</p>
        {renewing && (
          <Button
            className="pl-manage"
            variant={subscription!.paymentDue ? 'primary' : 'secondary'}
            disabled={going}
            onClick={() => leave(openManage)}
          >
            Manage plan
          </Button>
        )}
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
        <>
          <div className="pl-every" role="radiogroup" aria-label="Pay for">
            {(['month', 'year'] as const).map((i) => (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={every === i}
                className={cx('pl-every-opt', every === i && 'on')}
                onClick={() => setEvery(i)}
              >
                {i === 'month' ? 'Monthly' : 'Yearly'}
                {i === 'year' && <span className="pl-save">2 months free</span>}
              </button>
            ))}
          </div>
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
              const offer = p.key === 'free' ? null : offerFor(p.key, every);
              // A subscriber changes plan on Manage plan (charged the difference there), not here.
              const up = !subscription && offer?.kind === 'upgrade';
              const price = p.key === 'free' ? 0 : PLANS[p.key][every];
              return (
                <section
                  key={p.key}
                  className={cx(
                    'pl-card',
                    (paid ? isCurrent || up : p.main) && 'main',
                    isCurrent && 'current',
                  )}
                  style={{ ['--i' as string]: i }}
                  aria-labelledby={`pl-${p.key}`}
                >
                  <div className="pl-name">
                    <h2 id={`pl-${p.key}`}>{PLAN_NAMES[p.key]}</h2>
                    {isCurrent && subscription ? (
                      <Badge
                        tone={subscription.paymentDue ? 'warning' : 'success'}
                        icon={subscription.paymentDue || subscription.endsOn ? 'clock' : 'check'}
                      >
                        {subscription.paymentDue
                          ? 'Payment due'
                          : subscription.endsOn
                            ? `Ends ${formatDay(subscription.endsOn)}`
                            : `Renews ${formatDay(subscription.renewsOn ?? paidUntil ?? '')}`}
                      </Badge>
                    ) : isCurrent && paidUntil ? (
                      <Badge tone={soon ? 'warning' : 'success'} icon={soon ? 'clock' : 'check'}>
                        Until {formatDay(paidUntil)}
                      </Badge>
                    ) : isCurrent ? (
                      <Badge tone="success" icon="check">
                        Current
                      </Badge>
                    ) : up ? (
                      <Badge icon={false}>Upgrade</Badge>
                    ) : p.main && !paid ? (
                      <Badge icon={false}>Recommended</Badge>
                    ) : null}
                  </div>

                  <div className="pl-price">
                    <b>{up ? usd(offer!.cents) : usd(price)}</b>
                    <span>
                      {p.key === 'free'
                        ? 'forever'
                        : up
                          ? `for the ${daysLeft(offer!.until)} days left`
                          : every === 'year'
                            ? `a year · ${usd(Math.round(price / 12))} a month`
                            : 'a month'}
                    </span>
                  </div>
                  <p className="pl-blurb">
                    {up
                      ? `The difference for the time left on Plus. ${n(offer!.credits)} more credits now; then ${usd(PLANS.plus.month)} a month or ${usd(PLANS.plus.year)} a year.`
                      : isCurrent && p.key !== 'free'
                        ? `${n(spendable)} credits left. ${n(PLANS[p.key as PaidPlan].credits)} more on your next monthly refill.`
                        : p.blurb}
                  </p>

                  {renewing && p.key !== 'free' && !isCurrent && every !== subscription?.interval ? (
                    <Button className="pl-cta" variant="ghost" disabled>
                      {`Your plan renews every ${subscription?.interval}`}
                    </Button>
                  ) : renewing && p.key !== 'free' ? (
                    <Button
                      className="pl-cta"
                      variant={isCurrent ? 'primary' : 'secondary'}
                      disabled={going}
                      onClick={() => leave(openManage)}
                    >
                      {isCurrent ? 'Manage plan' : `Change to ${PLANS[p.key as PaidPlan].short}`}
                    </Button>
                  ) : offer ? (
                    <Button
                      className="pl-cta"
                      variant={(paid ? isCurrent || up : p.main) ? 'primary' : 'secondary'}
                      disabled={mode === 'off'}
                      onClick={() => setConfirm(offer)}
                    >
                      {up
                        ? `Upgrade to Power for ${usd(offer.cents)}`
                        : offer.kind === 'renew'
                          ? `Add a ${every} for ${usd(offer.cents)}`
                          : `Get ${PLANS[offer.plan].short} for ${usd(offer.cents)}`}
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
                        {subscriptions && t.endsWith('Nothing renews by itself')
                          ? 'Pay once, or subscribe and cancel any time'
                          : t}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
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
        {provider === 'indexx_pay' ? <IndexxPayMark size={14} /> : <Icon name="lock" size={14} />} Paid
        securely with {providerName(provider)}; your payment details never reach us. Prices in US dollars;
        your bank may add a conversion fee. Plans are for your Personal space.{' '}
        {subscriptions
          ? 'Pay once, or subscribe to renew automatically and cancel any time.'
          : 'They never renew by themselves.'}
        {provider === 'indexx_pay' && ` ${INDEXX_PAY_SUPPORTS}`}{' '}
        <Link href="/settings/billing">See billing and usage</Link>
      </p>

      <BuyPlanDialog
        offer={confirm}
        provider={provider}
        offers={offers}
        current={current}
        spendable={spendable}
        fresh={cancelled}
        onPick={setConfirm}
        subscribe={subscriptions && !renewing && mode !== 'off'}
        onOwned={(text) => {
          setMessage({ tone: 'neutral', text });
          router.refresh();
        }}
      />
    </div>
  );
}
