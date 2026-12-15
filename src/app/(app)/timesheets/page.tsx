'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { TimesheetViews } from '@/features/timesheet/timesheet-views';
import { DayView } from '@/features/timesheet/day-view';
import { useEmployeeId } from '@/features/access/use-employee';
import { businessToday } from '@/lib/business-date';
import { Skeleton } from '@/components/ui/skeleton';

function TimesheetSelection() {
  const employeeId = useEmployeeId();
  const searchParams = useSearchParams();
  const [from, ...otherStarts] = searchParams.getAll('from');
  const [to, ...otherEnds] = searchParams.getAll('to');
  const [view, ...otherViews] = searchParams.getAll('view');
  if (!employeeId) return null;
  if (typeof from === 'string' && typeof to === 'string' && !otherStarts.length && !otherEnds.length) {
    return <TimesheetViews key={`${employeeId}:${from}:${to}`} employeeId={employeeId} range={{ from, to }} />;
  }
  if (view === 'history' && !otherViews.length) return <TimesheetViews employeeId={employeeId} />;
  return <DayView employeeId={employeeId} date={businessToday()} />;
}

export default function TimesheetsPage() {
  return (
    <Suspense fallback={<div role="status" aria-busy><span className="sr-only">Loading timesheet</span><Skeleton height="16rem" /></div>}>
      <TimesheetSelection />
    </Suspense>
  );
}
