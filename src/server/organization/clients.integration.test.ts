import { afterAll, beforeAll, expect, it } from 'vitest';
import { businessToday } from '@/lib/business-date';
import { AuthenticationService } from '@/server/authentication/service';
import { MysqlAuthenticationStore } from '@/server/authentication/mysql-store';
import { BackendEmployeeViews } from '@/server/employee/application';
import { createOperationsService } from '@/server/operations/composition';
import { CRM, CRM_TASK, EMPLOYEE, GOV_TASK, POWERINAI, USER, data, phase7Database } from '@/server/test/phase7-fixture';
import { createIsolatedDatabase } from '@/server/test/database-builder';
import { manageClients } from './clients';
import { manageTaskCategories } from './task-categories';
import { BackendTaskReviewViews } from './task-review-views';

let env: Awaited<ReturnType<typeof phase7Database>>;
beforeAll(async () => { env = await phase7Database(); });
afterAll(async () => { await env?.close(); });

it('enforces directory roles and unique names, and preserves client links across task flows', async () => {
  const admin = { userId: USER(1), roles: ['super_admin'] as const };
  const lead = { userId: USER(2), roles: ['team_lead'] as const };
  const employee = { userId: USER(3), roles: ['employee'] as const };
  const hr = { userId: USER(4), roles: ['hr_manager'] as const };
  const [client] = data(await manageClients(env.pool, lead, { action: 'create', name: '  Example   Client  ' }));
  expect(client.name).toBe('Example Client');
  expect((await manageClients(env.pool, admin, { action: 'create', name: 'example client' })).status).toBe('validation_failure');
  expect(data(await manageClients(env.pool, employee, { action: 'list' }))).toEqual([client]);
  expect((await manageClients(env.pool, employee, { action: 'create', name: 'Other' })).status).toBe('not_found');
  const rename = { action: 'rename', id: client.id, name: 'New Name' } as const;
  expect((await manageClients(env.pool, employee, rename)).status).toBe('not_found');
  const [renamed] = data(await manageClients(env.pool, hr, rename));

  const auth = new AuthenticationService(new MysqlAuthenticationStore(env.pool));
  const [adminSession, employeeSession] = await Promise.all([
    auth.issueSession(admin.userId, 'client-test', null),
    auth.issueSession(employee.userId, 'client-test', null),
  ]);
  const operations = createOperationsService(env.pool, data(adminSession).token);
  const projectInput = {
    name: 'Project for directory client', divisionId: POWERINAI, managerEmployeeId: EMPLOYEE(2),
    memberIds: [], client: 'Stale name from form', clientId: client.id, startDate: businessToday(),
    endDate: null, priority: 'medium' as const, estimatedMinutes: 60, completionPercent: 0, notes: '', budgetAmount: '',
  };
  const createdProject = data(await operations.saveProject(admin.userId, projectInput));
  expect(createdProject.client).toBe(renamed.name);
  const [category] = data(await manageTaskCategories(env.pool, { userId: admin.userId, isAdmin: true }, { action: 'create', name: 'Delivery' }));
  const assignedInput = {
    title: 'Assigned client task', projectId: CRM, clientId: client.id, categoryId: category.id,
    assigneeEmployeeId: EMPLOYEE(3), supportingMemberIds: [], startDate: businessToday(),
    dueDate: null, priority: 'medium' as const, estimatedMinutes: 90, description: '', checklist: [],
  };
  const assigned = data(await operations.saveTask(admin.userId, assignedInput));
  const ref = { id: client.id, name: renamed.name };
  expect(assigned.client).toEqual(ref);
  const employeeToken = data(employeeSession).token;
  const review = new BackendTaskReviewViews(env.pool, employeeToken);
  const raiseInput = {
    title: 'Raised client task', projectId: CRM, clientId: client.id, categoryId: category.id,
    startDate: businessToday(), dueDate: '', priority: 'medium' as const, estimatedMinutes: '90', description: '',
  };
  const raised = data(await review.create(employee.userId, raiseInput));
  const employeeViews = new BackendEmployeeViews(env.pool, employeeToken);
  expect(data(await employeeViews.taskGet(raised.id)).summary.client).toEqual(ref);

  const archive = { action: 'setActive', id: client.id, isActive: false } as const;
  expect((await manageClients(env.pool, employee, archive)).status).toBe('not_found');
  data(await manageClients(env.pool, admin, archive));
  expect(await operations.saveProject(admin.userId, projectInput)).toMatchObject({ status: 'validation_failure', focusField: 'clientId' });
  const retained = data(await operations.saveProject(admin.userId, {
    ...projectInput, client: renamed.name, clientId: undefined,
  }, createdProject.id));
  expect(retained.client).toBe(renamed.name);
  const cleared = data(await operations.saveProject(admin.userId, {
    ...projectInput, clientId: null,
  }, createdProject.id));
  expect(cleared.client).toBeNull();
  expect(data(await manageClients(env.pool, employee, { action: 'list' }))).toEqual([]);
  expect((await manageClients(env.pool, employee, { action: 'list', includeArchived: true })).status).toBe('not_found');
  expect((await manageClients(env.pool, lead, { action: 'create', name: renamed.name })).status).toBe('validation_failure');
  expect((await review.create(employee.userId, raiseInput)).status).toBe('validation_failure');
  expect((await operations.saveTask(admin.userId, assignedInput)).status).toBe('validation_failure');
  expect(data(await operations.saveTask(admin.userId, { ...assignedInput, clientId: undefined }, assigned.id)).client).toEqual(ref);
  expect(data(await operations.saveTask(admin.userId, { ...assignedInput, clientId: null }, assigned.id)).client).toBeNull();
  expect(data(await manageClients(env.pool, lead, { ...archive, isActive: true }))[0].isActive).toBe(true);
});

