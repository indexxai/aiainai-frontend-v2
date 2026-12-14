import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { PlanStep } from '@/lib/chat/client';
import { PlanCards } from './JackPlan';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => '/chat/1',
}));

const pic = (index: number, status: 'waiting' | 'done') => ({
  index,
  status,
  url: status === 'done' ? `/api/images/g1/files/${index}` : null,
  thumbUrl: status === 'done' ? `/api/images/g1/files/${index}?variant=thumb` : null,
  width: 1024,
  height: 1024,
});
const step = (over: Partial<PlanStep>): PlanStep => ({
  tool: 'image',
  title: 'Two more versions of Jack’s picture',
  status: 'done',
  detail: 'Changed · the earlier picture is kept',
  href: '/image/g1',
  images: [pic(0, 'done')],
  imageId: 'g1',
  ratio: '1:1',
  ...over,
});

describe('PlanCards: picture steps', () => {
  afterEach(cleanup);

  it('shows just the pictures when they are ready, no card above them', () => {
    render(<PlanCards steps={[step({})]} />);
    expect(screen.queryByText('Two more versions of Jack’s picture')).toBeNull();
    expect(screen.getByRole('img', { name: 'Two more versions of Jack’s picture' })).toBeTruthy();
  });

  it('no card while they are being made either', () => {
    render(
      <PlanCards
        steps={[step({ status: 'running', detail: 'Making 1 picture…', images: [pic(0, 'waiting')] })]}
      />,
    );
    expect(screen.queryByText('Making 1 picture…')).toBeNull();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('keeps the card when something went wrong', () => {
    render(
      <PlanCards
        steps={[step({ status: 'failed', detail: 'Not enough credits for pictures', images: [] })]}
      />,
    );
    expect(screen.getByText('Not enough credits for pictures')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Get more credits/ })).toBeTruthy();
  });

  it('keeps the card when the pictures were deleted', () => {
    render(<PlanCards steps={[step({ detail: 'These pictures were deleted', images: [] })]} />);
    expect(screen.getByText('These pictures were deleted')).toBeTruthy();
  });

  it('other steps keep their card', () => {
    render(
      <PlanCards
        steps={[{ tool: 'doc', title: 'Guide', status: 'done', detail: 'Ready to edit', href: '/docs/d1' }]}
      />,
    );
    expect(screen.getByRole('link', { name: /Guide/ })).toBeTruthy();
  });
});
