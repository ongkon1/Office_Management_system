'use client';

import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { DateRangeFilter, MultiSelectFilter } from '@/components/data/filters';
import { DataTable, type DataTableColumn } from '@/components/data/data-table';
import { Alert } from '@/components/feedback/alert';
import { Card } from '@/components/feedback/card';
import { Tabs, TabPanel } from '@/components/feedback/disclosure';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StatusIndicator } from '@/components/ui/status-indicator';
import { useSession } from '@/features/access/session-provider';
import type { TeamSummaryDay, TeamSummaryMetrics, TeamSummaryQuery, TeamSummaryReport } from '@/contracts/team-summary-report';
import { businessToday, calendarMonthRange } from '@/lib/business-date';
import { daysBetween, formatDateRange, formatDateWithWeekday, formatDuration, formatPercent } from '@/lib/format';
import { describeTeamSummaryDay } from '@/lib/team-summary-day';
import { useAsync } from '@/lib/use-async';
import { downloadTeamSummary, runTeamSummary, teamSummaryOptions } from '@/services/server/team-summary-report';

type Row = TeamSummaryReport['rows'][number];
const summaryTab = 'team-summary-overview';

const columns: readonly DataTableColumn<Omit<Row, 'days'>>[] = [
  { key: 'employee', header: 'Employee', alwaysVisible: true, render: row => row.employee },
  { key: 'activeMinutes', header: 'Active time', align: 'right', render: row => formatDuration(row.activeMinutes) },
  { key: 'tasks', header: 'Logged tasks', align: 'right', render: row => row.tasks },
  { key: 'completed', header: 'Completed', align: 'right', render: row => row.completed },
  { key: 'done', header: 'Done %', align: 'right', render: row => row.tasks ? formatPercent(row.completed * 100 / row.tasks) : '—' },
  { key: 'billableMinutes', header: 'Billable time', align: 'right', render: row => formatDuration(row.billableMinutes) },
  { key: 'underTimeMinutes', header: 'Under-time', align: 'right', render: row => formatDuration(row.underTimeMinutes) },
  { key: 'overtimeMinutes', header: 'Overtime', align: 'right', render: row => formatDuration(row.overtimeMinutes) },
];

const defaults = (): TeamSummaryQuery => ({ range: calendarMonthRange(), filters: {}, overtimeOnly: false });

function DayStatus({ day, today }: { day: TeamSummaryDay; today: string }) {
  const display = describeTeamSummaryDay(day, today);
  if (display.kind === 'attendance') return <Badge tone="neutral">{display.label}</Badge>;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <StatusIndicator status={display.status} />
      {display.extra && <Badge tone="neutral">{display.extra}</Badge>}
    </div>
  );
}

function EmployeeDays({ employee, today }: { employee: Row; today: string }) {
  const dailyColumns: readonly DataTableColumn<TeamSummaryDay>[] = [
    { key: 'date', header: 'Date', alwaysVisible: true, render: day => formatDateWithWeekday(day.date) },
    { key: 'activeMinutes', header: 'Active work', align: 'right', render: day => formatDuration(day.activeMinutes) },
    { key: 'breakMinutes', header: 'Break', align: 'right', render: day => formatDuration(day.breakMinutes) },
    { key: 'totalMinutes', header: 'Total', align: 'right', render: day => formatDuration(day.totalMinutes) },
    { key: 'underTimeMinutes', header: 'Under-time', align: 'right', render: day => formatDuration(day.underTimeMinutes) },
    { key: 'overtimeMinutes', header: 'Overtime', align: 'right', render: day => formatDuration(day.overtimeMinutes) },
    { key: 'status', header: 'Status', alwaysVisible: true, render: day => <DayStatus day={day} today={today} /> },
  ];
  return (
    <>
      <h3 className="mb-3 text-h3 text-ink">{employee.employee}</h3>
      <DataTable caption={`Daily timesheet for ${employee.employee}`} rows={employee.days} columns={dailyColumns}
        getRowId={day => day.date} emptyState={{ title: 'No days match these filters' }}
        renderMobileCard={day => (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold">{formatDateWithWeekday(day.date)}</p>
              <DayStatus day={day} today={today} />
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {dailyColumns.slice(1, -1).map(column => (
                <div key={column.key}>
                  <dt className="text-caption text-ink-muted">{column.header}</dt>
                  <dd>{column.render(day)}</dd>
                </div>
              ))}
            </dl>
          </>
        )} />
    </>
  );
}

