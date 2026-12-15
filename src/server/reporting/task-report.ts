import { z } from 'zod';
import { TASK_REPORT_ROLES, type TaskReportOption, type TaskReportRow, type TaskReportView } from '@/contracts/task-report';
import { success, type Result } from '@/contracts/results';
import { sumActiveMinutes } from '@/lib/calculation/engine';
import { calendarMonthRange } from '@/lib/business-date';
import { daysBetween, formatMoney, formatMoneyCompact } from '@/lib/format';
import { costOfRatedMinutes } from '@/lib/money';
import { toDurationView } from '@/lib/status';
import { hasPermission } from '@/server/authorization/policy';
import { listedEmployee, listedEmployeeExists } from '@/server/authorization/employee-visibility';
import { HrRepository, date } from '@/server/hr/repository';
import { dateSchema, invalid } from '@/server/time/validation';
import { denied, type RatedLine, type ReportApplication } from './application';

const querySchema = z.strictObject({
  assigneeId: z.uuid().optional(),
  clientId: z.uuid().optional(),
  projectId: z.uuid().optional(),
  title: z.string().trim().max(200).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  page: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER).default(1),
});
const PAGE_SIZE = 25;
/** Upper bound for one Excel export, so a very wide filter cannot exhaust the server. */
export const TASK_REPORT_EXPORT_LIMIT = 10_000;

export interface TaskReportOptions {
  /**
   * Return every matching task in one result instead of one screen page.
   * Used only by the Excel export; the screen always reads one page.
   */
  readonly allRows?: boolean;
}

