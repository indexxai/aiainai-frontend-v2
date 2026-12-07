import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import { AppWorkspace } from '@/components/apps/AppWorkspace';
import { serverApi } from '@/lib/session';

export const metadata: Metadata = { title: 'App' };

export default async function AppPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ paid?: string; checkout?: string }>;
}) {
  const { id } = await params;
  const { paid, checkout } = await searchParams;
  const cookie = (await cookies()).toString();
  const res = await serverApi().GET('/api/apps/{id}', {
    params: { path: { id } },
    headers: { cookie },
    cache: 'no-store',
  });
  if (res.response.status === 404) notFound();
  if (!res.data) throw new Error(`Could not load the app (status ${res.response.status})`);
  // Back from paying for credits or a plan (or cancelling on Stripe's page) while building.
  const returned =
    paid === 'pro' || paid === 'plus' || paid === 'topup'
      ? { paid }
      : checkout === 'cancelled'
        ? { cancelled: true }
        : undefined;
  return <AppWorkspace key={id} initial={res.data} returned={returned} />;
}
