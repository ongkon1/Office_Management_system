'use client';

import * as React from 'react';
import { Archive, KeyRound, ShieldAlert, TriangleAlert, UserRoundCog } from 'lucide-react';
import type {
  EmployeeAccessRole,
  PermissionGrantView,
  RoleAdminView,
  UserAdminView,
} from '@/contracts/admin';
import type { RoleKey } from '@/contracts/domain';
import { adminService as mockAdminService } from '@/services/runtime/admin';
import { useAsync } from '@/lib/use-async';
import { useSession } from '@/features/access/session-provider';
import { useToast } from '@/components/feedback/toast';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { Card, CardHeader } from '@/components/feedback/card';
import { Alert, Callout } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { DataTable } from '@/components/data/data-table';
import { Select, Switch, Textarea } from '@/components/forms/inputs';
import { Field } from '@/components/forms/field';
import { Button, LinkButton } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar } from '@/components/ui/avatar';
import { ReportsFallback, ReportsLoading } from '@/features/reports/report-catalogue';
import { ResetUserPasswordDialog } from './reset-user-password-dialog';

const EDITABLE_USER_ROLES: readonly EmployeeAccessRole[] = [
  'employee',
  'team_lead',
  'hr_manager',
];

function isEditableUserRole(role: RoleKey): role is EmployeeAccessRole {
  return EDITABLE_USER_ROLES.includes(role as EmployeeAccessRole);
}

/**
 * FE-0731 — users, roles and permissions.
 *
 * Every sensitive grant states its *consequence*, not just its name, and
 * granting one asks for confirmation with that consequence spelled out. A
 * permission list that reads "finance.cost.view — view financial detail" tells
 * an administrator nothing about what they are about to expose.
 */
