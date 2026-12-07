'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DataTable, type DataTableColumn } from '@/components/data/data-table';
import { EmptyState } from '@/components/feedback/alert';
import { Field } from '@/components/forms/field';
import { Input } from '@/components/forms/inputs';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Badge } from '@/components/ui/badge';
import { Button, LinkButton } from '@/components/ui/button';
import { Duration } from '@/components/ui/misc';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusIndicator } from '@/components/ui/status-indicator';
import type { TimesheetDayRowView } from '@/contracts/view-models';
import { useSession } from '@/features/access/session-provider';
import { calendarMonthRange, isCalendarMonth } from '@/lib/business-date';
import { daysBetween, formatMonth } from '@/lib/format';
import { ATTENDANCE_LABEL } from '@/lib/status';
import { useAsync } from '@/lib/use-async';
import { teamLeadService } from '@/services/runtime/team-lead';

function MonthFilter({ month, path }: { month: string; path: string }) {
  const router = useRouter();
  const [value, setValue] = useState(month);
  return (
    <form className="mt-5 flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault();
      if (isCalendarMonth(value) && value !== month) router.push(`${path}?month=${value}`);
    }}>
      <Field label="Month and year" required error={value && !isCalendarMonth(value) ? 'Enter a valid month and year.' : undefined}>
        <Input type="month" value={value} placeholder="YYYY-MM" required onChange={(event) => setValue(event.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" disabled={!isCalendarMonth(value) || value === month}>Show month</Button>
    </form>
  );
}

function DayStatus({ day, today }: { day: TimesheetDayRowView; today: string }) {
  const offDay = day.attendance === 'weekly_off' || day.attendance === 'holiday' || day.attendance === 'approved_leave';
  if (offDay && !day.active.minutes) return <Badge tone="neutral">{ATTENDANCE_LABEL[day.attendance]}</Badge>;
  if (day.date > today && day.status.status === 'missing' && day.attendance !== 'half_day_leave') return <Badge tone="neutral">Upcoming</Badge>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusIndicator status={day.status.status} />
      {(offDay || day.attendance === 'half_day_leave') && <Badge tone="neutral">{ATTENDANCE_LABEL[day.attendance]}</Badge>}
    </div>
  );
}

export function TeamTimesheetMonth({ employeeId, month, today }: { employeeId: string; month: string; today: string }) {
  const router = useRouter();
  const { user } = useSession();
  const path = `/team/timesheets/${encodeURIComponent(employeeId)}`;
  const { state, reload } = useAsync(() => teamLeadService.getTimesheetMonth(user?.userId ?? '', employeeId, month), [user?.userId, employeeId, month]);
  const label = formatMonth(month);
  const data = state.status === 'success' ? state.data : null;
  const { from, to } = calendarMonthRange(month);
  const dayLink = (day: TimesheetDayRowView) => (
    <LinkButton href={`${path}/${day.date}`} size="sm" variant="ghost" prefetch={false} onClick={(event) => event.stopPropagation()} aria-label={`View work logs for ${day.dateLabel}`}>
      {day.weekdayLabel}, {day.dateLabel}
    </LinkButton>
  );
  const columns: readonly DataTableColumn<TimesheetDayRowView>[] = [
    { key: 'date', header: 'Date', alwaysVisible: true, render: dayLink },
    { key: 'active', header: 'Active work', align: 'right', render: (day) => <Duration value={day.active} /> },
    { key: 'break', header: 'Break', align: 'right', render: (day) => <Duration value={day.break} /> },
    { key: 'total', header: 'Total', align: 'right', render: (day) => <Duration value={day.total} emphasis /> },
    { key: 'status', header: 'Status', alwaysVisible: true, render: (day) => <DayStatus day={day} today={today} /> },
  ];

  return (
    <PageContainer>
      <PageHeader title={data?.employee.fullName ?? 'Employee timesheet'} description={`Daily timesheet for ${label}`} backHref="/team/timesheets" backLabel="Team timesheets" />
      <MonthFilter key={month} month={month} path={path} />
      {state.status === 'loading' && <div role="status" aria-busy className="mt-5"><span className="sr-only">Loading {label} timesheet</span><Skeleton height="16rem" rounded="md" /></div>}
      {state.status === 'failure' && (
        <div className="mt-5"><EmptyState variant={state.failure.status === 'error' ? 'error' : 'no-results'}
          title={state.failure.status === 'not_found' ? 'Timesheet not found' : 'Timesheet unavailable'}
          description={state.failure.status === 'not_found' ? 'Choose an employee from Team Timesheets.' : state.failure.message}
          action={state.failure.status === 'error' ? { label: 'Try again', onClick: reload } : undefined} /></div>
      )}
      {data && <>
        {data.days.length > 0 && data.days.length < daysBetween(from, to) + 1 && (
          <p className="mt-5 text-body-sm text-ink-muted">Showing days within your assigned scope for {label}.</p>
        )}
        <DataTable className="mt-5" caption={`${label} timesheet for ${data.employee.fullName}`} columns={columns} rows={data.days} getRowId={(day) => day.date} onRowClick={(day) => router.push(`${path}/${day.date}`)}
          emptyState={{ variant: 'no-results', title: 'No days in your scope this month', description: 'Choose another month to see daily timesheets.' }}
          renderMobileCard={(day) => <>
            <div className="flex flex-wrap items-center justify-between gap-2">{dayLink(day)}<DayStatus day={day} today={today} /></div>
            <dl className="mt-3 grid grid-cols-3 gap-2">
              <div><dt className="text-caption text-ink-muted">Active work</dt><dd><Duration value={day.active} /></dd></div>
              <div><dt className="text-caption text-ink-muted">Break</dt><dd><Duration value={day.break} /></dd></div>
              <div><dt className="text-caption text-ink-muted">Total</dt><dd><Duration value={day.total} emphasis /></dd></div>
            </dl>
          </>} />
      </>}
    </PageContainer>
  );
}
