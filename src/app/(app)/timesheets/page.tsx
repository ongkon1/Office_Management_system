'use client';

import { use } from 'react';
import { TimesheetViews } from '@/features/timesheet/timesheet-views';
import { DayView } from '@/features/timesheet/day-view';
import { useEmployeeId } from '@/features/access/use-employee';
import { businessToday } from '@/lib/business-date';

export default function TimesheetsPage({ searchParams }: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[]; view?: string | string[] }>;
}) {
  const employeeId = useEmployeeId();
  const { from, to, view } = use(searchParams);
  if (!employeeId) return null;
  if (typeof from === 'string' && typeof to === 'string') {
    return <TimesheetViews key={`${employeeId}:${from}:${to}`} employeeId={employeeId} range={{ from, to }} />;
  }
  if (view === 'history') return <TimesheetViews employeeId={employeeId} />;
  return <DayView employeeId={employeeId} date={businessToday()} />;
}
