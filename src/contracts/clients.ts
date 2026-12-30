import type { RoleKey } from './domain';
import type { ClientRef } from './meeting-minutes';

export const CLIENT_MANAGERS = ['team_lead', 'hr_manager', 'super_admin'] as const;
export const CLIENT_READERS = ['employee', ...CLIENT_MANAGERS] as const;

export function canManageClients(roles: readonly RoleKey[]): boolean {
  return CLIENT_MANAGERS.some(role => roles.includes(role));
}

export interface DirectoryClient extends ClientRef {
  readonly isActive: boolean;
  readonly weeklyLimitMinutes: number | null;
  readonly monthlyLimitMinutes: number | null;
  readonly hourUsage?: {
    readonly weeklyMinutes: number;
    readonly monthlyMinutes: number;
    readonly scope: 'organization' | 'visible-work';
  };
}

export const MAX_CLIENT_LIMIT_MINUTES = 4_294_967_295;

export type ClientDirectoryCommand =
  | { readonly action: 'list'; readonly includeArchived?: boolean; readonly includeHourUsage?: boolean }
  | { readonly action: 'usageSummary' }
  | { readonly action: 'create'; readonly name: string; readonly weeklyLimitMinutes?: number | null; readonly monthlyLimitMinutes?: number | null }
  | { readonly action: 'rename'; readonly id: string; readonly name: string }
  | { readonly action: 'setActive'; readonly id: string; readonly isActive: boolean }
  | { readonly action: 'setHourLimits'; readonly id: string; readonly weeklyLimitMinutes?: number | null; readonly monthlyLimitMinutes?: number | null };
