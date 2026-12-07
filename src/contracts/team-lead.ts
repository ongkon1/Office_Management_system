import type {
  EvaluationAreaKey,
  EvaluationState,
  IsoDate,
  Priority,
  ProjectStatus,
  RemarkState,
  RequestWorkflowState,
  TaskStatus,
} from './domain';
import type { Result } from './results';
import type {
  DivisionRef,
  DurationView,
  EmployeeRef,
  TeamLeadDashboardView,
  TeamTimesheetRowView,
  TimesheetDayView,
  TimesheetMonthView,
} from './view-models';
import type { DurationVarianceView } from './work-log';
import type { TaskReviewStateView } from './task-review';

/** One department of the viewing lead's scope, as a member row reports it. */
export interface TeamDepartmentRef {
  readonly id: string;
  readonly name: string;
  readonly division: DivisionRef;
}

export interface TeamMemberView {
  readonly employee: EmployeeRef;
  readonly divisions: readonly DivisionRef[];
  /**
   * `OH-FE-0308`. The departments this member is reached through, which is the
   * intersection of their effective placements and the viewer's own
   * appointments — never every department the member belongs to, because that
   * would name departments the viewer has no authority over.
   */
  readonly departments: readonly TeamDepartmentRef[];
  readonly attendanceLabel: string;
  readonly active: DurationView;
  readonly status: TeamTimesheetRowView['status'];
  readonly openRemarkCount: number;
}

export interface TeamProjectView {
  readonly id: string;
  readonly name: string;
  readonly code: string;
  readonly division: DivisionRef;
  readonly manager: EmployeeRef;
  readonly memberCount: number;
  readonly client: string | null;
  readonly startDateLabel: string;
  readonly endDateLabel: string | null;
  readonly priority: Priority;
  readonly status: ProjectStatus;
  readonly completionPercent: number;
  readonly estimated: DurationView;
  readonly actual: DurationView;
  readonly budgetLabel: string | null;
  readonly budgetRestricted: boolean;
  readonly notes: string | null;
  /** The stored dates behind the labels, so an edit starts from real values. */
  readonly startDate: IsoDate | null;
  readonly endDate: IsoDate | null;
  /** Current members — the Team tab and the edit form read these. */
  readonly members: readonly EmployeeRef[];
  /** Whether this viewer may edit the project and add tasks to it. */
  readonly canManage: boolean;
  /** Whether the project is currently active and accepts newly assigned work. */
  readonly canAddTasks: boolean;
  /**
   * The stored budget as a decimal string, present only for a viewer with
   * `finance.cost.view`. Everyone else gets null and `budgetRestricted`.
   */
  readonly budgetAmount: string | null;
  /** Recorded changes, newest first. Populated by `getProject` only. */
  readonly activity: readonly ProjectActivityView[];
}

export interface ProjectActivityView {
  readonly id: string;
  readonly label: string;
  readonly actorName: string;
  readonly atLabel: string;
}

/**
 * Everything the project and task forms offer, loaded from the service so no
 * option names an id that exists in only one data source.
 */
export interface ProjectFormOptionsView {
  /** Team Lead, HR Manager or Super Administrator — an appointment alone is not enough. */
  readonly canCreate: boolean;
  /** Divisions this viewer may create a project in. */
  readonly divisions: readonly { readonly value: string; readonly label: string }[];
  /** Active employees, with the divisions they are placed in today. */
  readonly people: readonly {
    readonly value: string;
    readonly label: string;
    readonly divisionIds: readonly string[];
  }[];
  /** Whether a budget may be entered; cost access is a per-user grant. */
  readonly canEditBudget: boolean;
  readonly currency: string;
}

export interface TeamTaskView {
  readonly canDelete?: boolean;
  readonly billingType?: import('./task-billing').TaskBillingType | null;
  readonly categoryName?: string | null;
  readonly client?: import('./meeting-minutes').ClientRef | null;
  readonly id: string;
  /** Required by task mutations so stale screens cannot overwrite newer work. */
  readonly version: number;
  readonly title: string;
  readonly projectId: string;
  readonly projectLabel: string;
  readonly division: DivisionRef;
  /** Null when the task is unassigned (`REQ-MTG-014`); shown as "Unassigned". */
  readonly assignee: EmployeeRef | null;
  readonly supportingMembers: readonly EmployeeRef[];
  readonly status: TaskStatus;
  readonly priority: Priority;
  readonly startDateLabel: string | null;
  /** The stored start date, so an edit keeps it rather than clearing it. */
  readonly startDate: IsoDate | null;
  readonly dueDate: IsoDate | null;
  readonly dueDateLabel: string | null;
  readonly estimated: DurationView;
  readonly actual: DurationView;
  readonly variance: DurationVarianceView;
  readonly isOverdue: boolean;
  readonly review: TaskReviewStateView;
  readonly description: string | null;
  readonly checklist: readonly { readonly id: string; readonly label: string; readonly isDone: boolean }[];
  readonly workHistory: readonly {
    readonly id: string;
    readonly dateLabel: string;
    readonly duration: DurationView;
    readonly completedWork: string;
  }[];
}

