export interface User {
  id: string;
  email: string;
  passwordHash: string;
  credentialVersion: number;
  mfaFailedCount: number;
  mfaWindowStartedAt: Date | null;
  createdAt: Date;
}
