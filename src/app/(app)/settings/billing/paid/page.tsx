import type { Metadata } from 'next';
import { PaymentReturn } from '@/components/billing/PaymentReturn';

export const metadata: Metadata = { title: 'Payment' };

export default async function PaidPage({
  searchParams,
}: {
  searchParams: Promise<{ checkout?: string; return?: string }>;
}) {
  const { checkout, return: back } = await searchParams;
  const id =
    checkout && /^(cs_(test|live)_|sample_|ipgw_)[A-Za-z0-9_]{4,200}$/.test(checkout) ? checkout : null;
  // Only a project in Websites & apps can be the way back (never an outside address).
  const returnTo = back && /^\/apps\/[a-f0-9]{24}$/.test(back) ? back : null;
  return <PaymentReturn sessionId={id} returnTo={returnTo} />;
}
