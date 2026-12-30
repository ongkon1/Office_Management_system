'use client';

import { useState } from 'react';
import { ArrowUpRight, CalendarDays, CalendarRange } from 'lucide-react';
import { Alert } from '@/components/feedback/alert';
import { Card, CardHeader } from '@/components/feedback/card';
import { Button, LinkButton } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/cn';
import { formatDuration, formatDurationAccessible } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { clientDirectory } from '@/services/server/clients';

const PREVIEW_ROWS = 6;
const periods = [
  { key: 'weeklyMinutes', label: 'This week', icon: CalendarDays, tone: 'border-info/20 bg-info-surface text-info' },
  { key: 'monthlyMinutes', label: 'This month', icon: CalendarRange, tone: 'border-accent-border/60 bg-accent-subtle text-accent' },
] as const;

export function TeamClientSummary({ userId }: { userId: string }) {
  const { state, reload } = useAsync(() => clientDirectory({ action: 'usageSummary' }), [userId]);
  const [showAll, setShowAll] = useState(false);
  const ranked = state.status === 'success'
    ? state.data.flatMap(({ id, name, hourUsage }) => hourUsage ? [{ id, name, ...hourUsage }] : [])
      .sort((a, b) => b.monthlyMinutes - a.monthlyMinutes || b.weeklyMinutes - a.weeklyMinutes || a.name.localeCompare(b.name))
    : [];
  const visible = showAll ? ranked : ranked.slice(0, PREVIEW_ROWS);

  return (
    <Card className="self-start">
      <CardHeader
        title="Client summary"
        description="Logged client hours in your scope through today. Weeks start on Sunday."
      />
      {state.status === 'loading' && (
        <div className="mt-4 space-y-3" role="status" aria-busy="true">
          <span className="sr-only">Loading client summary</span>
          <Skeleton height="5rem" rounded="md" />
          <Skeleton height="7rem" rounded="md" />
        </div>
      )}
      {state.status === 'failure' && (
        <Alert className="mt-4" tone="danger" title="Client hours unavailable"
          actions={<Button variant="secondary" size="sm" onClick={reload}>Try again</Button>} />
      )}
      {state.status === 'success' && ranked.length === 0 && (
        <p className="mt-4 rounded-lg border border-dashed border-border bg-surface-sunken p-4 text-body-sm text-ink-muted">
          No client hours logged this week or month.
        </p>
      )}
      {state.status === 'success' && ranked.length > 0 && (
        <>
          <dl className="mt-4 grid grid-cols-2 gap-2">
            {periods.map(({ key, label, icon: Icon, tone }) => {
              const minutes = ranked.reduce((total, row) => total + row[key], 0);
              return (
                <div key={key} className={cn('min-w-0 rounded-lg border p-2.5 sm:p-3', tone)}>
                  <dt className="flex items-center gap-1.5 text-body-sm font-medium">
                    <Icon aria-hidden className="size-4 shrink-0" />{label}
                  </dt>
                  <dd className="mt-1 break-all text-h3 tabular">
                    <span aria-hidden="true">{formatDuration(minutes)}</span>
                    <span className="sr-only">{formatDurationAccessible(minutes)}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
          <table id="client-summary-matrix" className="mt-4 w-full table-fixed border-separate border-spacing-x-1 border-spacing-y-1 text-body-sm">
            <caption className="sr-only">Client hours by period</caption>
            <thead>
              <tr className="text-ink-muted">
                <th scope="col" className="w-[42%] text-left font-medium">Client</th>
                {periods.map(({ key, label }) => (
                  <th key={key} scope="col" className="text-center font-medium">{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.id}>
                  <th scope="row" className="wrap-anywhere py-2 text-left font-medium text-ink">{row.name}</th>
                  {periods.map(({ key, tone }) => (
                    <td key={key} className={cn('break-all rounded-md border px-1 py-2 text-center font-semibold tabular',
                      row[key] > 0 ? tone : 'border-border bg-surface-sunken text-ink-muted')}>
                      <span aria-hidden="true">{formatDuration(row[key])}</span>
                      <span className="sr-only">{formatDurationAccessible(row[key])}</span>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {ranked.length > PREVIEW_ROWS && (
          <Button variant="secondary" size="sm" className="min-h-11" aria-expanded={showAll} aria-controls="client-summary-matrix"
            onClick={() => setShowAll(current => !current)}>
            {showAll ? 'Show fewer clients' : `Show all ${ranked.length} clients`}
          </Button>
        )}
        <LinkButton href="/client-directory" variant="link" size="sm" className="min-h-11" iconTrailing={<ArrowUpRight aria-hidden className="size-4" />}>
          Open Clients
        </LinkButton>
      </div>
    </Card>
  );
}
