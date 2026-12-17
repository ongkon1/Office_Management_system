'use client';

import * as React from 'react';
import { workspaceService } from '@/services/runtime/workspace';

const CHANGED = 'notifications:changed';
/** New notifications arrive without a page action, so the badge also checks on its own. */
const REFRESH_MS = 60_000;

/** Tell the shell badge that a notification was read, unread or added. */
export function notifyNotificationsChanged(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGED));
}

/**
 * The viewer's real unread notification count for the shell badge.
 *
 * It re-reads on navigation, on window focus, on a change signalled by the
 * notification centre, and once a minute. A failed read shows no badge rather
 * than a stale or invented number.
 */
export function useUnreadNotificationCount(userId: string | undefined, pathname: string): number {
  const [count, setCount] = React.useState(0);

  React.useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    let latest = 0;
    const load = async () => {
      const request = ++latest;
      try {
        const result = await workspaceService.getNotifications(userId);
        if (cancelled || request !== latest) return;
        setCount(result.status === 'success' ? result.data.unreadCount : 0);
      } catch {
        if (!cancelled && request === latest) setCount(0);
      }
    };
    void load();
    const refresh = () => void load();
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    window.addEventListener(CHANGED, refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [userId, pathname]);

  return userId ? count : 0;
}
