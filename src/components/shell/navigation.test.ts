import { describe, expect, it } from 'vitest';
import {
  DEMO_FEATURE_FLAGS,
  MVP_ONLY_FEATURE_FLAGS,
} from '@/contracts/feature-flags';
import { buildNavigation, selectBottomNavItems, DEFAULT_ROUTE } from './navigation';

const ALL_ROLES = [
  'employee',
  'team_lead',
  'hr_manager',
  'management',
  'super_admin',
] as const;

function hrefsFor(...args: Parameters<typeof buildNavigation>): string[] {
  return buildNavigation(...args).flatMap((group) => group.items.map((item) => item.href));
}

describe('buildNavigation', () => {
  it('gives every role a non-empty navigation containing its default route', () => {
    for (const role of ALL_ROLES) {
      const hrefs = hrefsFor({
        role,
        flags: DEMO_FEATURE_FLAGS,
        permissions: [],
      });
      expect(hrefs.length).toBeGreaterThan(0);
      expect(hrefs).toContain(DEFAULT_ROUTE[role]);
    }
  });

  it('removes flagged destinations when the module is disabled', () => {
    const withFlags = hrefsFor({
      role: 'employee',
      flags: DEMO_FEATURE_FLAGS,
      permissions: [],
    });
    const mvpOnly = hrefsFor({
      role: 'employee',
      flags: MVP_ONLY_FEATURE_FLAGS,
      permissions: [],
    });

    expect(withFlags).toContain('/leave');
    expect(mvpOnly).not.toContain('/leave');
    // MVP destinations survive with every flag off.
    expect(mvpOnly).toContain('/timesheets');
    expect(mvpOnly).toContain('/tasks');
  });

  it('hides cost destinations from an HR user without the financial permission', () => {
    const withoutPermission = hrefsFor({
      role: 'hr_manager',
      flags: DEMO_FEATURE_FLAGS,
      permissions: [],
    });
    const withPermission = hrefsFor({
      role: 'hr_manager',
      flags: DEMO_FEATURE_FLAGS,
      permissions: ['finance.cost.view'],
    });

    expect(withoutPermission).not.toContain('/finance/project-costs');
    expect(withoutPermission).not.toContain('/finance/division-costs');
    expect(withoutPermission).not.toContain('/finance/billable');
    // Verified hours remain available either way, and so do payroll and
    // reports: those screens redact the money inside rather than disappearing,
    // which is what `FE-0611` requires.
    expect(withoutPermission).toContain('/finance/hours');
    expect(withoutPermission).toContain('/finance/payroll');
    expect(withoutPermission).toContain('/finance/reports');

    expect(withPermission).toContain('/finance/project-costs');
    expect(withPermission).toContain('/finance/payroll');
  });

  it('drops a group entirely once all of its items are filtered out', () => {
    const groups = buildNavigation({
      role: 'hr_manager',
      // Every costing destination is either permission-gated or behind a
      // feature flag, so switching both off must remove the group rather than
      // leaving an empty heading.
      flags: { ...DEMO_FEATURE_FLAGS, financeReports: false, projectCosting: false },
      permissions: [],
    });
    expect(groups.every((group) => group.items.length > 0)).toBe(true);
    expect(groups.some((group) => group.key === 'costing')).toBe(false);
  });

  it('shows Team Lead personal tasks and timesheet once alongside team tools', () => {
    const groups = buildNavigation({
      role: 'team_lead',
      flags: DEMO_FEATURE_FLAGS,
      permissions: [],
    });
    const hrefs = groups.flatMap((group) => group.items.map((item) => item.href));
    expect(hrefs.filter((href) => href === '/tasks')).toHaveLength(1);
    expect(hrefs.filter((href) => href === '/timesheets')).toHaveLength(1);
    expect(hrefs).toContain('/team/timesheets');
    expect(selectBottomNavItems(groups).map((item) => item.href)).toContain('/timesheets');
  });

  it('puts each role\'s frequent operational destinations before secondary administration', () => {
    const employeeHrefs = hrefsFor({ role: 'employee', flags: DEMO_FEATURE_FLAGS, permissions: [] });
    expect(employeeHrefs.slice(0, 4)).toEqual([
      '/admin/task-categories',
      '/dashboard',
      '/timesheets',
      '/tasks',
    ]);
    expect(employeeHrefs.at(-1)).toBe('/settings');

    expect(hrefsFor({ role: 'team_lead', flags: DEMO_FEATURE_FLAGS, permissions: [] }).slice(0, 6)).toEqual([
      '/dashboard',
      '/admin/task-categories',
      '/timesheets',
      '/tasks',
      '/team',
      '/team/timesheets',
    ]);

    expect(hrefsFor({ role: 'hr_manager', flags: DEMO_FEATURE_FLAGS, permissions: [] }).slice(0, 7)).toEqual([
      '/hr',
      '/admin/task-categories',
      '/employees',
      '/hr/timesheets',
      '/tasks',
      '/attendance',
      '/reports',
    ]);

    const adminHrefs = hrefsFor({ role: 'super_admin', flags: DEMO_FEATURE_FLAGS, permissions: [] });
    expect(adminHrefs.slice(0, 2)).toEqual(['/dashboard', '/tasks']);
    expect(hrefsFor({ role: 'management', flags: DEMO_FEATURE_FLAGS, permissions: [] }).slice(0, 2)).toEqual([
      '/dashboard',
      '/admin/task-categories',
    ]);
    expect(adminHrefs).toEqual(expect.arrayContaining([
      '/hr',
      '/hr/timesheets',
      '/attendance',
      '/team',
      '/finance',
      '/finance/project-costs',
      '/finance/payroll',
    ]));
    expect(adminHrefs.indexOf('/admin/users')).toBeLessThan(adminHrefs.indexOf('/admin/roles'));
  });

  it('shows active sessions only in Super Administrator navigation', () => {
    for (const role of ALL_ROLES) {
      const hrefs = hrefsFor({ role, flags: DEMO_FEATURE_FLAGS, permissions: [] });
      expect(hrefs.includes('/admin/sessions')).toBe(role === 'super_admin');
    }
  });

  it('groups the Super Administrator employee, category, project, client, and reporting links under Settings', () => {
    const groups = buildNavigation({
      role: 'super_admin', flags: DEMO_FEATURE_FLAGS, permissions: [],
    });
    const items = groups.flatMap(group => group.items);
    const settings = items.find(item => item.href === '/settings');
    const submenu = ['/employees', '/admin/task-categories', '/projects', '/client-directory', '/reports', '/reports/tasks'];
    expect(settings?.children?.map(item => item.href)).toEqual(submenu);
    expect(items.map(item => item.href).filter(href => submenu.includes(href))).toEqual([]);
    expect(selectBottomNavItems(groups).map(item => item.href)).not.toContain('/employees');
    expect(items.map(item => item.href)).toContain('/finance/reports');
    expect(hrefsFor({ role: 'hr_manager', flags: DEMO_FEATURE_FLAGS, permissions: [] })).toContain('/reports');
  });
});

