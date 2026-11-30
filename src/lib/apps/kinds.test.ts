import { describe, expect, it } from 'vitest';
import { KIND_LIST, KINDS, kindOf } from './kinds';

describe('app kinds', () => {
  it('reads old and unknown values as websites', () => {
    expect(kindOf('mobile')).toBe('mobile');
    expect(kindOf('website')).toBe('website');
    expect(kindOf(undefined)).toBe('website');
    expect(kindOf('desktop')).toBe('website');
  });

  it('has the headings, a name and three ideas for each kind', () => {
    expect(KIND_LIST.map((k) => k.title)).toEqual(['AI website development', 'AI mobile app development']);
    for (const k of Object.values(KINDS)) {
      expect(k.ideas).toHaveLength(3);
      expect(k.ask).toBeTruthy();
      expect(k.noun).toBeTruthy();
    }
  });
});
