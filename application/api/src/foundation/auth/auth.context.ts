import type { IncomingHttpHeaders } from 'node:http';
import type {
  PermissionScope,
  RoleName,
} from '../../security/authorization/authorization.service.js';

export type LeaveSettingsAccess = 'NONE' | 'SCOPED' | 'GLOBAL';

export type AuthUserContext = {
  userId: string;
  email: string;
  role: RoleName;
  branchId: string | null;
  branchIds?: string[];
  allBranches?: boolean;
  scope?: PermissionScope;
  leaveSettingsAccess?: LeaveSettingsAccess;
  expiresAt?: string;
  mustChangePassword?: boolean;
  moduleAccessKey?: string;
  moduleAccessMode?: 'VIEW' | 'EDIT';
};

export type AuthenticatedRequest = {
  user?: AuthUserContext;
  path?: string;
  method?: string;
  headers?: IncomingHttpHeaders;
  body?: Record<string, unknown>;
  params?: Record<string, string>;
  query?: Record<string, unknown>;
  ip?: string;
  socket?: { remoteAddress?: string };
  get?: (header: string) => string | undefined;
};
