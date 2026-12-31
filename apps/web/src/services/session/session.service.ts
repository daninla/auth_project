import type { SessionListResponse } from '@auth/contracts';
import { http } from '@/shared/api';

export const sessionService = {
  list: async (cursor?: string) =>
    (await http.get<SessionListResponse>('/sessions', { params: { cursor } })).data,
  /** Pass `lockHeld` when calling inside the auth lock. */
  revoke: async (sessionId: string, options: { lockHeld?: boolean } = {}) => {
    await http.delete(`/sessions/${encodeURIComponent(sessionId)}`, options);
  },
};
