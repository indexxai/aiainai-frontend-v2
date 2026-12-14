import type { IconName } from '@/ui';

export interface Section {
  id: string;
  label: string;
  href: string;
  icon: IconName;
  /** Jack of all trades and Captain Jack open Jack's home in their own space. */
  space?: 'personal' | 'business';
}

const HOME: Section = { id: 'home', label: 'Jack', href: '/', icon: 'compass' };

/**
 * Chats: all past conversations. In the sidebar it opens the Chats panel beside it (the chats stay
 * in reach while one is read); on the phone it is the Chats page.
 */
export const HISTORY: Section = { id: 'history', label: 'Chats', href: '/chat', icon: 'message-square' };

/**
 * Main sidebar order, from the v2 designs: the two Jacks first (Jack of all trades opens the
 * Personal space, Captain Jack the Business space); Docs and Image are their tools;
 * then what keeps you in control (Activity, Approvals, Wallet) and what Jack knows and can use.
 */
export const MAIN_NAV: Section[] = [
  { id: 'jack', label: 'Jack of all trades', href: '/', icon: 'compass', space: 'personal' },
  { id: 'captain', label: 'Captain Jack', href: '/', icon: 'briefcase', space: 'business' },
  HISTORY,
  // Making things first: pictures, websites & apps, docs; then the rest.
  { id: 'image', label: 'Image', href: '/image', icon: 'image' },
  { id: 'apps', label: 'Websites & apps', href: '/apps', icon: 'code' },
  { id: 'docs', label: 'Docs', href: '/docs', icon: 'file-text' },
  { id: 'activity', label: 'Activity', href: '/activity', icon: 'history' },
  { id: 'approvals', label: 'Approvals', href: '/approvals', icon: 'hand' },
  { id: 'projects', label: 'Projects', href: '/projects', icon: 'folder' },
  { id: 'files', label: 'Files', href: '/files', icon: 'paperclip' },
  { id: 'wallet', label: 'Wallet', href: '/wallet', icon: 'credit-card' },
  { id: 'memory', label: 'Memory', href: '/memory', icon: 'brain' },
  { id: 'connections', label: 'Connections', href: '/connections', icon: 'link' },
];

/**
 * Hidden from the sidebar for now: the two Jacks' items (the logo and name at the top left open
 * Jack's home instead, and the Personal / Business switch in the header changes space) and Files
 * (still reachable at /files and from the phone's More sheet). Wallet, Connections and Memory
 * open from Settings, which stays highlighted on their pages.
 */
export const HIDDEN_NAV = new Set(['jack', 'captain', 'files', 'wallet', 'connections', 'memory']);

/** What the sidebar shows. */
export const SIDEBAR_NAV: Section[] = MAIN_NAV.filter((s) => !HIDDEN_NAV.has(s.id));

export const FOOTER_NAV: Section[] = [
  { id: 'settings', label: 'Settings', href: '/settings', icon: 'settings' },
  { id: 'help', label: 'Help', href: '/help', icon: 'circle-help' },
];

/** Phone bottom tabs (v2 phone design). "More" opens a sheet instead of a page. */
export const PHONE_TABS: Section[] = [
  { id: 'home', label: 'Jack', href: '/', icon: 'compass' },
  { id: 'activity', label: 'Activity', href: '/activity', icon: 'history' },
  { id: 'approvals', label: 'Approvals', href: '/approvals', icon: 'hand' },
];

export const PHONE_MORE: Section[] = [
  HISTORY,
  { id: 'image', label: 'Image', href: '/image', icon: 'image' },
  { id: 'apps', label: 'Websites & apps', href: '/apps', icon: 'code' },
  { id: 'docs', label: 'Docs', href: '/docs', icon: 'file-text' },
  { id: 'projects', label: 'Projects', href: '/projects', icon: 'folder' },
  { id: 'files', label: 'Files', href: '/files', icon: 'paperclip' },
];

export const PHONE_MORE_ROWS: Section[] = [
  { id: 'settings', label: 'Settings', href: '/settings', icon: 'settings' },
  { id: 'billing', label: 'Plan and billing', href: '/settings/billing', icon: 'receipt' },
  { id: 'help', label: 'Help', href: '/help', icon: 'circle-help' },
];

/**
 * v1 pages that stay reachable (links, history) but are no longer in the menu. Conversations
 * are Jack's, so Chat highlights Jack; Research and Files become Jack's tools.
 */
const JACK_PAGES: Section[] = [
  { id: 'chat', label: 'Conversation', href: '/chat', icon: 'message-square' },
  { id: 'research', label: 'Research', href: '/research', icon: 'globe' },
  { id: 'browser', label: 'Jack’s browser', href: '/browser', icon: 'globe' },
];

const JACK_IDS = new Set(JACK_PAGES.map((p) => p.id));

const ALL: Section[] = [
  HOME,
  // History opens a panel; its page (/chat) is Jack's list of conversations.
  ...MAIN_NAV.filter((s) => !s.space && s.id !== 'history'),
  ...JACK_PAGES,
  ...FOOTER_NAV,
  /** Shown instead of the Business space until Captain Jack launches. */
  { id: 'captain-soon', label: 'Captain Jack', href: '/captain-jack', icon: 'briefcase' },
  { id: 'inbox', label: 'Inbox', href: '/inbox', icon: 'bell' },
  { id: 'billing', label: 'Plan and billing', href: '/settings/billing', icon: 'receipt' },
];

/** The section a path belongs to: the longest matching href wins ("/settings/billing" over "/settings"). */
export function sectionFor(pathname: string): Section | undefined {
  return ALL.filter((s) =>
    s.href === '/' ? pathname === '/' : pathname === s.href || pathname.startsWith(`${s.href}/`),
  ).sort((a, b) => b.href.length - a.href.length)[0];
}

export function isActive(section: Section, pathname: string, space?: 'personal' | 'business'): boolean {
  // History lights up on the list of conversations (its own page on the phone).
  if (section.id === 'history') return pathname === '/chat';
  const current = sectionFor(pathname);
  if (!current) return false;
  // Captain Jack's "coming soon" page lights up Captain Jack.
  if (current.id === 'captain-soon') return section.space === 'business';
  // The two Jacks: Jack's pages, in their own space.
  if (section.space) return section.space === space && (current.id === 'home' || JACK_IDS.has(current.id));
  // Billing, Wallet, Connections and Memory live under Settings in the sidebar.
  if (section.id === 'settings' && ['billing', 'wallet', 'connections', 'memory'].includes(current.id))
    return true;
  // Conversations, Research and Jack's browser belong to Jack.
  if (section.id === 'home' && JACK_IDS.has(current.id)) return true;
  return current.id === section.id;
}

/** Cookie remembering a collapsed desktop sidebar (read on the server to avoid a layout jump). */
export const SIDEBAR_COOKIE = 'aiainai-sidebar';