export function UserAdministration() {
  const { user } = useSession();
  const toast = useToast();
  const [resetAccount, setResetAccount] = React.useState<UserAdminView | null>(null);
  const [pending, setPending] = React.useState<
    | { readonly kind: 'role'; readonly account: UserAdminView }
    | { readonly kind: 'deactivate'; readonly account: UserAdminView }
    | null
  >(null);
  const [reason, setReason] = React.useState('');
  const [roleChoice, setRoleChoice] = React.useState<EmployeeAccessRole>('employee');
  const [failure, setFailure] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  const { state, reload } = useAsync(
    () => mockAdminService.listUsers(user?.userId ?? ''),
    [user?.userId],
  );

  async function applyPendingAction() {
    if (!pending) return;
    setFailure(null);
    setSaving(true);
    const result = pending.kind === 'role'
      ? await mockAdminService.updateEmployeeAccessRole(
          user?.userId ?? '', pending.account.userId, roleChoice,
        )
      : await mockAdminService.deactivateUser(
          user?.userId ?? '', pending.account.userId, reason,
        );
    setSaving(false);
    if (result.status === 'success') {
      const wasRoleChange = pending.kind === 'role';
      setPending(null);
      setReason('');
      reload();
      toast.show({
        tone: wasRoleChange ? 'success' : 'warning',
        title: wasRoleChange ? 'User role updated' : 'User archived',
        description: wasRoleChange
          ? 'The new role will apply the next time the user signs in.'
          : 'The account now appears only in User Archive. Historical records were retained.',
      });
      return;
    }
    setFailure(
      'guidance' in result ? `${result.message} ${result.guidance ?? ''}`.trim() : result.message,
    );
  }

  if (state.status === 'loading') return <ReportsLoading label="users" />;
  if (state.status !== 'success') return <ReportsFallback result={state.failure} subject="Users" />;
  const users = state.data;
  const resetAction = (account: UserAdminView) =>
    user?.roles.includes('super_admin') && account.canResetPassword && account.userId !== user.userId && (
      <Button size="sm" variant="secondary" iconLeading={<KeyRound aria-hidden className="size-4" />}
        aria-label={`Reset password for ${account.employee.fullName}`} onClick={() => setResetAccount(account)}>
        Reset password
      </Button>
    );

  return (
    <PageContainer width="full">
      <PageHeader
        title="Users"
        description="Accounts, their roles, the scope each one carries and any sensitive permissions."
        meta={<Badge tone="neutral">{users.length} accounts</Badge>}
        actions={
          <LinkButton
            href="/admin/users/archive"
            iconLeading={<Archive aria-hidden className="size-4" />}
          >
            User Archive
          </LinkButton>
        }
      />

      <Callout tone="info" className="mt-5">
        Scope is what a role can reach; a sensitive permission is what it may additionally read.
        Both are listed here, because an account’s real reach is the combination.
      </Callout>

      {failure && (
        <Alert className="mt-4" tone="danger" title="Could not update the user" live>
          {failure}
        </Alert>
      )}

      <DataTable<UserAdminView>
        className="mt-5"
        caption="User accounts"
        rows={users}
        getRowId={(row) => row.userId}
        emptyState={{ title: 'No accounts' }}
        columns={[
          {
            key: 'user',
            header: 'Account',
            alwaysVisible: true,
            render: (row) => (
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar name={row.employee.fullName} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">
                    {row.employee.fullName}
                  </span>
                  <span className="block truncate text-caption text-ink-muted">{row.email}</span>
                </span>
              </span>
            ),
          },
          {
            key: 'roles',
            header: 'Roles',
            hideBelow: 'md',
            render: (row) => (
              <span className="flex flex-wrap gap-1">
                {row.roleLabels.map((label) => (
                  <Badge key={label} tone={label === 'Employee' ? 'neutral' : 'accent'}>
                    {label}
                  </Badge>
                ))}
              </span>
            ),
          },
          {
            key: 'scope',
            header: 'Scope',
            hideBelow: 'lg',
            render: (row) => (
              <span className="text-caption text-ink-muted">{row.scopeSummary}</span>
            ),
          },
          {
            key: 'permissions',
            header: 'Sensitive permissions',
            hideBelow: 'lg',
            render: (row) =>
              row.sensitivePermissions.length ? (
                <span className="flex flex-wrap gap-1">
                  {row.sensitivePermissions.map((label) => (
                    <Badge key={label} tone="warning">
                      {label}
                    </Badge>
                  ))}
                </span>
              ) : (
                <span className="text-ink-muted">None</span>
              ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (row) => (
              <span className="flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={
                    row.status === 'active'
                      ? 'success'
                      : row.status === 'locked'
                        ? 'danger'
                        : 'neutral'
                  }
                >
                  {row.statusLabel}
                </Badge>
                {row.twoFactorEnabled && <Badge tone="info">2FA</Badge>}
              </span>
            ),
          },
          {
            key: 'actions',
            header: 'Actions',
            alwaysVisible: true,
            render: (row) => (
              <span className="flex flex-wrap justify-end gap-2">
                {resetAction(row)}
                {row.status === 'active' && isEditableUserRole(row.primaryRole) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    iconLeading={<UserRoundCog aria-hidden className="size-4" />}
                    onClick={() => {
                      setFailure(null);
                      setRoleChoice(row.primaryRole as EmployeeAccessRole);
                      setPending({ kind: 'role', account: row });
                    }}
                  >
                    Change role
                  </Button>
                )}
                {row.status !== 'inactive' && row.userId !== user?.userId && (
                  <Button
                    size="sm"
                    variant="danger"
                    iconLeading={<Archive aria-hidden className="size-4" />}
                    onClick={() => {
                      setFailure(null);
                      setReason('');
                      setPending({ kind: 'deactivate', account: row });
                    }}
                  >
                    Archive user
                  </Button>
                )}
              </span>
            ),
          },
        ]}
        renderMobileCard={(row) => (
          <div>
            <div className="flex items-start justify-between gap-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar name={row.employee.fullName} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">
                    {row.employee.fullName}
                  </span>
                  <span className="block truncate text-caption text-ink-muted">{row.email}</span>
                </span>
              </span>
              <Badge tone={row.status === 'active' ? 'success' : 'neutral'}>
                {row.statusLabel}
              </Badge>
            </div>
            <p className="mt-2 text-caption text-ink-muted">
              {row.roleLabels.join(', ')} · {row.scopeSummary}
            </p>
            {row.sensitivePermissions.length > 0 && (
              <p className="mt-1 text-caption text-undertime">
                {row.sensitivePermissions.join(', ')}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {resetAction(row)}
              {row.status === 'active' && isEditableUserRole(row.primaryRole) && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setFailure(null);
                    setRoleChoice(row.primaryRole as EmployeeAccessRole);
                    setPending({ kind: 'role', account: row });
                  }}
                >
                  Change role
                </Button>
              )}
              {row.status !== 'inactive' && row.userId !== user?.userId && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setFailure(null);
                    setReason('');
                    setPending({ kind: 'deactivate', account: row });
                  }}
                >
                  Archive user
                </Button>
              )}
            </div>
          </div>
        )}
      />

      {resetAccount && user && (
        <ResetUserPasswordDialog administratorId={user.userId} account={resetAccount}
          onClose={() => setResetAccount(null)}
          onReset={() => {
            setResetAccount(null);
            reload();
            toast.show({ tone: 'success', title: 'Password reset', description: 'The user has been signed out on all devices.' });
          }}
        />
      )}

      <Dialog
        open={pending !== null}
        onClose={() => {
          if (saving) return;
          setPending(null);
          setReason('');
          setFailure(null);
        }}
        title={pending?.kind === 'role' ? 'Change this user’s role?' : 'Archive this user?'}
        description={pending?.account.employee.fullName}
        dismissOnBackdrop={false}
        footer={
          <>
            <Button
              variant="secondary"
              disabled={saving}
              onClick={() => {
                setPending(null);
                setReason('');
                setFailure(null);
              }}
            >
              Cancel
            </Button>
            <Button
              variant={pending?.kind === 'deactivate' ? 'danger' : 'primary'}
              loading={saving}
              onClick={applyPendingAction}
            >
              {pending?.kind === 'role' ? 'Save role' : 'Archive user'}
            </Button>
          </>
        }
      >
        {pending?.kind === 'role' ? (
          <div className="space-y-4">
            <Field label="User role" required>
              <Select
                value={roleChoice}
                options={[
                  { value: 'employee', label: 'Employee' },
                  { value: 'team_lead', label: 'Team Lead' },
                  { value: 'hr_manager', label: 'HR Manager' },
                ]}
                onChange={(event) => setRoleChoice(event.target.value as EmployeeAccessRole)}
              />
            </Field>
            <Callout tone="info">
              {roleChoice === 'team_lead'
                ? 'Team Lead keeps Employee self-service. Department assignments determine which employees they can manage.'
                : roleChoice === 'hr_manager'
                  ? 'HR Manager receives HR administration access and no longer uses Employee or Team Lead navigation.'
                  : 'Employee receives personal self-service access without Team Lead or HR administration capabilities.'}
            </Callout>
          </div>
        ) : (
          <div className="space-y-4">
            <Alert tone="warning" title="Archiving removes operational access, not history">
              The user will no longer be able to sign in and will be hidden from normal employee,
              user, session, search and assignment views. Their historical records remain attributed
              to them for payroll and audit purposes.
            </Alert>
            <Field
              label="Reason for archiving"
              required
              helperText="This reason is stored in the audit record."
              error={failure && reason.trim().length < 5 ? failure : undefined}
            >
              <Textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder="For example, employment ended"
              />
            </Field>
          </div>
        )}
      </Dialog>
    </PageContainer>
  );
}

