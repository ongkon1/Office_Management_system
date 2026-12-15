import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { TaskReportScreen } from './task-report';

const loadReport = vi.hoisted(() => vi.fn(async () => ({
  status: 'success',
  data: {
    range: { from: '2026-09-01', to: '2026-09-30' },
    assignees: [], projects: [], clients: [], rows: [],
    totals: { spent: { minutes: 0, display: '0:00', accessibleLabel: '0 hours 0 minutes' }, cost: { visible: false, reason: 'permission_required' }, excludesUnratedWork: false },
    pageInfo: { page: 1, pageSize: 25, totalItems: 0, totalPages: 0, hasPreviousPage: false, hasNextPage: false },
  },
})));

vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({ user: { userId: 'hr-user' } }),
}));

const downloadReport = vi.hoisted(() => vi.fn(async () => new Blob(['xlsx'])));

vi.mock('@/services/server/task-report', () => ({ taskReport: loadReport, downloadTaskReport: downloadReport }));

it('disables Excel export while the applied filters match no tasks', async () => {
  render(<TaskReportScreen />);
  await waitFor(() => expect(loadReport).toHaveBeenCalled());
  expect(await screen.findByRole('button', { name: 'Export Excel' })).toBeDisabled();
});

it('exports the applied filters, not unsaved form edits, and reports a failure', async () => {
  const row = {
    id: 't-1', title: 'Design review', assignee: { id: 'e-1', name: 'Nadia' }, client: null,
    project: { id: 'p-1', name: 'Portal' }, spent: { minutes: 60, display: '1:00', accessibleLabel: '1 hour 0 minutes' },
    cost: { visible: false, reason: 'permission_required' },
  };
  loadReport.mockImplementation(async () => ({
    status: 'success',
    data: {
      range: { from: '2026-09-01', to: '2026-09-30' },
      assignees: [], projects: [], clients: [], rows: [row],
      totals: { spent: row.spent, cost: row.cost, excludesUnratedWork: false },
      pageInfo: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
    },
  }) as never);
  const createObjectURL = vi.fn(() => 'blob:report');
  Object.assign(URL, { createObjectURL, revokeObjectURL: vi.fn() });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  const user = userEvent.setup();
  render(<TaskReportScreen />);

  await user.type(screen.getByLabelText('Task title'), 'review');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() => expect(loadReport).toHaveBeenLastCalledWith({ title: 'review', from: undefined, to: undefined, page: 1 }));
  // Typed but not applied: must not reach the export.
  await user.type(screen.getByLabelText('Task title'), ' extra');

  const button = await screen.findByRole('button', { name: 'Export Excel' });
  await waitFor(() => expect(button).toBeEnabled());
  await user.click(button);
  await waitFor(() => expect(downloadReport).toHaveBeenCalledWith({ title: 'review', from: undefined, to: undefined, page: 1 }));
  await waitFor(() => expect(click).toHaveBeenCalled());
  expect(createObjectURL).toHaveBeenCalled();

  downloadReport.mockRejectedValueOnce(new Error('You cannot perform this operation.'));
  await user.click(button);
  expect(await screen.findByText('You cannot perform this operation.')).toBeInTheDocument();
  click.mockRestore();
});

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

it('shows total hours spent and total cost under the table for every matching task', async () => {
  const row = {
    id: 't-1', title: 'Design review', assignee: { id: 'e-1', name: 'Nadia' }, client: null,
    project: { id: 'p-1', name: 'Portal' }, spent: { minutes: 419, display: '6:59', accessibleLabel: '6 hours 59 minutes' },
    cost: { visible: true, value: { amount: '1234.50', currency: 'BDT' }, display: 'BDT 1,234.50', compact: 'BDT 1.2K' },
  };
  loadReport.mockImplementation(async () => ({
    status: 'success',
    data: {
      range: { from: '2026-09-01', to: '2026-09-30' },
      assignees: [], projects: [], clients: [], rows: [row],
      totals: {
        spent: { minutes: 3059, display: '50:59', accessibleLabel: '50 hours 59 minutes' },
        cost: { visible: false, reason: 'unverified' },
        excludesUnratedWork: false,
      },
      pageInfo: { page: 1, pageSize: 25, totalItems: 30, totalPages: 2, hasPreviousPage: false, hasNextPage: true },
    },
  }) as never);
  render(<TaskReportScreen />);
  const table = await screen.findByRole('table', { name: 'Task report' });
  const footer = table.querySelector('tfoot')!;
  expect(footer).not.toBeNull();
  expect(within(footer).getByRole('rowheader')).toHaveTextContent('Total, all 30 tasks');
  expect(footer).toHaveTextContent('50:59');
  // A hidden total cost stays labelled, never blank or zero.
  expect(within(footer).getByText('Pending verification')).toBeInTheDocument();
});

it('shows the cost total with a note when work without a BDT rate was counted as zero', async () => {
  const row = {
    id: 't-1', title: 'demo', assignee: { id: 'e-1', name: 'Tanvir' }, client: null,
    project: { id: 'p-1', name: 'Internal CRM' }, spent: { minutes: 1300, display: '21:40', accessibleLabel: '21 hours 40 minutes' },
    cost: { visible: false, reason: 'not_recorded' },
  };
  loadReport.mockImplementation(async () => ({
    status: 'success',
    data: {
      range: { from: '2026-09-01', to: '2026-09-30' },
      assignees: [], projects: [], clients: [], rows: [row],
      totals: {
        spent: row.spent,
        cost: { visible: true, value: { amount: '2420.00', currency: 'BDT' }, display: 'BDT 2,420.00', compact: 'BDT 2.4K' },
        excludesUnratedWork: true,
      },
      pageInfo: { page: 1, pageSize: 25, totalItems: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false },
    },
  }) as never);
  render(<TaskReportScreen />);
  const footer = (await screen.findByRole('table', { name: 'Task report' })).querySelector('tfoot')!;
  expect(footer).toHaveTextContent('BDT 2,420.00');
  expect(footer).toHaveTextContent('Work without a BDT rate counted as 0');
  expect(within(footer).queryByText('BDT rate not configured')).toBeNull();
});
