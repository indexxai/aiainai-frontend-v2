import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { PlanStep } from '@/lib/chat/client';
import { ChatPictures } from './ChatPictures';

const pic = (index: number, status: 'waiting' | 'done' | 'failed') => ({
  index,
  status,
  url: status === 'done' ? `/api/images/g1/files/${index}` : null,
  thumbUrl: status === 'done' ? `/api/images/g1/files/${index}?variant=thumb` : null,
  width: status === 'done' ? 1024 : null,
  height: status === 'done' ? 1024 : null,
});

const step = (images: ReturnType<typeof pic>[], detail = '2 pictures ready'): PlanStep => ({
  tool: 'image',
  title: 'Cat on a sofa',
  status: 'done',
  detail,
  href: '/image/g1',
  images,
  imageId: 'g1',
  ratio: '1:1',
});

describe('ChatPictures', () => {
  afterEach(cleanup);

  it('keeps a place for pictures still coming, and shows one that did not come out', () => {
    render(<ChatPictures step={step([pic(0, 'waiting'), pic(1, 'failed')], 'Making 2 pictures…')} />);
    const bar = screen.getByRole('progressbar', { name: 'Creating image' });
    expect(bar.textContent).toMatch(/^Creating image\d+%$/);
    expect(screen.getByText('This one didn’t come out')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy' })).toBeNull();
    // Nothing to open in AI Image until one is ready.
    expect(screen.queryByRole('link', { name: 'Open in AI Image' })).toBeNull();
  });

  it('gives each picture Copy, Download and Change, and says which one is changed', () => {
    const onChange = vi.fn();
    render(<ChatPictures step={step([pic(0, 'done'), pic(1, 'done')])} onChange={onChange} />);
    expect(screen.getAllByRole('button', { name: 'Copy' })).toHaveLength(2);
    const downloads = screen.getAllByRole('link', { name: 'Download' });
    expect(downloads.map((a) => a.getAttribute('href'))).toEqual([
      '/api/images/g1/files/0?download=1',
      '/api/images/g1/files/1?download=1',
    ]);
    // Several pictures show their small preview; the large view has the full one.
    expect(screen.getByAltText('Cat on a sofa, picture 2').getAttribute('src')).toBe(
      '/api/images/g1/files/1?variant=thumb',
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Change' })[1]!);
    expect(onChange).toHaveBeenCalledWith({
      imageId: 'g1',
      index: 1,
      number: 2,
      thumbUrl: '/api/images/g1/files/1?variant=thumb',
    });
    // Each picture has an icon to open the batch in AI Image (shape, variations, edit part of it).
    const studio = screen.getAllByRole('link', { name: 'Open in AI Image' });
    expect(studio).toHaveLength(2);
    expect(studio.every((a) => a.getAttribute('href') === '/image/g1')).toBe(true);
    expect(screen.queryByText(/More options in AI Image/)).toBeNull();
  });

  it('shows a single picture in full, and no Change where it can’t be changed', () => {
    render(<ChatPictures step={step([pic(0, 'done')], '1 picture ready')} />);
    expect(screen.getByAltText('Cat on a sofa').getAttribute('src')).toBe('/api/images/g1/files/0');
    expect(screen.queryByRole('button', { name: 'Change' })).toBeNull();
  });

  it('opens a picture large', () => {
    render(<ChatPictures step={step([pic(0, 'done'), pic(1, 'done')])} onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'See Cat on a sofa, picture 1 larger' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog.querySelector('img')!.getAttribute('src')).toBe('/api/images/g1/files/0');
  });

  it('says when the browser can’t copy pictures', async () => {
    render(<ChatPictures step={step([pic(0, 'done')], '1 picture ready')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
    expect(await screen.findByText('This browser can’t copy pictures. Use Download instead.')).toBeTruthy();
  });
});
