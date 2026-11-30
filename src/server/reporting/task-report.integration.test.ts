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
