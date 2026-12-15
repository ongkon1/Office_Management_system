'use client';

import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import { DataTable, type DataTableColumn } from '@/components/data/data-table';
import { DateRangeFilter } from '@/components/data/filters';
import { Alert } from '@/components/feedback/alert';
import { Card } from '@/components/feedback/card';
import { Field } from '@/components/forms/field';
import { Input, Select } from '@/components/forms/inputs';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Button } from '@/components/ui/button';
import { Duration } from '@/components/ui/misc';
import type { DateRange } from '@/contracts/query';
import type { TaskReportOption, TaskReportQuery, TaskReportRow } from '@/contracts/task-report';
import { useSession } from '@/features/access/session-provider';
import { MoneyValue } from '@/features/finance/shared';
import { calendarMonthRange } from '@/lib/business-date';
import { formatDateRange } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { downloadTaskReport, taskReport } from '@/services/server/task-report';

function TaskCost({ cost }: { cost: TaskReportRow['cost'] }) {
  if (!cost.visible && cost.reason === 'unverified') {
    return <span className="text-ink-muted">Pending verification</span>;
  }
  if (!cost.visible && cost.reason === 'not_recorded') {
    return <span className="text-ink-muted">BDT rate not configured</span>;
  }
  return <MoneyValue value={cost} />;
}

const columns: readonly DataTableColumn<TaskReportRow>[] = [
  { key: 'title', header: 'Task title', alwaysVisible: true, render: row => row.title },
  { key: 'assignee', header: 'Assigned person', render: row => row.assignee?.name ?? 'Unavailable' },
  { key: 'client', header: 'Client', render: row => row.client?.name ?? 'No client' },
  { key: 'project', header: 'Project', render: row => row.project.name },
  { key: 'spent', header: 'Hours spent', align: 'right', render: row => <Duration value={row.spent} /> },
  { key: 'cost', header: 'Cost', align: 'right', render: row => <TaskCost cost={row.cost} /> },
];

function filterOptions(items: readonly TaskReportOption[] | undefined, emptyLabel: string, selected?: string) {
  const options = [{ value: '', label: emptyLabel }, ...(items ?? []).map(item => ({ value: item.id, label: item.name }))];
  if (selected && !options.some(option => option.value === selected)) {
    options.push({ value: selected, label: 'Selection outside this range' });
  }
  return options;
}

export function TaskReportScreen() {
  const { user } = useSession();
  return user ? <TaskReportContent key={user.userId} /> : null;
}

