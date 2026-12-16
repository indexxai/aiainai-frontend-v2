import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { PlansView } from '@/components/billing/PlansView';
import { serverApi } from '@/lib/session';

export const metadata: Metadata = { title: 'Plans' };

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    checkout?: string;
    buy?: string;
    every?: string;
    subscribed?: string;
  }>;
}) {
  const { tab, checkout, buy, every, subscribed } = await searchParams;
  const cookie = (await cookies()).toString();
  const summary = await serverApi().GET('/api/billing/summary', { headers: { cookie }, cache: 'no-store' });
  if (!summary.data) throw new Error('Could not load billing');
  const s = summary.data;
  return (
    <PlansView
      current={s.plan.key}
      offers={s.offers}
      paidUntil={s.plan.paidUntil}
      interval={s.plan.interval}
      ended={s.plan.ended}
      mode={s.payments}
      provider={s.checkoutProvider}
      spendable={s.credits.spendable}
      initialTab={tab === 'business' ? 'business' : 'personal'}
      cancelled={checkout === 'cancelled'}
      subscriptions={s.subscriptions}
      subscription={s.subscription}
      subscribed={subscribed === '1'}
      buy={
        buy === 'pro' || buy === 'plus'
          ? { plan: buy, interval: every === 'year' ? 'year' : 'month' }
          : undefined
      }
    />
  );
}
