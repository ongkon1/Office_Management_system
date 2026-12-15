'use client';

import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { DateRangeFilter, MultiSelectFilter } from '@/components/data/filters';
import { DataTable, type DataTableColumn } from '@/components/data/data-table';
import { Alert } from '@/components/feedback/alert';
import { Card } from '@/components/feedback/card';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/access/session-provider';
import type { TeamSummaryMetrics, TeamSummaryQuery, TeamSummaryReport } from '@/contracts/team-summary-report';
import { calendarMonthRange } from '@/lib/business-date';
import { daysBetween, formatDateRange, formatDuration, formatPercent } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { downloadTeamSummary, runTeamSummary, teamSummaryOptions } from '@/services/server/team-summary-report';

type Row = TeamSummaryReport['rows'][number];

const columns: readonly DataTableColumn<Row>[] = [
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
  const { state: options, reload: reloadOptions } = useAsync(teamSummaryOptions, []);
  const { state, reload } = useAsync(() => runTeamSummary(applied), [applied]);
  const report = state.status === 'success' ? state.data : null;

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
            <Metrics value={report.totals} />
            <p className="text-caption text-ink-muted">
              Active and billable time reflect the selected work logs. Under-time and overtime reflect the full day for each matching employee and date.
              Completed counts logged tasks that are currently completed.
            </p>
          </>
        )}
        {state.status === 'failure' ? (
          <Alert tone="danger" title="Team summary unavailable" live>
            <p>{state.failure.message}</p>
            {state.failure.status === 'error' && <Button variant="secondary" onClick={reload}>Try again</Button>}
          </Alert>
        ) : (
          <DataTable caption="Team summary by employee" rows={report?.rows ?? []} columns={columns}
            getRowId={row => row.employeeId} loading={state.status === 'loading'}
            emptyState={{ title: 'No employee days match these filters' }}
            renderMobileCard={row => (
              <div className="space-y-2"><h3 className="font-semibold">{row.employee}</h3><Metrics value={row} /></div>
            )} />
        )}
      </Card>
    </PageContainer>
  );
}
