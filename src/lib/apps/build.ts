import { toApiError, type ApiError } from '@/lib/api/errors';
import type { Schemas } from '@/lib/api/client';
import { readSse } from '@/lib/chat/sse';

export type AppData = Schemas['AppDto'];

export interface BuildHandlers {
  /** What Jack is doing now, in plain words ("Checking every page…"). */
  onStep?: (text: string) => void;
  onModel?: (e: { model: string; modelName: string; auto: boolean; credits: number }) => void;
  onNote?: (text: string) => void;
  /** What Jack is thinking before he writes (new sites: a minute or more), in small pieces. */
  onThinking?: (text: string) => void;
  onFileStart?: (path: string) => void;
  /** Jack is changing parts of a file that exists (the whole new file follows in onFileEnd). */
  onFileEdit?: (path: string) => void;
  onFileDelta?: (path: string, text: string) => void;
  /** The file is complete and saved on the server. */
  onFileEnd?: (path: string, content: string) => void;
  onFileRemoved?: (path: string) => void;
  onFileSkipped?: (path: string, reason: string) => void;
}

export type BuildOutcome =
  | { kind: 'done'; app: AppData }
  /** `insufficient_credits`: a build paused, or a change needs more than is left. */
  | { kind: 'error'; app: AppData; code?: string; credits?: { needed: number; available: number } }
  | { kind: 'aborted' }
  /**
   * The stream was cut or went silent (a proxy such as Netlify's ends long requests, or the
   * network dropped). The build goes on on the server: follow it with `followBuild`.
   */
  | { kind: 'lost' }
  | { kind: 'request-failed'; error: ApiError };

/** The server pings every 5 s: this long with no bytes at all means the stream is gone. */
const STREAM_IDLE_MS = 12_000;

/**
 * Asks Jack to build or change an app (or finish one that paused when credits ran out) and
 * streams the changes. Aborting stops the build.
 */
export async function buildApp(
  id: string,
  body: { request: string; images?: string[] } | { resume: true },
  signal: AbortSignal,
  h: BuildHandlers,
): Promise<BuildOutcome> {
  let res: Response;
  try {
    res = await fetch(`/api/apps/${id}/build`, {
      method: 'POST',
      headers: { accept: 'text/event-stream', 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    return signal.aborted ? { kind: 'aborted' } : { kind: 'lost' };
  }
  if (!res.ok || !res.body)
    return { kind: 'request-failed', error: toApiError(await res.json().catch(() => null)) };
  try {
    for await (const m of readSse(res.body, { idleMs: STREAM_IDLE_MS })) {
      const d = JSON.parse(m.data);
      if (m.event === 'step') h.onStep?.(d.text);
      else if (m.event === 'model') h.onModel?.(d);
      else if (m.event === 'note') h.onNote?.(d.text);
      else if (m.event === 'thinking') h.onThinking?.(d.text);
      else if (m.event === 'file-start') h.onFileStart?.(d.path);
      else if (m.event === 'file-edit') h.onFileEdit?.(d.path);
      else if (m.event === 'file-delta') h.onFileDelta?.(d.path, d.text);
      else if (m.event === 'file-end') h.onFileEnd?.(d.path, d.content);
      else if (m.event === 'file-removed') h.onFileRemoved?.(d.path);
      else if (m.event === 'file-skipped') h.onFileSkipped?.(d.path, d.reason);
      else if (m.event === 'done') return { kind: 'done', app: d.app };
      else if (m.event === 'error') return { kind: 'error', app: d.app, code: d.code, credits: d.credits };
    }
  } catch {
    return signal.aborted ? { kind: 'aborted' } : { kind: 'lost' };
  }
  // Ended without saying done: cut by something in between.
  return signal.aborted ? { kind: 'aborted' } : { kind: 'lost' };
}

export type BuildState = Schemas['AppBuildStateDto'];

/** How often to check in on a build that is being followed. */
export const FOLLOW_EVERY_MS = 1500;
/** No word from the build for this long: it stopped somewhere (the server gives up on a quiet AI after a minute). */
const FOLLOW_STALE_MS = 4 * 60_000;

/**
 * Follows a build with short requests (each well under any proxy's limit) until it ends:
 * `onState` gets each check-in. Resolves with the last state, or null when stopped with `signal`
 * or when the build stopped answering.
 */
export async function followBuild(
  id: string,
  signal: AbortSignal,
  onState: (s: BuildState) => void | Promise<void>,
): Promise<BuildState | null> {
  let misses = 0;
  for (;;) {
    if (signal.aborted) return null;
    const res = await fetch(`/api/apps/${id}/progress`, {
      credentials: 'include',
      cache: 'no-store',
      signal,
    }).catch(() => null);
    if (signal.aborted) return null;
    const state = res?.ok ? ((await res.json().catch(() => null)) as BuildState | null) : null;
    if (state) {
      misses = 0;
      await onState(state);
      if (state.status !== 'building') return state;
      const last = new Date(state.progress?.at ?? state.updatedAt).getTime();
      if (Date.now() - last > FOLLOW_STALE_MS) return null;
    } else if (res && (res.status === 401 || res.status === 404)) return null;
    else if (++misses > 40) return null; // about a minute without reaching the server
    await new Promise((r) => setTimeout(r, FOLLOW_EVERY_MS));
  }
}