it('stores independent client hour limits and audits the authorized roles that change them', async () => {
  const admin = { userId: USER(1), roles: ['super_admin'] as const };
  const lead = { userId: USER(2), roles: ['team_lead'] as const };
  const employee = { userId: USER(3), roles: ['employee'] as const };
  const hr = { userId: USER(4), roles: ['hr_manager'] as const };
  const [client] = data(await manageClients(env.pool, admin, { action: 'create', name: 'Client with hour limits' }));
  const [other] = data(await manageClients(env.pool, admin, { action: 'create', name: 'Client without hour limits' }));
  expect(client).toMatchObject({ weeklyLimitMinutes: null, monthlyLimitMinutes: null });

  const limits = { action: 'setHourLimits', id: client.id, weeklyLimitMinutes: 2430, monthlyLimitMinutes: 9600 } as const;
  expect(await manageClients(env.pool, employee, limits)).toMatchObject({ status: 'not_found' });
  expect(await manageClients(env.pool, lead, { ...limits, weeklyLimitMinutes: -1 })).toMatchObject({
    status: 'validation_failure', focusField: 'weeklyLimitMinutes',
  });
  const command = { action: 'setHourLimits', id: client.id } as const;
  expect(await manageClients(env.pool, lead, command)).toMatchObject({ status: 'validation_failure' });
  expect(data(await manageClients(env.pool, lead, { ...command, weeklyLimitMinutes: 2430 }))[0]).toMatchObject({ weeklyLimitMinutes: 2430, monthlyLimitMinutes: null });
  expect(data(await manageClients(env.pool, hr, { ...command, monthlyLimitMinutes: 9600 }))[0]).toMatchObject({ weeklyLimitMinutes: 2430, monthlyLimitMinutes: 9600 });
  expect(data(await manageClients(env.pool, admin, { ...command, weeklyLimitMinutes: 0, monthlyLimitMinutes: null }))[0]).toMatchObject({ weeklyLimitMinutes: 0, monthlyLimitMinutes: null });

  const visible = data(await manageClients(env.pool, employee, { action: 'list' }));
  expect(visible.find(item => item.id === client.id)).toMatchObject({ weeklyLimitMinutes: 0, monthlyLimitMinutes: null });
  expect(visible.find(item => item.id === other.id)).toMatchObject({ weeklyLimitMinutes: null, monthlyLimitMinutes: null });
  const events = await env.rows("SELECT actor_user_id FROM audit_events WHERE action='client.setHourLimits' AND resource_id=? ORDER BY sequence_id", [client.id]);
  expect(events.map(event => event.actor_user_id)).toEqual([lead.userId, hr.userId, admin.userId]);
});

it('creates clients with either or both optional hour limits and rejects invalid limits before inserting', async () => {
  const lead = { userId: USER(2), roles: ['team_lead'] as const };
  for (const [name, limits] of [
    ['Creation weekly only', { weeklyLimitMinutes: 0 }],
    ['Creation monthly only', { monthlyLimitMinutes: 1200 }],
    ['Creation both limits', { weeklyLimitMinutes: 2430, monthlyLimitMinutes: 9600 }],
  ] as const) {
    const [client] = data(await manageClients(env.pool, lead, { action: 'create', name, ...limits }));
    expect(client).toMatchObject({
      name,
      weeklyLimitMinutes: 'weeklyLimitMinutes' in limits ? limits.weeklyLimitMinutes : null,
      monthlyLimitMinutes: 'monthlyLimitMinutes' in limits ? limits.monthlyLimitMinutes : null,
    });
  }
  expect(await manageClients(env.pool, lead, {
    action: 'create', name: 'Invalid creation limit', weeklyLimitMinutes: 1.5,
  })).toMatchObject({ status: 'validation_failure', focusField: 'weeklyLimitMinutes' });
  expect(await env.rows('SELECT id FROM clients WHERE name=?', ['Invalid creation limit'])).toEqual([]);
});
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';

