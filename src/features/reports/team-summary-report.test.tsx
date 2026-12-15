import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { TeamSummaryReport } from '@/contracts/team-summary-report';
import { success } from '@/contracts/results';
import { runTeamSummary, teamSummaryOptions } from '@/services/server/team-summary-report';
import { TeamSummaryScreen } from './team-summary-report';

vi.mock('@/features/access/session-provider', () => ({
  useSession: () => ({ user: { userId: 'admin', roles: ['super_admin'] } }),
}));
vi.mock('@/services/server/team-summary-report', () => ({
  runTeamSummary: vi.fn(),
  teamSummaryOptions: vi.fn(),
  downloadTeamSummary: vi.fn(),
}));

it('shows the daily rows for the selected employee tab and keeps the report date filter', async () => {
  const totals = { activeMinutes: 180, billableMinutes: 0, underTimeMinutes: 240, overtimeMinutes: 0, tasks: 1, completed: 0 };
  const report: TeamSummaryReport = {
    range: { from: '2026-09-01', to: '2026-09-03' }, generatedAt: '2026-09-03T06:00:00Z',
    filters: [], totals,
    rows: [
      { employeeId: 'employee-a', employee: 'Nadia', ...totals, days: [
        { date: '2026-09-02', activeMinutes: 180, breakMinutes: 60, totalMinutes: 240, underTimeMinutes: 240, overtimeMinutes: 0, status: 'under_time', attendance: 'office' },
      ] },
      { employeeId: 'employee-b', employee: 'Faraz', ...totals, days: [
        { date: '2026-09-01', activeMinutes: 0, breakMinutes: 0, totalMinutes: 0, underTimeMinutes: 0, overtimeMinutes: 0, status: 'missing', attendance: 'missing_timesheet' },
      ] },
    ],
  };
  vi.mocked(teamSummaryOptions).mockResolvedValue(success([]));
  vi.mocked(runTeamSummary).mockResolvedValue(success(report));
  render(<TeamSummaryScreen />);
  expect(await screen.findByRole('table', { name: 'Team summary by employee' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('tab', { name: 'Nadia' }));
  const nadia = screen.getByRole('table', { name: 'Daily timesheet for Nadia' });
  expect(within(nadia).getByText('Wed, 2 Sep 2026')).toBeInTheDocument();
  expect(within(nadia).getByText('Under-time', { selector: '[aria-label], span' })).toBeInTheDocument();

  fireEvent.keyDown(screen.getByRole('tab', { name: 'Nadia' }), { key: 'ArrowRight' });
  const faraz = screen.getByRole('table', { name: 'Daily timesheet for Faraz' });
  expect(within(faraz).getByText('Tue, 1 Sep 2026')).toBeInTheDocument();
  expect(screen.queryByRole('table', { name: 'Daily timesheet for Nadia' })).not.toBeInTheDocument();
  expect(runTeamSummary).toHaveBeenCalledTimes(1);
});
