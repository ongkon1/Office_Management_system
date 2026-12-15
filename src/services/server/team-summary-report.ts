import type { TeamSummaryOptions, TeamSummaryQuery, TeamSummaryReport } from '@/contracts/team-summary-report';
import { serverGet, serverPost } from './http';

export const teamSummaryOptions = () => serverGet<TeamSummaryOptions>('/api/reporting', { view: 'team-summary-options' });
export const runTeamSummary = (query: TeamSummaryQuery) =>
  serverPost<TeamSummaryReport>('/api/reporting', { operation: 'team-summary.run', query });

export async function downloadTeamSummary(query: TeamSummaryQuery) {
  const response = await fetch('/api/reporting', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation: 'team-summary.run', query, excel: true }),
  });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('spreadsheetml')) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.message ?? 'Excel export could not be generated. Try again.');
  }
  return response.blob();
}
