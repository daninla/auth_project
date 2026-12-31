import type { SessionListResponse } from '@auth/contracts';
import { http } from '@/shared/api';

export const sessionService = {
  list: async (cursor?: string) =>
    (await http.get<SessionListResponse>('/sessions', { params: { cursor } })).data,
  revoke: async (sessionId: string) => {
    await http.delete(`/sessions/${encodeURIComponent(sessionId)}`);
  },
};
