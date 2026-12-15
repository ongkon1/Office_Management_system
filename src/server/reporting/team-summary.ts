import { z } from 'zod';
import { success } from '@/contracts/results';
import type { TeamSummaryDay, TeamSummaryMetrics, TeamSummaryOptions, TeamSummaryReport } from '@/contracts/team-summary-report';
import { aggregateSummaries, sumActiveMinutes, underTimeMinutesForDay } from '@/lib/calculation/engine';
import { HrRepository } from '@/server/hr/repository';
import { invalid } from '@/server/time/validation';
import { denied, type ReportApplication } from './application';
import { reportFilters } from './filters';
import { reportQuerySchema } from './query';

const ids = z.array(z.uuid()).max(100).optional();
const requestSchema = z.strictObject({
  range: z.strictObject({ from: z.string(), to: z.string() }),
  overtimeOnly: z.boolean(),
  filters: z.strictObject({
    employee: ids, client: ids, division: ids, department: ids, project: ids, task: ids, team_lead: ids,
    employment_type: z.array(z.string()).max(10).optional(),
    work_location: z.array(z.string()).max(10).optional(),
    status: z.array(z.string()).max(10).optional(),
  }),
});

const emptyMetrics = (): TeamSummaryMetrics => ({
  activeMinutes: 0, billableMinutes: 0, underTimeMinutes: 0, overtimeMinutes: 0, tasks: 0, completed: 0,
});

async function options(app: ReportApplication): Promise<TeamSummaryOptions> {
  const [definitions, clients] = await Promise.all([
    reportFilters(app),
    app.requests.repository.rows('SELECT id,name FROM clients ORDER BY name,id'),
  ]);
  return [
    ...definitions.flatMap(({ kind, label, options }) => kind === 'date_range' || kind === 'overtime' ? [] : [{ kind, label, options }]),
    { kind: 'client', label: 'Client', options: clients.map(row => ({ value: String(row.id), label: String(row.name) })) },
  ];
}

export async function listTeamSummaryOptions(app: ReportApplication) {
  const actor = await app.actor();
  return actor?.roles.includes('super_admin') ? success(await options(app)) : denied;
}

export async function getTeamSummary(app: ReportApplication, raw: unknown) {
  const actor = await app.actor();
  if (!actor?.roles.includes('super_admin')) return denied;
  const parsed = requestSchema.safeParse(raw);
  if (!parsed.success) return invalid('query', 'Choose valid report filters.');
  const { range, filters, overtimeOnly } = parsed.data;
  const selected = <T>(values: readonly T[] | undefined) => values?.length ? values : undefined;
  const query = reportQuerySchema.safeParse({
    dateRange: range, overtimeOnly,
    employeeIds: selected(filters.employee), divisionIds: selected(filters.division),
    projectIds: selected(filters.project), taskIds: selected(filters.task),
    departmentIds: selected(filters.department), teamLeadIds: selected(filters.team_lead),
    workLocations: selected(filters.work_location), employmentTypes: selected(filters.employment_type),
    dayStatuses: selected(filters.status),
  });
  if (!query.success) return invalid('dateRange', query.error.issues[0].message);

  const choices = await options(app);
  const pool = app.requests.repository.pool;
  const connection = await pool.getConnection();
  try {
    await connection.query('START TRANSACTION READ ONLY');
    const repo = new HrRepository(pool, connection);
    const tasks = await repo.rows(`SELECT DISTINCT t.id,t.client_id,t.billing_type,t.status
      FROM time_entries te JOIN tasks t ON t.id=te.task_id
      WHERE te.is_active=TRUE AND te.status<>'draft' AND te.work_date BETWEEN ? AND ?`, [range.from, range.to]);
    const taskById = new Map(tasks.map(task => [String(task.id), task]));
    const clients = new Set(filters.client);
    const projectClients = clients.size ? await repo.rows(`SELECT p.id,c.id client_id FROM projects p
      JOIN clients c ON CONVERT(TRIM(p.client_name) USING utf8mb4) COLLATE utf8mb4_0900_as_ci=c.name`) : [];
    const clientByProject = new Map(projectClients.map(row => [String(row.id), String(row.client_id)]));
    const gathered = await app.collect(repo, query.data, {
      actor,
      includesEntry: clients.size ? entry => {
        const taskClient = entry.taskId ? taskById.get(entry.taskId)?.client_id : null;
        const client = taskClient ?? (entry.projectId && clientByProject.get(entry.projectId));
        return typeof client === 'string' && clients.has(client);
      } : undefined,
    });
    await connection.commit();
    if (gathered.status !== 'success') return gathered;

    const people = new Map<string, { employee: string; metrics: TeamSummaryMetrics; tasks: Set<string>; days: TeamSummaryDay[] }>();
    for (const day of gathered.data) {
      const person = people.get(day.employeeId) ?? { employee: day.employee, metrics: emptyMetrics(), tasks: new Set<string>(), days: [] };
      people.set(day.employeeId, person);
      const original = day.originalSummary;
      const daily: TeamSummaryDay = {
        date: day.date, activeMinutes: day.summary.activeMinutes,
        breakMinutes: day.summary.breakMinutes, totalMinutes: day.summary.totalMinutes,
        overtimeMinutes: aggregateSummaries([original], day.context.policy.overtimeThresholdMinutes).overtimeMinutes,
        underTimeMinutes: underTimeMinutesForDay(original),
        status: original.status, attendance: original.attendance,
      };
      person.days.push(daily);
      person.metrics.activeMinutes += daily.activeMinutes;
      person.metrics.billableMinutes += sumActiveMinutes(day.context.entries.filter(entry =>
        entry.taskId && taskById.get(entry.taskId)?.billing_type === 'billable'));
      person.metrics.overtimeMinutes += daily.overtimeMinutes;
      person.metrics.underTimeMinutes += daily.underTimeMinutes;
      for (const entry of day.context.entries) if (entry.taskId) person.tasks.add(entry.taskId);
    }
    const totals = emptyMetrics();
    const rows = Array.from(people, ([employeeId, { employee, metrics, tasks: workedTasks, days }]) => {
      metrics.tasks = workedTasks.size;
      metrics.completed = [...workedTasks].filter(id => taskById.get(id)?.status === 'completed').length;
      for (const key of Object.keys(totals) as (keyof TeamSummaryMetrics)[]) totals[key] += metrics[key];
      return { employeeId, employee, days, ...metrics };
    }).sort((a, b) => a.employee.localeCompare(b.employee) || a.employeeId.localeCompare(b.employeeId));
    const filterLabels = choices.flatMap(choice => {
      const selectedValues = filters[choice.kind];
      if (!selectedValues?.length) return [];
      const labels = new Map(choice.options.map(option => [option.value, option.label]));
      return [{ label: choice.label, values: selectedValues.map(value => labels.get(value) ?? value) }];
    });
    if (overtimeOnly) filterLabels.push({ label: 'Overtime only', values: ['Yes'] });
    return success<TeamSummaryReport>({ range, rows, totals, filters: filterLabels, generatedAt: app.requests.now() });
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
