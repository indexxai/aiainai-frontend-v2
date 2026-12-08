import { api } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';

export type PaidPlan = 'pro' | 'plus';
export type PlanKey = 'free' | PaidPlan;
export type Interval = 'month' | 'year';
export type CheckoutBody =
  { kind: 'topup'; pack: '500' | '1200' | '3000' } | { kind: 'plan'; plan: PaidPlan; interval: Interval };

/** Credit packs (same as the backend's TOPUP_PACKS). */
export const PACKS = [
  { id: '500', credits: 500, price: '$5' },
  { id: '1200', credits: 1200, price: '$10', note: '200 extra' },
  { id: '3000', credits: 3000, price: '$25', note: '500 extra' },
] as const;

/**
 * Paid plans, by the month or the year (same as the backend's PLAN_PRICES). Each is one payment;
 * nothing renews by itself. Credits refill every month while the plan is paid up.
 */
export const PLANS: Record<
  PaidPlan,
  { name: string; short: string; month: number; year: number; credits: number }
> = {
  pro: { name: 'Jack Personal', short: 'Personal', month: 2000, year: 20000, credits: 2000 },
  plus: { name: 'Jack Plus', short: 'Plus', month: 5000, year: 50000, credits: 7500 },
};

export const PLAN_NAMES: Record<PlanKey, string> = {
  free: 'Jack Free',
  pro: 'Jack Personal',
  plus: 'Jack Plus',
};

export const usd = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;
/** Always with cents: $1,500.00 */
export const usd2 = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** What can be bought now (from the billing summary). */
export interface PlanOffer {
  plan: PaidPlan;
  interval: Interval;
  /** A new term from today, one more after the one paid for, or Personal → Plus for the time left. */
  kind: 'buy' | 'renew' | 'upgrade';
  cents: number;
  /** Credits added right away. */
  credits: number;
  monthlyCredits: number;
  /** Paid up to here afterwards. */
  until: string;
}

export { REMIND_DAYS, daysLeft } from './reminder';

export type CheckoutStart =
  | { kind: 'left' }
  /** A checkout for the same thing is still open: offer to continue it or start over. */
  | { kind: 'open'; url: string }
  | { kind: 'error'; message: string; alreadyOwned: boolean };

/**
 * Open Stripe's payment page. On success the browser leaves the app (and comes back to
 * /settings/billing/paid). `fresh` closes a checkout for the same thing that is still open;
 * `returnTo` (a project) is where the person lands after paying or cancelling.
 */
export async function startCheckout(
  body: CheckoutBody,
  fresh = false,
  returnTo?: string,
): Promise<CheckoutStart> {
  const { data, error } = await api.POST('/api/billing/checkout', {
    body: { ...body, fresh, ...(returnTo ? { returnTo } : {}) },
  });
  if (data?.url && data.reused && !fresh) return { kind: 'open', url: data.url };
  if (data?.url) {
    window.location.assign(data.url);
    return { kind: 'left' };
  }
  const e = toApiError(error);
  const reason = (e.details as { reason?: string } | undefined)?.reason;
  return { kind: 'error', message: e.message, alreadyOwned: reason === 'already_owned' };
}
