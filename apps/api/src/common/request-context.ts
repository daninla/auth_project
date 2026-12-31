export interface AuthContext {
  userId: string;
  sessionId: string;
  tokenVersion: number;
}

export interface ClientInfo {
  ip: string | null;
  userAgent: string | null;
}
