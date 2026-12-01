'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { DateRange, DateRangePreset } from '@/contracts/query';
import { DateRangeFilter } from '@/components/data/filters';
import { Button } from '@/components/ui/button';
import { businessToday, calendarMonthRange } from '@/lib/business-date';
import { daysBetween } from '@/lib/format';

export function TimesheetDateRange({ value }: { value: DateRange }) {
  const router = useRouter();
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState('');
  const changed = draft.from !== value.from || draft.to !== value.to;

  function preset(option: DateRangePreset): DateRange {
    const today = businessToday();
    return option === 'this_month'
      ? { ...calendarMonthRange(today), preset: option }
      : { from: today, to: today, preset: 'today' };
  }

  function apply() {
    if (!draft.from || !draft.to || draft.to < draft.from || daysBetween(draft.from, draft.to) > 366) {
      setError('Choose a valid date range of up to 367 days.');
      return;
    }
    if (draft.from === draft.to) {
      router.push(`/timesheets/${draft.from}`);
      return;
    }
    const params = new URLSearchParams({ from: draft.from, to: draft.to });
    router.push(`/timesheets?${params}`);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <DateRangeFilter label="Date range" value={draft} presets={['today', 'this_month']} resolvePreset={preset}
        onChange={next => { setDraft(next); setError(''); }} />
      {changed && <Button variant="primary" size="sm" onClick={apply}>Apply dates</Button>}
      {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
    </div>
  );
}