function Metrics({ value }: { value: TeamSummaryMetrics }) {
  const row = { employeeId: '', employee: '', ...value };
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
      {columns.slice(1).map(column => (
        <div key={column.key} className="rounded-md border border-border bg-surface-sunken p-3">
          <dt className="text-caption text-ink-muted">{column.header}</dt>
          <dd className="text-h3 tabular-nums text-ink">{column.render(row)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function TeamSummaryScreen() {
  const { user } = useSession();
  return user?.roles.includes('super_admin') ? <TeamSummaryContent key={user.userId} /> : null;
}

function TeamSummaryContent() {
  const [draft, setDraft] = useState(defaults);
  const [applied, setApplied] = useState(() => draft);
  const [rangeError, setRangeError] = useState('');
  const [downloadError, setDownloadError] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [selectedTab, setSelectedTab] = useState(summaryTab);
  const { state: options, reload: reloadOptions } = useAsync(teamSummaryOptions, []);
  const { state, reload } = useAsync(() => runTeamSummary(applied), [applied]);
  const report = state.status === 'success' ? state.data : null;
  const employee = report?.rows.find(row => row.employeeId === selectedTab);
  const activeTab = employee?.employeeId ?? summaryTab;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { from, to } = draft.range;
    if (!from || !to || to < from || daysBetween(from, to) > 366) {
      setRangeError('Choose an ordered date range of up to 367 days.');
      return;
    }
    setRangeError('');
    setDownloadError('');
    setApplied({ ...draft, range: { from, to } });
  }

  async function download() {
    setDownloading(true);
    setDownloadError('');
    try {
      const blob = await downloadTeamSummary(applied);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `team-summary-${applied.range.from}-${applied.range.to}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Excel export could not be generated.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <PageContainer width="full">
      <PageHeader
        title="Team Summary"
        description="Compare logged work and daily time exceptions by employee."
        crumbs={[{ label: 'Reports', href: '/reports' }, { label: 'Team Summary' }]}
        actions={<Button variant="primary" iconLeading={<Download aria-hidden className="size-4" />}
          disabled={!report} loading={downloading} onClick={() => void download()}>Export Excel</Button>}
      />
      {downloadError && <Alert className="mt-4" tone="danger" title="Export unavailable" live>{downloadError}</Alert>}
      <Card className="mt-5" data-print="hide">
        <form onSubmit={apply} aria-label="Team summary filters" className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <DateRangeFilter label="Date range" value={draft.range} presets={['this_month']}
              resolvePreset={() => ({ ...calendarMonthRange(), preset: 'this_month' })}
              onChange={({ from, to }) => { setDraft(current => ({ ...current, range: { from, to } })); setRangeError(''); }} />
            {options.status === 'success' && options.data.filter(filter => filter.options.length).map(filter => (
              <MultiSelectFilter key={filter.kind} label={filter.label} options={filter.options}
                selected={draft.filters[filter.kind] ?? []}
                onChange={values => setDraft(current => ({ ...current, filters: { ...current.filters, [filter.kind]: values } }))} />
            ))}
            <label className="inline-flex min-h-8 items-center gap-2 text-body-sm">
              <input type="checkbox" checked={draft.overtimeOnly}
                onChange={event => setDraft({ ...draft, overtimeOnly: event.currentTarget.checked })} />
              Overtime only
            </label>
          </div>
          {rangeError && <p role="alert" className="text-body-sm text-danger">{rangeError}</p>}
          {options.status === 'failure' && (
            <Alert tone="warning" title="Filter options unavailable">
              <Button variant="secondary" onClick={reloadOptions}>Retry filter options</Button>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Apply filters</Button>
            <Button variant="secondary" onClick={() => {
              const reset = defaults();
              setDraft(reset);
              setApplied(reset);
              setSelectedTab(summaryTab);
              setRangeError('');
              setDownloadError('');
            }}>Clear filters</Button>
          </div>
        </form>
      </Card>
      <Card className="mt-5 space-y-4">
        {report && (
          <>
            <h2 className="text-h3 text-ink">{formatDateRange(report.range.from, report.range.to)}</h2>
            {report.filters.length > 0 && <p className="text-body-sm text-ink-muted">
              {report.filters.map(filter => `${filter.label} (${filter.values.join(', ')})`).join(' · ')}
            </p>}
            <p className="text-caption text-ink-muted">
              Active and billable time reflect the selected work logs. Under-time and overtime reflect the full day for each matching employee and date.
              Completed counts logged tasks that are currently completed.
            </p>
            <Tabs label="Team summary views" activeKey={activeTab} onChange={setSelectedTab}
              items={[{ key: summaryTab, label: 'Team Summary' }, ...report.rows.map(row => ({ key: row.employeeId, label: row.employee }))]} />
          </>
        )}
        {state.status === 'failure' ? (
          <Alert tone="danger" title="Team summary unavailable" live>
            <p>{state.failure.message}</p>
            {state.failure.status === 'error' && <Button variant="secondary" onClick={reload}>Try again</Button>}
          </Alert>
        ) : report ? (
          <TabPanel tabKey={activeTab} activeKey={activeTab} className="space-y-4">
            {employee ? <EmployeeDays employee={employee} today={businessToday(new Date(report.generatedAt))} /> : (
              <>
                <Metrics value={report.totals} />
                <DataTable caption="Team summary by employee" rows={report.rows} columns={columns}
                  getRowId={row => row.employeeId}
                  emptyState={{ title: 'No employee days match these filters' }}
                  renderMobileCard={row => (
                    <div className="space-y-2"><h3 className="font-semibold">{row.employee}</h3><Metrics value={row} /></div>
                  )} />
              </>
            )}
          </TabPanel>
        ) : (
          <DataTable caption="Team summary by employee" rows={[]} columns={columns} getRowId={row => row.employeeId} loading />
        )}
      </Card>
    </PageContainer>
  );
}
