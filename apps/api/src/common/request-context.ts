/** Identity established by the access guard. */
export interface AuthContext {
  userId: string;
  sessionId: string;
}

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}
