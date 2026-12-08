export interface SseMessage {
  event: string;
  data: string;
}

/** Nothing at all (not even the server's heartbeat) arrived for `idleMs`: the line is dead. */
export class SseIdleError extends Error {
  constructor(idleMs: number) {
    super(`Nothing arrived for ${Math.round(idleMs / 1000)}s`);
  }
}

/**
 * Reads a text/event-stream response body. Yields one message per blank-line-separated block;
 * comment lines (heartbeats) are skipped. With `idleMs`, throws SseIdleError when no bytes at all
 * arrive for that long (a proxy can hold or drop a stream without closing it).
 */
export async function* readSse(
  body: ReadableStream<Uint8Array>,
  opts: { idleMs?: number } = {},
): AsyncGenerator<SseMessage> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const read = () => {
    if (!opts.idleMs) return reader.read();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const quiet = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new SseIdleError(opts.idleMs!));
        void reader.cancel().catch(() => {});
      }, opts.idleMs);
    });
    return Promise.race([reader.read(), quiet]).finally(() => clearTimeout(timer));
  };
  try {
    for (;;) {
      const { value, done } = await read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let idx: number;
      while ((idx = buffer.search(/\r?\n\r?\n/)) >= 0) {
        const block = buffer.slice(0, idx);
        buffer = buffer.slice(idx).replace(/^\r?\n\r?\n/, '');
        const msg = parseBlock(block);
        if (msg) yield msg;
      }
    }
    buffer += decoder.decode();
    const tail = parseBlock(buffer);
    if (tail) yield tail;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // Still reading after a cancel: the lock goes with the stream.
    }
  }
}

function parseBlock(block: string): SseMessage | null {
  let event = 'message';
  const data: string[] = [];
  for (const line of block.split(/\r?\n/)) {
    if (!line || line.startsWith(':')) continue;
    const colon = line.indexOf(':');
    const field = colon < 0 ? line : line.slice(0, colon);
    const value = colon < 0 ? '' : line.slice(colon + 1).replace(/^ /, '');
    if (field === 'event') event = value;
    else if (field === 'data') data.push(value);
  }
  return data.length ? { event, data: data.join('\n') } : null;
}
