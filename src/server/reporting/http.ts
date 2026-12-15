import { z } from 'zod';
import { randomUUID } from 'node:crypto';
import { AuditWriter, MysqlAuditSink } from '@/server/audit/writer';
import { resultResponse } from '@/server/time/http';
import { invalid } from '@/server/time/validation';
import type { createReportingServices } from './composition';
import { preview } from './adapters';
import { getTeamSummary } from './team-summary';
import { teamSummaryWorkbook } from './team-summary-excel';
import { getTaskReport } from './task-report';
import { taskReportWorkbook } from './task-report-excel';
import { hasPermission } from '@/server/authorization/policy';
import { mediaTypes } from './formats';
const command = z.discriminatedUnion('operation', [
    z.object({ operation: z.literal('report.run'), reportKey: z.string().max(100), query: z.record(z.string(), z.unknown()) }).strict(),
    z.object({ operation: z.literal('team-summary.run'), query: z.unknown(), excel: z.boolean().optional() }).strict(),
    z.object({ operation: z.literal('task-report.export'), query: z.record(z.string(), z.string()) }).strict(),
    z.object({ operation: z.literal('export.request'), input: z.unknown() }).strict(),
    z.object({ operation: z.literal('export.transition'), id: z.uuid(), action: z.enum(['cancel', 'retry', 'delete']) }).strict(),
    z.object({ operation: z.literal('finance.change'), kind: z.enum(['rate', 'billable', 'budget', 'payroll']), input: z.unknown() }).strict(),
    z.object({ operation: z.literal('client.reporting'), method: z.enum(['listReports','getReport','runReport','requestExport','listExports','advanceExport','retryExport']), userId: z.string().min(1).max(36), args: z.array(z.unknown()).max(2) }).strict(),
    z.object({ operation: z.literal('client.finance'), method: z.enum(['listPeriods','getDashboard','getHours','getOvertime','getCostAnalysis','getBillableAnalysis','getPayrollSummary','previewReport','requestExport','listExports']), userId: z.string().min(1).max(36), args: z.array(z.unknown()).max(2) }).strict(),
]);
export async function handleReportingMutation(request: Request, factory: () => ReturnType<typeof createReportingServices>, origin: string) {
    if (request.headers.get('origin') !== new URL(origin).origin)
        return resultResponse({ status: 'permission_denied', code: 'FORBIDDEN', message: 'The request origin is not allowed.' });
    try {
        const body = await request.text();
        if (Buffer.byteLength(body) > 100000)
            return resultResponse(invalid('request', 'Reduce the request size.'));
        let raw: unknown;
        try {
            raw = JSON.parse(body);
        }
        catch {
            return resultResponse(invalid('request', 'Send valid JSON.'));
        }
        const parsed = command.safeParse(raw);
        if (!parsed.success)
            return resultResponse(invalid('request', parsed.error.issues[0].message));
        const c = parsed.data, s = factory();
        switch (c.operation) {
            case 'team-summary.run': {
                const result = await getTeamSummary(s.reports, c.query);
                if (result.status !== 'success' || !c.excel) return resultResponse(result);
                const report = result.data;
                const workbook = await teamSummaryWorkbook(report);
                const actor = await s.reports.actor();
                if (!actor?.roles.includes('super_admin'))
                    return resultResponse({ status: 'permission_denied', code: 'FORBIDDEN', message: 'You cannot perform this operation.' });
                await new AuditWriter(new MysqlAuditSink(s.reports.requests.repository.pool)).append({
                    actorUserId: actor.userId, action: 'export.team_summary', resourceType: 'report',
                    correlationId: randomUUID(), scope: { range: report.range, format: 'excel', rowCount: report.rows.length },
                });
                return new Response(workbook, {
                    headers: { 'Content-Type': mediaTypes.excel, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
                        'Content-Disposition': `attachment; filename="team-summary-${report.range.from}-${report.range.to}.xlsx"` },
                });
            }
            case 'task-report.export': {
                // The page number belongs to the screen; an export always holds every matching task.
                const { page: _page, ...filters } = c.query;
                void _page;
                // Viewing the report needs an HR or Super Administrator role (checked inside
                // getTaskReport); exporting it additionally needs the export capability.
                const actor = await s.reports.actor();
                if (!actor || !hasPermission(actor, 'report.export'))
                    return resultResponse({ status: 'permission_denied', code: 'FORBIDDEN', message: 'You cannot perform this operation.' });
                const result = await getTaskReport(s.reports, filters, { allRows: true });
                if (result.status !== 'success') return resultResponse(result);
                const report = result.data;
                const workbook = await taskReportWorkbook(report, filters, s.reports.requests.now());
                await new AuditWriter(new MysqlAuditSink(s.reports.requests.repository.pool)).append({
                    actorUserId: actor.userId, action: 'export.task_report', resourceType: 'report',
                    correlationId: randomUUID(), scope: { range: report.range, format: 'excel', rowCount: report.rows.length,
                        filters: { title: filters.title ?? null, assigneeId: filters.assigneeId ?? null, projectId: filters.projectId ?? null, clientId: filters.clientId ?? null } },
                });
                return new Response(workbook, {
                    headers: { 'Content-Type': mediaTypes.excel, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff',
                        'Content-Disposition': `attachment; filename="task-report-${report.range.from}-${report.range.to}.xlsx"` },
                });
            }
            case 'report.run': {
                const result = await s.reports.run(c.reportKey, c.query);
                return resultResponse(result.status === 'success' ? { status: 'success', data: preview(result.data) } : result);
            }
            case 'export.request': return resultResponse(await s.exports.request(c.input));
            case 'export.transition': return resultResponse(await s.exports.transition(c.id, c.action));
            case 'finance.change': return resultResponse(await s.finance.change(c.kind, c.input));
            case 'client.reporting': return resultResponse(await Reflect.apply(Reflect.get(s.reporting,c.method),s.reporting,[c.userId,...c.args]));
            case 'client.finance': return resultResponse(await Reflect.apply(Reflect.get(s.financeViews,c.method),s.financeViews,[c.userId,...c.args]));
        }
    }
    catch {
        return resultResponse({ status: 'error', code: 'DEPENDENCY_FAILED', message: 'The operation could not be completed.', retryable: true });
    }
}