/** Super Administrator-only holding area for deactivated employee accounts. */
export function UserArchive() {
  const { user } = useSession();
  const { state } = useAsync(
    () => mockAdminService.listArchivedUsers(user?.userId ?? ''),
    [user?.userId],
  );

  if (state.status === 'loading') return <ReportsLoading label="archived users" />;
  if (state.status !== 'success') {
    return <ReportsFallback result={state.failure} subject="User Archive" />;
  }

  return (
    <PageContainer width="full">
      <PageHeader
        title="User Archive"
        description="Deactivated employee accounts retained for historical payroll and audit records."
        meta={<Badge tone="neutral">{state.data.length} archived</Badge>}
        actions={<LinkButton href="/admin/users">Back to users</LinkButton>}
      />

      <Callout tone="info" className="mt-5">
        Archived people cannot sign in and are excluded from operational directories, selectors,
        active sessions and search. Their past work remains correctly attributed.
      </Callout>

      <DataTable<UserAdminView>
        className="mt-5"
        caption="Archived user accounts"
        rows={state.data}
        getRowId={(row) => row.userId}
        emptyState={{ title: 'No archived users', description: 'Archived accounts will appear here.' }}
        columns={[
          {
            key: 'user',
            header: 'Archived account',
            alwaysVisible: true,
            render: (row) => (
              <span className="flex min-w-0 items-center gap-2.5">
                <Avatar name={row.employee.fullName} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate font-medium text-ink">{row.employee.fullName}</span>
                  <span className="block truncate text-caption text-ink-muted">{row.email}</span>
                </span>
              </span>
            ),
          },
          { key: 'role', header: 'Previous role', render: (row) => row.roleLabels.join(', ') },
          {
            key: 'last-sign-in',
            header: 'Last sign in',
            hideBelow: 'md',
            render: (row) => row.lastLoginLabel ?? 'Never',
          },
          { key: 'status', header: 'Status', render: () => <Badge tone="neutral">Archived</Badge> },
        ]}
        renderMobileCard={(row) => (
          <div className="flex min-w-0 items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate font-medium text-ink">{row.employee.fullName}</span>
              <span className="block truncate text-caption text-ink-muted">{row.email}</span>
              <span className="mt-1 block text-caption text-ink-muted">{row.roleLabels.join(', ')}</span>
            </span>
            <Badge tone="neutral">Archived</Badge>
          </div>
        )}
      />
    </PageContainer>
  );
}

