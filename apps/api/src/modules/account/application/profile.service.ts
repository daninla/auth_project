import type { CurrentUser } from '@auth/contracts';
import { AppError } from '../../../common/app-error.js';
import type { TwoFactorService } from '../../two-factor/index.js';
import type { UsersRepository } from '../../users/index.js';

export class ProfileService {
  constructor(
    private readonly users: UsersRepository,
    private readonly twoFactor: TwoFactorService,
  ) {}

  async me(userId: string): Promise<CurrentUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new AppError('UNAUTHENTICATED');
    const { enabled, backupCodesRemaining } = await this.twoFactor.status(userId);
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt.toISOString(),
      twoFactorEnabled: enabled,
      backupCodesRemaining,
    };
  }
}
