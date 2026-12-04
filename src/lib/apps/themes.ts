import type { Brief } from './plan';

/** Ready-made looks the person can tap. Colours are [background, main, second, text]. */
export const THEMES: { id: string; name: string; mood: string; colors: [string, string][] }[] = [
  {
    id: 'warm',
    name: 'Warm',
    mood: 'warm, friendly and a little playful',
    colors: [
      ['Cream', '#fff7ec'],
      ['Berry', '#c2255c'],
      ['Honey', '#f5a524'],
      ['Cocoa', '#3b2a24'],
    ],
  },
  {
    id: 'fresh',
    name: 'Fresh',
    mood: 'calm, fresh and trustworthy',
    colors: [
      ['Mist', '#f3f8f5'],
      ['Forest', '#2f7a5b'],
      ['Sage', '#9ccfb4'],
      ['Ink', '#16302a'],
    ],
  },
  {
    id: 'ocean',
    name: 'Ocean',
    mood: 'clear, modern and dependable',
    colors: [
      ['Foam', '#f0f7ff'],
      ['Blue', '#2563eb'],
      ['Sky', '#38bdf8'],
      ['Navy', '#0f1c3a'],
    ],
  },
  {
    id: 'sunset',
    name: 'Sunset',
    mood: 'energetic, bright and welcoming',
    colors: [
      ['Peach', '#fff4ee'],
      ['Orange', '#f97316'],
      ['Pink', '#ec4899'],
      ['Plum', '#3a1d12'],
    ],
  },
  {
    id: 'elegant',
    name: 'Elegant',
    mood: 'elegant, premium and calm',
    colors: [
      ['Ivory', '#faf7f2'],
      ['Bronze', '#8b6b3f'],
      ['Sand', '#d9c5a0'],
      ['Espresso', '#1f1a14'],
    ],
  },
  {
    id: 'night',
    name: 'Night',
    mood: 'bold, editorial and confident',
    colors: [
      ['Night', '#111114'],
      ['Violet', '#7c5cff'],
      ['Coral', '#ff7a59'],
      ['Snow', '#f4f4f6'],
    ],
  },
];

/** The brief with a ready-made look applied (names and colours only; the rest stays as it was). */
export function withTheme(brief: Brief, id: string): Brief {
  const t = THEMES.find((x) => x.id === id);
  if (!t) return brief;
  return {
    ...brief,
    look: { ...brief.look, mood: t.mood, colors: t.colors.map(([name, hex]) => ({ name, hex })) },
  };
}

export function activeTheme(brief: Brief): string {
  const hexes = brief.look.colors.map((c) => c.hex.toLowerCase()).join();
  return THEMES.find((t) => t.colors.map(([, h]) => h).join() === hexes)?.id ?? '';
}

/** Readable text colour on a background. */
export function onColor(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#14141a' : '#ffffff';
}
