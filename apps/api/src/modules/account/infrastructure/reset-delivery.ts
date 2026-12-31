import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { ResetDelivery } from '../application/reset-delivery.js';

export class FileResetDelivery extends ResetDelivery {
  constructor(private readonly directory: string) {
    super();
  }

  async deliver(email: string, link: string): Promise<void> {
    const directory = resolve(this.directory);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    const file = join(directory, `${Date.now()}-${randomUUID()}.json`);
    await writeFile(file, JSON.stringify({ email, link }), { mode: 0o600 });
  }
}

export class NoopResetDelivery extends ResetDelivery {
  async deliver(): Promise<void> {}
}
