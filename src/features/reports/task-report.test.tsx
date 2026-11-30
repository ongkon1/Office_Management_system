import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TaskReportScreen } from './task-report';

const loadReport = vi.hoisted(() => vi.fn(async () => ({
  status: 'success',
  data: {
    range: { from: '2026-09-01', to: '2026-09-30' },
    assignees: [], projects: [], clients: [], rows: [],
    pageInfo: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false },
  },
})));

vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({ user: { userId: 'hr-user' } }),
}));

vi.mock('@/services/server/task-report', () => ({ taskReport: loadReport }));

it('edits dates inside the Date range control and applies or resets the period', async () => {
  render(<TaskReportScreen />);
  const user = userEvent.setup();
  const trigger = () => screen.getByRole('button', { name: /Date range/ });
  expect(trigger()).toHaveTextContent('This month');
  expect(screen.queryByLabelText('From')).toBeNull();
  expect(screen.queryByLabelText('To')).toBeNull();

  await user.click(trigger());
  const picker = within(screen.getByRole('dialog', { name: 'Date range filter' }));
  fireEvent.change(picker.getByLabelText('From'), { target: { value: '2026-09-10' } });
  fireEvent.change(picker.getByLabelText('To'), { target: { value: '2026-09-15' } });
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() => expect(loadReport).toHaveBeenLastCalledWith({ from: '2026-09-10', to: '2026-09-15', page: 1 }));
  expect(trigger()).toHaveTextContent('10 – 15 Sep 2026');
  expect(screen.queryByRole('dialog', { name: 'Date range filter' })).toBeNull();

  await user.click(trigger());
  await user.click(screen.getByRole('button', { name: 'This month' }));
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() => expect(loadReport).toHaveBeenLastCalledWith({ from: undefined, to: undefined, page: 1 }));
});
