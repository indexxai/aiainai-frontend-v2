import { api } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';

export type PaidPlan = 'pro' | 'plus';
export type PlanKey = 'free' | PaidPlan;
export type CheckoutBody =
  { kind: 'topup'; pack: '500' | '1200' | '3000' } | { kind: 'plan'; plan: PaidPlan };

/** Credit packs (same as the backend's TOPUP_PACKS). */
export const PACKS = [
  { id: '500', credits: 500, price: '$5' },
  { id: '1200', credits: 1200, price: '$10', note: '200 extra' },
  { id: '3000', credits: 3000, price: '$25', note: '500 extra' },
] as const;

/** Plans bought once and kept for life (same as the backend's PLAN_PRICES). */
export const PLANS: Record<PaidPlan, { name: string; cents: number; credits: number }> = {
  pro: { name: 'Jack Personal', cents: 2000, credits: 2000 },
  plus: { name: 'Jack Plus', cents: 5000, credits: 7500 },
};

export const PLAN_NAMES: Record<PlanKey, string> = {
  free: 'Jack Free',
  pro: 'Jack Personal',
  plus: 'Jack Plus',
};

export const usd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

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
