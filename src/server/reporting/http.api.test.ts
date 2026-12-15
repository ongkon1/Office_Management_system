import { describe, it, expect, vi } from 'vitest';
import { handleReportingMutation } from './http';
const origin = 'http://localhost:3000';
describe('reporting HTTP boundary', () => {
    it('rejects a foreign origin before constructing services', async () => { const factory = vi.fn(); const r = await handleReportingMutation(new Request(origin, { method: 'POST', headers: { origin: 'https://evil.invalid' }, body: '{}' }), factory, origin); expect(r.status).toBe(403); expect(factory).not.toHaveBeenCalled(); });
    it('rejects worker advancement and unknown request fields', async () => { for (const body of [{ operation: 'export.process', id: 'guess' }, { operation: 'report.run', reportKey: 'employee-hours', query: {}, userId: 'impersonated' }]) {
        const factory = vi.fn();
        const r = await handleReportingMutation(new Request(origin, { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), factory, origin);
        expect(r.status).toBe(400);
        expect(factory).not.toHaveBeenCalled();
    } });
    it('returns private safe errors for dependency failures', async () => { const r = await handleReportingMutation(new Request(origin, { method: 'POST', headers: { origin }, body: JSON.stringify({ operation: 'report.run', reportKey: 'employee-hours', query: {} }) }), () => { throw new Error('database password secret'); }, origin); expect(await r.text()).not.toContain('password'); expect(r.headers.get('cache-control')).toContain('no-store'); });
    it('refuses a task report export without the export capability before reading any task', async () => {
        const actor = vi.fn().mockResolvedValue({ userId: 'user-1', roles: ['management'], permissions: new Set(['report.hr.read']) });
        const pool = { getConnection: vi.fn() };
        const response = await handleReportingMutation(new Request(origin, { method: 'POST', headers: { origin }, body: JSON.stringify({ operation: 'task-report.export', query: {} }) }),
            () => ({ reports: { actor, requests: { repository: { pool } } } } as never), origin);
        expect(response.status).toBe(403);
        expect(pool.getConnection).not.toHaveBeenCalled();
    });
    it('rejects a task report export carrying unknown fields or non-text filters', async () => {
        for (const body of [{ operation: 'task-report.export', query: {}, userId: 'impersonated' }, { operation: 'task-report.export', query: { assigneeId: ['a', 'b'] } }]) {
            const factory = vi.fn();
            const response = await handleReportingMutation(new Request(origin, { method: 'POST', headers: { origin }, body: JSON.stringify(body) }), factory, origin);
            expect(response.status).toBe(400);
            expect(factory).not.toHaveBeenCalled();
        }
    });
    it('forwards only allowlisted browser view methods to the authenticated service',async()=>{const listPeriods=vi.fn().mockResolvedValue({status:'success',data:[]});const response=await handleReportingMutation(new Request(origin,{method:'POST',headers:{origin},body:JSON.stringify({operation:'client.finance',method:'listPeriods',userId:'user-1',args:[]})}),()=>({financeViews:{listPeriods}} as never),origin);expect(response.status).toBe(200);expect(listPeriods).toHaveBeenCalledWith('user-1');});
});
