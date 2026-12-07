import { afterAll, beforeAll, expect, it } from 'vitest';
import { businessToday } from '@/lib/business-date';
import { AuthenticationService } from '@/server/authentication/service';
import { MysqlAuthenticationStore } from '@/server/authentication/mysql-store';
import { BackendEmployeeViews } from '@/server/employee/application';
import { createOperationsService } from '@/server/operations/composition';
import { CRM, EMPLOYEE, POWERINAI, USER, data, phase7Database } from '@/server/test/phase7-fixture';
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
