/** Identity established by the access guard. */
export interface AuthContext {
  userId: string;
  sessionId: string;
  /** Version the access token was issued for. */
  tokenVersion: number;
}

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}
