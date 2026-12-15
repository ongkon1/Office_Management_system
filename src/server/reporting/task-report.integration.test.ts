import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, it } from 'vitest';
import type { RoleKey } from '@/contracts/domain';
import { HrRepository } from '@/server/hr/repository';
import { RequestApplication } from '@/server/hr/requests';
import { CRM, CRM_TASK, EMPLOYEE, GOV_PORTAL, data, phase7Database } from '@/server/test/phase7-fixture';
import { ReportApplication } from './application';
import { getTaskReport } from './task-report';

let env: Awaited<ReturnType<typeof phase7Database>>;
const clientId = randomUUID();
const fullMonth = { from: '2026-09-01', to: '2026-09-30' };
beforeAll(async () => {
  env = await phase7Database();
  await env.pool.execute('INSERT INTO clients(id,name) VALUES(?,?)', [clientId, 'Dashboard Client']);
  await env.pool.execute('UPDATE tasks SET client_id=? WHERE id=?', [clientId, CRM_TASK]);
});
afterAll(async () => { await env?.close(); });

async function application(role: RoleKey, permissions: string[] = []) {
  const actor = { ...await env.actor(4), roles: [role], permissions: new Set(permissions) };
  return new ReportApplication(new RequestApplication(new HrRepository(env.pool), async () => actor, () => '2026-08-31T18:00:00.000Z'));
}

it('defaults to the Dhaka calendar month and combines task, person, project, client and inclusive work dates', async () => {
  const app = await application('super_admin');
  const monthly = data(await getTaskReport(app, {}));
  expect(monthly.range).toEqual(fullMonth);
  expect(monthly.rows).toHaveLength(3);
  const matched = data(await getTaskReport(app, {
    from: '2026-09-02', to: '2026-09-02', assigneeId: EMPLOYEE(3), projectId: CRM,
    clientId, title: 'DASHBOARD',
  }));
  expect(matched.rows).toHaveLength(1);
  expect(matched.rows[0]).toMatchObject({
    id: CRM_TASK,
    title: 'Implement dashboard',
    client: { id: clientId, name: 'Dashboard Client' },
    spent: { minutes: 180, display: '3:00' },
    cost: { visible: true, value: { currency: 'BDT', amount: '3600.00' } },
  });
  expect(data(await getTaskReport(app, { ...fullMonth, assigneeId: EMPLOYEE(4) })).rows).toEqual([]);
  expect(data(await getTaskReport(app, { ...fullMonth, projectId: GOV_PORTAL, clientId })).rows).toEqual([]);
  expect(data(await getTaskReport(app, { from: '2026-09-03', to: '2026-09-04' })).rows).toEqual([]);
  expect((await getTaskReport(app, { from: '2026-09-03', to: '2026-09-01' })).status).toBe('validation_failure');
});

it('checks roles, government scope and both protections on labour cost', async () => {
  expect((await getTaskReport(await application('team_lead'), {})).status).toBe('permission_denied');
  expect((await getTaskReport(await application('employee'), {})).status).toBe('permission_denied');
  const hr = data(await getTaskReport(await application('hr_manager'), {}));
  expect(hr.rows).toHaveLength(2);
  expect(hr.projects.some(project => project.id === GOV_PORTAL)).toBe(false);
  expect(hr.rows[0].cost).toEqual({ visible: false, reason: 'permission_required' });
  expect(hr.pageInfo.totalItems).toBe(2);
  const costGranted = data(await getTaskReport(await application('hr_manager', ['finance.cost.view']), { projectId: CRM }));
  expect(costGranted.rows[0].cost).toEqual({ visible: false, reason: 'unverified' });
});

