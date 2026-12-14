import { describe, expect, it } from 'vitest';
import { FOOTER_NAV, MAIN_NAV, PHONE_MORE, SIDEBAR_NAV, isActive, sectionFor } from './nav';

describe('navigation', () => {
  it('finds the section for nested paths', () => {
    expect(sectionFor('/')?.id).toBe('home');
    expect(sectionFor('/chat/abc123')?.id).toBe('chat');
    expect(sectionFor('/settings/billing')?.id).toBe('billing');
    expect(sectionFor('/chatter')).toBeUndefined();
  });

  it('highlights exactly one main item', () => {
    const active = MAIN_NAV.filter((s) => isActive(s, '/docs/q4-plan', 'personal'));
    expect(active.map((s) => s.id)).toEqual(['docs']);
  });

  it('highlights the Jack of the current space in conversations and v1 tools that are now his', () => {
    for (const path of ['/', '/chat/abc', '/research']) {
      expect(MAIN_NAV.filter((s) => isActive(s, path, 'personal')).map((s) => s.id)).toEqual(['jack']);
      expect(MAIN_NAV.filter((s) => isActive(s, path, 'business')).map((s) => s.id)).toEqual(['captain']);
    }
    expect(MAIN_NAV.map((s) => s.label)).toEqual([
      'Jack of all trades',
      'Captain Jack',
      'Chats',
      'Image',
      'Websites & apps',
      'Docs',
      'Activity',
      'Approvals',
      'Projects',
      'Files',
      'Wallet',
      'Memory',
      'Connections',
    ]);
  });

  it('highlights Projects and Files on their own pages', () => {
    expect(MAIN_NAV.filter((s) => isActive(s, '/projects/abc', 'personal')).map((s) => s.id)).toEqual([
      'projects',
    ]);
    expect(MAIN_NAV.filter((s) => isActive(s, '/files', 'business')).map((s) => s.id)).toEqual(['files']);
  });

  it('has Chats for past chats: the list on the phone, while a chat itself stays Jack’s', () => {
    expect(MAIN_NAV.filter((s) => isActive(s, '/chat', 'personal')).map((s) => s.id)).toEqual([
      'jack',
      'history',
    ]);
    expect(MAIN_NAV.find((s) => s.id === 'history')).toMatchObject({ href: '/chat', icon: 'message-square' });
    expect(PHONE_MORE[0]).toMatchObject({ id: 'history', href: '/chat' });
    // A conversation still belongs to Jack (crumbs and highlight), not to History.
    expect(sectionFor('/chat/abc')?.id).toBe('chat');
  });

  it('leaves the two Jacks out of the sidebar for now (the logo opens Jack’s home)', () => {
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('jack');
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('captain');
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('files');
    // Wallet and Connections open from Settings, which stays lit on their pages.
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('wallet');
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('connections');
    expect(isActive(FOOTER_NAV[0]!, '/wallet')).toBe(true);
    expect(isActive(FOOTER_NAV[0]!, '/connections')).toBe(true);
    expect(SIDEBAR_NAV.map((s) => s.id)).not.toContain('memory');
    expect(isActive(FOOTER_NAV[0]!, '/memory')).toBe(true);
    expect(SIDEBAR_NAV.map((s) => s.label)).toEqual([
      'Chats',
      'Image',
      'Websites & apps',
      'Docs',
      'Activity',
      'Approvals',
      'Projects',
    ]);
  });

  it('keeps Settings highlighted on the billing page', () => {
    expect(isActive(FOOTER_NAV[0]!, '/settings/billing')).toBe(true);
  });
});
