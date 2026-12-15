/**
 * FE-0209 — route access rules.
 *
 * Navigation hides what a role cannot use, but hiding is a usability decision,
 * never the control. Every route is checked here as well, so typing a URL
 * directly produces an explicit denied state rather than a working page
 * (`REQ-NAV-005`, `AC-AUTH-001`).
 *
 * In the backend milestone this becomes a server-side check. The rule table
 * stays; only the enforcement point moves.
 */

import type { PermissionKey, RoleKey, SessionUser } from '@/contracts/domain';
import { effectiveRoleKeys } from './capabilities';
import { CLIENT_READERS } from '@/contracts/clients';
import { TASK_REPORT_ROLES } from '@/contracts/task-report';
import {
  findFlagForRoute,
  isFeatureEnabled,
  type FeatureFlagState,
} from '@/contracts/feature-flags';

export interface RouteRule {
  /**
   * Matched as an exact path or as a `prefix/` segment boundary. A `*` segment
   * stands for exactly one non-empty path segment, so a rule can reach a
   * dynamic child such as `/meeting-minutes/[id]/edit`.
   */
  readonly path: string;
  /** Roles permitted. Omit to allow any authenticated role. */
  readonly roles?: readonly RoleKey[];
  /** Additional permission required on top of the role. */
  readonly permission?: PermissionKey;
}

const ALL_ROLES: readonly RoleKey[] = [
  'employee',
  'team_lead',
  'hr_manager',
  'management',
  'super_admin',
];

/**
 * Ordered from general to specific; the most specific match wins, so
 * `/finance/payroll` can be stricter than `/finance`.
 */
