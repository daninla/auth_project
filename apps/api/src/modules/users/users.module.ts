import { Module } from '@nestjs/common';
import { Clock } from '../../common/clock.js';
import { Database } from '../../platform/database/database.js';
import { SecondFactorBudget } from './application/second-factor-budget.js';
import { UsersRepository } from './application/users.repository.js';
import { PrismaUsersRepository } from './infrastructure/prisma-users.repository.js';

@Module({
  providers: [
    {
      provide: UsersRepository,
      useFactory: (db: Database) => new PrismaUsersRepository(db),
      inject: [Database],
    },
    {
      provide: SecondFactorBudget,
      useFactory: (users: UsersRepository, clock: Clock) => new SecondFactorBudget(users, clock),
      inject: [UsersRepository, Clock],
    },
  ],
  exports: [UsersRepository, SecondFactorBudget],
})
export class UsersModule {}
