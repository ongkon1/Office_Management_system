import type {
  EvaluationAreaKey,
  GeneralRemark,
  Project,
  Task,
  TaskStatus,
} from '@/contracts/domain';
import { SENSITIVE_PERMISSIONS } from '@/contracts/domain';
import type {
  ProjectActivityView,
  TeamEvaluationView,
  TeamLeadService,
  TeamProjectView,
  TeamRequestView,
  TeamTaskView,
  WorkloadMemberView,
} from '@/contracts/team-lead';
import { success } from '@/contracts/results';
import { validateTaskCreation } from '@/lib/task-creation';
import type { TeamTimesheetRowView } from '@/contracts/view-models';
import {
  formatDate,
  formatDateWithWeekday,
  formatDurationDelta,
  formatMoney,
  formatTimestamp,
} from '@/lib/format';
import {
  ATTENDANCE_LABEL,
  toDayStatusView,
  toDurationView,
  WORK_LOCATION_LABEL,
} from '@/lib/status';
import { DEMO_TODAY, PROJECTS } from '@/fixtures';
import {
  DEMO_ACCOUNTS,
  listDemoAccounts,
  DIVISIONS,
  findAccountByUserId,
} from './accounts';
import { actualProjectMinutes, actualTaskMinutes } from './organization';
import { buildDayView, mockTimesheetService, summaryFor } from './timesheet';
import { mockStore } from './store';
import { toReviewStateView } from './task-review';
import type { DepartmentLeadScope } from '@/contracts/domain';
import type { TeamLeadScopeView } from '@/contracts/view-models';
import type { TeamDepartmentRef } from '@/contracts/team-lead';
import {
  assignmentIsEffective,
  departmentLeadEmployeeIds,
  departmentLeadScopes,
  departmentMembers,
} from './organization-hierarchy';
import {
  departmentById,
  departmentLeadAssignments,
  type DepartmentRecord,
} from './department-store';
import { notifyEmployee } from './notification-store';
import { nextRecordCodeFrom } from '@/lib/record-codes';

const WAIT_MS = 120;
const delay = () => new Promise((resolve) => setTimeout(resolve, WAIT_MS));
const notFound = (message: string) => ({
  status: 'not_found' as const,
  code: 'NOT_FOUND' as const,
  message,
});
const denied = () => ({
  status: 'permission_denied' as const,
  code: 'FORBIDDEN' as const,
  message: 'This record is outside your assigned Team Lead scope.',
  guidance: 'Choose an employee, division, or project assigned to you.',
});

function account(userId: string) {
  return findAccountByUserId(userId);
}

function employeeAccount(employeeId: string) {
  return listDemoAccounts().find((item) => item.employeeId === employeeId);
}

function employeeRef(employeeId: string) {
  const item = employeeAccount(employeeId);
  return {
    id: employeeId,
    fullName: item?.fullName ?? employeeId,
    employeeCode: item?.employeeCode ?? employeeId,
    avatarUrl: null,
    designation: item?.designation ?? null,
  };
}

function divisionRef(divisionId: string) {
  const item = DIVISIONS[divisionId as keyof typeof DIVISIONS];
  return item
    ? { ...item }
    : { id: divisionId, name: divisionId, code: divisionId.toUpperCase(), isRestricted: false };
}

function inEmployeeScope(userId: string, employeeId: string) {
  return scopedEmployees(userId).includes(employeeId);
}

function scopedEmployees(userId: string): readonly string[] {
  const viewer = account(userId);
  if (!viewer) return [];
  const leadScopes = departmentLeadScopes(viewer.employeeId);
  const employees = leadScopes.length > 0
    ? departmentLeadEmployeeIds(viewer.employeeId)
    : viewer.scopedEmployeeIds;
  return employees.filter(id => employeeAccount(id)?.status !== 'inactive');
}

/**
 * The departments the viewer leads today, with the division each belongs to and
 * how many members it reaches.
 *
 * Restricted divisions are included only for a viewer who may see them, so a
 * department scope can never become a way around the government rule
 * (`OH-FE-0311`).
 */
function leadScopeView(userId: string): TeamLeadScopeView {
  const viewer = account(userId);
  if (!viewer) {
    return { departments: [], divisionCount: 0, fromAppointmentOnly: false, scheduled: [] };
  }
  const visible = (divisionId: string) => inDivisionScope(userId, divisionId);
  const departments = departmentLeadScopes(viewer.employeeId)
    .map((scope) => ({ scope, record: departmentById(scope.departmentId) }))
    .filter((entry): entry is { scope: DepartmentLeadScope; record: DepartmentRecord } =>
      entry.record !== undefined && visible(entry.record.divisionId))
    .map(({ scope, record }) => ({
      id: record.id,
      name: record.name,
      divisionId: record.divisionId,
      divisionName: divisionRef(record.divisionId).name,
      isRestricted: divisionRef(record.divisionId).isRestricted,
      effectiveFromLabel: formatDate(scope.effectiveFrom),
      memberCount: departmentMembers(record.id, DEMO_TODAY)
        .filter((assignment) => assignment.employeeId !== viewer.employeeId).length,
    }))
    .sort((left, right) =>
      left.divisionName.localeCompare(right.divisionName) || left.name.localeCompare(right.name));

  /*
   * `OH-FE-0312`. An appointment that starts later grants nothing yet, which is
   * why the screens must say so rather than show an unexplained empty team.
   */
  const scheduled = departments.length === 0
    ? departmentLeadAssignments()
      .filter((assignment) =>
        assignment.leadEmployeeId === viewer.employeeId && assignment.effectiveFrom > DEMO_TODAY)
      .map((assignment) => ({ assignment, record: departmentById(assignment.departmentId) }))
      .filter((entry) => entry.record !== undefined && visible(entry.record.divisionId))
      .map(({ assignment, record }) => ({
        name: record!.name,
        divisionName: divisionRef(record!.divisionId).name,
        effectiveFromLabel: formatDate(assignment.effectiveFrom),
      }))
    : [];

  return {
    departments,
    divisionCount: new Set(departments.map((department) => department.divisionId)).size,
    fromAppointmentOnly: viewer.primaryRole !== 'team_lead' && departments.length > 0,
    scheduled,
  };
}