it('returns every matching task for the Excel export with the same rows, cost and access rules as the screen', async () => {
  const admin = await application('super_admin');
  const screen = data(await getTaskReport(admin, {}));
  const exported = data(await getTaskReport(admin, { page: '3' }, { allRows: true }));
  // Export ignores the screen page and holds every matching task.
  expect(exported.rows).toEqual(screen.rows);
  expect(exported.pageInfo).toMatchObject({ page: 1, totalItems: screen.pageInfo.totalItems, totalPages: 1, hasNextPage: false });
  // Default behaviour is unchanged: the screen still reads pages of 25.
  expect(screen.pageInfo.pageSize).toBe(25);

  const filtered = data(await getTaskReport(admin, { projectId: CRM, clientId }, { allRows: true }));
  expect(filtered.rows.map(row => row.id)).toEqual([CRM_TASK]);
  expect(filtered.rows[0].cost).toMatchObject({ visible: true, value: { currency: 'BDT', amount: '3600.00' } });

  const hr = data(await getTaskReport(await application('hr_manager'), {}, { allRows: true }));
  expect(hr.rows.map(row => row.cost)).toEqual(hr.rows.map(() => ({ visible: false, reason: 'permission_required' })));
  expect(hr.projects.some(project => project.id === GOV_PORTAL)).toBe(false);
  expect((await getTaskReport(await application('team_lead'), {}, { allRows: true })).status).toBe('permission_denied');
  expect((await getTaskReport(await application('employee'), {}, { allRows: true })).status).toBe('permission_denied');
});

it('totals hours and cost over every matching task, and never shows a partial cost total', async () => {
  const admin = await application('super_admin');
  const monthly = data(await getTaskReport(admin, {}));
  expect(monthly.totals.spent.minutes).toBe(monthly.rows.reduce((sum, row) => sum + row.spent.minutes, 0));
  expect(data(await getTaskReport(admin, {}, { allRows: true })).totals).toEqual(monthly.totals);

  const filtered = data(await getTaskReport(admin, { projectId: CRM, clientId }));
  expect(filtered.totals).toMatchObject({
    spent: { minutes: 180, display: '3:00' },
    cost: { visible: true, value: { currency: 'BDT', amount: '3600.00' } },
  });
  const nothing = data(await getTaskReport(admin, { from: '2026-09-03', to: '2026-09-04' }));
  expect(nothing.totals.spent.minutes).toBe(0);

  // Government work stays out of the HR total, and a hidden cost hides the total.
  const hr = data(await getTaskReport(await application('hr_manager'), {}));
  expect(hr.totals.spent.minutes).toBe(hr.rows.reduce((sum, row) => sum + row.spent.minutes, 0));
  expect(hr.totals.spent.minutes).toBeLessThan(monthly.totals.spent.minutes);
  expect(hr.totals.cost).toEqual({ visible: false, reason: 'permission_required' });
  const costGranted = data(await getTaskReport(await application('hr_manager', ['finance.cost.view']), { projectId: CRM }));
  expect(costGranted.totals.cost).toEqual({ visible: false, reason: 'unverified' });
});

it('counts work without a BDT rate as zero in the cost total and says so', async () => {
  const admin = await application('super_admin');
  const rated = data(await getTaskReport(admin, { projectId: CRM, clientId }));
  expect(rated.totals.excludesUnratedWork).toBe(false);

  // No rate for anyone: every task says "not configured", the total is BDT 0.00.
  admin.rate = async () => null;
  const unrated = data(await getTaskReport(admin, { projectId: CRM, clientId }));
  expect(unrated.rows[0].cost).toEqual({ visible: false, reason: 'not_recorded' });
  expect(unrated.totals.cost).toMatchObject({ visible: true, value: { currency: 'BDT', amount: '0.00' } });
  expect(unrated.totals.excludesUnratedWork).toBe(true);
  expect(unrated.totals.spent.minutes).toBe(180);

  // Restricted cost still hides the total; zero-counting never applies to it.
  const hr = await application('hr_manager');
  hr.rate = async () => null;
  expect(data(await getTaskReport(hr, {})).totals).toMatchObject({
    cost: { visible: false, reason: 'permission_required' }, excludesUnratedWork: false,
  });
});