export interface TeamRequestView {
  readonly id: string;
  readonly kind: 'wfh' | 'leave';
  readonly employee: EmployeeRef;
  readonly division: DivisionRef;
  readonly dateLabel: string;
  readonly portionLabel: string;
  readonly reason: string;
  readonly details: string;
  readonly state: RequestWorkflowState;
  readonly decisionLabel: string | null;
  readonly overrideReason: string | null;
}

export interface WorkloadMemberView {
  readonly employee: EmployeeRef;
  readonly capacity: DurationView;
  readonly assigned: DurationView;
  readonly actual: DurationView;
  readonly remaining: DurationView;
  readonly utilizationPercent: number;
  readonly warning: 'overallocated' | 'underallocated' | null;
  readonly upcomingDeadlines: readonly string[];
  readonly days: readonly {
    readonly label: string;
    readonly capacity: DurationView;
    readonly allocations: readonly {
      readonly divisionCode: string;
      readonly projectCode: string;
      readonly duration: DurationView;
    }[];
    readonly leaveAdjusted: boolean;
  }[];
}

export interface TeamEvaluationView {
  readonly id: string;
  readonly employee: EmployeeRef;
  readonly periodLabel: string;
  readonly dueDateLabel: string;
  readonly state: EvaluationState;
  readonly weightedScore: number | null;
  readonly facts: readonly { readonly label: string; readonly value: string }[];
  readonly scores: Readonly<Record<EvaluationAreaKey, number>>;
  readonly comments: Readonly<Record<EvaluationAreaKey, string>>;
  readonly summary: string;
}

/** The project code is assigned by the service (`PRJ-0000`), never submitted. */
export interface ProjectFormInput {
  readonly name: string;
  readonly divisionId: string;
  readonly managerEmployeeId: string;
  readonly memberIds: readonly string[];
  readonly client: string;
  /** Directory selection for a new client label. Null clears the existing label. */
  readonly clientId?: string | null;
  readonly startDate: IsoDate;
  readonly endDate: IsoDate | null;
  readonly priority: Priority;
  readonly estimatedMinutes: number;
  /**
   * Decimal string in the organisation currency. Saved only for a viewer with
   * cost access; ignored (and left unchanged) for everyone else. Empty clears it.
   */
  readonly budgetAmount: string;
  readonly completionPercent: number;
  readonly notes: string;
  /** Edit only; a new project always starts Active. */
  readonly status?: ProjectStatus;
}

export interface TaskFormInput {
  readonly billingType?: import('./task-billing').TaskBillingType;
  readonly categoryId?: string | null;
  readonly clientId?: string | null;
  readonly title: string;
  readonly projectId: string;
  readonly assigneeEmployeeId: string;
  readonly supportingMemberIds: readonly string[];
  readonly startDate: IsoDate | null;
  readonly dueDate: IsoDate | null;
  readonly priority: Priority;
  readonly estimatedMinutes: number;
  readonly description: string;
  readonly checklist: readonly string[];
}

export interface TeamLeadService {
  getDashboard(userId: string): Promise<Result<TeamLeadDashboardView>>;
  listMembers(userId: string): Promise<Result<readonly TeamMemberView[]>>;
  listTimesheets(userId: string): Promise<Result<readonly TeamTimesheetRowView[]>>;
  getTimesheetMonth(userId: string, employeeId: string, month: string): Promise<Result<TimesheetMonthView & { readonly employee: EmployeeRef }>>;
  getTimesheet(userId: string, employeeId: string, date: IsoDate): Promise<Result<TimesheetDayView>>;
  addRemark(input: {
    userId: string;
    employeeId: string;
    date: IsoDate;
    message: string;
    requestedChanges: string | null;
    workLogId?: string;
  }): Promise<Result<{ id: string; state: RemarkState }>>;
  resolveRemark(input: { userId: string; remarkId: string }): Promise<Result<{ state: RemarkState }>>;
  listProjects(userId: string): Promise<Result<readonly TeamProjectView[]>>;
  getProject(userId: string, id: string): Promise<Result<TeamProjectView>>;
  getProjectFormOptions(userId: string): Promise<Result<ProjectFormOptionsView>>;
  saveProject(userId: string, input: ProjectFormInput, id?: string): Promise<Result<TeamProjectView>>;
  listTasks(userId: string): Promise<Result<readonly TeamTaskView[]>>;
  getTask(userId: string, id: string): Promise<Result<TeamTaskView>>;
  saveTask(userId: string, input: TaskFormInput, id?: string): Promise<Result<TeamTaskView>>;
  setTaskStatus(userId: string, id: string, status: TaskStatus): Promise<Result<TeamTaskView>>;
  listRequests(userId: string): Promise<Result<readonly TeamRequestView[]>>;
  decideRequest(input: { userId: string; kind: TeamRequestView['kind']; id: string; outcome: 'approved' | 'rejected' | 'information_requested'; remark: string }): Promise<Result<TeamRequestView>>;
  listWorkload(userId: string): Promise<Result<readonly WorkloadMemberView[]>>;
  listEvaluations(userId: string): Promise<Result<readonly TeamEvaluationView[]>>;
  getEvaluation(userId: string, id: string): Promise<Result<TeamEvaluationView>>;
  saveEvaluation(input: { userId: string; id: string; scores: TeamEvaluationView['scores']; comments: TeamEvaluationView['comments']; summary: string; submit: boolean }): Promise<Result<TeamEvaluationView>>;
}
