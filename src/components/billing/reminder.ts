import { formatDay } from '@/lib/credits';
import type { PaidPlan, PlanKey } from './checkout';

/** A plan's end is close enough to remind them (days). Server and client. */
export const REMIND_DAYS = 5;
export const daysLeft = (until: string, now = Date.now()) =>
  Math.max(0, Math.ceil((new Date(until).getTime() - now) / 86_400_000));
const NAMES: Record<PaidPlan, string> = { pro: 'Jack Personal', plus: 'Jack Plus' };

/**
 * Plans don't renew by themselves, so Jack says so in time: "Your Jack Personal plan ends in 3
 * days" (from REMIND_DAYS before), and "… ended on 8 Dec" for a while after. Nothing otherwise.
 */
export function planReminder(
  plan: PlanKey,
  paidUntil: string | null,
  ended: { plan: PaidPlan; at: string } | null,
  now = Date.now(),
): { tone: 'warning' | 'neutral'; text: string; action: string } | null {
  if (plan !== 'free' && paidUntil) {
    const left = daysLeft(paidUntil, now);
    if (left > REMIND_DAYS) return null;
    const when = left === 0 ? 'today' : left === 1 ? 'tomorrow' : `in ${left} days`;
    return {
      tone: 'warning',
      text: `Your ${NAMES[plan]} plan ends ${when}, on ${formatDay(paidUntil)}. It doesn’t renew by itself: pay for another month or year to keep it.`,
      action: 'Keep my plan',
    };
  }
  if (plan === 'free' && ended)
    return {
      tone: 'neutral',
      text: `Your ${NAMES[ended.plan]} plan ended on ${formatDay(ended.at)}, so you’re on Free. Credits you bought are still yours.`,
      action: `Get ${NAMES[ended.plan].replace('Jack ', '')} back`,
    };
  return null;
}
