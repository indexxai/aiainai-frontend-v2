import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/billing/plans',
  useRouter: () => ({ refresh: vi.fn() }),
}));
vi.mock('@/components/shell/crumbs', () => ({ useShellCrumbs: () => undefined }));
vi.mock('./plans.css', () => ({}));
const subscribe = vi.fn(async () => ({ kind: 'left' as const }));
const manage = vi.fn(async () => ({ kind: 'left' as const }));
vi.mock('./subscriptions', () => ({
  startSubscription: (...a: unknown[]) => subscribe(...(a as [])),
  openManage: () => manage(),
}));

import { PlansView } from './PlansView';
import type { PlanOffer } from './checkout';

const until = new Date(Date.now() + 40 * 86_400_000).toISOString();
const offers: PlanOffer[] = [
  { plan: 'pro', interval: 'month', kind: 'buy', cents: 2000, credits: 2000, monthlyCredits: 2000, until },
  { plan: 'plus', interval: 'month', kind: 'buy', cents: 5000, credits: 7500, monthlyCredits: 7500, until },
];
const base = {
  current: 'free' as const,
  offers,
  paidUntil: null,
  interval: null,
  ended: null,
  mode: 'live' as const,
  provider: 'indexx_pay' as const,
  spendable: 0,
  initialTab: 'personal' as const,
};

describe('PlansView: plans that renew', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('one button per plan; its window renews automatically by default', () => {
    render(<PlansView {...base} subscriptions subscription={null} />);
    expect(screen.queryByRole('button', { name: /Subscribe:/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Get Plus for \$20/ }));
    const auto = screen.getByRole('radio', { name: /Renew automatically/ }) as HTMLInputElement;
    expect(auto.checked).toBe(true);
    expect(screen.getByRole('radio', { name: /Pay once/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Subscribe for \$20 a month/ }));
    expect(subscribe).toHaveBeenCalledWith('pro', 'month');
  });

  it('picking Pay once in the window shows the one-time payment', () => {
    render(<PlansView {...base} subscriptions subscription={null} />);
    fireEvent.click(screen.getByRole('button', { name: /Get Plus for \$20/ }));
    fireEvent.click(screen.getByRole('radio', { name: /Pay once/ }));
    expect(screen.getByRole('button', { name: /Pay \$20 with indexx Pay/ })).toBeTruthy();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it('shows no Subscribe button when subscriptions are off', () => {
    render(<PlansView {...base} subscriptions={false} subscription={null} />);
    expect(screen.queryByRole('button', { name: /Subscribe/ })).toBeNull();
  });

  it('a subscriber sees when it renews and Manage plan instead of paying again', () => {
    render(
      <PlansView
        {...base}
        current="pro"
        paidUntil={until}
        interval="month"
        subscriptions
        subscription={{
          status: 'active',
          plan: 'pro',
          interval: 'month',
          renewsOn: until,
          endsOn: null,
          paymentDue: false,
        }}
      />,
    );
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/renewing/);
    expect(screen.getAllByText(/renews automatically/i).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Subscribe/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Add a month/ })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /Manage plan/ })[0]!);
    expect(manage).toHaveBeenCalled();
  });

  it('a renewal that failed asks them to update their card', () => {
    render(
      <PlansView
        {...base}
        current="pro"
        paidUntil={until}
        interval="month"
        subscriptions
        subscription={{
          status: 'past_due',
          plan: 'pro',
          interval: 'month',
          renewsOn: until,
          endsOn: null,
          paymentDue: true,
        }}
      />,
    );
    expect(screen.getByText(/payment didn’t go through/i)).toBeTruthy();
  });

  it('a cancelled subscriber back from indexx Pay sees when it ends, not "renews automatically", and no prepaid upgrade price', () => {
    render(
      <PlansView
        {...base}
        current="pro"
        paidUntil={until}
        interval="month"
        subscribed
        subscriptions
        offers={[
          {
            plan: 'plus',
            interval: 'month',
            kind: 'upgrade',
            cents: 3148,
            credits: 5499,
            monthlyCredits: 7500,
            until,
          },
        ]}
        subscription={{
          status: 'cancelled',
          plan: 'pro',
          interval: 'month',
          renewsOn: null,
          endsOn: until,
          paymentDue: false,
        }}
      />,
    );
    expect(screen.queryByText(/You’re subscribed/)).toBeNull();
    expect(screen.getAllByText(/Ends /).length).toBeGreaterThan(0);
    expect(screen.queryByText(/\$31\.48/)).toBeNull();
  });
});
