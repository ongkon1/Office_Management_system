import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createIsolatedDatabase, type IsolatedDatabase } from '@/server/test/database-builder';
import { MysqlTaskReviewRepository } from './mysql-task-review';
import { TaskReviewApplicationService } from './task-review';

let database: IsolatedDatabase | undefined;

afterEach(async () => {
  await database?.dispose();
  database = undefined;
});

describe('Self-created task persistence', () => {
  it.each([[2, 'team_lead'], [4, 'hr_manager']] as const)('stores user %i’s %s task without approval or notification', async (userNumber, creatorRole) => {
    database = await createIsolatedDatabase();
    await database.connection.query(
      readFileSync(join(process.cwd(), 'scripts', 'seed-development.sql'), 'utf8'),
    );
    await database.connection.execute("INSERT INTO task_categories(id,name) VALUES(?, 'Delivery')", ['00000000-0000-4000-8000-000000000001']);
    await database.connection.execute("INSERT INTO clients(id,name) VALUES(?, 'Delivery client')", ['00000000-0000-4000-8000-000000000002']);
    const suffix = String(userNumber).padStart(12, '0');
    const employeeId = `40000000-0000-4000-8000-${suffix}`;
    if (creatorRole === 'hr_manager') {
      await database.connection.execute(`INSERT INTO employee_division_assignments
        (id,employee_id,division_id,effective_from,allocation_percent_basis_points,expected_weekly_minutes,is_primary)
        VALUES(UUID(),?,'10000000-0000-4000-8000-000000000001','2026-01-01',10000,2100,TRUE)`, [employeeId]);
    }
    const effects = { audit: vi.fn().mockResolvedValue(undefined), notify: vi.fn().mockResolvedValue(undefined) };
    const service = new TaskReviewApplicationService(
      new MysqlTaskReviewRepository(database.connection as unknown as Pool, () => '2026-09-02'),
      effects,
      () => '2026-09-02',
    );

    const result = await service.raise(`30000000-0000-4000-8000-${suffix}`, {
      projectId: '80000000-0000-4000-8000-000000000001',
      title: 'Prepare technical review',
      priority: 'high',
      categoryId: '00000000-0000-4000-8000-000000000001', clientId: '00000000-0000-4000-8000-000000000002', startDate: '2026-09-02',
      dueDate: '2026-09-30',
      estimatedMinutes: '150',
      description: 'Review the technical delivery.',
    });
    expect(result.status).toBe('success');
    if (result.status !== 'success') return;

    const [[task]] = await database.connection.query<RowDataPacket[]>(
      `SELECT creator_employee_id,assignee_employee_id,creator_role,review_state,
       reviewer_employee_id,reviewed_at,estimated_minutes,status
       FROM tasks WHERE id=?`,
      [result.data.id],
    );
    expect(task).toMatchObject({
      creator_employee_id: employeeId,
      assignee_employee_id: employeeId,
      creator_role: creatorRole,
      review_state: 'not_required',
      reviewer_employee_id: null,
      reviewed_at: null,
      estimated_minutes: 150,
      status: 'pending',
    });
    expect(effects.notify).not.toHaveBeenCalled();
    expect(effects.audit).toHaveBeenCalledWith(expect.objectContaining({
      action: 'task.self_created',
      after: expect.objectContaining({ reviewState: 'not_required' }),
    }));
  });
});
