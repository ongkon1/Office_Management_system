import { describe, expect, it, vi } from 'vitest';
import { handleTimeMutation } from './http';
import { businessToday } from '@/lib/business-date';
import { addDays } from '@/lib/format';
import type { createTimeServices } from './composition';
const origin = 'http://localhost:3000';
const request = (body: string, source = origin) => new Request(`${origin}/api/time`, { method: 'POST', headers: { origin: source, 'content-type': 'application/json' }, body });
describe('Phase 4 HTTP boundary', () => {
    it('rejects future completion logs and forwards earlier work dates unchanged', async () => {
        const createWorkLog = vi.fn().mockResolvedValue({ status: 'success', data: {} });
        const services = vi.fn(() => ({ timesheets: { createWorkLog } } as unknown as ReturnType<typeof createTimeServices>));
        const today = businessToday();
        const input = {
            employeeId: 'employee', divisionId: 'division', projectId: 'project', taskId: 'task',
            durationMinutes: 90, workLocation: 'office', workDescription: 'Final work', completedWork: 'Done',
            supportingLink: null, attachmentIds: [], overtimeReason: null, criticalExplanation: null,
            source: 'manual', idempotencyKey: 'completion-work-log',
        };
        const submit = (workDate: string) => handleTimeMutation(
            request(JSON.stringify({ operation: 'task.completion-log', input: { ...input, workDate } })), services, origin,
        );
        const future = await submit(addDays(today, 1));
        expect(future.status).toBe(400);
        expect(await future.json()).toMatchObject({ focusField: 'workDate' });
        expect(services).not.toHaveBeenCalled();
        const previous = addDays(today, -1);
        expect((await submit(previous)).status).toBe(200);
        expect(createWorkLog).toHaveBeenCalledWith({ ...input, workDate: previous });
    });
    it('rejects cross-origin mutations before constructing database services', async () => { const services = vi.fn(); const r = await handleTimeMutation(request('{}', 'https://other.invalid'), services, origin); expect(r.status).toBe(403); expect(services).not.toHaveBeenCalled(); });
    it('returns field guidance for malformed and invalid JSON', async () => { for (const body of ['{', '{"operation":"unknown"}', '{"operation":"create","input":"invalid"}']) {
        const r = await handleTimeMutation(request(body), vi.fn(), origin);
        expect(r.status).toBe(400);
        const result = await r.json();
        expect(result.fieldErrors[0].guidance).toBeTruthy();
    } });
    it('requires explicit optimistic version on updates', async () => { const r = await handleTimeMutation(request(JSON.stringify({ operation: 'update', id: 'entry', input: {} })), vi.fn(), origin); expect(r.status).toBe(400); });
    it('preserves locked conflicts and forbids response caching', async () => { const services = () => ({ timesheets: { deleteWorkLog: async () => ({ status: 'conflict', code: 'PERIOD_LOCKED', message: 'Locked.', guidance: 'Request an amendment.' }) } } as unknown as ReturnType<typeof createTimeServices>); const r = await handleTimeMutation(request(JSON.stringify({ operation: 'delete', id: 'log', expectedVersion: 1 })), services, origin); expect(r.status).toBe(409); expect(r.headers.get('cache-control')).toBe('private, no-store'); });
    it('maps dependency failures to safe values without database details', async () => { const services = () => { throw new Error('secret database password'); }; const r = await handleTimeMutation(request(JSON.stringify({ operation: 'delete', id: 'log', expectedVersion: 1 })), services, origin); expect(r.status).toBe(503); expect(await r.text()).not.toContain('password'); });
});

describe('MBE-0202 retired HTTP contract', () => {
    it.each(['timer.start', 'timer.stop', 'timer.cancel'])('returns 410 for %s without touching database services', async operation => {
        const services = vi.fn(); const response = await handleTimeMutation(request(JSON.stringify({ operation })), services, origin);
        expect(response.status).toBe(410); expect(response.headers.get('Time-Contract-Version')).toBe('2');
        expect(await response.json()).toMatchObject({ code: 'OPERATION_RETIRED', retryable: false }); expect(services).not.toHaveBeenCalled();
    });
    it.each(['startTime', 'endTime', 'entryMethod', 'activeMinutes'])('rejects legacy field %s instead of silently stripping it', async field => {
        const services = vi.fn(); const response = await handleTimeMutation(request(JSON.stringify({ operation: 'create', input: { [field]: null } })), services, origin);
        expect(response.status).toBe(410); expect(services).not.toHaveBeenCalled();
    });
});
