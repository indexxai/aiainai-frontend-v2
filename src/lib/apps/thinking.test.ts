import { describe, expect, it } from 'vitest';
import { thoughtLine } from './thinking';

describe('thoughtLine', () => {
  it('shows the last heading Jack wrote', () => {
    expect(thoughtLine('**Reading the plan**\n\nIt needs a menu. **Choosing colours**\n\nWarm tones')).toBe(
      'Choosing colours',
    );
  });
  it('otherwise shows the last finished sentence, not one still arriving', () => {
    expect(thoughtLine('The page needs a menu and hours. Next I will pick a warm pal')).toBe(
      'The page needs a menu and hours.',
    );
    expect(thoughtLine('The page needs a menu and hours. A warm palette fits a bakery.')).toBe(
      'A warm palette fits a bakery.',
    );
  });
  it('shows nothing when there is nothing to say yet', () => {
    expect(thoughtLine('')).toBe('');
    expect(thoughtLine('Hmm')).toBe('');
  });
});
