import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { AppsList } from '@/components/apps/AppsList';
import { serverApi } from '@/lib/session';

export const metadata: Metadata = { title: 'Websites & apps' };

export default async function Apps({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const cookie = (await cookies()).toString();
  const { data } = await serverApi().GET('/api/apps', { headers: { cookie }, cache: 'no-store' });
  return <AppsList apps={data ?? []} initialKind={tab === 'mobile' ? 'mobile' : 'website'} />;
}
