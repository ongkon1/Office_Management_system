import type { ClientDirectoryCommand, DirectoryClient } from '@/contracts/clients';
import { serverPost } from './http';

export const clientDirectory = (command: ClientDirectoryCommand) =>
  serverPost<readonly DirectoryClient[]>('/api/client-directory', command);
