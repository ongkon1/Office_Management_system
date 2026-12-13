'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { PeriodVerificationWorkspace } from '@/features/hr/verification';
import { AdminTimesheets } from '@/features/hr/admin-timesheets';
import { useSession } from '@/features/access/session-provider';
import { LinkButton } from '@/components/ui/button';

function Workspace() {
  const params = useSearchParams();
  const period = params.get('period');
  const { user } = useSession();
  const canBrowse = user?.roles.some(role => role === 'super_admin' || role === 'hr_manager');
  if (canBrowse && !period && params.get('view') !== 'verification') return <AdminTimesheets />;
  return <PeriodVerificationWorkspace periodId={period ?? undefined} browseLink={canBrowse ? <LinkButton href="/hr/timesheets">All employee timesheets</LinkButton> : undefined} />;
}

export default function HrTimesheetsPage() {
  return (
    <Suspense fallback={null}>
      <Workspace />
    </Suspense>
  );
}
