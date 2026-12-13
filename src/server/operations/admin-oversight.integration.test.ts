import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuthenticationService } from '@/server/authentication/service';
import { MysqlAuthenticationStore } from '@/server/authentication/mysql-store';
import { BackendUserRoleAdmin } from '@/server/admin/user-role-views';
import { CRM, CRM_TASK, EMPLOYEE, GOVERNMENT, GOV_PORTAL, GOV_TASK, POWERINAI, USER, data, phase7Database } from '@/server/test/phase7-fixture';
import { createOperationsService } from './composition';
import { createReportingServices } from '@/server/reporting/composition';
import { reportFilters } from '@/server/reporting/filters';
import { getTaskReport } from '@/server/reporting/task-report';
import { randomUUID } from 'node:crypto';
import { hashPassword, secretHash, verifyPassword } from '@/server/security/crypto';

/**
 * A Super Administrator oversees the whole organisation: every task, every
 * project and every division in detail — government work included, because
 * the role holds every permission. Nobody else gets the division detail.
 */
let env: Awaited<ReturnType<typeof phase7Database>>;
const tokens: Record<string, string> = {};

beforeAll(async () => {
  env = await phase7Database();
  const auth = new AuthenticationService(new MysqlAuthenticationStore(env.pool));
  for (const n of [1, 2, 4]) {
    const session = await auth.issueSession(USER(n), 'oversight-test', null);
    if (session.status !== 'success') throw new Error('session');
    tokens[USER(n)] = session.data.token;
  }
});
afterAll(async () => { await env?.close(); });

