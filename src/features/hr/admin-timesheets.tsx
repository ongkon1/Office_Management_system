'use client';

import { useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/data/data-table';
import { EmptyState } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { Field } from '@/components/forms/field';
import { Input } from '@/components/forms/inputs';
import { Select2 } from '@/components/forms/select2';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Duration } from '@/components/ui/misc';
import { StatusIndicator } from '@/components/ui/status-indicator';
import type { AdminTimesheetQuery, AdminTimesheetRow } from '@/contracts/admin-timesheets';
import { useSession } from '@/features/access/session-provider';
import { businessToday } from '@/lib/business-date';
import { daysBetween, formatDate } from '@/lib/format';
import { ATTENDANCE_LABEL } from '@/lib/status';
import { useAsync } from '@/lib/use-async';
import { timesheetService } from '@/services/runtime/timesheet';
import { listAdminTimesheetEmployees, listAdminTimesheets } from '@/services/server/operations';
import { CompanyScope } from './shared';

function DayStatus({ row }: { row: AdminTimesheetRow }) {
  if (!row.summary) return <span className="text-ink-muted">Unavailable</span>;
  const { attendance, active, status } = row.summary;
  const off = attendance === 'weekly_off' || attendance === 'holiday' || attendance === 'approved_leave';
  return <div className="flex flex-wrap gap-2">
    {(!off || active.minutes > 0) && <StatusIndicator status={status.status} />}
    {(off || attendance === 'half_day_leave') && <span className="text-body-sm text-ink-muted">{ATTENDANCE_LABEL[attendance]}</span>}
  </div>;
}

function DayDetails({ row, onClose }: { row: AdminTimesheetRow; onClose: () => void }) {
  const { state, reload } = useAsync(() => timesheetService.getDay({ employeeId: row.employee.id, date: row.date }), [row.employee.id, row.date]);
  return <Dialog open onClose={onClose} title={row.employee.fullName} description={formatDate(row.date)}
    footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
    {state.status === 'loading' && <p role="status" className="text-body-sm text-ink-muted">Loading work logs…</p>}
    {state.status === 'failure' && <EmptyState variant="error" title="Timesheet details unavailable" description={state.failure.message} action={{ label: 'Try again', onClick: reload }} />}
    {state.status === 'success' && <>
      <dl className="mb-4 grid grid-cols-3 gap-2 rounded-md border border-border p-3">
        {times.map(key => <div key={key}><dt className="text-caption text-ink-muted">{labels[key]}</dt><dd><Duration value={state.data.summary[key]} /></dd></div>)}
      </dl>
      {state.data.entries.length ? (
      <ul className="divide-y divide-border">
        {state.data.entries.map((entry) => <li key={entry.id} className="py-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium text-ink">{entry.task?.title ?? entry.project?.name ?? entry.division.name}</p>
            <Duration value={entry.duration} />
          </div>
          <p className="text-caption text-ink-muted">{entry.division.name} · {entry.workLocationLabel}</p>
          {entry.completedWork && <p className="mt-1 break-words text-body-sm text-ink-muted">{entry.completedWork}</p>}
        </li>)}
      </ul>
      ) : <EmptyState title="No work logs for this date" />}
    </>}
  </Dialog>;
}

const times = ['active', 'break', 'total'] as const;
const labels = { active: 'Active work', break: 'Break', total: 'Total' };

