import { describe, expect, it } from 'vitest';
import { guideFor, type Stage } from './guide';
import { nameFromIdea } from './plan';

describe('the next-step guide', () => {
  it('has a short, plain guide for every step and both kinds', () => {
    for (const stage of ['describe', 'plan', 'building', 'ready', 'full'] as Stage[]) {
      for (const kind of ['website', 'mobile'] as const) {
        const g = guideFor(stage, kind);
        expect(g.head.length).toBeGreaterThan(5);
        expect(g.steps.length).toBeGreaterThanOrEqual(3);
      }
    }
    expect(guideFor('ready', 'mobile').head).toContain('app');
    expect(guideFor('ready', 'website').head).toContain('website');
  });

  it('names a new project from the first words of the idea', () => {
    expect(nameFromIdea('  a landing   page for my bakery with a menu and order form')).toBe(
      'a landing page for my bakery',
    );
    expect(nameFromIdea('   ')).toBe('New project');
  });
});
