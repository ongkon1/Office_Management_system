import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { RaisedTask, TaskReviewRepository } from './task-review';
import { primaryLeadOfEmployee } from './department-authority';
import { isActiveTaskCategory } from './task-categories';
import { isActiveClient } from './clients';

interface TaskRow extends RowDataPacket {
  id: string;
  creator_employee_id: string;
  review_state: RaisedTask['reviewState'];
  version: number;
}

export class MysqlTaskReviewRepository implements TaskReviewRepository {
  /**
   * A pool, or one transaction's connection: raising a task runs entirely on
   * the connection so the task, its audit, its notification and its
   * idempotency record commit together. Deciding needs the pool, because it
   * opens a transaction of its own.
   */
  constructor(
    private pool: Pool | PoolConnection,
    private today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(new Date()),
  ) {}

  async employeeForUser(userId: string) {
    const date = this.today();
    const [rows] = await this.pool.execute<
      (RowDataPacket & {
        id: string;
        lead_employee_id: string | null;
        division_id: string | null;
        is_team_lead: number;
        is_hr_manager: number;
      })[]
    >(
      `SELECT e.id,COALESCE(dla.lead_employee_id,a.lead_employee_id) AS lead_employee_id,a.division_id,
       (EXISTS(
         SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.user_id=e.user_id AND r.role_key='team_lead' AND r.is_active=TRUE
           AND ur.effective_from<=? AND (ur.effective_to IS NULL OR ur.effective_to>=?)
       ) OR EXISTS(
         -- OH-BE-0207: an effective department appointment is Team Lead
         -- capability in its own right, with no role row behind it.
         SELECT 1 FROM department_lead_assignments own
         JOIN departments od ON od.id=own.department_id AND od.is_active=TRUE
         WHERE own.lead_employee_id=e.id
           AND own.effective_from<=? AND (own.effective_to IS NULL OR own.effective_to>=?)
       )) AS is_team_lead,
       EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.user_id=e.user_id AND r.role_key='hr_manager' AND r.is_active=TRUE
           AND ur.effective_from<=? AND (ur.effective_to IS NULL OR ur.effective_to>=?)) AS is_hr_manager
       FROM employees e
       LEFT JOIN employee_division_assignments a ON a.employee_id=e.id AND a.is_active=TRUE
         AND a.effective_from<=? AND(a.effective_to IS NULL OR a.effective_to>=?)
       LEFT JOIN departments dept ON dept.id=a.department_id AND dept.is_active=TRUE
       LEFT JOIN department_lead_assignments dla ON dla.department_id=dept.id
         AND dla.effective_from<=? AND (dla.effective_to IS NULL OR dla.effective_to>=?)
       WHERE e.user_id=? AND e.status='active'`,
      [date, date, date, date, date, date, date, date, date, date, userId],
    );
    if (!rows[0]) return null;
    return {
      id: rows[0].id,
      leadEmployeeId: rows.find((row) => row.lead_employee_id)?.lead_employee_id ?? null,
      divisionIds: [...new Set(rows.map((row) => row.division_id).filter((value): value is string => value !== null))],
      isTeamLead: Boolean(rows[0].is_team_lead),
      creatorRole: rows[0].is_hr_manager ? 'hr_manager' as const : rows[0].is_team_lead ? 'team_lead' as const : 'employee' as const,
    };
  }

  async reviewActorForUser(userId: string) {
    const date = this.today();
    const [rows] = await this.pool.execute<
      (RowDataPacket & { employee_id: string | null; is_super_administrator: number })[]
    >(
      `SELECT e.id AS employee_id,EXISTS(
         SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
         WHERE ur.user_id=u.id AND r.role_key='super_admin'
           AND ur.effective_from<=? AND (ur.effective_to IS NULL OR ur.effective_to>=?)
       ) AS is_super_administrator
       FROM users u LEFT JOIN employees e ON e.user_id=u.id AND e.status='active'
       WHERE u.id=? AND u.status='active' LIMIT 1`,
      [date, date, userId],
    );
    const row = rows[0];
    return row ? {
      employeeId: row.employee_id,
      isSuperAdministrator: Boolean(row.is_super_administrator),
    } : null;
  }

  /** `OH-BE-0302`: the lead effective today, department appointment first. */
  async currentLeadForEmployee(id: string) {
    return primaryLeadOfEmployee(this.pool, id, this.today());
  }