it('adds a monthly-only limit to a client created before the hour-limit migration', async () => {
  const db = await createIsolatedDatabase({ throughVersion: '0026' });
  const url = new URL(process.env.DATABASE_ADMIN_URL ?? 'mysql://root@127.0.0.1:3306/mysql');
  url.pathname = `/${db.name}`;
  const pool = mysql.createPool({ uri: url.toString(), timezone: 'Z' });
  const clientId = randomUUID();
  const admin = { userId: USER(1), roles: ['super_admin'] as const };
  try {
    await db.connection.execute('INSERT INTO users(id,name,email,email_normalized) VALUES(?,?,?,?)', [
      admin.userId, 'Test admin', 'client-admin@example.test', 'client-admin@example.test',
    ]);
    await db.connection.execute('INSERT INTO clients(id,name) VALUES(?,?)', [clientId, 'Existing client']);
    await db.connection.query(readFileSync('drizzle/0027_client_hour_limits.sql', 'utf8'));
    const [client] = data(await manageClients(pool, admin, {
      action: 'setHourLimits', id: clientId, monthlyLimitMinutes: 1200,
    }));
    expect(client).toMatchObject({ id: clientId, name: 'Existing client', weeklyLimitMinutes: null, monthlyLimitMinutes: 1200 });
  } finally {
    await pool.end();
    await db.dispose();
  }
});

it('sums visible logged minutes for independent weekly and monthly client limits', async () => {
  const [admin, lead, employee, hr] = await Promise.all([env.actor(1), env.actor(2), env.actor(3), env.actor(4)]);
  const [client] = data(await manageClients(env.pool, admin, {
    action: 'create', name: 'Client usage test', weeklyLimitMinutes: 600, monthlyLimitMinutes: 900,
  }));
  await env.pool.execute('UPDATE tasks SET client_id=? WHERE id IN (?,?)', [client.id, CRM_TASK, GOV_TASK]);
  await env.pool.execute('UPDATE projects SET client_name=? WHERE id=?', [client.name, CRM]);

  const list = { action: 'list', includeHourUsage: true } as const;
  async function usage(actor: typeof admin, today = '2026-09-02') {
    return data(await manageClients(env.pool, actor, list, today)).find(item => item.id === client.id)?.hourUsage;
  }
  expect(await usage(admin)).toEqual({ weeklyMinutes: 480, monthlyMinutes: 300, scope: 'organization' });
  expect(await usage(hr)).toEqual({ weeklyMinutes: 360, monthlyMinutes: 180, scope: 'visible-work' });
  expect(await usage(lead)).toEqual({ weeklyMinutes: 360, monthlyMinutes: 180, scope: 'visible-work' });
  expect(await usage(employee)).toBeUndefined();
  expect(await usage(admin, '2026-09-06')).toEqual({ weeklyMinutes: 0, monthlyMinutes: 300, scope: 'organization' });

  const [uncappedClient] = data(await manageClients(env.pool, admin, { action: 'create', name: 'Client without a configured budget' }));
  const westernTask = '81000000-0000-4000-8000-000000000003';
  await env.pool.execute('UPDATE tasks SET client_id=? WHERE id IN (?,?)', [uncappedClient.id, CRM_TASK, westernTask]);
  const summary = { action: 'usageSummary' } as const;
  expect(data(await manageClients(env.pool, lead, summary, '2026-09-02'))).toEqual([
    expect.objectContaining({ id: client.id, hourUsage: { weeklyMinutes: 180, monthlyMinutes: 0, scope: 'visible-work' } }),
    expect.objectContaining({ id: uncappedClient.id, hourUsage: { weeklyMinutes: 180, monthlyMinutes: 180, scope: 'visible-work' } }),
  ]);
  expect(data(await manageClients(env.pool, lead, summary, '2026-10-04'))).toEqual([]);
  const ordinaryEmployee = { userId: USER(7), roles: ['employee'] as const };
  expect(await manageClients(env.pool, ordinaryEmployee, summary, '2026-09-02')).toMatchObject({ status: 'not_found' });
});
