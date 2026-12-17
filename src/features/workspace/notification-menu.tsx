'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Bell,
  BellOff,
  CalendarCheck,
  CheckCheck,
  ClipboardList,
  Clock,
  FileDown,
  Inbox,
  Star,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationCentreView, NotificationGroupKey, NotificationItemView } from '@/contracts/workspace';
import { CountBadge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { useSession } from '@/features/access/session-provider';
import { workspaceService } from '@/services/runtime/workspace';
import { notifyNotificationsChanged } from './notification-badge';

/** One icon per group, so a row is recognisable before it is read. */
const GROUP_ICON: Record<NotificationGroupKey, LucideIcon> = {
  action_required: AlertCircle,
  time: Clock,
  work: ClipboardList,
  requests: Inbox,
  evaluation: Star,
  periods: CalendarCheck,
  exports: FileDown,
};

/** Static classes: Tailwind cannot see an interpolated class name. */
const GROUP_TONE: Record<NotificationGroupKey, string> = {
  action_required: 'bg-warning-surface text-warning',
  time: 'bg-accent-subtle text-accent',
  work: 'bg-accent-subtle text-accent',
  requests: 'bg-accent-subtle text-accent',
  evaluation: 'bg-accent-subtle text-accent',
  periods: 'bg-accent-subtle text-accent',
  exports: 'bg-accent-subtle text-accent',
};

type Load =
  | { status: 'idle' | 'loading' }
  | { status: 'success'; data: NotificationCentreView }
  | { status: 'failure'; message: string };

function NotificationRow({ item, onOpen }: { item: NotificationItemView; onOpen: (item: NotificationItemView) => void }) {
  const Icon = GROUP_ICON[item.group] ?? Bell;
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(item)}
        className={cn(
          'flex w-full min-w-0 items-start gap-3 rounded-lg px-2.5 py-2.5 text-left transition-colors duration-150',
          'hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus',
          !item.isRead && 'bg-accent-subtle/40',
        )}
      >
        <span className={cn('grid size-10 shrink-0 place-items-center rounded-full', GROUP_TONE[item.group])}>
          <Icon aria-hidden className="size-4.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn('block text-body-sm text-ink break-words', item.isRead ? 'font-normal' : 'font-semibold')}>
            {item.title}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-body-sm text-ink-muted break-words">{item.body}</span>
          <span className={cn('mt-1 block text-caption', item.isRead ? 'text-ink-subtle' : 'font-semibold text-accent')}>
            {item.createdAtLabel}
            {item.requiresAction ? ' · Needs action' : ''}
          </span>
        </span>
        {/* Unread is shape and text as well as colour: a dot plus hidden words. */}
        {!item.isRead && (
          <span className="mt-3 size-2.5 shrink-0 rounded-full bg-accent" aria-hidden />
        )}
        <span className="sr-only">{item.isRead ? 'Read' : 'Unread'}</span>
      </button>
    </li>
  );
}

/**
 * The top-bar notification dropdown.
 *
 * The bell opens a panel instead of leaving the page: the newest notifications,
 * an All/Unread switch, "Mark all as read", and a link to the full centre.
 * Opening a notification marks it read and follows its link. Escape and an
 * outside click close it, and focus returns to the bell.
 */
