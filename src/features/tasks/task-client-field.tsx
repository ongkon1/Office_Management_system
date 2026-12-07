'use client';

import { Field } from '@/components/forms/field';
import { Select2 } from '@/components/forms/select2';
import type { ClientRef } from '@/contracts/meeting-minutes';
import { useAsync } from '@/lib/use-async';
import { clientDirectory } from '@/services/server/clients';

export function TaskClientField({ value, initial, onChange, error, required }: {
  value?: string | null;
  initial?: ClientRef | null;
  onChange: (id: string | null | undefined) => void;
  error?: string;
  required?: boolean;
}) {
  const { state } = useAsync(() => clientDirectory({ action: 'list' }), []);
  const clients = state.status === 'success' ? state.data : [];
  const options = clients.map(client => ({ value: client.id, label: client.name }));
  if (initial && !clients.some(client => client.id === initial.id)) {
    options.push({ value: initial.id, label: initial.name });
  }
  return (
    <Field label="Client" required={required} error={error} helperText={
      state.status === 'loading' ? 'Loading clients…'
        : state.status !== 'success' ? 'Clients are unavailable. Reopen the form to retry.'
        : clients.length === 0 ? 'No active clients have been added.' : undefined
    }>
      <Select2
        name="clientId"
        emptyLabel={required ? 'Choose a client' : 'No client'}
        options={options}
        value={(value === undefined ? initial?.id : value) ?? ''}
        onChange={id => onChange(id === initial?.id ? undefined : id || null)}
        disabled={state.status !== 'success' || options.length === 0}
      />
    </Field>
  );
}

