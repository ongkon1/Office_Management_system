import type { DailySummary, TimeEntry } from '@/contracts/domain';
import type { DateRange, ListQuery, Paginated } from '@/contracts/query';
import type { Result } from '@/contracts/results';
import { success } from '@/contracts/results';
import type { PeriodService, RemarkService, TimesheetService } from '@/contracts/services';
import type { TimesheetDayView, TimesheetDayRowView, PeriodTotalsView } from '@/contracts/view-models';
import { aggregateSummaries, requiresCriticalExplanation, requiresOvertimeReason } from '@/lib/calculation/engine';
import { localParts } from '@/lib/calculation/instants';
import type { WorkLog, WorkLogInput, WorkLogUpdateInput } from '@/contracts/work-log';
import { toClientContributions } from '@/lib/client-time';
import { calendarMonthRange, isCalendarMonth } from '@/lib/business-date';
import { addDays, formatDate, formatDateRange, formatDateWithWeekday, formatMonth, formatTimeRange } from '@/lib/format';
import { toDayStatusView, toDurationView, WORK_LOCATION_LABEL } from '@/lib/status';
import { hasPermission } from '@/server/authorization/policy';
import type { TaskWorkApplication } from '@/server/task-work/application';
import type { TaskTransitionInput } from '@/contracts/task-transition';
import { TimeApplication, toWorkLog, isHistorical } from './application';
import { conflict, dateSchema, invalid } from './validation';
import type { DayContext } from './ports';
export function paginate<T>(items: readonly T[], query: ListQuery): Result<Paginated<T>> {
    const { page, pageSize } = query.pagination;
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100)
        return invalid('pagination', 'Choose a positive page and a page size from 1 to 100.');
    const totalPages = Math.ceil(items.length / pageSize);
    return success({ items: items.slice((page - 1) * pageSize, page * pageSize), pageInfo: { page, pageSize, totalItems: items.length, totalPages, hasPreviousPage: page > 1, hasNextPage: page < totalPages } });
}
function totals(label: string, days: readonly DailySummary[]): PeriodTotalsView { const t = aggregateSummaries(days); return { label, active: toDurationView(t.activeMinutes), break: toDurationView(t.breakMinutes), total: toDurationView(t.totalMinutes), overtime: toDurationView(t.overtimeMinutes), requiredActive: toDurationView(t.requiredActiveMinutes), completeDayCount: t.completeDayCount, underTimeDayCount: t.underTimeDayCount, overtimeDayCount: t.overtimeDayCount, criticalDayCount: t.criticalDayCount, missingDayCount: t.missingDayCount }; }
function row(s: DailySummary, c: DayContext): TimesheetDayRowView { return { date: s.workDate, dateLabel: formatDate(s.workDate), weekdayLabel: formatDateWithWeekday(s.workDate).slice(0, 3), active: toDurationView(s.activeMinutes), break: toDurationView(s.breakMinutes), total: toDurationView(s.totalMinutes), requiredActive: toDurationView(s.requiredActiveMinutes), status: toDayStatusView(s.status), isRequiredWorkingDay: s.isRequiredWorkingDay, attendance: s.attendance, attendanceLabel: s.attendance, divisionIds: s.divisionContributions.map((d) => d.divisionId), divisionCodes: s.divisionContributions.map((d) => c.divisions.find((v) => v.id === d.divisionId)?.code ?? 'Restricted'), clientContributions: toClientContributions(s.activeMinutes, s.projectContributions.map((p) => ({ clientId: c.projects.find((v) => v.id === p.projectId)?.client ?? null, activeMinutes: p.activeMinutes }))), isLocked: s.isLocked, href: `/timesheets/${s.workDate}` }; }
/** Duration-only write boundary; historical entries remain available through day reads. */
export class BackendTimesheetService implements TimesheetService {
    constructor(readonly application: TimeApplication, private readonly tasks?: TaskWorkApplication) { }
    transitionTask(input: TaskTransitionInput) { return this.tasks ? this.tasks.transition(input) : Promise.resolve(conflict('Task workflow service is not configured.')); }
    getTaskHistory(id: string) { return this.tasks ? this.tasks.history(id) : Promise.resolve(conflict('Task workflow service is not configured.')); }
    async getDay(input: {
        employeeId: string;
        date: string;
    }): Promise<Result<TimesheetDayView>> {
        const result = await this.application.day(input.employeeId, input.date, 'self_timesheet');
        if (result.status !== 'success')
            return result;
        const { summary: s, context: c, actor } = result.data;
        const canEdit = actor.employeeId === input.employeeId && !actor.roles.includes('management') && !s.isLocked && !c.policyUnassigned;
        const remarks = await this.application.listRemarks(input.employeeId);
        if (remarks.status !== 'success')
            return remarks;
        const people = new Map<string, NonNullable<Awaited<ReturnType<typeof this.application.repository.employeeRef>>>>();
        for (const id of new Set([input.employeeId, ...remarks.data.map((r) => r.authorEmployeeId)])) {
            const person = await this.application.repository.employeeRef(id);
            if (person)
                people.set(id, person);
        }
        const ref = (id: string) => people.get(id) ?? { id: '', fullName: 'Former employee', employeeCode: '', designation: null, avatarUrl: null };
        return success({ employee: ref(input.employeeId), date: s.workDate, dateLabel: formatDateWithWeekday(s.workDate), summary: { date: s.workDate, dateLabel: formatDateWithWeekday(s.workDate), active: toDurationView(s.activeMinutes), break: toDurationView(s.breakMinutes), total: toDurationView(s.totalMinutes), requiredActive: toDurationView(s.requiredActiveMinutes), remainingActive: toDurationView(s.remainingActiveMinutes), scheduleProgressPercent: s.requiredTotalMinutes ? Math.min(100, Math.round(s.totalMinutes * 100 / s.requiredTotalMinutes)) : s.totalMinutes ? 100 : 0, status: toDayStatusView(s.status), attendance: s.attendance, isLocked: s.isLocked, overtimeReason: s.overtimeReason, criticalExplanation: s.criticalExplanation },
            entries: c.entries.map((e) => {
                const d = c.divisions.find((division) => division.id === e.divisionId)!;
                const p = c.projects.find((project) => project.id === e.projectId);
                const t = c.tasks.find((task) => task.id === e.taskId);
                const isHistoricalClockEntry = isHistorical(e);
                return {
                    id: e.id,
                    version: e.version,
                    recordKind: isHistoricalClockEntry ? 'historical_clock_entry' as const : 'work_log' as const,
                    division: { id: d.id, name: d.name, code: d.code, isRestricted: d.isRestricted },
                    project: p ? { id: p.id, name: p.name, code: p.code, divisionId: p.divisionId } : null,
                    task: t ? { id: t.id, title: t.title, projectId: t.projectId, status: t.status } : e.archivedTask ?? null,
                    timeRangeLabel: isHistoricalClockEntry
                        ? formatTimeRange(e.startTime!, e.endTime!)
                        : null,
                    duration: toDurationView(e.activeMinutes),
                    workLocation: e.workLocation,
                    workLocationLabel: WORK_LOCATION_LABEL[e.workLocation],
                    workDescription: e.workDescription,
                    completedWork: e.completedWork,
                    attachmentCount: hasPermission(actor, 'file.protected.view')
                        ? e.attachmentIds.length
                        : 'restricted' as const,
                    supportingLink: e.supportingLink,
                    isDraft: e.state === 'draft',
                    canEdit: canEdit && !isHistoricalClockEntry,
                    canDelete: canEdit && !isHistoricalClockEntry,
                };
            }),
            breakEntry: { duration: toDurationView(s.breakMinutes), isOverridden: c.breakOverrideMinutes !== null, overrideReason: c.breakReason, canOverride: !s.isLocked && !c.policyUnassigned && hasPermission(actor, 'time.break.override') && !actor.roles.includes('management') },
            divisionContributions: s.divisionContributions.map((item) => { const d = c.divisions.find((d) => d.id === item.divisionId)!; return { division: { id: d.id, name: d.name, code: d.code, isRestricted: d.isRestricted }, active: toDurationView(item.activeMinutes), sharePercent: s.activeMinutes ? Math.round(item.activeMinutes * 100 / s.activeMinutes) : 0 }; }),
            remarks: remarks.data.filter((r) => r.relatedRecord.type === 'timesheet' && r.relatedRecord.workDate === input.date).map((r) => ({ id: r.id, author: ref(r.authorEmployeeId), employee: ref(r.employeeId), message: r.message, createdAtLabel: formatDate(r.createdAt), state: r.state, stateLabel: r.state, isCorrectionRequest: r.isCorrectionRequest, relatedLabel: formatDate(input.date), relatedHref: `/timesheets/${input.date}`, responseCount: r.responses.length, href: `/remarks/${r.id}` })),
            exemption: s.exemption ? { kind: s.exemption, label: s.exemption } : null, canAddEntry: canEdit, lockedReason: s.isLocked ? 'This period has been verified by HR.' : null, ...(c.policyUnassigned ? { policyUnassigned: true } : {}), policyVersion: s.policyVersion, timezone: s.timezone });
    }
    private async periodRows(employeeId: string, from: string, to: string, mode?: 'scoped' | 'selected_range') {
        const result = await this.application.mapDays(employeeId, from, to, ({ summary, context }) => ({ summary, row: row(summary, context) }), mode, 'self_timesheet');
        if (result.status !== 'success') return result;
        return success({ summaries: result.data.map(day => day.summary), rows: result.data.map(day => day.row) });
    }
    async getWeek(input: {
        employeeId: string;
        weekStartDate: string;
    }) { if (!dateSchema.safeParse(input.weekStartDate).success)
        return invalid('weekStartDate', 'Choose a valid week start date.'); const r = await this.periodRows(input.employeeId, input.weekStartDate, addDays(input.weekStartDate, 6)); return r.status === 'success' ? success({ weekStartDate: input.weekStartDate, label: formatDate(input.weekStartDate), days: r.data.rows, totals: totals(formatDate(input.weekStartDate), r.data.summaries) }) : r; }
    async getMonth({ employeeId, month }: { employeeId: string; month: string }, scoped = false) {
        if (!isCalendarMonth(month)) return invalid('month', 'Choose a valid month.');
        const { from, to } = calendarMonthRange(month);
        const result = await this.periodRows(employeeId, from, to, scoped ? 'scoped' : undefined);
        if (result.status !== 'success') return result;
        const label = formatMonth(month);
        return success({ month, label, days: result.data.rows, totals: totals(label, result.data.summaries), isVerified: result.data.summaries.length > 0 && result.data.summaries.every(summary => summary.isLocked) });
    }
    async getRange({ employeeId, range }: { employeeId: string; range: DateRange }) {
        const result = await this.periodRows(employeeId, range.from, range.to, 'selected_range');
        if (result.status !== 'success') return result;
        return success({
            days: result.data.rows,
            totals: totals(formatDateRange(range.from, range.to), result.data.summaries),
        });
    }
    async listEntries(query: ListQuery, workLogsOnly = false): Promise<Result<Paginated<TimeEntry>>> {
        const range = query.filters?.dateRange;
        if (!range)
            return invalid('dateRange', 'Select a date range.');
        const actor = await this.application.resolveActor(range.from);
        if (!actor)
            return { status: 'unauthenticated', code: 'UNAUTHENTICATED', message: 'Sign in to continue.', reason: 'no_session' };
        const employees = query.filters?.employeeIds ?? (actor.employeeId ? [actor.employeeId] : []);
        const entries: (TimeEntry & { readonly source?: string; readonly idempotencyKey?: string })[] = [];
        for (const employeeId of employees) {
            const summaries = await this.application.summaries(employeeId, range.from, range.to);
            if (summaries.status !== 'success')
                return summaries;
            for (const s of summaries.data) {
                const r = await this.application.day(employeeId, s.workDate);
                if (r.status !== 'success')
                    return r;
                const f = query.filters;
                if (f?.dayStatuses && !f.dayStatuses.includes(s.status) || f?.overtimeOnly && !['overtime', 'critical'].includes(s.status) || f?.verifiedOnly && !s.isLocked)
                    continue;
                entries.push(...r.data.context.entries.filter((e) => (!workLogsOnly || !isHistorical(e)) && (!f?.divisionIds || f.divisionIds.includes(e.divisionId)) && (!f?.projectIds || (e.projectId !== null && f.projectIds.includes(e.projectId))) && (!f?.taskIds || (e.taskId !== null && f.taskIds.includes(e.taskId))) && (!f?.workLocations || f.workLocations.includes(e.workLocation)) && (!f?.recordStatuses || f.recordStatuses.includes(e.state)) && (f?.wfhOnly === undefined || (e.workLocation === 'wfh') === f.wfhOnly) && (!query.search?.term || `${e.workDescription} ${e.completedWork}`.toLowerCase().includes(query.search.term.trim().toLowerCase()))).map((e) => ({ ...e, attachmentIds: hasPermission(r.data.actor, 'file.protected.view') ? e.attachmentIds : 'restricted' as const })));
            }
        }
        const field = query.sort?.field ?? 'workDate';
        if (!['workDate', 'activeMinutes', 'workDescription'].includes(field))
            return invalid('sort', 'Sort by work date, duration or description.');
        entries.sort((a, b) => { const value = field === 'activeMinutes' ? a.activeMinutes - b.activeMinutes : String(a[field as 'workDate' | 'workDescription']).localeCompare(String(b[field as 'workDate' | 'workDescription'])); return (query.sort?.direction === 'desc' ? -value : value) || a.id.localeCompare(b.id); });
        return paginate(entries, query);
    }
    getDailySummaries(input: {
        employeeId: string;
        range: {
            from: string;
            to: string;
        };
    }) { return this.application.summaries(input.employeeId, input.range.from, input.range.to); }
    getWorkLogHistory(id: string) { return this.application.history(id); }
    async convertDraft(id: string, expectedVersion: number, input: WorkLogInput) {
        const result = await this.application.save(input, undefined, undefined, undefined, { id, version: expectedVersion });
        return result.status === 'success' ? success(toWorkLog(result.data)) : result;
    }
    async createWorkLog(input: WorkLogInput) { const result = await this.application.save(input); return result.status === 'success' ? success(toWorkLog(result.data)) : result; }
    async updateWorkLog(id: string, input: WorkLogUpdateInput) {
        const { expectedVersion, changeReason, ...log } = input;
        const result = await this.application.save(log, id, expectedVersion, changeReason);
        return result.status === 'success' ? success(toWorkLog(result.data)) : result;
    }
    deleteWorkLog(id: string, expectedVersion?: number) { return expectedVersion === undefined ? Promise.resolve(conflict('Reload the work log to obtain its version.')) : this.application.remove(id, expectedVersion); }
    copyWorkLog(input: { sourceWorkLogId: string; targetDate: string }) { return this.application.copy(input.sourceWorkLogId, input.targetDate); }
    async getWorkLog(id: string) {
        const entry = await this.application.repository.entry(id);
        const missing = { status: 'not_found' as const, code: 'NOT_FOUND' as const, message: 'record was not found.', resource: 'record' };
        if (!entry || isHistorical(entry)) return missing;
        const day = await this.application.day(entry.employeeId, entry.workDate);
        if (day.status !== 'success') return day;
        if (!day.data.context.entries.some(e => e.id === id)) return missing;
        if (entry.attachmentIds.length && !hasPermission(day.data.actor, 'file.protected.view')) return { status: 'permission_denied' as const, code: 'FORBIDDEN' as const, message: 'Attachment access is required to load this work log for editing.' };
        return success(toWorkLog(entry));
    }
    async listWorkLogs(query: ListQuery) {
        // Filter before pagination so historical rows cannot distort work-log counts.
        const result = await this.listEntries(query, true);
        if (result.status !== 'success') return result;
        const items: WorkLog[] = [];
        for (const entry of result.data.items) {
            const log = await this.getWorkLog(entry.id);
            if (log.status !== 'success') return log;
            items.push(log.data);
        }
        return success({ ...result.data, items });
    }
    async previewWorkLog(input: WorkLogInput, options?: { readonly excludeWorkLogId?: string }) { const result = await this.application.preview(input, options?.excludeWorkLogId); if (result.status !== 'success') return result;
        const day = await this.application.day(input.employeeId, input.workDate); if (day.status !== 'success') return day;
        const s = result.data; return success({ entryDuration: toDurationView(input.durationMinutes), taskDayActive: toDurationView(s.taskContributions?.find(t => t.taskId === input.taskId)?.activeMinutes ?? 0), dayActive: toDurationView(s.activeMinutes), dayBreak: toDurationView(s.breakMinutes), dayTotal: toDurationView(s.totalMinutes), remainingActive: toDurationView(s.remainingActiveMinutes), resultingStatus: toDayStatusView(s.status), requiresOvertimeReason: requiresOvertimeReason(s.totalMinutes, day.data.context.policy), requiresCriticalExplanation: requiresCriticalExplanation(s.totalMinutes, day.data.context.policy) }); }
    setBreakOverride(input: Parameters<TimeApplication['overrideBreak']>[0]) { return this.application.overrideBreak(input); }

}
export class BackendRemarkService implements RemarkService {
    constructor(private readonly app: TimeApplication) { }
    async list(query: ListQuery) { const ids = query.filters?.employeeIds; if (!ids)
        return invalid('employeeIds', 'Choose the employee whose remarks you want to read.'); const rows = []; for (const id of ids) {
        const r = await this.app.listRemarks(id);
        if (r.status !== 'success')
            return r;
        rows.push(...r.data);
    } return paginate(rows, query); }
    async getById(id: string) { const remark = await this.app.repository.remark(id); if (!remark)
        return { status: 'not_found' as const, code: 'NOT_FOUND' as const, message: 'record was not found.', resource: 'record' }; const list = await this.app.listRemarks(remark.employeeId); if (list.status !== 'success')
        return list; const visible = list.data.find((r) => r.id === id); return visible ? success(visible) : { status: 'not_found' as const, code: 'NOT_FOUND' as const, message: 'record was not found.', resource: 'record' }; }
    create(input: Parameters<TimeApplication['createRemark']>[0]) { return this.app.createRemark(input); }
    respond(input: {
        remarkId: string;
        message: string;
    }) { return this.app.changeRemark(input.remarkId, input.message); }
    resolve(input: {
        remarkId: string;
    }) { return this.app.changeRemark(input.remarkId, null); }
}
export class BackendPeriodService implements PeriodService {
    constructor(private readonly app: TimeApplication) { }
    async list(query: ListQuery = { pagination: { page: 1, pageSize: 25 } }) { const actor = await this.app.resolveActor(new Date().toISOString().slice(0, 10)); if (!actor || !hasPermission(actor, 'time.period.verify'))
        return { status: 'permission_denied' as const, code: 'FORBIDDEN' as const, message: 'You cannot read periods.' };
        const periods = [];
        for (const period of await this.app.repository.periods()) {
            const inventory = await this.app.periodInventory(period.id);
            if (inventory.status !== 'success') return inventory;
            periods.push({...period, includedEmployeeCount: new Set(inventory.data.days.map(day=>day.employeeId)).size,
                openExceptionCount: inventory.data.days.filter(day=>['missing','under_time'].includes(day.status) || (day.status==='overtime'&&!day.overtimeReason) || (day.status==='critical'&&(!day.overtimeReason||!day.criticalExplanation))).length});
        }
        return paginate(periods, query); }
    async getVerificationSummary(id: string) { const r = await this.app.periodInventory(id); if (r.status !== 'success')
        return r; const p = r.data.period; const actor=await this.app.resolveActor(localParts(this.app.now(),'Asia/Dhaka').date); const employees = new Set(r.data.days.map((d) => d.employeeId)); const incomplete = r.data.days.filter((d) => ['missing', 'under_time'].includes(d.status) || (d.status === 'overtime' && !d.overtimeReason) || (d.status === 'critical' && (!d.overtimeReason || !d.criticalExplanation))); return success({ periodId: p.id, label: p.label, rangeLabel: `${formatDate(p.startDate)} – ${formatDate(p.endDate)}`, status: p.status, statusLabel: p.status, employeeCount: employees.size, completeEmployeeCount: employees.size - new Set(incomplete.map((d) => d.employeeId)).size, openExceptionCount: incomplete.length, unresolvedCorrectionCount: r.data.unresolvedCorrectionCount, policyVersion: p.policyVersion, verifiedAtLabel: p.verifiedAt ? formatDate(p.verifiedAt) : null, verifiedByLabel: p.verifiedBy?.displayName ?? null, canVerify: !incomplete.length && !r.data.unresolvedCorrectionCount && p.status !== 'verified' && p.status !== 'amended', canAmend: Boolean(actor&&hasPermission(actor,'time.period.amend')) && (p.status === 'verified' || p.status === 'amended'), href: `/hr/periods/${id}` }); }
    verify(input: Parameters<TimeApplication['verify']>[0]) { return this.app.verify(input); }
    requestUnlock(input: Parameters<TimeApplication['unlock']>[0]) { return this.app.unlock(input); }
    amend(input: {
        periodId: string;
        recordId: string;
        reason: string;
        changes: Readonly<Record<string, unknown>>;
        idempotencyKey: string;
    }) { const { expectedVersion, ...changes } = input.changes; if (typeof expectedVersion !== 'number')
        return Promise.resolve(conflict('Supply the record version with this amendment.')); return this.app.amend({ ...input, changes, expectedVersion }); }
}