export const ROUTE_RULES: readonly RouteRule[] = [
  // Shared.
  { path: '/dashboard' },
  { path: '/notifications' },
  { path: '/search' },
  { path: '/profile' },
  { path: '/settings' },
  { path: '/documents' },
  { path: '/messages' },

  // Employee self-service. A Team Lead is also an employee.
  { path: '/timesheets', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },
  { path: '/tasks', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },
  { path: '/divisions', roles: ['employee', 'team_lead'] },
  { path: '/wfh', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },
  { path: '/leave', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },
  { path: '/evaluations', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },
  { path: '/remarks', roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'] },

  /*
   * Requisition. Every role here except Management, which is read-only and has
   * no place in the chain. Submission is narrower still — Employee and Team
   * Lead only — but that is a service rule, not a route rule: Finance opening
   * `/requisitions` should reach their review queue, not a denial.
   */
  {
    path: '/requisitions',
    roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'],
  },

  // Conveyance travels the same chain, so it has the same audiences.
  {
    path: '/conveyance',
    roles: ['employee', 'team_lead', 'hr_manager', 'super_admin'],
  },

  /*
   * Meeting Minutes (`FE-1101`, `REQ-MTG-001`). Every active role reads the
   * module. Employee and Management/View-Only are read-only — they never
   * create or edit — so the two mutating screens are narrower than the module
   * itself. Whether a *particular* minute may be read or edited — creator,
   * client, project, government scope — is a service decision, not something a
   * route can know.
   */
  { path: '/meeting-minutes', roles: ALL_ROLES },
  {
    path: '/meeting-minutes/new',
    roles: ['team_lead', 'hr_manager', 'super_admin'],
  },
  {
    path: '/meeting-minutes/*/edit',
    roles: ['team_lead', 'hr_manager', 'super_admin'],
  },

  // Team Lead scope.
  { path: '/team', roles: ['team_lead', 'hr_manager', 'super_admin'] },
  { path: '/projects', roles: ALL_ROLES },
  { path: '/workload', roles: ['team_lead', 'hr_manager', 'super_admin'] },
  { path: '/requests', roles: ['team_lead', 'hr_manager', 'super_admin'] },
  { path: '/reports', roles: ALL_ROLES },
  { path: '/reports/tasks', roles: TASK_REPORT_ROLES },
  { path: '/reports/team-summary', roles: ['super_admin'] },

  // HR.
  { path: '/hr', roles: ['hr_manager', 'super_admin'] },
  { path: '/employees', roles: ['hr_manager', 'super_admin'] },
  { path: '/attendance', roles: ['hr_manager', 'super_admin'] },

  /*
   * Finance, now owned by HR (`FE-1004`). The paths are unchanged: renaming
   * them would break every deep link and audit reference for no gain.
   *
   * Note what did *not* change — `finance.cost.view` still gates every money
   * route. HR reaching these screens is a role change; seeing cost on them is
   * still a separate grant (`REQ-RBAC-017`).
   */
  { path: '/finance', roles: ['hr_manager', 'super_admin'] },
  { path: '/finance/hours', roles: ['hr_manager', 'super_admin'] },
  { path: '/finance/overtime', roles: ['hr_manager', 'super_admin'] },
  {
    path: '/finance/billable',
    roles: ['hr_manager', 'super_admin'],
    permission: 'finance.cost.view',
  },
  {
    path: '/finance/project-costs',
    roles: ['hr_manager', 'super_admin'],
    permission: 'finance.cost.view',
  },
  {
    path: '/finance/division-costs',
    roles: ['hr_manager', 'super_admin'],
    permission: 'finance.cost.view',
  },
  /*
   * Payroll and reports are role-gated but not permission-gated.
   *
   * `FE-0611` requires restricted-field behaviour *inside* a report: the cost
   * column stays, its cells read `Restricted`, and the hours remain usable.
   * Denying the whole screen would make that behaviour unreachable and would
   * withhold hours the Finance role is entitled to. The service redacts the
   * money; the route does not hide the page.
   */
  { path: '/finance/payroll', roles: ['hr_manager', 'super_admin'] },
  { path: '/finance/reports', roles: ['hr_manager', 'super_admin'] },

  // Administration.
  { path: '/admin', roles: ['super_admin'] },
  { path: '/admin/task-categories', roles: ALL_ROLES },
  { path: '/client-directory', roles: CLIENT_READERS },
  { path: '/admin/holidays', roles: ['super_admin', 'hr_manager'] },
  { path: '/admin/audit', roles: ['super_admin'], permission: 'control.audit.view' },
];

export type AccessDecision =
  | { readonly allowed: true }
  | {
      readonly allowed: false;
      readonly reason: 'role' | 'permission' | 'feature_disabled';
      readonly requiredPermission?: PermissionKey;
    };

function matches(rulePath: string, pathname: string): boolean {
  if (!rulePath.includes('*')) {
    return pathname === rulePath || pathname.startsWith(`${rulePath}/`);
  }

  // Segment-wise: `*` matches one non-empty segment, and deeper paths still
  // match on a segment boundary, exactly as a literal rule does.
  const ruleSegments = rulePath.split('/').filter(Boolean);
  const pathSegments = pathname.split('/').filter(Boolean);
  if (pathSegments.length < ruleSegments.length) return false;
  return ruleSegments.every(
    (segment, index) => segment === '*' || segment === pathSegments[index],
  );
}

/** The most specific matching rule, or `null` when no rule covers the path. */
export function findRule(pathname: string): RouteRule | null {
  let best: RouteRule | null = null;
  for (const rule of ROUTE_RULES) {
    if (!matches(rule.path, pathname)) continue;
    if (!best || rule.path.length > best.path.length) best = rule;
  }
  return best;
}

export function checkRouteAccess(
  pathname: string,
  user: SessionUser,
  flags: FeatureFlagState,
): AccessDecision {
  const flag = findFlagForRoute(pathname);
  if (flag && !isFeatureEnabled(flags, flag.key)) {
    return { allowed: false, reason: 'feature_disabled' };
  }

  const rule = findRule(pathname);
  if (!rule) return { allowed: true };

  // Module switches still apply above, but no role or separately-listed
  // permission may hide an enabled application route from Super Administrator.
  // The service remains authoritative and validates every mutation.
  if (user.roles.includes('super_admin')) return { allowed: true };

  /*
   * `OH-FE-0307`. An effective department appointment is Team Lead capability
   * without a role grant, so the rule is tested against the roles the session
   * *effectively* holds today. The appointment's own dates decide: one that has
   * not started or has ended contributes nothing, and the denied state returns
   * on its own.
   */
  if (rule.roles && !rule.roles.some((role) => effectiveRoleKeys(user).includes(role))) {
    return { allowed: false, reason: 'role' };
  }

  if (rule.permission && !user.permissions.includes(rule.permission)) {
    return {
      allowed: false,
      reason: 'permission',
      requiredPermission: rule.permission,
    };
  }

  return { allowed: true };
}
