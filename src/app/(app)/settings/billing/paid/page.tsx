import type { Metadata } from 'next';
import { PaymentReturn } from '@/components/billing/PaymentReturn';

export const metadata: Metadata = { title: 'Payment' };

export default async function PaidPage({ searchParams }: { searchParams: Promise<{ checkout?: string }> }) {
  const { checkout } = await searchParams;
  const id = checkout && /^(cs_(test|live)_|sample_)[A-Za-z0-9_]{4,200}$/.test(checkout) ? checkout : null;
  return <PaymentReturn sessionId={id} />;
}