function options(items: readonly (TaskReportOption | null)[]) {
  const distinct = new Map<string, TaskReportOption>();
  for (const item of items) {
    if (item) distinct.set(item.id, item);
  }
  return [...distinct.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
}

export async function getTaskReport(
  app: ReportApplication,
  raw: unknown,
  { allRows = false }: TaskReportOptions = {},
): Promise<Result<TaskReportView>> {
  const actor = await app.actor();
  if (!actor || !TASK_REPORT_ROLES.some(role => actor.roles.includes(role))) return denied;

  const parsed = querySchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return invalid(issue.path.join('.'), issue.message);
  }
  const filters = parsed.data;
  const { from, to } = filters.from === undefined && filters.to === undefined ? calendarMonthRange(app.today()) : filters;
  if (!from || !to || from > to || daysBetween(from, to) > 366) {
    return invalid('dateRange', 'Choose a start and end date in order, up to 367 days apart inclusive.');
  }

  const canSeeGovernment = hasPermission(actor, 'organization.government.view');
  const canSeeCost = hasPermission(actor, 'finance.cost.view');
  const canSeeUnverifiedCost = hasPermission(actor, 'report.finance.unverified');
  const db = await app.requests.repository.pool.getConnection();
  try {
    await db.query('START TRANSACTION READ ONLY');
    const repo = new HrRepository(app.requests.repository.pool, db);
    // Filter both task and recorded work attribution before exposing any labels,
    // filter choices, counts, active time or costs.
    const source = `FROM time_entries te
      JOIN tasks t ON t.id=te.task_id
      JOIN projects p ON p.id=t.project_id
      JOIN divisions td ON td.id=t.division_id
      JOIN divisions pd ON pd.id=p.division_id
      JOIN divisions wd ON wd.id=te.division_id
      LEFT JOIN projects wp ON wp.id=te.project_id
      LEFT JOIN divisions wpd ON wpd.id=wp.division_id
      WHERE te.is_active=TRUE AND te.status<>'draft' AND te.work_date BETWEEN ? AND ?
      AND ${listedEmployeeExists('te.employee_id')}
      ${canSeeGovernment ? '' : 'AND td.is_government=FALSE AND pd.is_government=FALSE AND wd.is_government=FALSE AND COALESCE(wpd.is_government,FALSE)=FALSE'}`;
    const records = await repo.rows(`SELECT visible.*,e.display_name assignee_name,c.name client_name FROM (
      SELECT DISTINCT t.id,t.title,t.assignee_employee_id,t.client_id,p.id project_id,p.name project_name
      ${source}
    ) visible
      LEFT JOIN employees e ON e.id=visible.assignee_employee_id AND ${listedEmployee('e')}
      LEFT JOIN clients c ON c.id=visible.client_id
      ORDER BY visible.title,visible.id`, [from, to]);
    const tasks = records.map(record => ({
      id: String(record.id),
      title: String(record.title),
      assignee: record.assignee_name == null ? null : { id: String(record.assignee_employee_id), name: String(record.assignee_name) },
      client: record.client_id == null ? null : { id: String(record.client_id), name: String(record.client_name) },
      project: { id: String(record.project_id), name: String(record.project_name) },
    }));
    const title = filters.title?.toLowerCase();
    const matching = tasks.filter(task =>
      (!title || task.title.toLowerCase().includes(title)) &&
      (!filters.assigneeId || task.assignee?.id === filters.assigneeId) &&
      (!filters.projectId || task.project.id === filters.projectId) &&
      (!filters.clientId || task.client?.id === filters.clientId),
    );
    if (allRows && matching.length > TASK_REPORT_EXPORT_LIMIT) {
      await db.commit();
      return invalid('request', `This export would contain more than ${TASK_REPORT_EXPORT_LIMIT.toLocaleString('en-US')} tasks. Narrow the filters or the date range.`);
    }
    const pageSize = allRows ? Math.max(1, matching.length) : PAGE_SIZE;
    const totalPages = Math.ceil(matching.length / pageSize);
    const page = allRows ? 1 : Math.min(filters.page, Math.max(1, totalPages));
    const selected = matching.slice((page - 1) * pageSize, page * pageSize);
    type WorkLine = { employeeId: string; projectId: string; on: string; activeMinutes: number };
    const byTask = new Map<string, WorkLine[]>();
    if (matching.length) {
      // Every matching task, not only this page, because the totals cover them all.
      const matchingIds = new Set(matching.map(task => task.id));
      const work = await repo.rows(`SELECT t.id task_id,te.employee_id,te.work_date,te.active_minutes,
        COALESCE(te.project_id,t.project_id) rate_project_id
        ${source}`, [from, to]);
      for (const entry of work) {
        const id = String(entry.task_id);
        if (!matchingIds.has(id)) continue;
        const log = { employeeId: String(entry.employee_id), projectId: String(entry.rate_project_id),
          on: date(entry.work_date), activeMinutes: Number(entry.active_minutes) };
        const group = byTask.get(id);
        if (group) group.push(log);
        else byTask.set(id, [log]);
      }
    }

    const periods = canSeeCost && !canSeeUnverifiedCost && matching.length ? await repo.time.periods() : [];
    const rates = new Map<string, Awaited<ReturnType<ReportApplication['rate']>>>();
    /**
     * One task's cost, plus its rated lines so the total can be rounded once
     * over all of them. Work without a BDT rate makes the task's own cost
     * "not configured", but its rated lines still reach the total.
     */
    async function costOf(work: readonly WorkLine[]): Promise<{ cost: TaskReportRow['cost']; rated: RatedLine[] }> {
      if (!canSeeCost) return { cost: { visible: false, reason: 'permission_required' }, rated: [] };
      const hasUnverified = !canSeeUnverifiedCost && work.some(entry => entry.activeMinutes > 0 &&
        !periods.some(period => ['verified', 'amended'].includes(period.status) && period.startDate <= entry.on && entry.on <= period.endDate));
      if (hasUnverified) return { cost: { visible: false, reason: 'unverified' }, rated: [] };
      const rated: RatedLine[] = [];
      let missingRate = false;
      for (const entry of work) {
        if (entry.activeMinutes === 0) continue;
        const key = `${entry.employeeId}:${entry.projectId}:${entry.on}`;
        if (!rates.has(key)) rates.set(key, await app.rate(repo, entry.employeeId, entry.projectId, entry.on));
        const rate = rates.get(key);
        if (rate?.currency !== 'BDT') {
          missingRate = true;
          continue;
        }
        rated.push({ hourlyRate: rate, minutes: entry.activeMinutes });
      }
      if (missingRate) return { cost: { visible: false, reason: 'not_recorded' }, rated };
      const value = costOfRatedMinutes(rated);
      return { cost: { visible: true, value, display: formatMoney(value), compact: formatMoneyCompact(value) }, rated };
    }

    const costs = new Map<string, Awaited<ReturnType<typeof costOf>>>();
    for (const task of matching) costs.set(task.id, await costOf(byTask.get(task.id) ?? []));
    const rows: TaskReportRow[] = selected.map(task => ({
      ...task,
      spent: toDurationView(sumActiveMinutes(byTask.get(task.id) ?? [])),
      cost: costs.get(task.id)!.cost,
    }));

    // Restricted and unverified cost hide the total: a sum must not reveal them.
    // Work without a BDT rate counts as zero, and the total says so.
    const taskCosts = [...costs.values()].map(item => item.cost);
    const excludesUnratedWork = taskCosts.some(cost => !cost.visible && cost.reason === 'not_recorded');
    let totalCost: TaskReportRow['cost'];
    if (!canSeeCost) totalCost = { visible: false, reason: 'permission_required' };
    else if (taskCosts.some(cost => !cost.visible && cost.reason === 'unverified')) totalCost = { visible: false, reason: 'unverified' };
    else {
      // Rounded once over every rated line, never by adding already-rounded task costs.
      const value = costOfRatedMinutes([...costs.values()].flatMap(item => item.rated));
      totalCost = { visible: true, value, display: formatMoney(value), compact: formatMoneyCompact(value) };
    }
    const totals = {
      spent: toDurationView(sumActiveMinutes(matching.flatMap(task => byTask.get(task.id) ?? []))),
      cost: totalCost,
      excludesUnratedWork: totalCost.visible && excludesUnratedWork,
    };
    await db.commit();
    return success({
      range: { from, to }, rows, totals,
      assignees: options(tasks.map(task => task.assignee)),
      projects: options(tasks.map(task => task.project)),
      clients: options(tasks.map(task => task.client)),
      pageInfo: { page, pageSize, totalItems: matching.length, totalPages,
        hasPreviousPage: page > 1, hasNextPage: page < totalPages },
    });
  } catch (error) {
    await db.rollback();
    throw error;
  } finally {
    db.release();
  }
}
