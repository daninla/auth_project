import { AUTH_LOCK_NAME } from '../constants';

let tail: Promise<unknown> = Promise.resolve();

export function withAuthLock<T>(work: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(AUTH_LOCK_NAME, work) as Promise<T>;
  }
  const result = tail.then(work, work);
  tail = result.catch(() => undefined);
  return result;
}