  async projectAvailable(id: string, employeeId: string, divisionIds: readonly string[]) {
    if (!divisionIds.length) return false;
    const marks = divisionIds.map(() => '?').join(',');
    const [rows] = await this.pool.execute<RowDataPacket[]>(
      `SELECT 1 FROM projects p WHERE p.id=? AND p.is_active=TRUE AND p.status='active'
       AND p.division_id IN(${marks})
       AND EXISTS(SELECT 1 FROM employee_division_assignments a
         WHERE a.employee_id=? AND a.division_id=p.division_id AND a.is_active=TRUE
           AND a.effective_from<=? AND(a.effective_to IS NULL OR a.effective_to>=?))`,
      [id, ...divisionIds, employeeId, this.today(), this.today()],
    );
    return Boolean(rows[0]);
  }

  categoryAvailable(id: string) {
    return isActiveTaskCategory(this.pool, id);
  }

  clientAvailable(id: string) {
    return isActiveClient(this.pool, id);
  }

  async insertSelfTask(input: Parameters<TaskReviewRepository['insertSelfTask']>[0]) {
    const id = randomUUID();
    await this.pool.execute(
      `INSERT INTO tasks(
        id,project_id,division_id,title,status,priority,assignee_employee_id,
        creator_employee_id,creator_role,estimated_minutes,start_date,due_date,description,review_state,category_id,billing_type,client_id
       ) SELECT ?,p.id,p.division_id,?,'pending',?,?,?,?,?,?,?,?,?,?,?,? FROM projects p WHERE p.id=?`,
      [
        id, input.title, input.priority, input.employeeId, input.employeeId,
        input.creatorRole, input.estimatedMinutes,
        input.startDate, input.dueDate || null, input.description,
        input.requiresReview ? 'pending_review' : 'not_required', input.categoryId ?? null, input.billingType ?? null, input.clientId ?? null, input.projectId,
      ],
    );
    return id;
  }

  async find(id: string) {
    const [rows] = await this.pool.execute<TaskRow[]>(
      'SELECT id,creator_employee_id,review_state,version FROM tasks WHERE id=? AND is_active=TRUE LIMIT 1',
      [id],
    );
    const row = rows[0];
    return row ? {
      id: row.id,
      creatorEmployeeId: row.creator_employee_id,
      reviewState: row.review_state,
      version: row.version,
    } : null;
  }

  async decideAtomic(input: Parameters<TaskReviewRepository['decideAtomic']>[0]) {
    if (!('getConnection' in this.pool)) throw new Error('Deciding a task review opens its own transaction; construct the repository with a pool.');
    const connection = await this.pool.getConnection();
    try {
      await connection.beginTransaction();
      const [prior] = await connection.execute<RowDataPacket[]>(
        'SELECT id FROM task_review_decisions WHERE reviewer_employee_id=? AND idempotency_key=?',
        [input.reviewerEmployeeId, input.idempotencyKey],
      );
      if (prior[0]) {
        await connection.rollback();
        return 'replayed' as const;
      }
      const [result] = await connection.execute<ResultSetHeader>(
        `UPDATE tasks SET review_state=?,reviewer_employee_id=?,reviewed_at=UTC_TIMESTAMP(6),
         review_note=?,version=version+1
         WHERE id=? AND is_active=TRUE AND version=? AND review_state='pending_review'`,
        [input.outcome, input.reviewerEmployeeId, input.note, input.taskId, input.expectedVersion],
      );
      if (result.affectedRows !== 1) {
        await connection.rollback();
        return 'conflict' as const;
      }
      await connection.execute(
        `INSERT INTO task_review_decisions(
          id,task_id,reviewer_employee_id,outcome,note,decided_at,idempotency_key,task_version
         ) VALUES(?,?,?,?,?,UTC_TIMESTAMP(6),?,?)`,
        [randomUUID(), input.taskId, input.reviewerEmployeeId, input.outcome, input.note,
          input.idempotencyKey, input.expectedVersion + 1],
      );
      await connection.commit();
      return 'applied' as const;
    } catch (error) {
      await connection.rollback();
      if ((error as { code?: string }).code === 'ER_DUP_ENTRY') return 'conflict' as const;
      throw error;
    } finally {
      connection.release();
    }
  }

  async reopenRejected(input: Parameters<TaskReviewRepository['reopenRejected']>[0]) {
    const [result] = await this.pool.execute<ResultSetHeader>(
      `UPDATE tasks SET review_state='pending_review',reviewer_employee_id=NULL,
       reviewed_at=NULL,review_note=NULL,version=version+1
       WHERE id=? AND is_active=TRUE AND version=? AND review_state='rejected'`,
      [input.taskId, input.expectedVersion],
    );
    return result.affectedRows === 1;
  }
}