export function RoleAdministration() {
  const { user } = useSession();
  const toast = useToast();
  const [pending, setPending] = React.useState<{
    role: RoleAdminView;
    permission: PermissionGrantView;
  } | null>(null);
  const [failure, setFailure] = React.useState<string | null>(null);

  const { state, reload } = useAsync(
    () => mockAdminService.listRoles(user?.userId ?? ''),
    [user?.userId],
  );

  if (state.status === 'loading') return <ReportsLoading label="roles" />;
  if (state.status !== 'success') return <ReportsFallback result={state.failure} subject="Roles" />;
  const roles = state.data;

  async function apply(role: RoleKey, permission: string, granted: boolean) {
    setFailure(null);
    const result = await mockAdminService.setRolePermission(
      user?.userId ?? '',
      role,
      permission,
      granted,
    );
    if (result.status === 'success') {
      setPending(null);
      reload();
      toast.show({
        tone: granted ? 'warning' : 'info',
        title: granted ? 'Sensitive permission granted' : 'Permission removed',
        description: granted
          ? 'Everyone holding this role can now read the data it covers.'
          : 'Everyone holding this role loses that access immediately.',
      });
      return;
    }
    setFailure(
      'guidance' in result ? `${result.message} ${result.guidance ?? ''}`.trim() : result.message,
    );
  }

  return (
    <PageContainer width="full">
      <PageHeader
        title="Roles and permissions"
        description="What each role can reach, and the sensitive permissions granted on top of it."
        meta={<Badge tone="neutral">{roles.length} roles</Badge>}
      />

      {failure && (
        <Alert className="mt-4" tone="danger" title="Could not change the permission" live>
          {failure}
        </Alert>
      )}

      <Callout tone="warning" className="mt-5">
        A sensitive permission widens what protected data a role can read. Changing one here
        affects every account holding that role, immediately.
      </Callout>

      <div className="mt-5 space-y-5">
        {roles.map((role) => (
          <Card key={role.key}>
            <CardHeader
              title={role.label}
              description={role.description}
              as="h2"
              actions={
                <Badge tone={role.isRetired ? 'warning' : 'neutral'}>
                  {role.isRetired ? 'Retired' : `${role.userCount} account(s)`}
                </Badge>
              }
            />
            <p className="mt-2 text-caption text-ink-muted">
              <span className="font-medium text-ink">Scope:</span> {role.scopeSummary}
            </p>

            {/*
              A retired role is listed so an administrator can see it existed,
              and carries no permission switches, because there is nothing to
              grant to a role nobody can hold (`FE-1010`).
            */}
            <ul className="mt-4 space-y-2">
              {role.permissions.map((permission) => (
                <li
                  key={permission.key}
                  className="rounded-md border border-border p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-body-sm font-medium text-ink">
                        <ShieldAlert aria-hidden className="size-3.5 shrink-0 text-warning" />
                        {permission.label}
                        <code className="rounded-xs bg-surface-sunken px-1 py-0.5 text-caption text-ink-muted">
                          {permission.key}
                        </code>
                      </p>
                      <p className="mt-1 text-caption text-ink-muted">{permission.description}</p>
                      <p className="mt-1 text-caption text-undertime">
                        {permission.consequence}
                      </p>
                    </div>
                    <Switch
                      checked={permission.granted}
                      onCheckedChange={(checked) => {
                        if (role.isRetired) return;
                        if (checked) setPending({ role, permission });
                        else apply(role.key as RoleKey, permission.key, false);
                      }}
                      label={permission.granted ? 'Granted' : 'Not granted'}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        title="Grant this sensitive permission?"
        description={
          pending ? `${pending.permission.label} · ${pending.role.label}` : undefined
        }
        dismissOnBackdrop={false}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() =>
                pending && apply(pending.role.key as RoleKey, pending.permission.key, true)
              }
            >
              Grant permission
            </Button>
          </>
        }
      >
        {pending && (
          <div className="space-y-4">
            <Alert tone="warning" title="What this grants">
              {pending.permission.consequence}
            </Alert>
            <p className="flex items-start gap-2 text-body-sm text-ink-muted">
              <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warning" />
              This applies to all {pending.role.userCount} account(s) holding the{' '}
              {pending.role.label} role, and takes effect immediately. The change is recorded in
              the audit log.
            </p>
            <p className="flex items-start gap-2 text-caption text-ink-muted">
              <KeyRound aria-hidden className="mt-0.5 size-3.5 shrink-0" />
              Permission key <code>{pending.permission.key}</code>
            </p>
          </div>
        )}
      </Dialog>
    </PageContainer>
  );
}
