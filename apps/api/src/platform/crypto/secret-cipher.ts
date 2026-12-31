import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { SecretCipher } from '../../common/security/ports.js';

/** AES-256-GCM with a versioned keyring. Envelope: v1:keyId:iv:tag:ciphertext */
export class AesGcmSecretCipher extends SecretCipher {
  constructor(
    private readonly keys: ReadonlyMap<string, Buffer>,
    private readonly activeKeyId: string,
  ) {
    super();
  }

  encrypt(plaintext: string, aad: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key(this.activeKeyId), iv);
    cipher.setAAD(Buffer.from(aad));
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const parts = [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64url'));
    return ['v1', this.activeKeyId, ...parts].join(':');
  }

  decrypt(envelope: string, aad: string): string {
    const [version, keyId, iv, tag, data] = envelope.split(':');
    if (version !== 'v1' || !keyId || !iv || !tag || data === undefined) {
      throw new Error('Unsupported secret envelope');
    }
    const decipher = createDecipheriv(
      'aes-256-gcm',
      this.key(keyId),
      Buffer.from(iv, 'base64url'),
      {
        authTagLength: 16,
      },
    );
    decipher.setAAD(Buffer.from(aad));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private key(id: string): Buffer {
    const key = this.keys.get(id);
    if (!key) throw new Error('Unknown encryption key id');
    return key;
  }
}