export function AdminTimesheets() {
  const { user } = useSession();
  const [today] = useState(businessToday);
  const initial = { employeeId: '', from: today, to: today };
  const [filters, setFilters] = useState(initial);
  const [query, setQuery] = useState<AdminTimesheetQuery>({ ...initial, page: 1 });
  const [detail, setDetail] = useState<AdminTimesheetRow | null>(null);
  const { state, reload } = useAsync(() => listAdminTimesheets(user?.userId ?? '', query), [user?.userId, query]);
  const employees = useAsync(() => listAdminTimesheetEmployees(user?.userId ?? ''), [user?.userId]);
  const employeeOptions = employees.state.status === 'success' ? employees.state.data.map(employee => ({
    value: employee.id, label: `${employee.fullName} · ${employee.employeeCode}`,
  })) : [];
  const rangeError = filters.from && filters.to && (filters.from > filters.to || filters.to > today || daysBetween(filters.from, filters.to) > 365)
    ? 'Choose a range of up to 366 days ending no later than today.' : undefined;
  const results = state.status === 'success' ? state.data : undefined;
  const showDetails = (row: AdminTimesheetRow) => <Button size="sm" variant="ghost" onClick={event => {
    event.stopPropagation();
    setDetail(row);
  }}>View details</Button>;
  const columns: readonly DataTableColumn<AdminTimesheetRow>[] = [
    { key: 'employee', header: 'Employee', alwaysVisible: true, render: row => <><p className="font-medium">{row.employee.fullName}</p><p className="text-caption text-ink-muted">{row.employee.employeeCode}</p></> },
    { key: 'date', header: 'Date', render: row => formatDate(row.date) },
    ...times.map(key => ({ key, header: labels[key], align: 'right' as const, render: (row: AdminTimesheetRow) => row.summary ? <Duration value={row.summary[key]} /> : '—' })),
    { key: 'status', header: 'Status', render: row => <DayStatus row={row} /> },
    { key: 'details', header: 'Work logs', render: showDetails },
  ];

  return <PageContainer width="full">
    <PageHeader title="Employee timesheets" meta={<CompanyScope />} />
    <form className="my-5 flex flex-wrap items-end gap-3" onSubmit={event => {
      event.preventDefault();
      if (!rangeError) setQuery({ ...filters, page: 1 });
    }}>
      <Field label="Employee name" className="w-full sm:w-64" error={employees.state.status === 'failure' ? 'Could not load employees.' : undefined}>
        <Select2 name="employeeId" emptyLabel={employees.state.status === 'loading' ? 'Loading employees…' : 'All employees'}
          options={employeeOptions} value={filters.employeeId} disabled={employees.state.status !== 'success'}
          onChange={employeeId => setFilters({ ...filters, employeeId })} />
      </Field>
      {employees.state.status === 'failure' && <Button type="button" variant="secondary" onClick={employees.reload}>Retry employee list</Button>}
      <Field label="From date" required><Input type="date" value={filters.from} max={today} required onChange={e => setFilters({ ...filters, from: e.target.value })} /></Field>
      <Field label="To date" required error={rangeError}><Input type="date" value={filters.to} max={today} required onChange={e => setFilters({ ...filters, to: e.target.value })} /></Field>
      <Button type="submit" disabled={Boolean(rangeError)}>Apply filters</Button>
      <Button type="button" variant="ghost" onClick={() => { setFilters(initial); setQuery({ ...initial, page: 1 }); }}>Reset</Button>
    </form>
    {state.status === 'failure' ? <EmptyState variant="error" title="Could not load employee timesheets" description={state.failure.message} action={{ label: 'Try again', onClick: reload }} /> : (
      <DataTable caption="Daily employee timesheets" rows={results?.items ?? []} columns={columns} getRowId={row => `${row.employee.id}:${row.date}`}
        onRowClick={setDetail}
        loading={state.status === 'loading'} pageInfo={results?.pageInfo} onPageChange={page => setQuery({ ...query, page })}
        emptyState={{ variant: 'no-results', title: 'No matching timesheets', description: 'Try a different employee or date range.' }}
        renderMobileCard={row => <div className="space-y-2">
          <div><p className="font-medium">{row.employee.fullName}</p><p className="text-caption text-ink-muted">{formatDate(row.date)}</p></div>
          <DayStatus row={row} />
          {row.summary && <dl className="grid grid-cols-3 gap-2">{times.map(key => <div key={key}><dt className="text-caption text-ink-muted">{labels[key]}</dt><dd><Duration value={row.summary![key]} /></dd></div>)}</dl>}
          {showDetails(row)}
        </div>} />
    )}
    {detail && <DayDetails row={detail} onClose={() => setDetail(null)} />}
  </PageContainer>;
}
