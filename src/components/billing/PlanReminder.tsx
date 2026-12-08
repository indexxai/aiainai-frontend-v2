'use client';
import { useRouter } from 'next/navigation';
import { Banner } from '@/ui';
import type { PaidPlan, PlanKey } from './checkout';
import { planReminder } from './reminder';

export { planReminder } from './reminder';

export function PlanReminder({
  plan,
  paidUntil,
  ended,
  className,
}: {
  plan: PlanKey;
  paidUntil: string | null;
  ended: { plan: PaidPlan; at: string } | null;
  className?: string;
}) {
  const router = useRouter();
  const r = planReminder(plan, paidUntil, ended);
  if (!r) return null;
  return (
    <Banner
      tone={r.tone}
      icon="clock"
      className={className}
      actionLabel={r.action}
      onAction={() => router.push('/settings/billing/plans')}
    >
      {r.text}
    </Banner>
  );
}