/** The departments a member is reached through — the viewer's, not all of theirs. */
function memberDepartments(userId: string, employeeId: string): readonly TeamDepartmentRef[] {
  const scope = new Set(leadScopeView(userId).departments.map((department) => department.id));
  return mockStore
    .assignments()
    .filter((assignment) =>
      assignment.employeeId === employeeId &&
      assignmentIsEffective(assignment, DEMO_TODAY) &&
      scope.has(assignment.departmentId) &&
      inDivisionScope(userId, assignment.divisionId))
    .map((assignment) => {
      const record = departmentById(assignment.departmentId);
      return {
        id: assignment.departmentId,
        name: record?.name ?? assignment.departmentId,
        division: divisionRef(assignment.divisionId),
      };
    });
}

/**
 * `OH-FE-0310`. Project authority stays separate from department leadership.
 *
 * A department appointment grants Team Lead capability **over the people placed
 * in that department** — never over a project. Project mutation therefore needs
 * the project's own manager, or a role that carries project management
 * (Team Lead, HR, Super Administrator); a division scope that exists only
 * because of an appointment is not enough. Reading projects in a division the
 * viewer works in is unchanged.
 */
function canManageProject(userId: string, divisionId: string, projectId?: string): boolean {
  const viewer = account(userId);
  if (!viewer || !inDivisionScope(userId, divisionId)) return false;
  const project = projectId ? projects.find((item) => item.id === projectId) : undefined;
  if (project && project.managerEmployeeId === viewer.employeeId) return true;
  return ['team_lead', 'hr_manager', 'super_admin'].includes(viewer.primaryRole);
}

function hasLeadScope(userId: string): boolean {
  const viewer = account(userId);
  return Boolean(viewer && (
    viewer.primaryRole === 'team_lead' || departmentLeadScopes(viewer.employeeId).length > 0
  ));
}

/**
 * Whether a Team Lead's task page opens a task, as a plain predicate.
 *
 * Exported so another module can ask the same question without a second copy
 * of the rule — Meeting Minutes uses it to decide which generated tasks a
 * viewer may open (`FE-1123`). `getTask` below answers from it too.
 */
export function teamLeadCanOpenTask(userId: string, task: { readonly divisionId: string; readonly assigneeEmployeeId: string | null }): boolean {
  const viewer = account(userId);
  if (!viewer || !inDivisionScope(userId, task.divisionId)) return false;
  if (viewer.primaryRole === 'super_admin') return true;
  // Generated tasks without an assignee remain reachable so the Team Lead can
  // assign them; the My tasks default filter keeps them off the personal view.
  if (task.assigneeEmployeeId === null) return true;
  return new Set([viewer.employeeId, ...scopedEmployees(userId)]).has(task.assigneeEmployeeId);
}

function inDivisionScope(userId: string, divisionId: string) {
  const viewer = account(userId);
  const divisionIds = viewer ? [
    ...viewer.scopedDivisionIds,
    ...departmentLeadScopes(viewer.employeeId).map((scope) => scope.divisionId),
  ] : [];
  if (!divisionIds.includes(divisionId)) return false;
  if (divisionId !== 'gov') return true;
  return viewer?.permissions.includes(SENSITIVE_PERMISSIONS.governmentProjects) ?? false;
}

function actorFor(userId: string) {
  return { userId, displayName: account(userId)?.fullName ?? 'Team Lead' };
}

function teamDates(): readonly string[] {
  return [DEMO_TODAY, '2026-09-01', '2026-08-27', '2026-08-26', '2026-08-24'];
}

function rowFor(employeeId: string, date: string): TeamTimesheetRowView {
  const summary = summaryFor(employeeId, date);
  const entries = mockStore.entriesFor(employeeId, date).filter((entry) => entry.state !== 'draft');
  const total = summary.activeMinutes || 1;
  return {
    employee: employeeRef(employeeId),
    date,
    dateLabel: formatDate(date),
    active: toDurationView(summary.activeMinutes),
    break: toDurationView(summary.breakMinutes),
    total: toDurationView(summary.totalMinutes),
    divisionContributions: summary.divisionContributions.map((contribution) => ({
      division: divisionRef(contribution.divisionId),
      active: toDurationView(contribution.activeMinutes),
      sharePercent: Math.round((contribution.activeMinutes / total) * 100),
    })),
    workLocations: [...new Set(entries.map((entry) => WORK_LOCATION_LABEL[entry.workLocation]))],
    status: toDayStatusView(summary.status),
    hasOpenRemark: mockStore.remarksFor(employeeId).some(
      (remark) =>
        remark.state !== 'resolved' &&
        remark.relatedRecord.type === 'timesheet' &&
        remark.relatedRecord.workDate === date,
    ),
    href: `/team/timesheets/${employeeId}/${date}`,
  };
}

