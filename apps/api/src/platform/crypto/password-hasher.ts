import argon2 from 'argon2';
import { PasswordHasher } from '../../common/security/ports.js';

export interface Argon2Params {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

export class Argon2PasswordHasher extends PasswordHasher {
  /** Computed up front so the first unknown email costs the same as any other. */
  private readonly dummy: Promise<string>;

  constructor(private readonly params: Argon2Params) {
    super();
    this.dummy = this.hash('dummy-password-for-timing');
  }

  hash(password: string): Promise<string> {
    return argon2.hash(password, { type: argon2.argon2id, ...this.params });
  }

  verify(hash: string, password: string): Promise<boolean> {
    return argon2.verify(hash, password);
  }

  /** Spends the same work as a real check so unknown accounts are not distinguishable. */
  async verifyDummy(password: string): Promise<false> {
    await argon2.verify(await this.dummy, password);
    return false;
  }

  needsRehash(hash: string): boolean {
    return argon2.needsRehash(hash, this.params);
  }
}
