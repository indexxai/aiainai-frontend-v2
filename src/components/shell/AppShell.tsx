'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import Image from 'next/image';
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Dialog, Icon, Sidebar, cx, type LinkLike, type NavEntry } from '@/ui';
import type { ShellSession } from '@/lib/session';
import { SignOutButton } from '@/components/account/SignOutButton';
import {
  FOOTER_NAV,
  SIDEBAR_NAV,
  PHONE_MORE,
  PHONE_MORE_ROWS,
  PHONE_TABS,
  isActive,
  sectionFor,
  type Section,
} from './nav';
import { CrumbsContext, type CrumbState } from './crumbs';
import { SpaceSwitch } from '@/components/space/SpaceSwitch';
import { openInSpace, saveSpace, type Space } from '@/lib/space';
import { SpaceContext } from '@/lib/space-context';
import { AssistantContext } from '@/lib/assistant';
import { usePendingApprovals } from '@/lib/approvals-count';
import { NewProjectDialog } from '@/components/projects/NewProjectDialog';
import { HISTORY_KEY, HistoryPanel } from './HistoryPanel';

/** The Personal / Business switch in the top bar: hidden for now (set to true to bring it back). */
const SHOW_SPACE_SWITCH = false;
import './shell.css';
import '@/components/space/space.css';

const NextLink: LinkLike = ({ children, ...props }) => <Link {...props}>{children}</Link>;

/** Nav labels that name the Personal assistant follow the name the person gave him. */
export const labelFor = (s: Section, a: ShellSession['assistant'], active: Space = 'personal'): string =>
  s.id === 'jack'
    ? a.title
    : active === 'business'
      ? s.label
      : s.id === 'home'
        ? a.name
        : s.id === 'browser'
          ? `${a.name}’s browser`
          : s.label;

const toEntries = (
  sections: Section[],
  pathname: string,
  space: ShellSession['space'],
  openSpace: (target: Space) => void,
  assistant: ShellSession['assistant'],
  businessOpen = true,
): NavEntry[] =>
  sections
    .filter((s) => businessOpen || s.id !== 'team')
    .map((s) => {
      const entry = {
        id: s.id,
        icon: s.icon,
        label: labelFor(s, assistant, space.active),
        active: isActive(s, pathname, space.active),
      };
      // Until Captain Jack launches, his item opens the "coming soon" page.
      if (s.space === 'business' && !businessOpen) return { ...entry, href: '/captain-jack' };
      // The other space's Jack is a button: it switches space (or opens Business set-up first).
      if (s.space && s.space !== space.active) return { ...entry, onClick: () => openSpace(s.space!) };
      return { ...entry, href: s.href };
    });

/**
 * The frame around every signed-in screen:
 * desktop (≥1280px) full sidebar · tablet (768–1279px) icon rail · phone (<768px) top bar + bottom tabs.
 * All three are rendered and switched with CSS, so there is no layout jump on load.
 */
