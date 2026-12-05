import { api, type Schemas } from '@/lib/api/client';
import { toApiError, type ApiError } from '@/lib/api/errors';
import type { AppData } from './build';

export type Brief = Schemas['BriefDto'];

export type PlanOutcome = { ok: true; brief: Brief; name: string } | { ok: false; error: ApiError };

/** Jack works out what the person needs, in plain words, before any building. */
export async function planApp(id: string, request: string): Promise<PlanOutcome> {
  const { data, error } = await api.POST('/api/apps/{id}/plan', {
    params: { path: { id } },
    body: { request },
  });
  return data ? { ok: true, brief: data.brief, name: data.name } : { ok: false, error: toApiError(error) };
}

/** Saves the plan after the person changed a name or a colour. */
export async function saveBrief(
  id: string,
  brief: Brief,
): Promise<{ ok: true; app: AppData } | { ok: false; error: ApiError }> {
  const { data, error } = await api.PUT('/api/apps/{id}/brief', { params: { path: { id } }, body: brief });
  return data ? { ok: true, app: data } : { ok: false, error: toApiError(error) };
}

/** A short name for a brand-new app, from the first words of the idea (the plan renames it). */
export function nameFromIdea(idea: string): string {
  const words = idea.trim().replace(/\s+/g, ' ').split(' ').slice(0, 6).join(' ');
  return (words || 'New project').slice(0, 60);
}

const KEY = (id: string) => `jack-idea:${id}`;
/** Remembers what the person asked for, so the first build can use their own words. */
export function rememberIdea(id: string, idea: string) {
  try {
    sessionStorage.setItem(KEY(id), idea);
  } catch {}
}
/** Why the first plan could not be made on the home page, shown once when the project opens. */
export function rememberPlanError(id: string, message: string) {
  try {
    sessionStorage.setItem(`${KEY(id)}:error`, message);
  } catch {}
}
export function takePlanError(id: string): string {
  try {
    const m = sessionStorage.getItem(`${KEY(id)}:error`) ?? '';
    sessionStorage.removeItem(`${KEY(id)}:error`);
    return m;
  } catch {
    return '';
  }
}
export function recallIdea(id: string): string {
  try {
    return sessionStorage.getItem(KEY(id)) ?? '';
  } catch {
    return '';
  }
}
