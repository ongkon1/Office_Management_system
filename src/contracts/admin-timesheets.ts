import type { TodaySummaryView, EmployeeRef } from './view-models';

export interface AdminTimesheetQuery {
  readonly employeeId: string;
  readonly from: string;
  readonly to: string;
  readonly page: number;
}

export type AdminTimesheetEmployee = Pick<EmployeeRef, 'id' | 'fullName' | 'employeeCode'>;

export interface AdminTimesheetRow {
  readonly employee: EmployeeRef;
  readonly date: string;
  readonly summary: Pick<TodaySummaryView, 'active' | 'break' | 'total' | 'status' | 'attendance'> | null;
}
