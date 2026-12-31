import { z } from 'zod';

export const SESSION_PAGE_DEFAULT = 20;
export const SESSION_PAGE_MAX = 100;

export const listSessionsQuerySchema = z.strictObject({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(SESSION_PAGE_MAX).default(SESSION_PAGE_DEFAULT),
});
export const sessionIdSchema = z.uuid();

export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;

export interface Session {
  id: string;
  current: boolean;
  deviceName: string | null;
  browser: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
}

export interface SessionListResponse {
  items: Session[];
  nextCursor: string | null;
}
