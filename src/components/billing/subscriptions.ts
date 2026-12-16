import { api } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';
import type { Interval, PaidPlan } from './checkout';

/** The plan that renews automatically through indexx Pay, as the billing summary shows it. */
export interface SubscriptionShown {
  status: 'active' | 'past_due' | 'cancelled';
  plan: PaidPlan;
  interval: Interval;
  /** Next automatic charge. */
  renewsOn: string | null;
  /** Cancelled: the plan ends here. */
  endsOn: string | null;
  /** A renewal failed; it must be paid within 14 days. */
  paymentDue: boolean;
}

export type GoResult = { kind: 'left' } | { kind: 'error'; message: string };

const go = (url: string | undefined, error: unknown): GoResult => {
  if (url) {
    window.location.assign(url);
    return { kind: 'left' };
  }
  return { kind: 'error', message: toApiError(error).message };
};

/** Open indexx Pay's sign-up page for a plan that renews. */
export async function startSubscription(plan: PaidPlan, interval: Interval): Promise<GoResult> {
  const { data, error } = await api.POST('/api/billing/subscription', { body: { plan, interval } });
  return go(data?.url, error);
}

/** Open indexx Pay's page to cancel, resume, change plan or update the card. */
export async function openManage(): Promise<GoResult> {
  const { data, error } = await api.POST('/api/billing/subscription/manage');
  return go(data?.url, error);
}
