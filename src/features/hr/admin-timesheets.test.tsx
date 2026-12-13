import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AdminTimesheets } from './admin-timesheets';

const getDay = vi.hoisted(() => vi.fn());
vi.mock('@/services/runtime/timesheet', () => ({ timesheetService: { getDay } }));
vi.mock('@/features/access/session-provider', () => ({ useSession: () => ({ user: { userId: 'admin' } }) }));
vi.mock('@/services/server/operations', () => ({
  listAdminTimesheetEmployees: async () => ({ status: 'success', data: [] }),
  listAdminTimesheets: async () => ({ status: 'success', data: {
    items: [{ employee: { id: 'employee-1', fullName: 'Nadia Islam', employeeCode: 'EMP-001' }, date: '2026-09-02', summary: null }],
  } }),
}));

it.each(['click', 'keyboard'] as const)('opens the selected employee and date by %s on the row', async (interaction) => {
  const duration = { minutes: 60, display: '1:00', accessibleLabel: '1 hour' };
  getDay.mockResolvedValue({ status: 'success', data: {
    summary: { active: duration, break: duration, total: duration },
    entries: [{ id: 'log-1', task: { title: 'Prepare delivery' }, division: { name: 'Operations' }, duration }],
  } });
  render(<AdminTimesheets />);
  const table = await screen.findByRole('table', { name: 'Daily employee timesheets' });
  const row = within(table).getByRole('row', { name: /Nadia Islam/ });
  if (interaction === 'click') fireEvent.click(row);
  else fireEvent.keyDown(row, { key: 'Enter' });

  const dialog = await screen.findByRole('dialog', { name: 'Nadia Islam' });
  expect(await within(dialog).findByText('Prepare delivery')).toBeInTheDocument();
  expect(getDay).toHaveBeenLastCalledWith({ employeeId: 'employee-1', date: '2026-09-02' });
});