let projects: Project[] = [...PROJECTS];
const projectMembers = new Map<string, readonly string[]>(
  PROJECTS.map((project) => [
    project.id,
    [...new Set(
      mockStore
        .tasks()
        .filter((task) => task.projectId === project.id)
        .flatMap((task) => (task.assigneeEmployeeId ? [task.assigneeEmployeeId] : [])),
    )],
  ]),
);

function projectView(project: Project, userId: string): TeamProjectView {
  const viewer = account(userId);
  const actual = actualProjectMinutes(project.id);
  const memberIds = projectMembers.get(project.id) ?? [];
  const canSeeBudget = Boolean(
    viewer?.permissions.includes(SENSITIVE_PERMISSIONS.financialDetail),
  );
  return {
    id: project.id,
    name: project.name,
    code: project.code,
    division: divisionRef(project.divisionId),
    manager: employeeRef(project.managerEmployeeId),
    memberCount: memberIds.length,
    client: project.client,
    startDateLabel: formatDate(project.startDate),
    endDateLabel: project.endDate ? formatDate(project.endDate) : null,
    priority: project.priority,
    status: project.status,
    completionPercent: project.completionPercent,
    estimated: toDurationView(project.estimatedMinutes),
    actual: toDurationView(actual),
    budgetLabel:
      project.budget?.visible && project.budget.value && canSeeBudget
        ? formatMoney(project.budget.value)
        : null,
    budgetRestricted: Boolean(project.budget && !canSeeBudget),
    notes: project.notes,
    startDate: project.startDate,
    endDate: project.endDate,
    members: memberIds.map(employeeRef),
    canManage: canManageProject(userId, project.divisionId, project.id),
    canAddTasks: project.isActive && project.status === 'active' && project.acceptsTimeEntries,
    budgetAmount: canSeeBudget && project.budget?.visible && project.budget.value ? project.budget.value.amount : null,
    activity: projectActivity.get(project.id) ?? [],
  };
}

/** Recorded project changes, newest first — the mock twin of the audit trail. */
const projectActivity = new Map<string, readonly ProjectActivityView[]>();

function taskView(task: Task): TeamTaskView {
  const project = projects.find((item) => item.id === task.projectId);
  const history = mockStore.entriesForTask(task.id).filter((entry) => entry.state !== 'draft');
  const actualMinutes = actualTaskMinutes(task.id);
  return {
    id: task.id,
    version: task.version ?? 1,
    title: task.title,
    billingType: task.billingType ?? null,
    projectId: task.projectId,
    projectLabel: project ? `${project.code} · ${project.name}` : task.projectId,
    division: divisionRef(task.divisionId),
    assignee: task.assigneeEmployeeId ? employeeRef(task.assigneeEmployeeId) : null,
    supportingMembers: task.supportingMemberIds.map(employeeRef),
    status: task.status,
    priority: task.priority,
    startDateLabel: task.startDate ? formatDate(task.startDate) : null,
    startDate: task.startDate,
    dueDate: task.dueDate,
    dueDateLabel: task.dueDate ? formatDate(task.dueDate) : null,
    estimated: toDurationView(task.estimatedMinutes),
    actual: toDurationView(actualMinutes),
    variance: {
      minutes: actualMinutes - task.estimatedMinutes,
      label: formatDurationDelta(actualMinutes - task.estimatedMinutes),
    },
    isOverdue: Boolean(task.status !== 'completed' && task.dueDate && task.dueDate < DEMO_TODAY),
    review: toReviewStateView(task),
    description: task.description,
    checklist: mockStore.checklistFor(task.id),
    workHistory: history.map((entry) => ({
      id: entry.id,
      dateLabel: formatDate(entry.workDate),
      duration: toDurationView(entry.activeMinutes),
      completedWork: entry.completedWork,
    })),
  };
}

function requestView(request: ReturnType<typeof mockStore.allWfhRequests>[number] | ReturnType<typeof mockStore.allLeaveRequests>[number], kind: 'wfh' | 'leave'): TeamRequestView {
  const person = employeeAccount(request.employeeId);
  const divisionId = kind === 'wfh'
    ? 'divisionId' in request ? request.divisionId : person?.primaryDivisionId ?? 'pia'
    : person?.primaryDivisionId ?? 'pia';
  const dateLabel = kind === 'wfh' && 'wfhDate' in request
    ? formatDateWithWeekday(request.wfhDate)
    : 'startDate' in request
      ? request.startDate === request.endDate
        ? formatDateWithWeekday(request.startDate)
        : `${formatDate(request.startDate)} – ${formatDate(request.endDate)}`
      : '';
  return {
    id: request.id,
    kind,
    employee: employeeRef(request.employeeId),
    division: divisionRef(divisionId),
    dateLabel,
    portionLabel: request.portion === 'half_day' ? 'Half day' : 'Full day',
    reason: request.reason,
    details: kind === 'wfh' && 'plannedTasks' in request
      ? `${request.plannedTasks} ${request.contactAvailability}`
      : 'leaveType' in request
        ? `${request.leaveType.replace('_', ' ')} leave · ${request.totalDays} day${request.totalDays === 1 ? '' : 's'}`
        : '',
    state: request.state,
    decisionLabel: request.decision
      ? `${request.decision.outcome.replace('_', ' ')} by ${request.decision.decidedBy.displayName}`
      : null,
    overrideReason: request.decision?.override?.reason ?? null,
  };
}