export function NotificationMenu({ unreadCount }: { unreadCount: number }) {
  const { user } = useSession();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [tab, setTab] = React.useState<'all' | 'unread'>('all');
  const [load, setLoad] = React.useState<Load>({ status: 'idle' });
  const containerRef = React.useRef<HTMLDivElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const panelId = React.useId();
  const userId = user?.userId ?? '';

  const fetchCentre = React.useCallback(async () => {
    try {
      const result = await workspaceService.getNotifications(userId);
      setLoad(result.status === 'success'
        ? { status: 'success', data: result.data }
        : { status: 'failure', message: result.message });
    } catch {
      setLoad({ status: 'failure', message: 'Notifications could not be loaded.' });
    }
  }, [userId]);

  function close(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function toggle() {
    if (open) {
      close();
      return;
    }
    setOpen(true);
    setLoad(current => (current.status === 'success' ? current : { status: 'loading' }));
    void fetchCentre();
  }

  React.useEffect(() => {
    if (!open) return;
    headingRef.current?.focus();
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  async function openItem(item: NotificationItemView) {
    if (!item.isRead) {
      const result = await workspaceService.markNotificationRead(userId, item.id, true);
      if (result.status === 'success') setLoad({ status: 'success', data: result.data });
      notifyNotificationsChanged();
    }
    if (item.href) {
      close(false);
      router.push(item.href);
    }
  }

  async function markAll() {
    const result = await workspaceService.markAllNotificationsRead(userId);
    if (result.status === 'success') setLoad({ status: 'success', data: result.data });
    notifyNotificationsChanged();
  }

  const items = load.status === 'success'
    ? load.data.groups.flatMap(group => group.items).filter(item => tab === 'all' || !item.isRead)
    : [];
  const panelUnread = load.status === 'success' ? load.data.unreadCount : unreadCount;

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        className={cn(
          'relative inline-grid size-10 place-items-center rounded-full text-ink transition-colors duration-150',
          'hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
          open && 'bg-accent-subtle text-accent',
        )}
      >
        <Bell aria-hidden className="size-4.5" />
        {unreadCount > 0 && (
          <span className="pointer-events-none absolute -top-0.5 -right-1 rounded-full ring-2 ring-surface" aria-hidden>
            <CountBadge count={unreadCount} />
          </span>
        )}
      </button>
      {/* One contextual status for assistive technology, never a bare number. */}
      <span role="status" aria-atomic="true" className="sr-only">
        {unreadCount > 0 ? `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}` : ''}
      </span>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Notifications"
          className={cn(
            'fixed inset-x-2 top-16 z-[40] flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden',
            'rounded-xl border border-border bg-surface shadow-lg animate-[slide-up_150ms_ease-out]',
            'sm:absolute sm:inset-x-auto sm:top-[calc(100%+0.5rem)] sm:right-0 sm:w-[24rem] sm:max-h-[min(36rem,calc(100dvh-6rem))]',
          )}
        >
          <div className="flex items-center justify-between gap-2 px-4 pt-3">
            <h2 ref={headingRef} tabIndex={-1} className="text-h3 font-semibold text-ink focus:outline-none">
              Notifications
            </h2>
            <button
              type="button"
              onClick={() => void markAll()}
              disabled={panelUnread === 0}
              className={cn(
                'inline-flex min-h-8 items-center gap-1.5 rounded-md px-2 text-caption font-semibold text-accent transition-colors',
                'hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-focus',
                'disabled:cursor-not-allowed disabled:text-ink-subtle disabled:hover:bg-transparent',
              )}
            >
              <CheckCheck aria-hidden className="size-4" />
              Mark all as read
            </button>
          </div>

          <div className="flex gap-2 px-4 pt-2 pb-2" role="group" aria-label="Show">
            {(['all', 'unread'] as const).map(key => (
              <button
                key={key}
                type="button"
                aria-pressed={tab === key}
                onClick={() => setTab(key)}
                className={cn(
                  'inline-flex min-h-8 items-center rounded-full px-3 text-body-sm font-semibold transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                  tab === key ? 'bg-accent-subtle text-accent' : 'text-ink-muted hover:bg-surface-sunken',
                )}
              >
                {key === 'all' ? 'All' : `Unread${panelUnread > 0 ? ` (${panelUnread})` : ''}`}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2">
            {(load.status === 'loading' || load.status === 'idle') && (
              <div role="status" aria-busy className="space-y-3 p-2">
                <span className="sr-only">Loading notifications</span>
                {[0, 1, 2].map(row => (
                  <div key={row} className="flex items-center gap-3">
                    <Skeleton width="2.5rem" height="2.5rem" rounded="full" className="shrink-0" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <Skeleton height="0.875rem" />
                      <Skeleton height="0.75rem" width="66%" />
                    </div>
                  </div>
                ))}
              </div>
            )}
            {load.status === 'failure' && (
              <div className="px-3 py-6 text-center">
                <p className="text-body-sm text-ink-muted">{load.message}</p>
                <button
                  type="button"
                  onClick={() => { setLoad({ status: 'loading' }); void fetchCentre(); }}
                  className="mt-2 inline-flex min-h-8 items-center rounded-md px-2 text-body-sm font-semibold text-accent hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-focus"
                >
                  Try again
                </button>
              </div>
            )}
            {load.status === 'success' && items.length === 0 && (
              <div className="flex flex-col items-center px-3 py-8 text-center">
                <BellOff aria-hidden className="size-8 text-ink-subtle" />
                <p className="mt-2 text-body-sm font-semibold text-ink">
                  {tab === 'unread' ? 'You are all caught up' : 'No notifications yet'}
                </p>
                <p className="mt-1 text-caption text-ink-muted">
                  {tab === 'unread' ? 'Nothing unread right now.' : 'Updates about your time, work and requests appear here.'}
                </p>
              </div>
            )}
            {load.status === 'success' && items.length > 0 && (
              <ul className="space-y-0.5" aria-label={tab === 'unread' ? 'Unread notifications' : 'All notifications'}>
                {items.map(item => <NotificationRow key={item.id} item={item} onOpen={item => void openItem(item)} />)}
              </ul>
            )}
          </div>

          <div className="border-t border-border p-2">
            <Link
              href="/notifications"
              onClick={() => close(false)}
              className="flex min-h-10 items-center justify-center rounded-md text-body-sm font-semibold text-accent transition-colors hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-focus"
            >
              See all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
