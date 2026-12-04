import { api, type Schemas } from '@/lib/api/client';
import { toApiError, type ApiError } from '@/lib/api/errors';
import type { AppData } from './build';

export type Live = Schemas['LiveDto'];
export type Address = Schemas['AddressDto'];

type Result<T> = { ok: true; value: T } | { ok: false; error: ApiError };

/** Lowercase words and hyphens, the way the server writes the project part of an address. */
export function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Same rule the server checks: 3 to 40 lowercase letters, numbers, single hyphens inside. */
export const validSlug = (s: string) => /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(s) && !s.includes('--');

/**
 * The website's own address, e.g. `jackai.si`. Set `NEXT_PUBLIC_PUBLISH_HOST` in production; while
 * developing it is whatever host the app is open on, so links work on localhost too.
 */
export function publishHost(): string {
  const set = process.env.NEXT_PUBLIC_PUBLISH_HOST;
  if (set) return set;
  return typeof window === 'undefined' ? 'jackai.si' : window.location.host;
}

/** What people read and share: `jackai.si/ayesha-khan/sunrise-bakery`. */
export const shownAddress = (path: string, host = publishHost()) => `${host}${path}`;

/** Where "Visit it" goes. */
export function visitUrl(path: string, host = publishHost()): string {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  return `${local ? 'http' : 'https'}://${host}${path}`;
}

export async function addressOf(id: string): Promise<Result<Address>> {
  const { data, error } = await api.GET('/api/apps/{id}/address', { params: { path: { id } } });
  return data ? { ok: true, value: data } : { ok: false, error: toApiError(error) };
}

/** Puts the app online (the first time, with the project name the person chose) or updates it. */
export async function putOnline(id: string, slug?: string): Promise<Result<AppData>> {
  const { data, error } = await api.POST('/api/apps/{id}/publish', {
    params: { path: { id } },
    body: slug ? { slug } : {},
  });
  return data ? { ok: true, value: data } : { ok: false, error: toApiError(error) };
}

export async function takeOffline(id: string): Promise<Result<AppData>> {
  const { data, error } = await api.DELETE('/api/apps/{id}/publish', { params: { path: { id } } });
  return data ? { ok: true, value: data } : { ok: false, error: toApiError(error) };
}