const AREAS: readonly EvaluationAreaKey[] = [
  'task_completion',
  'work_quality',
  'timeliness',
  'teamwork_communication',
  'responsibility',
  'learning_initiative',
];
const EVALUATION_WEIGHTS: Readonly<Record<EvaluationAreaKey, number>> = {
  task_completion: 30,
  work_quality: 25,
  timeliness: 15,
  teamwork_communication: 10,
  responsibility: 10,
  learning_initiative: 10,
};

function initialEvaluation(employeeId: string, index: number): TeamEvaluationView {
  const summaries = teamDates().map((date) => summaryFor(employeeId, date));
  const activeMinutes = summaries.reduce((total, summary) => total + summary.activeMinutes, 0);
  const assignedTasks = mockStore.tasks().filter((task) => task.assigneeEmployeeId === employeeId);
  const estimatedMinutes = assignedTasks.reduce((total, task) => total + task.estimatedMinutes, 0);
  const actualMinutes = assignedTasks.reduce((total, task) => total + actualTaskMinutes(task.id), 0);
  const variancePercent = estimatedMinutes
    ? Math.round(((actualMinutes - estimatedMinutes) / estimatedMinutes) * 100)
    : 0;
  const scores = Object.fromEntries(AREAS.map((area) => [area, index === 0 ? 4 : 0])) as Record<EvaluationAreaKey, number>;
  const comments = Object.fromEntries(AREAS.map((area) => [area, ''])) as Record<EvaluationAreaKey, string>;
  return {
    id: `eval-${employeeId}`,
    employee: employeeRef(employeeId),
    periodLabel: 'Q3 2026',
    dueDateLabel: '30 Sep 2026',
    state: index === 0 ? 'reviewer_scoring' : index === 1 ? 'not_started' : 'published',
    weightedScore: index === 0 ? 4 : index === 2 ? 4.3 : null,
    facts: [
      { label: 'Active work', value: toDurationView(activeMinutes).display },
      { label: 'Missing days', value: String(summaries.filter((summary) => summary.status === 'missing').length) },
      { label: 'Tasks completed', value: String(assignedTasks.filter((task) => task.status === 'completed').length) },
      { label: 'Estimate variance', value: `${variancePercent > 0 ? '+' : ''}${variancePercent}%` },
      { label: 'WFH days', value: index === 0 ? '2' : '1' },
      { label: 'General remarks', value: index === 0 ? '2' : '1' },
    ],
    scores,
    comments,
    summary: index === 0 ? 'Strong delivery with clear communication on blockers.' : '',
  };
}

let evaluations: TeamEvaluationView[] = [
  initialEvaluation('emp-1001', 0),
  initialEvaluation('emp-1002', 1),
  initialEvaluation('emp-1004', 2),
];

