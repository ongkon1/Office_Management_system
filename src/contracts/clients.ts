import type { RoleKey } from './domain';
import type { ClientRef } from './meeting-minutes';

export const CLIENT_MANAGERS = ['team_lead', 'hr_manager', 'super_admin'] as const;
export const CLIENT_READERS = ['employee', ...CLIENT_MANAGERS] as const;

export function canManageClients(roles: readonly RoleKey[]): boolean {
  return CLIENT_MANAGERS.some(role => roles.includes(role));
}

export interface DirectoryClient extends ClientRef {
  readonly isActive: boolean;
}

export type ClientDirectoryCommand =
  | { readonly action: 'list'; readonly includeArchived?: boolean }
  | { readonly action: 'create'; readonly name: string }
  | { readonly action: 'rename'; readonly id: string; readonly name: string }
  | { readonly action: 'setActive'; readonly id: string; readonly isActive: boolean };