describe('selectBottomNavItems', () => {
  it('never exceeds five destinations for any role', () => {
    for (const role of ALL_ROLES) {
      const items = selectBottomNavItems(
        buildNavigation({ role, flags: DEMO_FEATURE_FLAGS, permissions: ['finance.cost.view'] }),
      );
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThanOrEqual(5);
    }
  });
});

describe('Meeting Minutes navigation (FE-1101)', () => {
  it('appears exactly once for every active role', () => {
    for (const role of ALL_ROLES) {
      const hrefs = hrefsFor({ role, flags: DEMO_FEATURE_FLAGS, permissions: [] });
      expect(hrefs.filter((href) => href === '/meeting-minutes')).toHaveLength(1);
    }
  });

  it('disappears for every role when the module is switched off', () => {
    for (const role of ALL_ROLES) {
      const hrefs = hrefsFor({
        role,
        flags: { ...DEMO_FEATURE_FLAGS, meetingMinutes: false },
        permissions: [],
      });
      expect(hrefs).not.toContain('/meeting-minutes');
    }
  });

  it('does not take a mobile bottom-navigation slot from an existing destination', () => {
    for (const role of ALL_ROLES) {
      const items = selectBottomNavItems(
        buildNavigation({ role, flags: DEMO_FEATURE_FLAGS, permissions: ['finance.cost.view'] }),
      );
      expect(items.map((item) => item.href)).not.toContain('/meeting-minutes');
    }
  });
});
