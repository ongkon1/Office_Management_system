import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import mysql, { type Pool, type RowDataPacket } from 'mysql2/promise';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import { createIsolatedDatabase } from '@/server/test/database-builder';
import type { ActorPolicyContext } from '@/server/authorization/policy';
import type { Result } from '@/contracts/results';
import { HrRepository } from './repository';
import { MysqlDepartmentRepository } from '@/server/organization/departments';
import { RequestApplication } from './requests';
import { AttendanceApplication } from './attendance';
import { HolidayApplication } from './holidays';
import { EvaluationApplication, AREAS, DEFAULT_WEIGHTS, COMPETENCIES } from './evaluations';
import { HrJobs } from './jobs';
import { WorkloadPlanning } from './planning';
import { BackendHrViews } from './hr-views';
import { BackendLeaveService } from './adapters';
import { BackendWorkspaceService } from '@/server/workspace/application';
import { AuthenticationService } from '@/server/authentication/service';
import { MysqlAuthenticationStore } from '@/server/authentication/mysql-store';
import { businessDate } from '@/server/supporting/results';
const eid = '40000000-0000-4000-8000-000000000003', leadId = '40000000-0000-4000-8000-000000000002', division = '10000000-0000-4000-8000-000000000001';
const employee: ActorPolicyContext = {
    userId: '30000000-0000-4000-8000-000000000003', employeeId: eid, roles: ['employee'], permissions: new Set(['organization.government.view']), divisionIds: new Set([division]), employeeIds: new Set([eid]), projectIds: new Set(), teamIds: new Set()
};
const lead: ActorPolicyContext = {
    ...employee, userId: '30000000-0000-4000-8000-000000000002', employeeId: leadId, roles: ['team_lead'], permissions: new Set(['organization.government.view', 'evaluation.private.view'])
};
const hr: ActorPolicyContext = {
    ...employee, userId: '30000000-0000-4000-8000-000000000004', employeeId: '40000000-0000-4000-8000-000000000004', roles: ['hr_manager'], permissions: new Set(['organization.government.view', 'evaluation.private.view', 'evaluation.weight.manage', 'hr.jobs.run'])
};
const superAdmin: ActorPolicyContext = {
    ...hr, userId: '30000000-0000-4000-8000-000000000001', employeeId: '40000000-0000-4000-8000-000000000001', roles: ['super_admin'],
};
/**
 * `OH-BE-0301`, `OH-BE-0304`. The administrator account, used below as a
 * department lead appointed over the seeded Technical department. Its stored
 * role is irrelevant to the test: what is being checked is that an appointment
 * routes the workflow, and that the frozen legacy column no longer does.
 */
