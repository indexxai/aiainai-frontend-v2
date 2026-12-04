import { describe, expect, it } from 'vitest';
import { shownAddress, slugify, validSlug, visitUrl } from './publish';

describe('addresses', () => {
  it('writes the project part like the server does', () => {
    expect(slugify('Sunrise Bakery!')).toBe('sunrise-bakery');
    expect(slugify('Café & Co')).toBe('cafe-and-co');
    expect(slugify('***')).toBe('');
  });
  it('checks the project part', () => {
    expect(validSlug('my-shop')).toBe(true);
    for (const bad of ['a', 'My-Shop', '-a-', 'my--shop', 'my shop']) expect(validSlug(bad)).toBe(false);
  });
  it('builds what people read and where Visit goes', () => {
    expect(shownAddress('/sam/shop', 'jackai.si')).toBe('jackai.si/sam/shop');
    expect(visitUrl('/sam/shop', 'jackai.si')).toBe('https://jackai.si/sam/shop');
    expect(visitUrl('/sam/shop', 'localhost:3000')).toBe('http://localhost:3000/sam/shop');
  });
});
