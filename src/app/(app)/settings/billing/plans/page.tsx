import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { PlansView } from '@/components/billing/PlansView';
import { serverApi } from '@/lib/session';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; checkout?: string; buy?: string }>;
}) {
  const { tab, checkout, buy } = await searchParams;
  const cookie = (await cookies()).toString();
  const summary = await serverApi().GET('/api/billing/summary', { headers: { cookie }, cache: 'no-store' });
  if (!summary.data) throw new Error('Could not load billing');
  const s = summary.data;
  return (
    <PlansView
      current={s.plan.key}
      offers={s.offers}
      boughtAt={s.plan.boughtAt}
      monthUntil={s.plan.paidUntil}
      mode={s.payments}
      spendable={s.credits.spendable}
      initialTab={tab === 'business' ? 'business' : 'personal'}
      cancelled={checkout === 'cancelled'}
      buy={buy === 'pro' || buy === 'plus' ? buy : undefined}
    />
  );
}
