'use client';

import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/feedback/card';
import { Alert } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { Field } from '@/components/forms/field';
import { Input } from '@/components/forms/inputs';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { MAX_CLIENT_LIMIT_MINUTES, canManageClients, type ClientDirectoryCommand, type DirectoryClient } from '@/contracts/clients';
import { useSession } from '@/features/access/session-provider';
import { formatDuration } from '@/lib/format';
import { useAsync } from '@/lib/use-async';
import { clientDirectory } from '@/services/server/clients';

type Editor = { action: 'create' } | { action: 'rename' | 'setActive' | 'setHourLimits'; client: DirectoryClient };

function readHourLimit(value: FormDataEntryValue | null) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  const match = /^(\d+)(?::([0-5]\d))?$/.exec(text);
  if (!match) return undefined;
  const minutes = Number(match[1]) * 60 + Number(match[2] ?? 0);
  return Number.isSafeInteger(minutes) && minutes <= MAX_CLIENT_LIMIT_MINUTES ? minutes : undefined;
}

const limitLabel = (minutes: number | null) => minutes === null ? 'No limit' : formatDuration(minutes);

export default function ClientDirectoryPage() {
  const { user } = useSession();
  const canManage = canManageClients(user?.roles ?? []);
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const { state } = useAsync(
    () => clientDirectory({ action: 'list', includeArchived: canManage }),
    [revision, user?.userId, canManage],
  );
  const refresh = () => setRevision(current => current + 1);

  function open(next: Editor) {
    setName(next.action === 'rename' ? next.client.name : '');
    setError('');
    setEditor(next);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || saving) return;
    let command: ClientDirectoryCommand;
    if (editor.action === 'setHourLimits' || editor.action === 'create') {
      const fields = new FormData(event.currentTarget);
      const weeklyLimitMinutes = readHourLimit(fields.get('weeklyLimit'));
      const monthlyLimitMinutes = readHourLimit(fields.get('monthlyLimit'));
      if (weeklyLimitMinutes === undefined || monthlyLimitMinutes === undefined) {
        setError('Enter limits in hours or H:MM format, or leave them blank.');
        return;
      }
      if (editor.action === 'create') {
        command = { action: 'create', name, weeklyLimitMinutes, monthlyLimitMinutes };
      } else {
        const changes = {
          ...(weeklyLimitMinutes !== editor.client.weeklyLimitMinutes ? { weeklyLimitMinutes } : {}),
          ...(monthlyLimitMinutes !== editor.client.monthlyLimitMinutes ? { monthlyLimitMinutes } : {}),
        };
        if (Object.keys(changes).length === 0) {
          setError('Enter or change a weekly or monthly limit.');
          return;
        }
        command = { action: 'setHourLimits', id: editor.client.id, ...changes };
      }
    } else {
      command = editor.action === 'rename' ? { action: 'rename', id: editor.client.id, name }
        : { action: 'setActive', id: editor.client.id, isActive: !editor.client.isActive };
    }
    setError('');
    setSaving(true);
    const result = await clientDirectory(command);
    setSaving(false);
    if (result.status === 'success') {
      setEditor(null);
      refresh();
    } else {
      setError(result.status === 'validation_failure' ? result.fieldErrors[0]?.message ?? result.message : result.message);
    }
  }

  const statusClient = editor?.action === 'setActive' ? editor.client : null;
  const limitsClient = editor?.action === 'setHourLimits' ? editor.client : null;
  const actionLabel = statusClient ? (statusClient.isActive ? 'Archive' : 'Restore')
    : limitsClient ? 'Save limits' : editor?.action === 'rename' ? 'Save changes' : 'Add client';
  const dialogTitle = statusClient ? `${actionLabel} ${statusClient.name}`
    : limitsClient ? `Hour limits for ${limitsClient.name}` : editor?.action === 'rename' ? 'Edit client' : 'Add client';

  return (
    <PageContainer>
      <PageHeader
        title="Clients"
        description="Clients available when creating tasks."
        actions={canManage && <Button variant="primary" onClick={() => open({ action: 'create' })}>Add client</Button>}
      />
      <Card className="mt-5">
        {state.status === 'loading' && <p role="status">Loading clients…</p>}
        {state.status !== 'loading' && state.status !== 'success' && (
          <Alert tone="danger" title="Clients unavailable">
            <Button variant="secondary" onClick={refresh}>Try again</Button>
          </Alert>
        )}
        {state.status === 'success' && (
          state.data.length === 0 ? <p className="text-ink-muted">No clients yet.</p> :
            <ul className="divide-y divide-border">
              {state.data.map(client => (
                <li key={client.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 break-words font-medium">
                    {client.name} {!client.isActive && <Badge tone="neutral">Archived</Badge>}
                    <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-body-sm font-normal text-ink-muted">
                      <div className="flex gap-1.5"><dt>Weekly limit</dt><dd>{limitLabel(client.weeklyLimitMinutes)}</dd></div>
                      <div className="flex gap-1.5"><dt>Monthly limit</dt><dd>{limitLabel(client.monthlyLimitMinutes)}</dd></div>
                    </dl>
                  </div>
                  {canManage && (
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" size="sm" aria-label={`Set hour limits for ${client.name}`} onClick={() => open({ action: 'setHourLimits', client })}>Set hour limits</Button>
                      <Button variant="secondary" size="sm" aria-label={`Edit ${client.name}`} onClick={() => open({ action: 'rename', client })}>Edit</Button>
                      <Button variant="ghost" size="sm" aria-label={`${client.isActive ? 'Archive' : 'Restore'} ${client.name}`} onClick={() => open({ action: 'setActive', client })}>
                        {client.isActive ? 'Archive' : 'Restore'}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
        )}
      </Card>
      <Dialog open={Boolean(editor)} onClose={() => { if (!saving) setEditor(null); }} title={dialogTitle}>
        <form className="space-y-4" onSubmit={save}>
          {statusClient ? (
            <>
              <p>{statusClient.isActive ? 'Existing tasks keep this client. New tasks will no longer offer it.' : 'This client will be available when creating tasks.'}</p>
              {error && <Alert tone="danger" title="Client could not be updated" live>{error}</Alert>}
            </>
          ) : (
            !limitsClient && (
              <Field label="Client name" required error={editor?.action === 'rename' ? error || undefined : undefined}>
                <Input value={name} required maxLength={120} onChange={event => setName(event.target.value)} />
              </Field>
            )
          )}
          {(limitsClient || editor?.action === 'create') && (
            <>
              <Field label="Weekly hour limit" helperText="Use whole hours or H:MM. Leave blank for no weekly limit.">
                <Input name="weeklyLimit" placeholder="40:00" defaultValue={limitsClient?.weeklyLimitMinutes == null ? '' : formatDuration(limitsClient.weeklyLimitMinutes)} />
              </Field>
              <Field label="Monthly hour limit" helperText="Use whole hours or H:MM. Leave blank for no monthly limit.">
                <Input name="monthlyLimit" placeholder="160:30" defaultValue={limitsClient?.monthlyLimitMinutes == null ? '' : formatDuration(limitsClient.monthlyLimitMinutes)} />
              </Field>
              {error && <Alert tone="danger" title={limitsClient ? 'Hour limits could not be saved' : 'Client could not be added'} live>{error}</Alert>}
            </>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" disabled={saving} onClick={() => setEditor(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={saving}>{actionLabel}</Button>
          </div>
        </form>
      </Dialog>
    </PageContainer>
  );
}
