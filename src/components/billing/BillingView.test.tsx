import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/settings/billing',
  useRouter: () => ({ refresh: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/components/shell/crumbs', () => ({ useShellCrumbs: () => undefined }));
vi.mock('./billing.css', () => ({}));
vi.mock('./plans.css', () => ({}));
vi.mock('./subscriptions', () => ({ openManage: vi.fn(async () => ({ kind: 'left' })) }));

import { BillingView } from './BillingView';

const end = '2027-01-16T11:39:05.000Z';
const summary = (subscription: unknown) =>
  ({
    plan: {
      key: 'pro',
      label: 'Jack Personal',
      monthlyCredits: 2000,
      periodStart: '2026-12-16T11:39:05.000Z',
      periodEnd: end,
      paidUntil: '2027-01-16T23:39:05.000Z',
      interval: 'month',
      boughtAt: null,
      ended: null,
    },
    credits: { spendable: 3200, plan: 2000, topup: 1200, held: 0, monthly: 2000 },
    storage: { usedBytes: 0, limitBytes: 20e9 },
    byTool: [],
    usedThisPeriod: 0,
    offers: [],
    payments: 'live',
    checkoutProvider: 'indexx_pay',
    subscriptions: true,
    subscription,
  }) as never;
const props = { history: { items: [], nextCursor: null }, payments: { items: [], mode: 'live' } as never };

describe('BillingView: a plan that renews', () => {
  afterEach(cleanup);

  it('cancelled: says when it ends and offers Manage plan, not "nothing renews"', () => {
    render(
      <BillingView
        {...props}
        summary={summary({
          status: 'cancelled',
          plan: 'pro',
          interval: 'month',
          renewsOn: null,
          endsOn: end,
          paymentDue: false,
        })}
      />,
    );
    expect(screen.getByText(/Cancelled: you keep/)).toBeTruthy();
    expect(screen.queryByText(/Nothing renews by itself/)).toBeNull();
    expect(screen.getByRole('button', { name: /Manage plan/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Add a month/ })).toBeNull();
  });

  it('active: says when it renews and for how much', () => {
    render(
      <BillingView
        {...props}
        summary={summary({
          status: 'active',
          plan: 'pro',
          interval: 'month',
          renewsOn: end,
          endsOn: null,
          paymentDue: false,
        })}
      />,
    );
    expect(screen.getByText(/Renews automatically on .* for \$20/)).toBeTruthy();
  });
});
