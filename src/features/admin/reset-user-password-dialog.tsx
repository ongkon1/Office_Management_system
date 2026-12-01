'use client';

import { useRef, useState, type FormEvent } from 'react';
import type { UserAdminView } from '@/contracts/admin';
import { adminService } from '@/services/runtime/admin';
import { Alert, Callout } from '@/components/feedback/alert';
import { Dialog } from '@/components/feedback/overlay';
import { Field } from '@/components/forms/field';
import { Input } from '@/components/forms/inputs';
import { Button } from '@/components/ui/button';

export function ResetUserPasswordDialog({ administratorId, account, onClose, onReset }: {
  administratorId: string;
  account: UserAdminView;
  onClose: () => void;
  onReset: () => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<{ field?: 'password' | 'confirmation'; message: string }>();
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    if (password.length < 12 || password.length > 128 || !password.trim()) {
      setError({ field: 'password', message: 'Use 12 to 128 characters.' });
      return;
    }
    if (password !== confirmation) {
      setError({ field: 'confirmation', message: 'Enter the same password again.' });
      return;
    }

    busy.current = true;
    setSaving(true);
    setError(undefined);
    const result = await adminService.resetUserPassword(administratorId, account.userId, password);
    busy.current = false;
    setSaving(false);
    if (result.status === 'success') onReset();
    else if (result.status === 'validation_failure' && result.focusField === 'password') {
      setError({ field: 'password', message: result.fieldErrors[0]?.message ?? result.message });
    } else {
      setError({ message: result.message });
    }
  }

  return (
    <Dialog open onClose={() => { if (!busy.current) onClose(); }} title="Reset password" description={account.employee.fullName} dismissOnBackdrop={false}>
      <form className="space-y-4" onSubmit={submit} noValidate>
        <Callout tone="info">This signs the user out on all devices. They will use the new password to sign in again.</Callout>
        {error && !error.field && <Alert tone="danger" title="Password could not be reset" live>{error.message}</Alert>}
        <Field label="New password" required helperText="Use 12 to 128 characters." error={error?.field === 'password' ? error.message : undefined}>
          <Input type="password" autoComplete="new-password" value={password} disabled={saving} maxLength={128}
            onChange={event => { setPassword(event.target.value); setError(undefined); }} />
        </Field>
        <Field label="Confirm new password" required error={error?.field === 'confirmation' ? error.message : undefined}>
          <Input type="password" autoComplete="new-password" value={confirmation} disabled={saving} maxLength={128}
            onChange={event => { setConfirmation(event.target.value); setError(undefined); }} />
        </Field>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="secondary" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={saving}>Reset password</Button>
        </div>
      </form>
    </Dialog>
  );
}
