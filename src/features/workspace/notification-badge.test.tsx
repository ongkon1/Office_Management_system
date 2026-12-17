import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { notifyNotificationsChanged, useUnreadNotificationCount } from './notification-badge';

const getNotifications = vi.hoisted(() => vi.fn());
vi.mock('@/services/runtime/workspace', () => ({ workspaceService: { getNotifications } }));

const centre = (unreadCount: number) => ({ status: 'success', data: { unreadCount, groups: [] } });

function Badge({ userId }: { userId?: string }) {
  return <output>{useUnreadNotificationCount(userId, '/dashboard')}</output>;
}

it('shows the real unread count and follows changes, never a fixed number', async () => {
  getNotifications.mockResolvedValue(centre(0));
  render(<Badge userId="u-1" />);
  await waitFor(() => expect(getNotifications).toHaveBeenCalledWith('u-1'));
  expect(screen.getByRole('status')).toHaveTextContent('0');

  getNotifications.mockResolvedValue(centre(2));
  act(() => notifyNotificationsChanged());
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('2'));

  getNotifications.mockResolvedValue(centre(1));
  act(() => window.dispatchEvent(new Event('focus')));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1'));
});

it('shows no count when the read fails or nobody is signed in', async () => {
  getNotifications.mockResolvedValue({ status: 'error', message: 'Unavailable' });
  const { rerender } = render(<Badge userId="u-1" />);
  await waitFor(() => expect(getNotifications).toHaveBeenCalled());
  expect(screen.getByRole('status')).toHaveTextContent('0');
  getNotifications.mockClear();
  rerender(<Badge />);
  expect(screen.getByRole('status')).toHaveTextContent('0');
  expect(getNotifications).not.toHaveBeenCalled();
});
