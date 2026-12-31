import { AUTH_LOCK_NAME } from '../constants';

let tail: Promise<unknown> = Promise.resolve();

/**
 * Serialises work that rotates the refresh cookie, across tabs where the Web Locks API exists.
 * NOT reentrant: code running inside must never call this again.
 */
export function withAuthLock<T>(work: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(AUTH_LOCK_NAME, work) as Promise<T>;
  }
  const result = tail.then(work, work);
  tail = result.catch(() => undefined);
  return result;
}