const appointedLeadId = '40000000-0000-4000-8000-000000000001';
const appointedLead: ActorPolicyContext = {
    ...employee, userId: '30000000-0000-4000-8000-000000000001', employeeId: appointedLeadId, roles: ['team_lead'],
    permissions: new Set(['organization.government.view']),
};
const TECHNICAL_DEPARTMENT = '22000000-0000-4000-8000-000000000001';
let db: Awaited<ReturnType<typeof createIsolatedDatabase>>, pool: Pool, repo: HrRepository, self: RequestApplication, review: RequestApplication, admin: RequestApplication;
let now = '2026-09-02T03:00:00Z';
function data<T>(r: Result<T>): T {
    expect(r.status, JSON.stringify(r)).toBe('success');
    if (r.status !== 'success')
        throw new Error(JSON.stringify(r));
    return r.data;
}
const wfh = (on: string) => ({
    wfhDate: on, portion: 'full_day', reason: 'Focused delivery', plannedTasks: 'Complete assigned work', divisionId: division, contactAvailability: 'Online during work hours', attachmentIds: []
});
const leave = (on: string, portion = 'full_day') => ({
    startDate: on, endDate: on, portion, leaveType: 'earned', reason: 'Personal leave', attachmentIds: []
});
beforeAll(async () => {
    db = await createIsolatedDatabase();
    await db.connection.query(readFileSync(join(process.cwd(), 'scripts/seed-development.sql'), 'utf8'));
    const url = new URL(process.env.DATABASE_ADMIN_URL ?? 'mysql://root@127.0.0.1:3306/mysql');
    url.pathname = `/${db.name}`;
    pool = mysql.createPool({ uri: url.toString(), timezone: 'Z', connectionLimit: 8 });
    // The core seed assigns a policy only to PowerInAI. HR reporting needs
    // an explicit company policy for the other demonstration employees too.
    await pool.execute('INSERT INTO work_policies(id,policy_version_id,effective_from) VALUES(?,?,?)', [randomUUID(), '60000000-0000-4000-8000-000000000001', '2026-01-01']);
    await pool.execute(
        "INSERT INTO leave_balances(id,employee_id,leave_type_id,year,entitled_minutes) SELECT ?,?,id,2026,8400 FROM leave_types WHERE type_key='earned'",
        [randomUUID(), eid],
    );
    repo = new HrRepository(pool);
    self = new RequestApplication(repo, async () => employee, () => now);
    review = new RequestApplication(repo, async () => lead, () => now);
    admin = new RequestApplication(repo, async () => hr, () => now);
});
afterAll(async () => {
    await pool?.end();
    await db?.dispose();
});
describe('Phase 5 real database workflows', () => {
    it('grants standard leave once per Dhaka calendar year and preserves prior use and top-ups', async () => {
        const newYear = new BackendLeaveService(new RequestApplication(repo, async () => employee, () => '2026-12-31T18:00:00Z'));
        const oldYear = new BackendLeaveService(new RequestApplication(repo, async () => employee, () => '2026-12-31T17:59:59Z'));
        const old = data(await oldYear.listBalances(eid, 2026));
        expect(old).toEqual(expect.arrayContaining([
            expect.objectContaining({ leaveType: 'casual', entitledDays: 14 }),
            expect.objectContaining({ leaveType: 'sick', entitledDays: 12 }),
        ]));
        const casual = (await repo.balances(eid, 2026)).find(row => row.type_key === 'casual')!;
        await repo.adjustBalance(String(casual.id), 210, 420);
        const latest = await Promise.all([newYear.listBalances(eid, 2027), newYear.listBalances(eid, 2027)]);
        for (const result of latest) {
            expect(data(result)).toEqual(expect.arrayContaining([
                expect.objectContaining({ leaveType: 'casual', entitledDays: 14, remainingDays: 14, consumedDays: 0, reservedDays: 0 }),
                expect.objectContaining({ leaveType: 'sick', entitledDays: 12, remainingDays: 12, consumedDays: 0, reservedDays: 0 }),
            ]));
        }
        expect(data(await newYear.listBalances(eid, 2026))).toContainEqual(expect.objectContaining({
            leaveType: 'casual', consumedDays: 1, reservedDays: 0.5, remainingDays: 12.5,
        }));
        const superRequests = new RequestApplication(repo, async () => superAdmin, () => '2026-12-31T18:00:00Z');
        const views = new BackendHrViews(superRequests, new AttendanceApplication(superRequests), new HolidayApplication(superRequests), new EvaluationApplication(superRequests));
        expect(data(await views.addLeaveBalance({
            userId: superAdmin.userId, employeeId: eid, leaveType: 'casual', year: 2027, days: 2, reason: 'Additional entitlement',
        }))).toMatchObject({ entitledDays: 16 });
        expect(data(await newYear.listBalances(eid, 2027))).toContainEqual(expect.objectContaining({
            leaveType: 'casual', entitledDays: 16,
        }));
    });
    it('shows the standard balances in employee Leave and reserves from the request year', async () => {
        const session = data(await new AuthenticationService(new MysqlAuthenticationStore(pool)).issueSession(employee.userId, 'test', null));
        const workspace = new BackendWorkspaceService(pool, session.token);
        const currentYear = Number(businessDate().slice(0, 4));
        const nextYear = currentYear + 1;
        const overview = data(await workspace.getLeaveSelfService(employee.userId));
        expect(overview.balances.map(balance => balance.entitledDays)).toEqual(expect.arrayContaining([14, 12]));
        const input = {
            leaveType: 'sick' as const, portion: 'full_day' as const,
            startDate: `${nextYear}-01-06`, endDate: `${nextYear}-01-06`, reason: 'Medical appointment',
        };
        expect(await workspace.submitLeaveRequest(employee.userId, {
            ...input, startDate: `${currentYear}-12-31`,
        })).toMatchObject({ status: 'validation_failure', focusField: 'endDate' });
        data(await workspace.submitLeaveRequest(employee.userId, input));
        expect((await repo.balances(eid, nextYear)).find(balance => balance.type_key === 'sick')).toMatchObject({
            entitled_minutes: 5040, reserved_minutes: 420, used_minutes: 0,
        });
        expect((await repo.balances(eid, currentYear)).find(balance => balance.type_key === 'sick')).toMatchObject({
            reserved_minutes: 0,
        });
    });
    it('WFH drafts, versions, submission and effective primary lead approval do not create hours', async () => {
        const created = data(await self.save('wfh', wfh('2026-10-05')));
        expect((await self.save('wfh', { ...wfh('2026-10-05'), reason: 'Changed' }, created.id, 99)).status).toBe('conflict');
        const edited = data(await self.save('wfh', { ...wfh('2026-10-05'), reason: 'Changed' }, created.id, created.version));
        data(await self.transition('wfh', edited.id, 'submit'));
        expect((await self.transition('wfh', edited.id, 'approved')).status).toBe('permission_denied');
        data(await review.transition('wfh', edited.id, 'approved'));
        const day = data(await new AttendanceApplication(self).day(eid, '2026-10-05'));
        expect(day).toMatchObject({ state: 'wfh', activeMinutes: 0, requiredActiveMinutes: 420 });
    });
    it('request details and list counts do not reveal other employees', async () => {
        const outsider = new RequestApplication(repo, async () => ({ ...employee, employeeId: leadId, roles: ['employee'] }), () => now);
        const own = data(await self.list('wfh')).find(r => 'wfhDate' in r && r.wfhDate === '2026-10-05')!;
        expect((await outsider.get('wfh', own.id)).status).toBe('not_found');
        expect(data(await outsider.list('wfh'))).toHaveLength(0);
    });
    it('hydrates legacy empty request payloads from canonical database columns', async () => {
        const wfhId = 'b0000000-0000-4000-8000-000000000001';
        const leaveId = 'b3000000-0000-4000-8000-000000000001';
        await pool.execute('UPDATE wfh_requests SET payload=JSON_OBJECT() WHERE id=?', [wfhId]);
        await pool.execute('UPDATE leave_requests SET payload=JSON_OBJECT() WHERE id=?', [leaveId]);
        try {
            const wfhRequest = (await repo.requests('wfh')).find(request => request.id === wfhId);
            const leaveRequest = (await repo.requests('leave')).find(request => request.id === leaveId);
            expect(wfhRequest).toMatchObject({
                id: wfhId,
                employeeId: eid,
                state: 'approved',
                wfhDate: '2026-09-03',
                divisionId: division,
            });
            expect(leaveRequest).toMatchObject({
                id: leaveId,
                employeeId: eid,
                state: 'approved',
                startDate: '2026-09-10',
                endDate: '2026-09-10',
                requestedMinutes: 420,
            });
        }
        finally {
            await pool.execute('UPDATE wfh_requests SET payload=NULL WHERE id=?', [wfhId]);
            await pool.execute('UPDATE leave_requests SET payload=NULL WHERE id=?', [leaveId]);
        }
    });
    it('blocks new Annual Leave while preserving decisions on previously submitted requests', async () => {
        const date = '2026-10-25';
        const input = { ...leave(date), leaveType: 'annual' };
        expect(await self.save('leave', input)).toMatchObject({ status: 'validation_failure', focusField: 'leaveType' });

        const id = randomUUID();
        await pool.execute(
            "INSERT INTO leave_requests(id,employee_id,leave_type_id,start_date,end_date,portion,requested_minutes,reason,status) SELECT ?,?,id,?,?,'full_day',420,?,'submitted' FROM leave_types WHERE type_key='annual'",
            [id, eid, date, date, input.reason],
        );
        const balance = (await repo.balances(eid, 2026)).find(row => row.type_key === 'annual')!;
        await repo.adjustBalance(String(balance.id), 420, 0);

        expect(data(await self.get('leave', id))).toMatchObject({ leaveType: 'annual', state: 'pending' });
        expect(data(await admin.transition('leave', id, 'approved'))).toMatchObject({ leaveType: 'annual', state: 'approved' });
        expect((await repo.balances(eid, 2026)).find(row => row.type_key === 'annual')).toMatchObject({
            reserved_minutes: balance.reserved_minutes,
            used_minutes: Number(balance.used_minutes) + 420,
        });
    });
    it('reserves, consumes and releases exactly one half day of leave', async () => {
        const before = (await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!;
        const r = data(await self.save('leave', leave('2026-10-06', 'half_day')));
        expect(r.requestedMinutes).toBe(210);
        data(await self.transition('leave', r.id, 'submit'));
        expect(Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.reserved_minutes) - Number(before.reserved_minutes)).toBe(210);
        const decisions = await Promise.all([review.transition('leave', r.id, 'approved'), review.transition('leave', r.id, 'approved')]);
        expect(decisions.map(r => r.status).sort()).toEqual(['conflict', 'success']);
        const balance = (await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!;
        expect(Number(balance.used_minutes) - Number(before.used_minutes)).toBe(210);
        expect(balance.reserved_minutes).toBe(before.reserved_minutes);
        const day = data(await new AttendanceApplication(self).day(eid, '2026-10-06'));
        expect(day.requiredActiveMinutes).toBe(210);
        expect(day.state).toBe('half_day_leave');
    });
    it('lets HR approve a shorter leave range while preserving the request', async () => {
        const balanceBefore = (await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!;
        const requested = data(await self.save('leave', {
            ...leave('2026-10-19'), endDate: '2026-10-22'
        }));
        expect(requested.requestedMinutes).toBe(1680);
        data(await self.transition('leave', requested.id, 'submit'));
        expect((await admin.transition(
            'leave', requested.id, 'approved', null, false, undefined,
            { startDate: '2026-10-19', endDate: '2026-10-21' }
        )).status).toBe('validation_failure');
        const approved = data(await admin.transition(
            'leave', requested.id, 'approved', 'Operational coverage is required on Thursday.', false, undefined,
            { startDate: '2026-10-19', endDate: '2026-10-21' }
        ));
        expect(approved).toMatchObject({
            startDate: '2026-10-19', endDate: '2026-10-22', requestedMinutes: 1680,
            approved: { startDate: '2026-10-19', endDate: '2026-10-21', totalDays: 3, minutes: 1260 }
        });
        const balanceAfter = (await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!;
        expect(Number(balanceAfter.used_minutes) - Number(balanceBefore.used_minutes)).toBe(1260);
        expect(balanceAfter.reserved_minutes).toBe(balanceBefore.reserved_minutes);
        const attendance = new AttendanceApplication(admin);
        expect(data(await attendance.day(eid, '2026-10-21')).state).toBe('approved_leave');
        expect(data(await attendance.day(eid, '2026-10-22')).state).toBe('missing_timesheet');
        const views = new BackendHrViews(admin, attendance, new HolidayApplication(admin), new EvaluationApplication(admin));
        expect(data(await views.listRequests(hr.userId, 'leave')).find(row => row.id === requested.id)).toMatchObject({
            requestedDays: 4, approvedDays: 3
        });
    });
    it('lets only a Super Administrator add an audited leave entitlement', async () => {
        const before = Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.entitled_minutes);
        const superRequests = new RequestApplication(repo, async () => superAdmin, () => now);
        const views = new BackendHrViews(superRequests, new AttendanceApplication(superRequests), new HolidayApplication(superRequests), new EvaluationApplication(superRequests));
        const options = data(await views.getLeaveBalanceFormOptions(superAdmin.userId));
        expect(options.employees.some(item => item.id === eid)).toBe(true);
        expect(options.leaveTypes.some(item => item.value === 'annual')).toBe(false);
        expect(options.leaveTypes).toContainEqual({ value: 'earned', label: 'Earned Leave' });
        expect((await views.addLeaveBalance({
            userId: superAdmin.userId, employeeId: eid, leaveType: 'annual', year: 2026, days: 1, reason: 'Retired type',
        })).status).toBe('validation_failure');
        const added = data(await views.addLeaveBalance({
            userId: superAdmin.userId, employeeId: eid, leaveType: 'earned', year: 2026, days: 2.5, reason: 'Approved earned entitlement top-up',
        }));
        expect(added.entitledDays).toBe((before + 1050) / 420);
        expect(Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.entitled_minutes)).toBe(before + 1050);
        expect(await repo.rows("SELECT reason FROM audit_events WHERE action='leave.balance.added' AND JSON_UNQUOTE(JSON_EXTRACT(scope_json,'$.employeeId'))=? AND JSON_UNQUOTE(JSON_EXTRACT(scope_json,'$.leaveType'))='earned'", [eid])).toContainEqual({ reason: 'Approved earned entitlement top-up' });
        const hrViews = new BackendHrViews(admin, new AttendanceApplication(admin), new HolidayApplication(admin), new EvaluationApplication(admin));
        expect((await hrViews.addLeaveBalance({ userId: hr.userId, employeeId: eid, leaveType: 'earned', year: 2026, days: 1, reason: 'Not authorized' })).status).toBe('not_found');
    });
    it('rejects overlaps, invalid dates and division assignments', async () => {
        const r = data(await self.save('leave', leave('2026-10-05')));
        expect((await self.transition('leave', r.id, 'submit')).status).toBe('validation_failure');
        expect((await self.save('wfh', wfh('not-a-date'))).status).toBe('validation_failure');
        expect((await self.save('wfh', { ...wfh('2026-10-07'), divisionId: randomUUID() })).status).toBe('validation_failure');
    });
    it('HR overrides require a reason and retain history', async () => {
        const r = data(await self.save('wfh', wfh('2026-10-07')));
        data(await self.transition('wfh', r.id, 'submit'));
        data(await review.transition('wfh', r.id, 'rejected', 'Not available'));
        expect((await admin.transition('wfh', r.id, 'approved', null, true)).status).toBe('validation_failure');
        data(await admin.transition('wfh', r.id, 'approved', 'Coverage confirmed', true));
        const history = await repo.history('wfh', r.id);
        expect(history).toHaveLength(4);
        await expect(pool.execute('DELETE FROM hr_workflow_history WHERE resource_id=?', [r.id])).rejects.toThrow();
    });
    // Sunday–Thursday are scheduled days; Friday/Saturday cannot exercise leave debits.
    it('concurrent submissions cannot overspend a balance', async () => {
        const before = (await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!;
        await pool.execute('UPDATE leave_balances SET entitled_minutes=used_minutes+reserved_minutes+420 WHERE id=?', [String(before.id)]);
        const a = data(await self.save('leave', leave('2026-10-08'))), b = data(await self.save('leave', leave('2026-10-11')));
        const results = await Promise.all([self.transition('leave', a.id, 'submit'), self.transition('leave', b.id, 'submit')]);
        expect(results.map(r => r.status).sort()).toEqual(['success', 'validation_failure']);
        for (const r of [a, b]) {
            const current = await repo.request('leave', r.id);
            if (current?.state === 'pending')
                data(await self.transition('leave', r.id, 'cancel'));
        }
        await pool.execute('UPDATE leave_balances SET entitled_minutes=8400 WHERE id=?', [String(before.id)]);
    });
    it('company holidays remove missing-time requirements and reduce active weekly capacity', async () => {
        const holidays = new HolidayApplication(admin);
        data(await holidays.save({
            name: 'Company holiday', scope: 'company', divisionId: null, date: '2026-10-11', weekday: null, isActive: true
        }));
        const attendance = new AttendanceApplication(self);
        expect(data(await attendance.day(eid, '2026-10-11'))).toMatchObject({ state: 'holiday', requiredActiveMinutes: 0 });
        const week = data(await attendance.workload(eid, '2026-10-05'));
        expect(week.capacityMinutes).toBe(1470);
        expect(week.actualActiveMinutes).toBe(0);
    });
    it('weekly calendar changes are effective dated and preserve verified dates', async () => {
        const holidays = new HolidayApplication(admin);
        expect((await holidays.save({
            name: 'Old holiday', scope: 'company', divisionId: null, date: '2026-08-15', weekday: null, isActive: true
        })).status).toBe('conflict');
        data(await holidays.save({
            name: 'Weekly Thursday', scope: 'weekly', divisionId: null, date: null, weekday: 4, isActive: true, effectiveFrom: '2026-11-01', effectiveTo: '2026-11-30'
        }));
        const attendance = new AttendanceApplication(self);
        expect(data(await attendance.day(eid, '2026-11-05'))).toMatchObject({ state: 'weekly_off', requiredActiveMinutes: 0 });
        expect(data(await attendance.day(eid, '2026-10-08')).requiredActiveMinutes).toBe(420);
    });
    it('workload plans remain separate from active capacity and use configurable warnings', async () => {
        const attendance = new AttendanceApplication(admin), planning = new WorkloadPlanning(attendance);
        data(await planning.save({
            employeeId: eid, divisionId: division, projectId: null, weekStartDate: '2026-10-12', plannedMinutes: 2200
        }));
        let week = data(await attendance.workload(eid, '2026-10-12'));
        expect(week.capacityMinutes).toBe(2100);
        expect(week.plannedMinutes).toBe(2200);
        expect(week.actualActiveMinutes).toBe(0);
        expect(week.warning).toBe('overallocated');
        data(await planning.settings(80, 110));
        week = data(await attendance.workload(eid, '2026-10-12'));
        expect(week.warning).toBeNull();
        expect(data(await planning.calendar(eid, '2026-10-12')).days).toHaveLength(7);
    });
    it('information requests can be corrected and resubmitted without double reservation', async () => {
        const r = data(await self.save('leave', leave('2026-10-13')));
        data(await self.transition('leave', r.id, 'submit'));
        const info = data(await review.transition('leave', r.id, 'information_requested', 'Clarify the reason'));
        const before = Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.reserved_minutes);
        const draft = data(await self.save('leave', { ...leave('2026-10-13'), reason: 'Clarified' }, r.id, info.version));
        expect(Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.reserved_minutes)).toBe(before - 420);
        data(await self.transition('leave', draft.id, 'submit'));
        expect(Number((await repo.balances(eid, 2026)).find(row => row.type_key === 'earned')!.reserved_minutes)).toBe(before);
        data(await self.transition('leave', draft.id, 'cancel'));
    });
    it('full-day leave is exempt and absence/duty remains distinct from missing time', async () => {
        const r = data(await self.save('leave', leave('2026-10-14')));
        data(await self.transition('leave', r.id, 'submit'));
        data(await review.transition('leave', r.id, 'approved'));
        const attendance = new AttendanceApplication(admin);
        expect(data(await attendance.day(eid, '2026-10-14'))).toMatchObject({ state: 'approved_leave', requiredActiveMinutes: 0 });
        data(await attendance.duty(eid, '2026-10-15', 'training_duty', 'Approved training'));
        expect(data(await attendance.day(eid, '2026-10-15')).state).toBe('training_duty');
        data(await attendance.duty(eid, '2026-10-18', 'absent', 'Confirmed absence'));
        expect(data(await attendance.day(eid, '2026-10-18')).state).toBe('absent');
    });
    it('an audit failure rolls back a request and its workflow history', async () => {
        const failing = new HrRepository(pool);
        failing.transaction = work => repo.transaction(tx => {
            tx.record = async () => {
                throw new Error('Injected audit outage');
            };
            return work(tx);
        });
        const app = new RequestApplication(failing, async () => employee, () => now);
        expect((await app.save('wfh', wfh('2026-10-19'))).status).toBe('error');
        expect((await repo.requests('wfh')).some(r => 'wfhDate' in r && r.wfhDate === '2026-10-19')).toBe(false);
    });
    it('publication protects reviewer content and preserves weighted results', async () => {
        const hrEval = new EvaluationApplication(admin), selfEval = new EvaluationApplication(self), leadEval = new EvaluationApplication(review);
        const period = data(await hrEval.createPeriod({
            name: 'October review', type: 'monthly', startDate: '2026-10-05', endDate: '2026-10-09', dueDate: '2026-10-15', weightingVersion: 1, isOpen: true
        }));
        const e = data(await hrEval.assign(period.id, eid, leadId));
        expect(e.facts.requiredActiveMinutes).toBe(1470);
        const selfInput = {
            achievements: 'Delivered', completedProjects: 'CRM', challenges: 'Scheduling', skills: 'Testing', trainingNeeds: 'Security', goals: 'Reliable delivery', supportRequired: 'Review time', submittedAt: null
        };
        const competing = await Promise.all([selfEval.change(e.id, 'save_self', selfInput, e.version), selfEval.change(e.id, 'save_self', selfInput, e.version)]);
        expect(competing.map(r => r.status).sort()).toEqual(['conflict', 'success']);
        data(await selfEval.change(e.id, 'submit_self'));
        const scores = AREAS.map(area => ({ area, score: 4, comment: 'Observed evidence', competencies: COMPETENCIES[area].map(key => ({ area: key, score: 4, comment: 'Observed evidence' })) }));
        data(await leadEval.change(e.id, 'save_scores', { scores: scores.map(s => ({ ...s, competencies: [] })), summary: 'Incomplete evidence' }, data(await leadEval.get(e.id)).version));
        expect((await leadEval.change(e.id, 'submit_review')).status).toBe('validation_failure');
        data(await leadEval.change(e.id, 'save_scores', { scores, summary: 'Solid delivery' }, data(await leadEval.get(e.id)).version));
        expect(data(await selfEval.get(e.id)).reviewerScores).toBe('restricted');
        expect(data(await selfEval.get(e.id)).weightedScore).toBe('restricted');
        data(await leadEval.change(e.id, 'submit_review'));
        const results = await Promise.all([hrEval.change(e.id, 'publish'), hrEval.change(e.id, 'publish')]);
        expect(results.map(r => r.status).sort()).toEqual(['conflict', 'success']);
        expect(data(await selfEval.get(e.id)).weightedScore).toBe(4);
        data(await hrEval.versionWeights({ version: 2, effectiveFrom: '2026-11-01', weights: { ...DEFAULT_WEIGHTS, task_completion: 25, work_quality: 30 } }));
        expect(data(await selfEval.get(e.id)).weightingVersion).toBe(1);
        expect((await leadEval.change(e.id, 'save_scores', { scores, summary: 'Changed' })).status).toBe('conflict');
    });
    it('private evaluation reads are denied without the separate grant', async () => {
        const noGrant = new EvaluationApplication(new RequestApplication(repo, async () => ({ ...hr, permissions: new Set(['organization.government.view']) }), () => now));
        expect(data(await noGrant.list())).toHaveLength(0);
    });
    it('HR view models reconcile attendance and cannot impersonate a different user', async () => {
        const views = new BackendHrViews(admin, new AttendanceApplication(admin), new HolidayApplication(admin), new EvaluationApplication(admin));
        const attendance = data(await views.getAttendance(hr.userId, '2026-10-05', '2026-10-09'));
        expect(attendance.rows.find(r => r.employee.id === eid)?.days.reduce((n, d) => n + d.requiredActive.minutes, 0)).toBe(1470);
        expect((await views.getAttendance(employee.userId, '2026-10-05', '2026-10-09')).status).toBe('not_found');
        const requests = data(await views.listRequests(hr.userId, 'wfh'));
        expect(requests.some(r => r.state === 'approved')).toBe(true);
        expect(data(await views.listEvaluations(hr.userId)).some(r => r.state === 'published')).toBe(true);
    });
    it('invalid reviewer assignment rolls back a combined period creation', async () => {
        const views = new BackendHrViews(admin, new AttendanceApplication(admin), new HolidayApplication(admin), new EvaluationApplication(admin));
        const before = (await repo.periods()).length;
        const r = await views.createEvaluationPeriod(hr.userId, {
            name: 'Invalid assignment', type: 'monthly', startDate: '2026-11-01', endDate: '2026-11-30', dueDate: '2026-12-05', employeeIds: [eid], reviewerByEmployeeId: { [eid]: randomUUID() }
        });
        expect(r.status).toBe('not_found');
        expect(await repo.periods()).toHaveLength(before);
    });
    it('request mutations redact attachment metadata as well as reads', async () => {
        const created = data(await self.save('wfh', wfh('2026-11-02')));
        expect(created.attachmentIds).toBe('restricted');
        expect(data(await self.transition('wfh', created.id, 'submit')).attachmentIds).toBe('restricted');
        expect(data(await review.transition('wfh', created.id, 'approved')).attachmentIds).toBe('restricted');
    });
    it('draft time cannot establish a duty location or active attendance', async () => {
        const id = randomUUID();
        await pool.execute(`INSERT INTO time_entries(id,employee_id,work_date,division_id,policy_version_id,timezone,entry_method,source,idempotency_key,work_location,active_minutes,work_description,completed_work,status,created_by_user_id)
            VALUES(?,?,?,?,?,'Asia/Dhaka','manual_duration','manual',?,'official_travel',60,'Draft travel','', 'draft',?)`,
            [id, eid, '2026-11-03', division, '60000000-0000-4000-8000-000000000001', `hr-test:${id}`, employee.userId]);
        const day = data(await new AttendanceApplication(self).day(eid, '2026-11-03'));
        expect(day).toMatchObject({ state: 'missing_timesheet', activeMinutes: 0, workLocation: null });
    });
    it('a closed evaluation period prevents self edits and can be reopened', async () => {
        const app = new EvaluationApplication(admin);
        const period = data(await app.createPeriod({ name: 'November review', type: 'probation', startDate: '2026-11-02', endDate: '2026-11-06', dueDate: '2026-11-10', weightingVersion: 2, isOpen: true }));
        const e = data(await app.assign(period.id, eid, leadId));
        data(await app.setPeriodOpen(period.id, false));
        expect((await new EvaluationApplication(self).change(e.id, 'save_self', {}, e.version)).status).toBe('conflict');
        expect(data(await app.setPeriodOpen(period.id, true)).isOpen).toBe(true);
    });
    it('routes WFH approval and the evaluation reviewer through the effective department appointment', async () => {
        /*
         * `OH-BE-0301`, `OH-BE-0304`. The seeded hierarchy places EMP-001 in
         * PowerInAI Technical, led by TL-001. Appointing somebody else from
         * today must move the decision with it — while
         * `employee_division_assignments.lead_employee_id` keeps saying TL-001,
         * because it is frozen. That gap is the whole point: if the workflow
         * still read the column, this test would pass for the wrong reason.
         */
        now = '2026-09-02T03:00:00Z';
        /* A lead must be an active employee assigned to the department's own
           division, so the appointee is placed there first — the same order an
           administrator would work in. */
        await pool.execute(
            `INSERT INTO employee_division_assignments(id,employee_id,division_id,department_id,effective_from,
               allocation_percent_basis_points,expected_weekly_minutes,is_primary,is_active)
             VALUES(?,?,?,?,?,?,?,FALSE,TRUE)`,
            [randomUUID(), appointedLeadId, division, TECHNICAL_DEPARTMENT, '2026-01-01', 5000, 2100],
        );
        const appointment = await new MysqlDepartmentRepository(pool).appointLead(
            {
                id: randomUUID(),
                departmentId: TECHNICAL_DEPARTMENT,
                leadEmployeeId: appointedLeadId,
                effectiveFrom: '2026-09-02',
                reason: 'Phase B3 routing test',
            },
            appointedLead.userId,
        );
        expect(appointment.status).toBe('appointed');

        const [legacy] = await pool.query<RowDataPacket[]>(
            'SELECT lead_employee_id FROM employee_division_assignments WHERE employee_id=? AND is_primary=TRUE LIMIT 1',
            [eid],
        );
        expect(String(legacy[0].lead_employee_id)).toBe(leadId);

        const request = data(await self.save('wfh', wfh('2026-09-24')));
        data(await self.transition('wfh', request.id, 'submit'));

        /*
         * The previous lead no longer decides — and cannot even see the
         * request, because they no longer reach the employee on its date. The
         * answer is therefore the not-found-equivalent one rather than a
         * denial, which would confirm that the request exists.
         */
        const refused = await review.transition('wfh', request.id, 'approved', 'Fine by me');
        expect(refused.status).toBe('not_found');

        /* The appointed lead does. */
        const appointedReview = new RequestApplication(repo, async () => appointedLead, () => now);
        expect(data(await appointedReview.transition('wfh', request.id, 'approved', 'Approved')).state).toBe('approved');

        /* The same resolution decides the evaluation reviewer default. */
        const evaluations = new EvaluationApplication(admin);
        const period = data(await evaluations.createPeriod({
            /* After the weighting version this suite made effective, and after
               the appointment, so the reviewer resolves on the period end. */
            name: 'B3 review', type: 'probation', startDate: '2026-11-16', endDate: '2026-11-20',
            dueDate: '2026-11-27', weightingVersion: 2, isOpen: true,
        }));
        const staleReviewer = await evaluations.assign(period.id, eid, leadId);
        expect(staleReviewer.status).toBe('validation_failure');
        expect(data(await evaluations.assign(period.id, eid, appointedLeadId)).employeeId).toBe(eid);
    });

    it('scheduled detection is repeatable without duplicate notifications or leave/holiday missing exceptions', async () => {
        now = '2026-10-10T03:00:00Z';
        const jobs = new HrJobs(new AttendanceApplication(admin));
        data(await jobs.run('2026-10-05', '2026-10-09'));
        const [before] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) n FROM notifications');
        data(await jobs.run('2026-10-05', '2026-10-09'));
        const [after] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) n FROM notifications');
        expect(after[0].n).toBe(before[0].n);
        const [holiday] = await pool.query<RowDataPacket[]>("SELECT * FROM hr_jobs WHERE employee_id=? AND job_key LIKE 'exception:%2026-10-09:missing'", [eid]);
        expect(holiday).toHaveLength(0);
    });
});
