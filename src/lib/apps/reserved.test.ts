import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isSitePath, RESERVED } from './reserved';

const root = join(__dirname, '../../app');
/** Route folders, looking inside (groups) like (app) and (auth). */
function routes(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const full = join(dir, n);
    if (!statSync(full).isDirectory() || n.startsWith('_') || n.startsWith('[')) return [];
    return n.startsWith('(') ? routes(full) : [n];
  });
}

describe('site addresses', () => {
  it('no page of the website can be taken as a handle', () => {
    const missing = routes(root).filter((r) => r !== 'fonts' && !RESERVED.has(r));
    expect(missing).toEqual([]);
  });
  it('tells a site from a page', () => {
    expect(isSitePath('/sam/shop')).toBe(true);
    expect(isSitePath('/sam/shop/about.html')).toBe(true);
    expect(isSitePath('/apps/123')).toBe(false);
    expect(isSitePath('/chat/abc')).toBe(false);
    expect(isSitePath('/sam')).toBe(false);
    expect(isSitePath('/')).toBe(false);
    expect(isSitePath('/signin')).toBe(false);
  });
});
