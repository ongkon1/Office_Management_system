import type { DateRange } from './query';
import type { ReportFilterKind, ReportFilterOption } from './reporting';
import type { AttendanceState, DayStatus, IsoDate } from './domain';

export type TeamSummaryFilter = Exclude<ReportFilterKind, 'date_range' | 'overtime'> | 'client';
export interface TeamSummaryQuery {
  range: Pick<DateRange, 'from' | 'to'>;
  filters: Partial<Record<TeamSummaryFilter, readonly string[]>>;
  overtimeOnly: boolean;
}

export interface TeamSummaryMetrics {
  activeMinutes: number;
  billableMinutes: number;
  underTimeMinutes: number;
  overtimeMinutes: number;
  tasks: number;
  completed: number;
}

export interface TeamSummaryDay {
  date: IsoDate;
  activeMinutes: number;
  breakMinutes: number;
  totalMinutes: number;
  underTimeMinutes: number;
  overtimeMinutes: number;
  status: DayStatus;
  attendance: AttendanceState;
}

export interface TeamSummaryReport {
  range: TeamSummaryQuery['range'];
  filters: readonly { label: string; values: readonly string[] }[];
  generatedAt: string;
  rows: readonly (TeamSummaryMetrics & { employeeId: string; employee: string; days: readonly TeamSummaryDay[] })[];
  totals: TeamSummaryMetrics;
}

export type TeamSummaryOptions = readonly { kind: TeamSummaryFilter; label: string; options: readonly ReportFilterOption[] }[];