export function AppShell({ session, children }: { session: ShellSession; children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const [newProject, setNewProject] = useState(false);
  const waiting = usePendingApprovals(session.inboxCount, pathname);
  // Chats: the list of past chats beside the sidebar (desktop and tablet). It belongs to Jack's
  // home and conversations: it stays open while chats are read, and closes when another section
  // (Projects, Docs, Approvals…) is opened, so that section is the only one lit.
  const [history, setHistory] = useState(false);
  const chatPage = pathname === '/' || pathname === '/chat' || pathname.startsWith('/chat/');
  const setHistorySaved = (v: boolean) => {
    setHistory(v);
    try {
      localStorage.setItem(HISTORY_KEY, v ? 'open' : 'closed');
    } catch {
      // storage blocked: still opens and closes for this visit
    }
  };
  useEffect(() => {
    // Read after the first render (the server can't see this browser's choice); only on Jack's pages.
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (chatPage && localStorage.getItem(HISTORY_KEY) === 'open') setHistory(true);
    } catch {
      // storage blocked: Chats starts closed
    }
    // once, on load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Chats pressed on another section's page: go to Jack's home and open the list there.
  const openChatsOnArrival = useRef(false);
  const openChats = () => {
    if (chatPage) {
      setHistorySaved(!history);
      return;
    }
    openChatsOnArrival.current = true;
    router.push('/');
  };
  useEffect(() => {
    // Arrived from Chats on another page: open the list. Went to another section: close it.
    const open = chatPage && openChatsOnArrival.current;
    openChatsOnArrival.current = false;
    if (open || !chatPage) setHistorySaved(open);
    // only when the page changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  const section = sectionFor(pathname);
  // Business is Captain Jack's; Personal is "Jack of all trades" (or the name the person gave him).
  const bridge = session.space.active === 'business' ? 'Captain Jack’s Bridge' : session.assistant.title;
  const title = section ? labelFor(section, session.assistant, session.space.active) : bridge;
  const [crumbState, setCrumbs] = useState<CrumbState | null>(null);
  const crumbs = crumbState?.path === pathname ? crumbState : null;

  // Close the More sheet when one of its links is followed.
  const closeOnLink = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('a')) setMoreOpen(false);
  };

  const openSpace = (target: Space) => {
    // Without a Business space (there's no set-up yet), Business shows Captain Jack's "coming soon".
    if (target === 'business' && (!session.businessOpen || !session.space.business)) {
      router.push('/captain-jack');
      return;
    }
    saveSpace(target);
    openInSpace();
  };

  const sidebarProps = {
    logoSrc: '/brand/jacks-ai-mark.png',
    productName: bridge,
    items: toEntries(
      SIDEBAR_NAV,
      pathname,
      session.space,
      openSpace,
      session.assistant,
      session.businessOpen,
    ).map((e) =>
      // Chats opens and closes its panel on Jack's pages, and goes there from other sections.
      e.id === 'history'
        ? {
            ...e,
            href: undefined,
            // Lit on Jack's pages (open list or not); the pressed state says whether the list is open.
            active: chatPage,
            pressed: history,
            onClick: openChats,
          }
        : e,
    ),
    footerItems: toEntries(
      FOOTER_NAV,
      pathname,
      session.space,
      openSpace,
      session.assistant,
      session.businessOpen,
    ),
    credits: { ...session.credits, topUpHref: '/settings/billing' },
    user: session.user,
    onNew: () => setNewProject(true),
    linkAs: NextLink,
    homeHref: '/',
  };

  return (
    <>
      <a className="as-skip" href="#main">
        Skip to content
      </a>
      <div className="shell">
        {/* Icons only on tablet and desktop; each name shows on hover (v2 sidebar). */}
        <Sidebar {...sidebarProps} rail className="shell-sidebar shell-sidebar-rail" />
        {history && <HistoryPanel onClose={() => setHistorySaved(false)} />}

        <div className="shell-body" data-section={section?.id}>
          <header className={cx('shell-header', !!crumbs?.actions && 'has-actions')}>
            {crumbs?.back ? (
              <Link href={crumbs.back} className="as-iconbtn shell-phone-only shell-back" aria-label="Back">
                <Icon name="arrow-left" size={22} />
              </Link>
            ) : (
              <Link href="/" className="shell-phone-brand" aria-label={`${bridge} home`}>
                <Image src="/brand/jacks-ai-mark.png" alt="" width={23} height={28} priority />
              </Link>
            )}
            {/* The Chats list was closed on a chat: open it again from here (tablet and desktop). */}
            {chatPage && !history && (
              <button
                type="button"
                className="as-iconbtn shell-desktop-only shell-open-chats"
                aria-label="Open Chats"
                data-tip="Open Chats"
                onClick={() => setHistorySaved(true)}
              >
                <Icon name="panel-left" size={20} />
              </button>
            )}
            <nav aria-label="Breadcrumb" className="shell-crumb">
              {crumbs ? (
                crumbs.items.map((c, i) => {
                  const last = i === crumbs.items.length - 1;
                  return (
                    <span key={i} className={cx('shell-crumb-item', !last && 'parent')}>
                      {last ? (
                        <span aria-current="page">{c.label}</span>
                      ) : c.href ? (
                        <Link href={c.href}>{c.label}</Link>
                      ) : (
                        <span>{c.label}</span>
                      )}
                      {!last && (
                        <span className="sep" aria-hidden>
                          /
                        </span>
                      )}
                    </span>
                  );
                })
              ) : (
                <span aria-current="page">{title}</span>
              )}
            </nav>
            {SHOW_SPACE_SWITCH && (
              <SpaceSwitch
                space={session.space}
                businessOpen={session.businessOpen}
                comingSoon={pathname === '/captain-jack'}
                className={cx('shell-space', pathname !== '/' && 'shell-space-away')}
              />
            )}
            <div className="shell-header-actions">
              {crumbs?.actions}
              <Link
                href="/approvals"
                className="as-iconbtn shell-desktop-only"
                aria-label={waiting > 0 ? `Approvals, ${waiting} waiting for you` : 'Approvals'}
                data-tip="Approvals"
                data-tip-end=""
              >
                <Icon name="bell" size={20} />
                {waiting > 0 && (
                  <span className="shell-dot" aria-hidden>
                    {waiting}
                  </span>
                )}
              </Link>
              <button
                type="button"
                className="shell-avatar-btn shell-phone-only"
                aria-label="Account and more"
                onClick={() => setMoreOpen(true)}
              >
                <span className="as-avatar">{session.user.initials}</span>
              </button>
            </div>
          </header>

          <main id="main" tabIndex={-1} className="shell-main">
            <SpaceContext.Provider value={session.space.active}>
              <AssistantContext.Provider value={session.assistant}>
                <CrumbsContext.Provider value={setCrumbs}>{children}</CrumbsContext.Provider>
              </AssistantContext.Provider>
            </SpaceContext.Provider>
          </main>

          <nav className="shell-tabs" aria-label="Main" data-space={session.space.active}>
            {PHONE_TABS.map((t) => {
              const on = isActive(t, pathname, session.space.active);
              return (
                <Link
                  key={t.id}
                  href={t.href}
                  className={cx('shell-tab', on && 'on')}
                  aria-current={on ? 'page' : undefined}
                >
                  <Icon name={t.icon} size={22} />
                  {labelFor(t, session.assistant, session.space.active)}
                  {t.id === 'approvals' && waiting > 0 && (
                    <>
                      <span className="shell-dot" aria-hidden>
                        {waiting}
                      </span>
                      <span className="sr-only">, {waiting} waiting for you</span>
                    </>
                  )}
                </Link>
              );
            })}
            <button
              type="button"
              className={cx('shell-tab', moreOpen && 'on')}
              aria-haspopup="dialog"
              onClick={() => setMoreOpen(true)}
            >
              <Icon name="more-horizontal" size={22} />
              More
            </button>
          </nav>
        </div>
      </div>

      <Dialog open={moreOpen} sheet title="More" onClose={() => setMoreOpen(false)}>
        <div className="shell-more" onClickCapture={closeOnLink}>
          <div className="shell-more-user">
            <span className="as-avatar">{session.user.initials}</span>
            <div>
              <b>{session.user.name}</b>
              <span>{session.user.detail}</span>
            </div>
          </div>
          <div className="shell-more-grid">
            {PHONE_MORE.filter((s) => session.businessOpen || s.id !== 'team').map((s) => (
              <Link key={s.id} href={s.href} className="shell-more-tile">
                <Icon name={s.icon} size={20} />
                {s.label}
              </Link>
            ))}
          </div>
          <div className="as-credits">
            <div className="top">
              <span>Credits</span>
              <b>{session.credits.remaining}</b>
            </div>
            <div className="bot">
              <span>{session.credits.plan}</span>
              <Link href="/settings/billing">Top up</Link>
            </div>
          </div>
          <div className="shell-more-rows">
            {PHONE_MORE_ROWS.map((s) => (
              <Link key={s.id} href={s.href} className="shell-more-row">
                <Icon name={s.icon} size={20} />
                <span>{s.label}</span>
                <Icon name="chevron-right" size={16} />
              </Link>
            ))}
          </div>
          <SignOutButton className="shell-more-signout" />
        </div>
      </Dialog>
      <NewProjectDialog open={newProject} onClose={() => setNewProject(false)} />
    </>
  );
}
