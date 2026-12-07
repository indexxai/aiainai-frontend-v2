'use client';
import { useRouter } from 'next/navigation';
import { Banner } from '@/ui';
import { creditsWarning, type CreditsLike } from '@/lib/credits';

/** "You have 12 credits left." with See plans / Add credits, when credits run low. Plans never run out. */
export function CreditsBanner({
  credits,
  plan,
  className,
}: {
  credits: CreditsLike;
  plan: 'free' | 'pro' | 'plus';
  className?: string;
}) {
  const router = useRouter();
  const warning = creditsWarning(credits);
  if (!warning) return null;
  return (
    <Banner
      tone={warning.tone}
      className={className}
      actionLabel={plan === 'free' ? 'See plans' : 'Add credits'}
      onAction={() =>
        router.push(plan === 'free' ? '/settings/billing/plans' : '/settings/billing?topup=1200')
      }
    >
      {warning.text}
    </Banner>
  );
}
