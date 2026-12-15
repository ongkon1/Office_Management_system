import type { RedactableMoneyView } from './finance';
import type { PageInfo } from './query';
import type { DurationView } from './view-models';

export const TASK_REPORT_ROLES = ['hr_manager', 'super_admin'] as const;

export interface TaskReportQuery {
  readonly assigneeId?: string;
  readonly clientId?: string;
  readonly projectId?: string;
  readonly title?: string;
  readonly from?: string;
  readonly to?: string;
  readonly page?: number;
}

export interface TaskReportOption {
  readonly id: string;
  readonly name: string;
}

export interface TaskReportRow {
  readonly id: string;
  readonly title: string;
  readonly assignee: TaskReportOption | null;
  readonly client: TaskReportOption | null;
  readonly project: TaskReportOption;
  readonly spent: DurationView;
  readonly cost: RedactableMoneyView | { readonly visible: false; readonly reason: 'unverified' };
}

export interface TaskReportView {
  readonly range: { readonly from: string; readonly to: string };
  readonly assignees: readonly TaskReportOption[];
  readonly clients: readonly TaskReportOption[];
  readonly projects: readonly TaskReportOption[];
  readonly rows: readonly TaskReportRow[];
  /**
   * Totals over every task matching the filters, not only the current page.
   * Restricted or unverified cost hides the cost total. Work without a BDT
   * rate counts as zero, and `excludesUnratedWork` says that happened.
   */
  readonly totals: {
    readonly spent: DurationView;
    readonly cost: TaskReportRow['cost'];
    readonly excludesUnratedWork: boolean;
  };
  readonly pageInfo: PageInfo;
}
