import type { Prisma } from '../../../generated/prisma/client.js';
import type { Database } from '../../../platform/database/database.js';
import {
  SessionsRepository,
  type NewSession,
  type SessionSelector,
} from '../application/sessions.repository.js';
import type {
  ReauthMethod,
  RefreshTokenRecord,
  RevokeReason,
  SessionRecord,
} from '../domain/session.js';

export class PrismaSessionsRepository extends SessionsRepository {
  constructor(private readonly db: Database) {
    super();
  }

  create({ now, ...data }: NewSession): Promise<SessionRecord> {
    return this.db.client.session.create({
      data: { ...data, createdAt: now, lastActivityAt: now },
    });
  }

  findById(id: string): Promise<SessionRecord | null> {
    return this.db.client.session.findUnique({ where: { id } });
  }

  async lock(id: string): Promise<SessionRecord | null> {
    await this.db.client.$queryRaw`SELECT 1 FROM sessions WHERE id = ${id}::uuid FOR NO KEY UPDATE`;
    return this.findById(id);
  }

  async listActive(
    userId: string,
    now: Date,
    limit: number,
    cursor?: string,
  ): Promise<SessionRecord[]> {
    // Keyset rather than a Prisma cursor: the last row of a page may be revoked before the next.
    const last = cursor
      ? await this.db.client.session.findFirst({ where: { id: cursor, userId } })
      : null;
    if (cursor && !last) return [];
    return this.db.client.session.findMany({
      where: {
        userId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        ...(last && {
          OR: [
            { createdAt: { lt: last.createdAt } },
            { createdAt: last.createdAt, id: { lt: last.id } },
          ],
        }),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
  }

  async revoke(selector: SessionSelector, reason: RevokeReason, now: Date): Promise<number> {
    const where: Prisma.SessionWhereInput = {
      userId: selector.userId,
      id: { equals: selector.sessionId, not: selector.exceptSessionId },
    };
    const { count } = await this.db.client.session.updateMany({
      // An expired session stays "expired" in the history instead of becoming "revoked".
      where: { ...where, revokedAt: null, idleExpiresAt: { gt: now } },
      data: { revokedAt: now, revokeReason: reason },
    });
    // A separate statement sees a successor committed by a refresh we waited for.
    await this.db.client.refreshToken.updateMany({
      where: { session: where, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
    return count;
  }

  async setReauth(sessionId: string, at: Date, method: ReauthMethod): Promise<void> {
    await this.db.client.session.update({
      where: { id: sessionId },
      data: { reauthenticatedAt: at, reauthMethod: method },
    });
  }

  async clearSessionReauth(sessionId: string): Promise<void> {
    await this.db.client.session.update({
      where: { id: sessionId },
      data: { reauthenticatedAt: null, reauthMethod: null },
    });
  }

  async clearReauth(userId: string): Promise<void> {
    await this.db.client.session.updateMany({
      where: { userId, reauthenticatedAt: { not: null } },
      data: { reauthenticatedAt: null, reauthMethod: null },
    });
  }

  async touch(sessionId: string, now: Date, ifOlderThan: Date): Promise<void> {
    await this.db.client.session.updateMany({
      where: { id: sessionId, revokedAt: null, lastActivityAt: { lt: ifOlderThan } },
      data: { lastActivityAt: now },
    });
  }

  async extendIdle(sessionId: string, idleExpiresAt: Date, now: Date): Promise<void> {
    await this.db.client.session.update({
      where: { id: sessionId },
      data: { idleExpiresAt, lastActivityAt: now },
    });
  }

  async bumpTokenVersion(sessionId: string): Promise<number> {
    const { tokenVersion } = await this.db.client.session.update({
      where: { id: sessionId },
      data: { tokenVersion: { increment: 1 } },
      select: { tokenVersion: true },
    });
    return tokenVersion;
  }

  async insertToken(
    sessionId: string,
    tokenHash: Uint8Array<ArrayBuffer>,
    expiresAt: Date,
    now: Date,
  ): Promise<string> {
    const { id } = await this.db.client.refreshToken.create({
      data: { sessionId, tokenHash, expiresAt, createdAt: now },
      select: { id: true },
    });
    return id;
  }

  async findToken(tokenHash: Uint8Array<ArrayBuffer>): Promise<RefreshTokenRecord | null> {
    const row = await this.db.client.refreshToken.findUnique({
      where: { tokenHash },
      include: { session: { select: { userId: true } } },
    });
    return row && { ...row, userId: row.session.userId };
  }

  async consumeToken(id: string, now: Date): Promise<boolean> {
    const { count } = await this.db.client.refreshToken.updateMany({
      where: { id, usedAt: null, revokedAt: null },
      data: { usedAt: now },
    });
    return count === 1;
  }

  async linkReplacement(id: string, replacementId: string): Promise<void> {
    await this.db.client.refreshToken.update({
      where: { id },
      data: { replacedById: replacementId },
    });
  }

  async revokeLiveTokens(sessionId: string, now: Date): Promise<void> {
    await this.db.client.refreshToken.updateMany({
      where: { sessionId, usedAt: null, revokedAt: null },
      data: { revokedAt: now },
    });
  }

  async deleteEndedBefore(cutoff: Date, batch: number): Promise<number> {
    const rows = await this.db.client.session.findMany({
      where: { OR: [{ revokedAt: { lt: cutoff } }, { idleExpiresAt: { lt: cutoff } }] },
      select: { id: true },
      take: batch,
    });
    const { count } = await this.db.client.session.deleteMany({
      where: { id: { in: rows.map((r) => r.id) } },
    });
    return count;
  }
}
