// Creates a local .env with freshly generated secrets. Never overwrites an existing one.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../.env', import.meta.url);
if (existsSync(target)) {
  console.log('.env already exists, left untouched');
} else {
  const template = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
  const env = template
    .replace('__JWT_SECRET__', randomBytes(48).toString('base64url'))
    .replace('__TOTP_KEY__', randomBytes(32).toString('base64'));
  writeFileSync(target, env, { mode: 0o600 });
  console.log('.env created');
}
