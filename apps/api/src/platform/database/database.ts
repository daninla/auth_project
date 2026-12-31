import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaPg } from '@prisma/adapter-pg';
import { UnitOfWork } from '../../common/unit-of-work.js';
import { Prisma, PrismaClient } from '../../generated/prisma/client.js';

export class Database extends UnitOfWork {
  private readonly transaction = new AsyncLocalStorage<Prisma.TransactionClient>();
  readonly prisma: PrismaClient;

  constructor(connectionString: string) {
    super();
    const adapter = new PrismaPg({ connectionString, max: 15, connectionTimeoutMillis: 5000 });
    this.prisma = new PrismaClient({ adapter });
  }

  /** The current transaction when inside `run`, otherwise the pooled client. */
  get client(): Prisma.TransactionClient {
    return this.transaction.getStore() ?? this.prisma;
  }

  run<T>(work: () => Promise<T>): Promise<T> {
    if (this.transaction.getStore()) return work();
    return this.prisma.$transaction((tx) => this.transaction.run(tx, work), {
      isolationLevel: 'ReadCommitted',
      maxWait: 5000,
      timeout: 10000,
    });
  }

  async close(): Promise<void> {
    await this.prisma.$disconnect();
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
