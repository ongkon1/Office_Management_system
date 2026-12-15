import type { TeamSummaryDay } from '@/contracts/team-summary-report';
import { ATTENDANCE_LABEL, describeDayStatus } from '@/lib/status';

export function describeTeamSummaryDay(day: TeamSummaryDay, today: string) {
  const offDay = day.attendance === 'weekly_off' || day.attendance === 'holiday' || day.attendance === 'approved_leave';
  if (offDay && day.status === 'complete' && day.totalMinutes === 0) {
    return { kind: 'attendance' as const, label: ATTENDANCE_LABEL[day.attendance] };
  }
  if (day.date > today && day.status === 'missing' && day.attendance !== 'half_day_leave') {
    return { kind: 'attendance' as const, label: 'Upcoming' };
  }
  const extra = offDay || day.attendance === 'half_day_leave' ? ATTENDANCE_LABEL[day.attendance] : null;
  const label = describeDayStatus(day.status).label;
  return { kind: 'status' as const, status: day.status, extra, label: extra ? `${label} · ${extra}` : label };
}
