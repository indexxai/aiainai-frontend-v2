import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AskJack } from './AskJack';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const setup = (content: string, busy = false, plan = []) => {
  const actions = { onAsk: vi.fn(), onDraft: vi.fn(), onChangePicture: vi.fn() };
  render(<AskJack m={{ content, plan }} busy={busy} actions={actions} />);
  return actions;
};

describe('AskJack', () => {
  afterEach(cleanup);

  it('is called Ask Jack and opens a guide for this answer', () => {
    setup('Use this:\n```js\nconsole.log(1)\n```');
    const btn = screen.getByRole('button', { name: 'Ask Jack' });
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(btn);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    const dialog = screen.getByRole('dialog', { name: 'Ask Jack' });
    expect(dialog.textContent).toContain('This answer has code');
    expect(screen.getByRole('button', { name: /Explain the code/ })).toBeTruthy();
    // The first suggestion has the focus.
    expect(document.activeElement?.textContent).toContain('Explain the code');
  });

  it('sends a suggestion, or puts one in the box to finish', () => {
    const a = setup('Paris is the capital of France.');
    fireEvent.click(screen.getByRole('button', { name: 'Ask Jack' }));
    fireEvent.click(screen.getByRole('button', { name: /Explain it more simply/ }));
    expect(a.onAsk).toHaveBeenCalledWith('Explain this in simpler words.');
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Ask Jack' }));
    fireEvent.click(screen.getByRole('button', { name: /Translate it/ }));
    expect(a.onDraft).toHaveBeenCalledWith('Translate this into ');
  });

  it('closes with Escape and on a click outside', () => {
    setup('Hello');
    const btn = screen.getByRole('button', { name: 'Ask Jack' });
    fireEvent.click(btn);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(btn);
    fireEvent.click(btn);
    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('moves between suggestions with the arrow keys', () => {
    setup('Hello');
    fireEvent.click(screen.getByRole('button', { name: 'Ask Jack' }));
    const items = screen.getAllByRole('button').filter((b) => b.classList.contains('aj-item')) as [
      HTMLElement,
      HTMLElement,
      ...HTMLElement[],
    ];
    fireEvent.keyDown(items[0], { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(items[1], { key: 'ArrowUp' });
    fireEvent.keyDown(items[0], { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items.at(-1));
  });

  it('does not send while Jack is answering', () => {
    const a = setup('Hello', true);
    fireEvent.click(screen.getByRole('button', { name: 'Ask Jack' }));
    const simpler = screen.getByRole('button', { name: /Explain it more simply/ }) as HTMLButtonElement;
    expect(simpler.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: /Translate it/ }));
    expect(a.onDraft).toHaveBeenCalled();
    expect(a.onAsk).not.toHaveBeenCalled();
  });
});
