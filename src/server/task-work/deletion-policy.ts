import type { Pool, PoolConnection } from 'mysql2/promise';
import { hasPermission, type ActorPolicyContext } from '@/server/authorization/policy';
import { placementsLedBy } from '@/server/organization/department-authority';

export async function taskDeletionScope(db: Pick<Pool | PoolConnection, 'execute'>, actor: ActorPolicyContext, on: string) {
  const admin = actor.roles.includes('super_admin');
  const employeeId = actor.employeeId;
  const canUseTasks = actor.roles.some(role => role === 'employee' || role === 'team_lead' || role === 'hr_manager');
  const leads = employeeId && !admin && (actor.roles.includes('team_lead') || actor.departmentLeadScopes?.length)
    ? await placementsLedBy(db, employeeId, on) : [];
  const managed = new Set(leads.map(row => `${row.divisionId}:${row.employeeId}`));
  const canSeeGovernment = hasPermission(actor, 'organization.government.view');
  return (task: { divisionId: string; assigneeId: string | null; government: boolean }) =>
    (!task.government || canSeeGovernment) &&
    (admin || Boolean(task.assigneeId && ((canUseTasks && employeeId === task.assigneeId) ||
      managed.has(`${task.divisionId}:${task.assigneeId}`))));
}