function TaskReportContent() {
  const [draft, setDraft] = useState<Pick<TaskReportQuery, 'title' | 'assigneeId' | 'projectId' | 'clientId'>>({});
  const [query, setQuery] = useState<TaskReportQuery>({});
  const [customRange, setCustomRange] = useState<DateRange | null>(null);
  const [dateError, setDateError] = useState<string>();
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const { state, previous, reload } = useAsync(() => taskReport(query), [query]);
  const data = state.status === 'success' ? state.data : null;
  const choices = data ?? previous;

  const set = (field: keyof typeof draft, value: string) => {
    setDraft(current => ({ ...current, [field]: value || undefined }));
  };
  const monthlyRange: DateRange = { ...calendarMonthRange(), preset: 'this_month' };

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (customRange && (!customRange.from || !customRange.to || customRange.from > customRange.to)) {
      setDateError('Choose a start date and an end date in order.');
      return;
    }
    setDateError(undefined);
    setQuery({ ...draft, from: customRange?.from, to: customRange?.to, page: 1 });
  }

  function reset() {
    setDraft({});
    setQuery({});
    setCustomRange(null);
    setDateError(undefined);
  }

  async function download() {
    setDownloading(true);
    setDownloadError('');
    try {
      // The applied filters, not the unsaved form, so the file matches the table.
      const blob = await downloadTaskReport(query);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = data ? `task-report-${data.range.from}-${data.range.to}.xlsx` : 'task-report.xlsx';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : 'Excel export could not be generated.');
    } finally {
      setDownloading(false);
    }
  }

  const serverDateError = state.status === 'failure' && state.failure.status === 'validation_failure'
    ? state.failure.fieldErrors.find(error => ['from', 'to', 'dateRange'].includes(error.field))?.message
    : undefined;

  return (
    <PageContainer width="full">
      <PageHeader
        title="Task Report"
        description="Review time logged and internal labour cost by task."
        crumbs={[{ label: 'Reports', href: '/reports' }, { label: 'Task Report' }]}
        backHref="/reports"
        backLabel="Reports"
        actions={
          <Button
            variant="primary"
            iconLeading={<Download aria-hidden className="size-4" />}
            disabled={!data || data.pageInfo.totalItems === 0}
            loading={downloading}
            onClick={() => void download()}
          >
            Export Excel
          </Button>
        }
      />
      {downloadError && <Alert className="mt-4" tone="danger" title="Export unavailable" live>{downloadError}</Alert>}
      <Card className="mt-5">
        <form onSubmit={apply} className="space-y-4" aria-label="Task report filters">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Field label="Task title">
              <Input type="search" value={draft.title ?? ''} onChange={event => set('title', event.target.value)} maxLength={200} />
            </Field>
            <Field label="Assigned person">
              <Select options={filterOptions(choices?.assignees, 'All people', draft.assigneeId)} value={draft.assigneeId ?? ''} onChange={event => set('assigneeId', event.target.value)} />
            </Field>
            <Field label="Client">
              <Select options={filterOptions(choices?.clients, 'All clients', draft.clientId)} value={draft.clientId ?? ''} onChange={event => set('clientId', event.target.value)} />
            </Field>
            <Field label="Project">
              <Select options={filterOptions(choices?.projects, 'All projects', draft.projectId)} value={draft.projectId ?? ''} onChange={event => set('projectId', event.target.value)} />
            </Field>
            <div className="flex min-w-0 flex-col items-start justify-end gap-2">
              <DateRangeFilter
                label="Date range"
                value={customRange ?? monthlyRange}
                presets={['this_month']}
                resolvePreset={() => monthlyRange}
                onChange={range => {
                  setDateError(undefined);
                  setCustomRange(range.preset === 'this_month' ? null : range);
                }}
              />
              {(dateError ?? serverDateError) && (
                <p role="alert" className="text-body-sm text-danger">{dateError ?? serverDateError}</p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" variant="primary">Apply filters</Button>
            <Button type="button" variant="secondary" onClick={reset}>Clear filters</Button>
          </div>
        </form>
      </Card>
      <Card className="mt-5">
        {data && <p className="mb-4 text-body-sm text-ink-muted">{formatDateRange(data.range.from, data.range.to)}</p>}
        {state.status === 'failure' ? (
          <Alert tone="danger" title="Task report unavailable">
            <p>{state.failure.message}</p>
            {state.failure.status === 'error' && <Button variant="secondary" onClick={reload}>Try again</Button>}
          </Alert>
        ) : (
          <DataTable
            caption="Task report"
            rows={data?.rows ?? []}
            columns={columns}
            getRowId={row => row.id}
            pageInfo={data?.pageInfo}
            footer={data && data.pageInfo.totalItems > 0 ? {
              label: data.pageInfo.totalPages > 1
                ? `Total, all ${data.pageInfo.totalItems.toLocaleString('en-US')} tasks`
                : 'Total',
              cells: {
                spent: <Duration value={data.totals.spent} />,
                cost: (
                  <>
                    <TaskCost cost={data.totals.cost} />
                    {data.totals.excludesUnratedWork && (
                      <span className="block text-body-sm font-normal text-ink-muted">Work without a BDT rate counted as 0</span>
                    )}
                  </>
                ),
              },
            } : undefined}
            onPageChange={page => setQuery(current => ({ ...current, page }))}
            loading={state.status === 'loading'}
            emptyState={{ title: 'No tasks with logged work', description: 'Choose a different date range or change the filters.' }}
            renderMobileCard={row => (
              <dl className="grid min-w-0 grid-cols-1 gap-2 break-words">
                <div><dt className="sr-only">Task title</dt><dd className="font-semibold">{row.title}</dd></div>
                {columns.slice(1).map(column => (
                  <div key={column.key} className="flex flex-wrap justify-between gap-x-3">
                    <dt className="text-ink-muted">{column.header}</dt><dd className="min-w-0">{column.render(row)}</dd>
                  </div>
                ))}
              </dl>
            )}
          />
        )}
      </Card>
    </PageContainer>
  );
}
