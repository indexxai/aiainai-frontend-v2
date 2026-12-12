'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api/client';
import type { ChatSummary } from '@/lib/chat/client';
import { ChatsPanel } from '@/components/chat/ChatsPanel';
import { Icon } from '@/ui';
import '@/components/chat/chat.css';

/** Kept in this browser so Chats stays open (or closed) from one visit to the next. */
export const HISTORY_KEY = 'aiainai-history-open';

/**
 * Chats (v2, the sidebar's first item): every past conversation, in a panel beside the sidebar. Open a chat and the list
 * stays, so the next one is a click away. Search, rename, pin and delete work as on the Chats page.
 */
export function HistoryPanel({ onClose }: { onClose: () => void }) {
  const [list, setList] = useState<{ items: ChatSummary[]; nextCursor: string | null } | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.GET('/api/chats', {}).catch(() => ({ data: undefined }));
    if (data) {
      setFailed(false);
      setList({ items: data.items, nextCursor: data.nextCursor });
    } else setFailed(true);
  }, []);

  useEffect(() => {
    // Loaded when the panel opens (it is mounted only while open).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (!list)
    return (
      <aside className="cp-panel shell-history" aria-label="Chats" aria-busy={!failed}>
        <div className="cp-head">
          <h2>Chats</h2>
        </div>
        <div className="cp-empty">
          {failed ? (
            <>
              <Icon name="cloud-off" size={24} />
              <b>Couldn’t load your chats</b>
              <button type="button" className="as-btn sm" onClick={() => void load()}>
                Try again
              </button>
            </>
          ) : (
            <>
              <Icon name="loader-circle" size={24} className="as-spin" />
              <span>Loading your chats…</span>
            </>
          )}
        </div>
      </aside>
    );

  return (
    <ChatsPanel
      items={list.items}
      nextCursor={list.nextCursor}
      heading="Chats"
      onClose={onClose}
      onChanged={() => void load()}
      className="shell-history"
    />
  );
}
