import type { IconName } from '@/ui';
import type { Schemas } from '@/lib/api/client';
import type { ModelMenu, ModelOption } from '@/lib/models';

export type ImageBatch = Schemas['ImageGenerationDto'];
export type ImageItem = Schemas['ImageItemDto'];
export type ImageRatio = ImageBatch['ratio'];
export type ImageStyle = ImageBatch['style'];

/** Picture shapes, named and explained for someone who has never made one (what each is good for). */
export const RATIOS: {
  value: ImageRatio;
  label: string;
  name: string;
  hint: string;
  w: number;
  h: number;
}[] = [
  { value: '1:1', label: '1:1', name: 'Square', hint: 'Instagram and Facebook posts', w: 14, h: 14 },
  { value: '16:9', label: '16:9', name: 'Wide', hint: 'Website banners, YouTube, slides', w: 20, h: 12 },
  { value: '9:16', label: '9:16', name: 'Tall', hint: 'Stories, Reels, phone wallpaper', w: 11, h: 18 },
  { value: '4:3', label: '4:3', name: 'Classic', hint: 'Presentations and blog pictures', w: 17, h: 13 },
  { value: '3:2', label: '3:2', name: 'Photo', hint: 'Printed photos and cards', w: 18, h: 12 },
];

/** The look of the picture, each with one line saying what it will look like. */
export const STYLES: { value: ImageStyle; label: string; hint: string }[] = [
  { value: 'photo', label: 'Photo', hint: 'Looks like a real photo taken with a camera.' },
  { value: 'illustration', label: 'Drawing', hint: 'A hand-drawn style, like in a magazine or book.' },
  { value: '3d', label: '3D', hint: 'Soft and rounded, like an animated film.' },
  {
    value: 'flat',
    label: 'Simple graphic',
    hint: 'Flat colours and simple shapes, good for posters and icons.',
  },
  { value: 'none', label: 'Let Jack choose', hint: 'Jack picks the look that suits your description.' },
];

export const COUNTS = [1, 2, 4] as const;

export const SUGGESTIONS: { icon: IconName; text: string; style: ImageStyle }[] = [
  { icon: 'store', text: 'A product photo of a coffee bag on a marble counter', style: 'photo' },
  { icon: 'megaphone', text: 'A bright poster for a summer sale', style: 'flat' },
  { icon: 'users', text: 'A friendly team photo for an About page', style: 'photo' },
  { icon: 'image', text: 'A calm desk by a window at sunrise', style: 'photo' },
];

export const MAX_PROMPT = 1000;

/**
 * Which model Auto will use for a style — the same rule as the backend
 * (aiainai-backend src/models/models.logic.ts, AUTO_IMAGE_PREFERENCE), for the cost line.
 */
const AUTO_PREFERENCE: Record<ImageStyle, string[]> = {
  photo: ['imagen', 'gpt-image', 'flux', 'seedream'],
  illustration: ['flux', 'gpt-image', 'seedream', 'imagen'],
  '3d': ['flux', 'gpt-image', 'imagen', 'seedream'],
  flat: ['flux', 'gpt-image', 'seedream', 'imagen'],
  none: ['gpt-image', 'imagen', 'flux', 'seedream'],
};

export function modelFor(menu: ModelMenu, key: string, style: ImageStyle): ModelOption | null {
  const usable = menu.models.filter((m) => !m.locked);
  if (key !== 'auto') return menu.models.find((m) => m.key === key) ?? null;
  for (const k of AUTO_PREFERENCE[style]) {
    const hit = usable.find((m) => m.key === k);
    if (hit) return hit;
  }
  return usable[0] ?? null;
}