export const mockTeamLeadService: TeamLeadService = {
  async listTimesheets(userId) {
    await delay();
    const viewer = account(userId);
    if (!viewer || !hasLeadScope(userId)) return denied();
    const rows = scopedEmployees(userId).flatMap((employeeId) =>
      teamDates().map((date) => rowFor(employeeId, date)),
    );
    return success(rows.sort((a, b) => b.date.localeCompare(a.date)));
  },

  async listMembers(userId) {
    await delay();
    const viewer = account(userId);
    if (!viewer || !hasLeadScope(userId)) return denied();
    return success(scopedEmployees(userId).map((employeeId) => {
      const row = rowFor(employeeId, DEMO_TODAY);
      const divisions = mockStore.assignments().filter((item) => item.employeeId === employeeId && item.isActive)
        .filter((item) => inDivisionScope(userId, item.divisionId))
        .map((item) => divisionRef(item.divisionId));
      return {
        employee: row.employee,
        divisions,
        departments: memberDepartments(userId, employeeId),
        attendanceLabel: ATTENDANCE_LABEL[summaryFor(employeeId, DEMO_TODAY).attendance],
        active: row.active,
        status: row.status,
        openRemarkCount: mockStore.remarksFor(employeeId).filter((item) => item.state !== 'resolved').length,
      };
    }));
  },

  async getDashboard(userId) {
    const membersResult = await this.listMembers(userId);
    if (membersResult.status !== 'success') return membersResult;
    const timesheetsResult = await this.listTimesheets(userId);
    if (timesheetsResult.status !== 'success') return timesheetsResult;
    const projectsResult = await this.listProjects(userId);
    if (projectsResult.status !== 'success') return projectsResult;
    const requestsResult = await this.listRequests(userId);
    if (requestsResult.status !== 'success') return requestsResult;
    const workloadResult = await this.listWorkload(userId);
    if (workloadResult.status !== 'success') return workloadResult;
    const todayRows = timesheetsResult.data.filter((row) => row.date === DEMO_TODAY);
    const counts = (status: TeamTimesheetRowView['status']['status']) =>
      timesheetsResult.data.filter((row) => row.status.status === status).length;
    const metric = (key: string, label: string, value: number, tone: 'negative' | 'caution' = 'caution') => ({
      key, label, value: String(value), tone, href: `/team/timesheets?status=${key}`,
    } as const);
    const tasks = mockStore.tasks().filter((task) => inDivisionScope(userId, task.divisionId));
    const assigned = membersResult.data.length || 1;
    return success({
      leadScope: leadScopeView(userId),
      assignedHeadcount: membersResult.data.length,
      workingToday: todayRows.filter((row) => row.active.minutes > 0).length,
      attendanceBreakdown: ['Office', 'WFH', 'Field Duty', 'Official Travel', 'Approved leave'].map((label) => ({
        state: label === 'WFH' ? 'wfh' : label === 'Field Duty' ? 'field_duty' : label === 'Official Travel' ? 'official_travel' : label === 'Approved leave' ? 'approved_leave' : 'office',
        label,
        count: membersResult.data.filter((member) => member.attendanceLabel === label).length,
        href: '/team',
      })),
      exceptions: {
        missing: metric('missing', 'Missing', counts('missing'), 'negative'),
        underTime: metric('under_time', 'Under-time', counts('under_time')),
        overtime: metric('overtime', 'Overtime', counts('overtime')),
        critical: metric('critical', 'Critical', counts('critical'), 'negative'),
      },
      divisionHours: membersResult.data.flatMap((member) => member.divisions).filter((division, index, all) => all.findIndex((item) => item.id === division.id) === index).map((division) => ({
        division,
        active: toDurationView(timesheetsResult.data.reduce((total, row) => total + (row.divisionContributions.find((item) => item.division.id === division.id)?.active.minutes ?? 0), 0)),
        sharePercent: Math.round(100 / Math.max(1, membersResult.data.flatMap((member) => member.divisions).length)),
      })),
      projectProgress: projectsResult.data.slice(0, 4).map((project) => ({
        project: { id: project.id, name: project.name, code: project.code, divisionId: project.division.id },
        completionPercent: project.completionPercent,
        estimated: project.estimated,
        actual: project.actual,
        variancePercent: project.estimated.minutes ? Math.round(((project.actual.minutes - project.estimated.minutes) / project.estimated.minutes) * 100) : null,
        status: project.status,
        budget: project.budgetRestricted ? { visible: false, reason: 'permission_required' } : null,
        href: `/projects/${project.id}`,
      })),
      pendingTasks: tasks.filter((task) => task.status === 'pending').length,
      overdueTasks: tasks.filter((task) => task.status !== 'completed' && task.dueDate && task.dueDate < DEMO_TODAY).length,
      pendingRequests: requestsResult.data.filter((request) => request.state === 'pending' || request.state === 'information_requested').map((request) => ({
        id: request.id,
        kind: request.kind,
        employee: request.employee,
        dateLabel: request.dateLabel,
        portionLabel: request.portionLabel,
        reason: request.reason,
        state: request.state,
        stateLabel: request.state.replace('_', ' '),
        decidedByLabel: request.decisionLabel,
        wasOverridden: Boolean(request.overrideReason),
        href: `/requests/${request.kind}/${request.id}`,
      })),
      workloadWarnings: workloadResult.data.filter((item) => item.warning).map((item) => ({
        employee: item.employee,
        weekLabel: '31 Aug – 6 Sep 2026',
        capacity: item.capacity,
        planned: item.assigned,
        actual: item.actual,
        utilizationPercent: item.utilizationPercent,
        warning: item.warning as 'overallocated' | 'underallocated',
        warningLabel: item.warning === 'overallocated' ? 'Overallocated' : 'Underallocated',
      })),
      recentEntries: timesheetsResult.data.filter((row) => row.active.minutes > 0).slice(0, 5),
      evaluationStatus: {
        periodLabel: 'Q3 2026', dueDateLabel: '30 Sep 2026', total: assigned,
        notStarted: evaluations.filter((item) => inEmployeeScope(userId, item.employee.id) && item.state === 'not_started').length,
        inProgress: evaluations.filter((item) => inEmployeeScope(userId, item.employee.id) && item.state === 'reviewer_scoring').length,
        submitted: evaluations.filter((item) => inEmployeeScope(userId, item.employee.id) && item.state === 'hr_review').length,
        published: evaluations.filter((item) => inEmployeeScope(userId, item.employee.id) && item.state === 'published').length,
        href: '/evaluations',
      },
    });
  },

  async getTimesheetMonth(userId, employeeId, month) {
    if (!inEmployeeScope(userId, employeeId)) return notFound('Timesheet was not found.');
    const result = await mockTimesheetService.getMonth({ employeeId, month });
    return result.status === 'success' ? success({ ...result.data, employee: employeeRef(employeeId) }) : result;
  },

  async getTimesheet(userId, employeeId, date) {
    await delay();
    if (!inEmployeeScope(userId, employeeId)) return denied();
    const day = buildDayView(employeeId, date);
    return success({
      ...day,
      employee: employeeRef(employeeId),
      teamReview:
        employeeId === 'emp-1002' && date === '2026-08-26'
          ? {
              clarification:
                'I took the standard break and split the completed work between layout and proofing.',
              correctedValues: [
                { label: 'Task attribution', before: 'Single layout block', after: 'Layout 6:30 · Proofing 2:00' },
                { label: 'Break', before: 'Not confirmed', after: '1:00 confirmed' },
              ],
            }
          : undefined,
    });
  },

  async addRemark({ userId, employeeId, date, message, requestedChanges, workLogId }) {
    await delay();
    if (!inEmployeeScope(userId, employeeId)) return denied();
    if (requestedChanges) {
      if (!workLogId) {
        return {
          status: 'validation_failure' as const,
          code: 'VALIDATION_FAILED' as const,
          message: 'Choose the work log that needs correction.',
          fieldErrors: [{
            field: 'workLogId',
            code: 'WORK_LOG_REQUIRED',
            message: 'Select a work log.',
            guidance: 'Correction requests must point to one duration-based work log.',
          }],
          focusField: 'workLogId',
        };
      }
      const target = mockStore.findEntry(workLogId);
      if (
        !target ||
        target.employeeId !== employeeId ||
        target.workDate !== date ||
        target.state === 'draft' ||
        target.startTime !== null ||
        target.endTime !== null
      ) {
        return {
          status: 'not_found' as const,
          code: 'NOT_FOUND' as const,
          message: 'That work log is not available in this timesheet.',
        };
      }
    }
    const now = new Date().toISOString();
    const id = `rmk-${Date.now()}`;
    const remark: GeneralRemark = {
      id, employeeId, authorEmployeeId: account(userId)?.employeeId ?? userId, message,
      relatedRecord: {
        type: 'timesheet',
        workDate: date,
        ...(requestedChanges && workLogId ? { workLogId } : {}),
      },
      isCorrectionRequest: Boolean(requestedChanges), requestedChanges,
      state: 'open', responses: [], createdAt: now, updatedAt: now,
      createdBy: actorFor(userId), updatedBy: actorFor(userId),
    };
    mockStore.addRemark(remark);
    if (requestedChanges) {
      notifyEmployee(employeeId, {
        type: 'correction_requested',
        title: `Work-log correction requested for ${formatDate(date)}`,
        body: 'A correction was requested on one of your work logs. Open the timesheet for the authorized details.',
        href: `/timesheets/${date}`,
        relatedLabel: `Timesheet, ${formatDate(date)}`,
      });
    }
    return success({ id, state: remark.state });
  },

  async resolveRemark({ userId, remarkId }) {
    await delay();
    const remark = mockStore.findRemark(remarkId);
    if (!remark) return notFound('General remark not found.');
    if (!inEmployeeScope(userId, remark.employeeId)) return denied();
    mockStore.updateRemark(remarkId, { ...remark, state: 'resolved', updatedAt: new Date().toISOString(), updatedBy: actorFor(userId) });
    return success({ state: 'resolved' });
  },

  async listProjects(userId) {
    await delay();
    return success(projects.filter((project) => inDivisionScope(userId, project.divisionId)).map((project) => projectView(project, userId)));
  },

  async getProject(userId, id) {
    await delay();
    const project = projects.find((item) => item.id === id);
    if (!project || !inDivisionScope(userId, project.divisionId)) return notFound('Project not found.');
    return success(projectView(project, userId));
  },

  async getProjectFormOptions(userId) {
    await delay();
    const viewer = account(userId);
    if (!viewer) return denied();
    const wide = viewer.primaryRole === 'hr_manager' || viewer.primaryRole === 'super_admin';
    const canCreate = wide || viewer.primaryRole === 'team_lead';
    const divisions = canCreate
      ? Object.values(DIVISIONS)
        .filter((division) => wide ? (division.id !== 'gov' || viewer.permissions.includes(SENSITIVE_PERMISSIONS.governmentProjects)) : inDivisionScope(userId, division.id))
        .map((division) => ({ value: division.id, label: division.name }))
      : [];
    const reachable = new Set([
      ...divisions.map((division) => division.value),
      ...projects.filter((project) => canManageProject(userId, project.divisionId, project.id)).map((project) => project.divisionId),
    ]);
    return success({
      canCreate: canCreate && divisions.length > 0,
      divisions,
      people: DEMO_ACCOUNTS
        .filter((item) => item.status === 'active' && item.scopedDivisionIds.some((id) => reachable.has(id)))
        .map((item) => ({ value: item.employeeId, label: `${item.fullName} · ${item.employeeCode}`, divisionIds: item.scopedDivisionIds })),
      canEditBudget: viewer.permissions.includes(SENSITIVE_PERMISSIONS.financialDetail),
      currency: 'BDT',
    });
  },

  async saveProject(userId, input, id) {
    await delay();
    if (!canManageProject(userId, input.divisionId, id)) return denied();
    if (!input.name.trim()) return {
      status: 'validation_failure', code: 'VALIDATION_FAILED', message: 'Complete the required project fields.', focusField: 'name',
      fieldErrors: [{ field: 'name', code: 'REQUIRED', message: 'This field is required.', guidance: 'Enter a project name; the project code is assigned automatically.' }],
    };
    const existing = id ? projects.find((item) => item.id === id) : undefined;
    const now = new Date().toISOString();
    const project: Project = {
      // The code is assigned once and never edited — the same rule as the MySQL service.
      id: existing?.id ?? `prj-${Date.now()}`, name: input.name.trim(),
      code: existing?.code ?? nextRecordCodeFrom('project', projects.map((item) => item.code)),
      divisionId: input.divisionId, managerEmployeeId: input.managerEmployeeId,
      client: input.client || null, startDate: input.startDate, endDate: input.endDate,
      priority: input.priority, description: existing?.description ?? null, estimatedMinutes: input.estimatedMinutes,
      // A budget changes only for a viewer with cost access; everyone else leaves it as it was.
      budget: account(userId)?.permissions.includes(SENSITIVE_PERMISSIONS.financialDetail)
        ? (input.budgetAmount.trim() ? { visible: true, value: { amount: input.budgetAmount.trim(), currency: 'BDT' } } : null)
        : existing?.budget ?? null,
      completionPercent: input.completionPercent, status: existing ? input.status ?? existing.status : 'active', isActive: existing?.isActive ?? true,
      acceptsTimeEntries: existing?.acceptsTimeEntries ?? true, notes: input.notes || null,
      createdAt: existing?.createdAt ?? now, createdBy: existing?.createdBy ?? actorFor(userId), updatedAt: now, updatedBy: actorFor(userId),
    };
    projects = existing ? projects.map((item) => item.id === id ? project : item) : [...projects, project];
    projectMembers.set(project.id, input.memberIds);
    projectActivity.set(project.id, [
      { id: `${project.id}-${Date.now()}`, label: existing ? 'Project details updated' : 'Project created', actorName: actorFor(userId).displayName, atLabel: formatTimestamp(now) },
      ...(projectActivity.get(project.id) ?? []),
    ]);
    return success(projectView(project, userId));
  },

  async listTasks(userId) {
    await delay();
    return success(mockStore.tasks().filter((task) => teamLeadCanOpenTask(userId, task)).map(taskView));
  },

  async getTask(userId, id) {
    await delay();
    const task = mockStore.findTask(id);
    if (!task || !teamLeadCanOpenTask(userId, task)) return notFound('Task not found.');
    return success(taskView(task));
  },

  async saveTask(userId, input, id) {
    await delay();
    const project = projects.find((item) => item.id === input.projectId);
    if (!project || !inDivisionScope(userId, project.divisionId)) return denied();
    const existing = id ? mockStore.findTask(id) : undefined;
    if (!existing && (!project.isActive || project.status !== 'active' || !project.acceptsTimeEntries)) return {
      status: 'validation_failure', code: 'VALIDATION_FAILED', message: 'New tasks require an active project that accepts work.', focusField: 'projectId',
      fieldErrors: [{ field: 'projectId', code: 'PROJECT_NOT_AVAILABLE', message: 'This project cannot receive a new task.', guidance: 'Choose another project or ask an administrator to activate this one.' }],
    };
    const errors = id ? [] : validateTaskCreation(input);
    if (errors.length) return {
      status: 'validation_failure', code: 'VALIDATION_FAILED', message: errors[0].message,
      focusField: errors[0].field, fieldErrors: errors,
    };
    if (!input.title.trim()) return {
      status: 'validation_failure', code: 'VALIDATION_FAILED', message: 'Enter a task title.', focusField: 'title',
      fieldErrors: [{ field: 'title', code: 'REQUIRED', message: 'Task title is required.', guidance: 'Enter a short, specific title.' }],
    };
    // Only task generation creates an unassigned task (`REQ-MTG-014`). A Team
    // Lead saving a task — including assigning one that arrived unassigned —
    // always names the person who will do it.
    if (!input.assigneeEmployeeId) return {
      status: 'validation_failure', code: 'VALIDATION_FAILED', message: 'Choose who will do this task.', focusField: 'assigneeEmployeeId',
      fieldErrors: [{ field: 'assigneeEmployeeId', code: 'REQUIRED', message: 'This task has no assignee yet.', guidance: 'Choose an eligible team member to assign it to.' }],
    };
    const creatorEmployeeId = account(userId)?.employeeId ?? userId;
    const isSelfAssigned = input.assigneeEmployeeId === creatorEmployeeId;
    const now = new Date().toISOString();
    const task: Task = {
      id: existing?.id ?? `tsk-${Date.now()}`, title: input.title.trim(), projectId: input.projectId,
      billingType: input.billingType ?? existing?.billingType ?? null,
      divisionId: project.divisionId, assigneeEmployeeId: input.assigneeEmployeeId,
      supportingMemberIds: isSelfAssigned ? [] : input.supportingMemberIds, creatorEmployeeId,
      priority: input.priority, startDate: input.startDate, dueDate: input.dueDate,
      completedDate: existing?.completedDate ?? null, estimatedMinutes: input.estimatedMinutes,
      description: input.description || null, status: existing?.status ?? 'pending',
      reviewState: existing?.reviewState ?? 'not_required',
      reviewerEmployeeId: existing?.reviewerEmployeeId ?? null,
      reviewedAt: existing?.reviewedAt ?? null,
      reviewNote: existing?.reviewNote ?? null,
      createdAt: existing?.createdAt ?? now, createdBy: existing?.createdBy ?? actorFor(userId), updatedAt: now, updatedBy: actorFor(userId),
    };
    if (existing) mockStore.updateTask(task.id, task as ReturnType<typeof mockStore.tasks>[number]);
    else mockStore.addTask(task as ReturnType<typeof mockStore.tasks>[number]);
    mockStore.replaceChecklist(task.id, input.checklist);
    if (task.assigneeEmployeeId && (!existing || existing.assigneeEmployeeId !== task.assigneeEmployeeId) && !isSelfAssigned) {
      notifyEmployee(task.assigneeEmployeeId, {
        type: existing ? 'task_reassigned' : 'task_assigned',
        title: existing ? 'Task reassigned to you' : 'Task assigned to you',
        body: 'A task assignment changed. Open the task to see the authorized details.',
        href: `/tasks/${task.id}`,
        relatedLabel: 'Task',
      });
    }
    return success(taskView(task));
  },

  async setTaskStatus(userId, id, status: TaskStatus) {
    await delay();
    const task = mockStore.findTask(id);
    if (!task || !inDivisionScope(userId, task.divisionId)) return notFound('Task not found.');
    const next = { ...task, status, completedDate: status === 'completed' ? DEMO_TODAY : null, updatedAt: new Date().toISOString(), updatedBy: actorFor(userId) };
    mockStore.updateTask(id, next);
    return success(taskView(next));
  },

  async listRequests(userId) {
    await delay();
    const items = [
      ...mockStore.allWfhRequests().map((item) => requestView(item, 'wfh')),
      ...mockStore.allLeaveRequests().map((item) => requestView(item, 'leave')),
    ].filter((item) => inEmployeeScope(userId, item.employee.id) && inDivisionScope(userId, item.division.id));
    return success(items);
  },

  async decideRequest({ userId, kind, id, outcome, remark }) {
    await delay();
    const source = kind === 'wfh' ? mockStore.allWfhRequests() : mockStore.allLeaveRequests();
    const request = source.find((item) => item.id === id);
    if (!request) return notFound('Request not found.');
    if (!inEmployeeScope(userId, request.employeeId)) return denied();
    const next = {
      ...request, state: outcome, decision: { decidedAt: new Date().toISOString(), decidedBy: actorFor(userId), outcome, comment: remark || null, override: null },
      ...(kind === 'leave' && 'leaveType' in request ? {
        approved: outcome === 'approved' ? {
          startDate: request.startDate, endDate: request.endDate,
          totalDays: request.totalDays, minutes: request.totalDays * 420,
        } : null,
      } : {}),
      updatedAt: new Date().toISOString(), updatedBy: actorFor(userId),
    };
    if (kind === 'wfh') mockStore.updateWfhRequest(id, next as ReturnType<typeof mockStore.allWfhRequests>[number]);
    else mockStore.updateLeaveRequest(id, next as ReturnType<typeof mockStore.allLeaveRequests>[number]);
    return success(requestView(next, kind));
  },

  async listWorkload(userId) {
    await delay();
    const viewer = account(userId);
    if (!viewer || !hasLeadScope(userId)) return denied();
    const result: WorkloadMemberView[] = scopedEmployees(userId).map((employeeId, index) => {
      const capacity = index === 1 ? 1680 : 2100;
      const assigned = index === 0 ? 2400 : index === 1 ? 1080 : 1980;
      const actual = teamDates().slice(0, 5).reduce((total, date) => total + summaryFor(employeeId, date).activeMinutes, 0);
      const tasks = mockStore.tasks().filter((task) => task.assigneeEmployeeId === employeeId && task.status !== 'completed');
      return {
        employee: employeeRef(employeeId), capacity: toDurationView(capacity), assigned: toDurationView(assigned), actual: toDurationView(actual),
        remaining: toDurationView(capacity - assigned), utilizationPercent: Math.round((assigned / capacity) * 100),
        warning: assigned > capacity ? 'overallocated' : assigned < capacity * 0.7 ? 'underallocated' : null,
        upcomingDeadlines: tasks.filter((task) => task.dueDate).map((task) => `${task.title} · ${formatDate(task.dueDate as string)}`).slice(0, 3),
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((label, dayIndex) => ({
          label, capacity: toDurationView(index === 1 && dayIndex === 2 ? 210 : 420), leaveAdjusted: index === 1 && dayIndex === 2,
          allocations: tasks.slice(dayIndex % Math.max(1, tasks.length), dayIndex % Math.max(1, tasks.length) + 1).map((task) => ({
            divisionCode: divisionRef(task.divisionId).code,
            projectCode: projects.find((project) => project.id === task.projectId)?.code ?? 'Project',
            duration: toDurationView(Math.min(420, Math.round(assigned / 5))),
          })),
        })),
      };
    });
    return success(result);
  },

  async listEvaluations(userId) {
    await delay();
    return success(evaluations.filter((item) => inEmployeeScope(userId, item.employee.id)));
  },

  async getEvaluation(userId, id) {
    await delay();
    const item = evaluations.find((evaluation) => evaluation.id === id);
    if (!item || !inEmployeeScope(userId, item.employee.id)) return notFound('Evaluation not found.');
    return success(item);
  },

  async saveEvaluation({ userId, id, scores, comments, summary, submit }) {
    await delay();
    const item = evaluations.find((evaluation) => evaluation.id === id);
    if (!item || !inEmployeeScope(userId, item.employee.id)) return notFound('Evaluation not found.');
    if (item.state === 'published' || item.state === 'hr_review') return {
      status: 'conflict', code: 'CONFLICT', message: 'This evaluation is read-only.', guidance: 'Submitted evaluations must be returned by HR before editing.',
    };
    const weightedScore = AREAS.reduce((total, area) => total + (scores[area] || 0) * EVALUATION_WEIGHTS[area], 0) / 100;
    const next = { ...item, scores, comments, summary, weightedScore, state: submit ? 'hr_review' as const : 'reviewer_scoring' as const };
    evaluations = evaluations.map((evaluation) => evaluation.id === id ? next : evaluation);
    return success(next);
  },
};