describe('Super Administrator oversight', () => {
  it('sees every task and every project, in every division', async () => {
    const service = createOperationsService(env.pool, tokens[USER(1)]);
    const tasks = data(await service.listTasks(USER(1))).map((task) => task.id);
    const [all] = await env.rows('SELECT COUNT(*) n FROM tasks t JOIN projects p ON p.id=t.project_id');
    expect(tasks).toHaveLength(Number(all.n));
    expect(tasks).toEqual(expect.arrayContaining([CRM_TASK, GOV_TASK]));
    expect(data(await service.getTask(USER(1), GOV_TASK)).id).toBe(GOV_TASK);
    const projects = data(await service.listProjects(USER(1)));
    expect(projects.map((project) => project.id)).toEqual(expect.arrayContaining([CRM, GOV_PORTAL]));
    expect(projects.every((project) => project.canManage)).toBe(true);
    expect(data(await service.getProject(USER(1), GOV_PORTAL)).members).toBeDefined();
  });

  it('a Team Lead still sees only their scope, without government work', async () => {
    const otherTeamTask = '81000000-0000-4000-8000-000000000099';
    await env.pool.execute(
      "INSERT INTO tasks(id,project_id,division_id,title,status,assignee_employee_id,creator_employee_id,creator_role,review_state) VALUES(?,?,?,'Other team task','pending',?,?,'team_lead','not_required')",
      [otherTeamTask, CRM, POWERINAI, EMPLOYEE(4), EMPLOYEE(4)],
    );
    const service = createOperationsService(env.pool, tokens[USER(2)]);
    const tasks = data(await service.listTasks(USER(2))).map((task) => task.id);
    expect(tasks).toContain(CRM_TASK);
    expect(tasks).not.toContain(GOV_TASK);
    expect(tasks).not.toContain(otherTeamTask);
    expect((await service.getTask(USER(2), otherTeamTask)).status).toBe('not_found');
  });

  it('opens any division in detail: people, projects and open tasks that agree with its counts', async () => {
    const admin = new BackendUserRoleAdmin(env.pool, tokens[USER(1)]);
    const powerinai = data(await admin.getDivision(USER(1), POWERINAI));
    expect(powerinai.division.name).toBe('PowerInAI');
    expect(powerinai.members.map((member) => member.employee.id)).toEqual(expect.arrayContaining([EMPLOYEE(2), EMPLOYEE(3)]));
    expect(powerinai.members.length).toBe(powerinai.division.activeAssignmentCount);
    expect(powerinai.projects.map((project) => project.id)).toContain(CRM);
    expect(powerinai.openTasks.map((task) => task.id)).toContain(CRM_TASK);
    expect(powerinai.openTasks.length).toBe(powerinai.division.openTaskCount);
    const government = data(await admin.getDivision(USER(1), GOVERNMENT));
    expect(government.openTasks.map((task) => task.id)).toContain(GOV_TASK);
    expect((await admin.getDivision(USER(1), '10000000-0000-4000-8000-00000000ffff')).status).toBe('not_found');
  });

  it('refuses division detail to everyone else', async () => {
    for (const n of [2, 4]) {
      expect((await new BackendUserRoleAdmin(env.pool, tokens[USER(n)]).getDivision(USER(n), POWERINAI)).status).toBe('permission_denied');
    }
  });

  it('allows only Super Administrators to reset another password and revokes the old credentials', async () => {
    const store = new MysqlAuthenticationStore(env.pool);
    const auth = new AuthenticationService(store);
    const target = USER(3);
    const session = data(await auth.issueSession(target, 'password-reset-test', null));
    const password = randomUUID();
    const lead = new BackendUserRoleAdmin(env.pool, tokens[USER(2)]);
    expect((await lead.resetUserPassword(USER(1), target, password)).status).toBe('permission_denied');
    const admin = new BackendUserRoleAdmin(env.pool, tokens[USER(1)]);
    expect((await admin.resetUserPassword(USER(1), USER(1), password)).status).toBe('conflict');
    expect((await admin.resetUserPassword(USER(1), target, 'short')).status).toBe('validation_failure');
    const [user] = await env.rows('SELECT email_normalized FROM users WHERE id=?', [target]);
    const oldHash = await hashPassword(randomUUID());
    await env.pool.execute("INSERT INTO auth_accounts(id,user_id,provider_id,account_id,password_hash) VALUES(?,?,'credential',?,?)",
      [randomUUID(), target, String(user.email_normalized), oldHash]);
    const identifierHash = secretHash(String(user.email_normalized));
    const tokenHash = secretHash(randomUUID());
    await store.saveReset({ identifierHash, tokenHash, expiresAt: new Date(Date.now() + 60_000) });
    await env.pool.execute("UPDATE users SET status='locked',failed_login_count=5,locked_until=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 HOUR),two_factor_enabled=TRUE WHERE id=?", [target]);

    expect((await admin.resetUserPassword(USER(1), target, password)).status).toBe('success');
    const account = await store.findAccountByUserId(target);
    expect(account).toMatchObject({ state: 'active', failedCount: 0, lockedUntil: null, twoFactorEnabled: true });
    expect(account!.passwordHash).not.toBe(oldHash);
    expect(await verifyPassword(password, account!.passwordHash)).toBe(true);
    expect((await auth.validateSession(session.token)).status).toBe('unauthenticated');
    expect(await store.consumeReset(identifierHash, tokenHash, 'unused')).toBe(false);
    const audit = await env.rows("SELECT actor_user_id,before_protected,after_protected FROM audit_events WHERE action='user.password_reset' AND resource_id=?", [target]);
    expect(audit).toHaveLength(1);
    expect(audit[0].actor_user_id).toBe(USER(1));
    expect(JSON.stringify(audit[0])).not.toContain(password);
    expect(JSON.stringify(audit[0])).not.toContain(account!.passwordHash);
  });

  it('lets HR and Super Administrators select an employee and filter by inclusive dates', async () => {
    const service = createOperationsService(env.pool, tokens[USER(1)]);
    expect(data(await service.listAdminTimesheetEmployees(USER(1)))).toContainEqual({ id: EMPLOYEE(3), fullName: 'Nadia Islam', employeeCode: 'EMP-001' });
    const query = { employeeId: EMPLOYEE(3), from: '2026-09-01', to: '2026-09-02', page: 1 };
    const result = data(await service.listAdminTimesheets(USER(1), query));
    expect(result.pageInfo.totalItems).toBe(2);
    expect(result.items.map(item => item.date)).toEqual(['2026-09-02', '2026-09-01']);
    expect(result.items[0]).toMatchObject({ employee: { id: EMPLOYEE(3) }, summary: { active: { minutes: 420 } } });
    const all = data(await service.listAdminTimesheets(USER(1), { ...query, employeeId: '', page: 2 }));
    expect(all.pageInfo).toMatchObject({ page: 2, totalItems: 22, hasPreviousPage: true, hasNextPage: true });
    expect(all.items).toHaveLength(10);
    expect(data(await service.listAdminTimesheets(USER(1), { ...query, from: '2026-10-04', to: '2026-10-04' })).items).toMatchObject([{ date: '2026-10-04', summary: { status: { status: 'missing' } } }]);
    expect((await service.listAdminTimesheets(USER(1), { ...query, from: '2026-09-03' })).status).toBe('validation_failure');
    const hr = createOperationsService(env.pool, tokens[USER(4)]);
    expect(data(await hr.listAdminTimesheetEmployees(USER(4))).some(employee => employee.id === EMPLOYEE(3))).toBe(true);
    expect(data(await hr.listAdminTimesheets(USER(4), query)).items.map(item => item.date)).toEqual(['2026-09-02', '2026-09-01']);
    const lead = createOperationsService(env.pool, tokens[USER(2)]);
    expect((await lead.listAdminTimesheetEmployees(USER(2))).status).toBe('permission_denied');
    expect((await lead.listAdminTimesheets(USER(2), query)).status).toBe('permission_denied');
    expect((await lead.listAdminTimesheets(USER(4), query)).status).toBe('permission_denied');
  });

  it('keeps archived employees out of team views, report data and filters while retaining records', async () => {
    const target = EMPLOYEE(3);
    const admin = new BackendUserRoleAdmin(env.pool, tokens[USER(1)]);
    const team = createOperationsService(env.pool, tokens[USER(2)]);
    const { reports } = createReportingServices(env.pool, tokens[USER(1)]);
    const filter = { dateRange: { from: '2026-09-02', to: '2026-09-02' }, employeeIds: [target] };
    const original = data(await reports.run('employee-hours', filter, true));
    expect(original.activeMinutes).toBeGreaterThan(0);
    expect(data(await team.listMembers(USER(2))).some(row => row.employee.id === target)).toBe(true);
    expect(data(await getTaskReport(reports, filter.dateRange)).assignees.some(option => option.id === target)).toBe(true);

    data(await admin.deactivateUser(USER(1), USER(3), 'Employee left the organization.'));

    expect(data(await admin.listArchivedUsers(USER(1))).some(row => row.userId === USER(3))).toBe(true);
    expect(data(await admin.listUsers(USER(1))).some(row => row.userId === USER(3))).toBe(false);
    expect(data(await team.listMembers(USER(2))).some(row => row.employee.id === target)).toBe(false);
    expect(data(await team.listTimesheets(USER(2))).some(row => row.employee.id === target)).toBe(false);
    expect((await team.getTimesheetMonth(USER(2), target, '2026-09')).status).toBe('not_found');
    expect((await team.getTimesheet(USER(2), target, '2026-09-02')).status).toBe('not_found');
    expect(data(await reports.run('employee-hours', filter, true))).toMatchObject({ totalItems: 0, activeMinutes: 0 });
    expect((await reportFilters(reports)).find(item => item.kind === 'employee')?.options.some(option => option.value === target)).toBe(false);
    expect(data(await getTaskReport(reports, filter.dateRange))).toMatchObject({ rows: [], assignees: [] });
    expect(data(await admin.getDivision(USER(1), POWERINAI)).members.some(row => row.employee.id === target)).toBe(false);
    const organization = createOperationsService(env.pool, tokens[USER(1)]);
    expect(data(await organization.listAdminTimesheets(USER(1), { employeeId: target, ...filter.dateRange, page: 1 })).items).toEqual([]);
    expect(data(await organization.listAdminTimesheetEmployees(USER(1))).some(employee => employee.id === target)).toBe(false);
    const hr = createOperationsService(env.pool, tokens[USER(4)]);
    expect(data(await hr.listAdminTimesheetEmployees(USER(4))).some(employee => employee.id === target)).toBe(false);
    expect(data(await organization.getProject(USER(1), CRM)).members.some(row => row.id === target)).toBe(false);
    expect(data(await organization.getTask(USER(1), CRM_TASK)).assignee).toBeNull();
    expect(await env.rows('SELECT id FROM time_entries WHERE employee_id=?', [target])).not.toHaveLength(0);
  });
});
