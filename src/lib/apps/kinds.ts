import type { IconName } from '@/ui';

/** The two things Jack builds for people who don't write code. */
export type AppKind = 'website' | 'mobile';

export interface KindInfo {
  kind: AppKind;
  /** Tab label and page heading. */
  title: string;
  icon: IconName;
  /** What one of them is called in sentences ("a website"). */
  noun: string;
  sub: string;
  dialogTitle: string;
  namePlaceholder: string;
  emptyTitle: string;
  emptyHint: string;
  ask: string;
  askPlaceholder: string;
  ideas: string[];
}

export const KINDS: Record<AppKind, KindInfo> = {
  website: {
    kind: 'website',
    title: 'AI website development',
    icon: 'globe',
    noun: 'website',
    sub: 'Describe your website in plain words. Jack designs and builds it while you watch, you see it live, and you can download the whole project.',
    dialogTitle: 'New website',
    namePlaceholder: 'e.g. Bakery landing page',
    emptyTitle: 'No websites yet',
    emptyHint: 'Try “a landing page for my bakery” or “a portfolio for a photographer”.',
    ask: 'What should Jack build?',
    askPlaceholder:
      'Describe your website, e.g. a landing page for my bakery with a menu and an order form. Type, or tap the mic and say it.',
    ideas: [
      'A landing page for my bakery with a menu and order form',
      'A portfolio site for a photographer',
      'A to-do list that remembers my tasks',
    ],
  },
  mobile: {
    kind: 'mobile',
    title: 'AI mobile app development',
    icon: 'smartphone',
    noun: 'mobile app',
    sub: 'Describe your phone app in plain words. Jack designs every screen, you tap through it in a phone preview, and you get the project to turn into iPhone and Android apps.',
    dialogTitle: 'New mobile app',
    namePlaceholder: 'e.g. Habit tracker',
    emptyTitle: 'No mobile apps yet',
    emptyHint: 'Try “a habit tracker with a weekly view” or “a recipe app with a shopping list”.',
    ask: 'What should Jack build?',
    askPlaceholder:
      'Describe your phone app, e.g. a habit tracker with a weekly view and reminders. Type, or tap the mic and say it.',
    ideas: [
      'A habit tracker with a weekly view',
      'A recipe app with a shopping list',
      'A workout log with simple charts',
    ],
  },
};

export const KIND_LIST: KindInfo[] = [KINDS.website, KINDS.mobile];

/** Anything that isn't "mobile" is a website (apps made before kinds existed). */
export const kindOf = (value: string | null | undefined): AppKind =>
  value === 'mobile' ? 'mobile' : 'website';
