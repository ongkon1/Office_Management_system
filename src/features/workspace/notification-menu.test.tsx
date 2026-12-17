import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { NotificationMenu } from './notification-menu';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/features/access/session-provider', () => ({ useSession: () => ({ user: { userId: 'u-1' } }) }));

const item = (id: string, isRead: boolean, href: string | null = `/tasks/${id}`) => ({
  id, type: 'task_assigned', title: `Task ${id} assigned`, body: 'Open it to start work.', createdAtLabel: '2 Sep 2026, 10:00',
  isRead, href, relatedLabel: null, group: 'work', groupLabel: 'Work', requiresAction: false,
});
const centre = (items: ReturnType<typeof item>[]) => ({
  status: 'success',
  data: { unreadCount: items.filter(i => !i.isRead).length, groups: [{ key: 'work', label: 'Work', items }] },
});
const service = vi.hoisted(() => ({
  getNotifications: vi.fn(), markNotificationRead: vi.fn(), markAllNotificationsRead: vi.fn(),
}));
vi.mock('@/services/runtime/workspace', () => ({ workspaceService: service }));

it('opens on click, filters unread, opens an item and marks it read, and closes with Escape', async () => {
  service.getNotifications.mockResolvedValue(centre([item('a', false), item('b', true)]));
  service.markNotificationRead.mockResolvedValue(centre([item('a', true), item('b', true)]));
  const changed = vi.fn();
  window.addEventListener('notifications:changed', changed);
  const user = userEvent.setup();
  render(<NotificationMenu unreadCount={1} />);

  const bell = screen.getByRole('button', { name: 'Notifications, 1 unread' });
  expect(screen.queryByRole('dialog')).toBeNull();
  await user.click(bell);
  expect(bell).toHaveAttribute('aria-expanded', 'true');
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  expect(await within(panel).findByText('Task a assigned')).toBeInTheDocument();
  expect(within(panel).getByText('Task b assigned')).toBeInTheDocument();
  expect(within(panel).getByRole('link', { name: 'See all notifications' })).toHaveAttribute('href', '/notifications');

  await user.click(within(panel).getByRole('button', { name: 'Unread (1)' }));
  expect(within(panel).queryByText('Task b assigned')).toBeNull();

  await user.click(within(panel).getByRole('button', { name: /Task a assigned/ }));
  expect(service.markNotificationRead).toHaveBeenCalledWith('u-1', 'a', true);
  await waitFor(() => expect(push).toHaveBeenCalledWith('/tasks/a'));
  expect(changed).toHaveBeenCalled();
  expect(screen.queryByRole('dialog')).toBeNull();

  await user.click(bell);
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(bell).toHaveFocus();
  window.removeEventListener('notifications:changed', changed);
});

it('marks all as read, shows an empty state, and reports a failed load', async () => {
  service.getNotifications.mockResolvedValue(centre([item('a', false, null)]));
  service.markAllNotificationsRead.mockResolvedValue(centre([item('a', true, null)]));
  const user = userEvent.setup();
  const { unmount } = render(<NotificationMenu unreadCount={1} />);
  await user.click(screen.getByRole('button', { name: /Notifications/ }));
  const panel = screen.getByRole('dialog');
  await within(panel).findByText('Task a assigned');
  await user.click(within(panel).getByRole('button', { name: 'Mark all as read' }));
  await waitFor(() => expect(within(panel).getByRole('button', { name: 'Mark all as read' })).toBeDisabled());
  await user.click(within(panel).getByRole('button', { name: 'Unread' }));
  expect(within(panel).getByText('You are all caught up')).toBeInTheDocument();
  unmount();

  service.getNotifications.mockResolvedValue({ status: 'error', message: 'Notifications are unavailable.' });
  render(<NotificationMenu unreadCount={0} />);
  await user.click(screen.getByRole('button', { name: 'Notifications' }));
  expect(await screen.findByText('Notifications are unavailable.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
});
