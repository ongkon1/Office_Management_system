import { TeamTimesheetMonth } from '@/features/team-lead/team-timesheet-month';
import { businessToday, isCalendarMonth } from '@/lib/business-date';

export default async function TeamTimesheetMonthPage({ params, searchParams }: PageProps<'/team/timesheets/[employeeId]'>) {
  const [{ employeeId }, { month }] = await Promise.all([params, searchParams]);
  const today = businessToday();
  return <TeamTimesheetMonth employeeId={employeeId} month={isCalendarMonth(month) ? month : today.slice(0, 7)} today={today} />;
}
