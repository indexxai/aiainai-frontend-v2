import { api, type Schemas } from '@/lib/api/client';
import { toApiError } from '@/lib/api/errors';

export type AppAsset = Schemas['AppAssetDto'];

/** A picture chosen in the chat box, shrunk and ready to send. */
export interface PickedImage {
  id: string;
  name: string;
  /** base64, no data: prefix */
  data: string;
  /** For the thumbnail */
  url: string;
  width: number;
  height: number;
}

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
/** Pictures in one message. */
export const MAX_IMAGES = 5;
/** Photos are shrunk to this many pixels on their longest side before sending. */
const MAX_SIDE = 1920;
const MAX_BYTES = 3 * 1024 * 1024;

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const loadImage = (url: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('unreadable'));
    img.src = url;
  });

/**
 * Gets a picture ready to send: big photos are shrunk (longest side 1920 px) and saved as WebP or
 * JPEG, so uploads stay small and pages load fast. GIFs are kept as they are (they may move).
 * Throws an Error with a plain message when the file can't be used.
 */
export async function prepareImage(file: File): Promise<PickedImage> {
  if (!IMAGE_TYPES.includes(file.type))
    throw new Error(`“${file.name}” isn’t a picture Jack can use. Try a PNG, JPG, WebP or GIF.`);
  const original = await readAsDataUrl(file);
  const img = await loadImage(original).catch(() => {
    throw new Error(`“${file.name}” couldn’t be opened as a picture.`);
  });
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const id = Math.random().toString(36).slice(2);
  const small = Math.max(w, h) <= MAX_SIDE && file.size <= 700 * 1024;
  if (file.type === 'image/gif' || small) {
    if (file.size > MAX_BYTES)
      throw new Error(`“${file.name}” is too big (${(file.size / 1024 / 1024).toFixed(1)} MB). Up to 3 MB.`);
    return { id, name: file.name, data: original.split(',')[1]!, url: original, width: w, height: h };
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
  let url = canvas.toDataURL('image/webp', 0.86);
  // Browsers without WebP output give back PNG: use JPEG for photos instead.
  if (!url.startsWith('data:image/webp') && file.type !== 'image/png')
    url = canvas.toDataURL('image/jpeg', 0.86);
  if (url.length * 0.75 > MAX_BYTES) url = canvas.toDataURL('image/jpeg', 0.75);
  return { id, name: file.name, data: url.split(',')[1]!, url, width: canvas.width, height: canvas.height };
}

/** Sends a picture to the project. Returns its path in the project (images/…), or an error message. */
export async function uploadImage(
  appId: string,
  pic: PickedImage,
): Promise<{ ok: true; asset: AppAsset } | { ok: false; message: string }> {
  const { data, error } = await api.POST('/api/apps/{id}/assets', {
    params: { path: { id: appId } },
    body: { name: pic.name.slice(0, 120), data: pic.data, width: pic.width, height: pic.height },
  });
  if (!data) return { ok: false, message: toApiError(error).message };
  return { ok: true, asset: data };
}

/**
 * The project's pictures as data: URLs, for the preview (it runs in a sealed frame that can't
 * fetch them itself). Already-loaded ones are reused.
 */
export async function loadPictures(
  appId: string,
  assets: AppAsset[],
  have: Record<string, string>,
): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(
    assets.map(async (a) => {
      if (have[a.path]) return void (out[a.path] = have[a.path]!);
      const res = await fetch(`/api/apps/${appId}/assets/${a.path.slice('images/'.length)}`, {
        credentials: 'include',
      }).catch(() => null);
      if (res?.ok) out[a.path] = await readAsDataUrl(await res.blob());
    }),
  );
  return out;
}

/** Puts the pictures into a preview page (every reference to images/… becomes its data). */
export function withPictures(html: string, pictures: Record<string, string>): string {
  let out = html;
  for (const [path, url] of Object.entries(pictures))
    out = out.replace(new RegExp(`(?:\\./)?${path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g'), url);
  return out;
}

/** Pictures pasted or dropped: only image files. */
export function imageFiles(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return [];
  const files: File[] = [];
  for (const item of Array.from(list as ArrayLike<File | DataTransferItem>)) {
    const f = item instanceof File ? item : item.kind === 'file' ? item.getAsFile() : null;
    if (f && f.type.startsWith('image/')) files.push(f);
  }
  return files;
}
