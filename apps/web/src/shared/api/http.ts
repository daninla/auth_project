import { CSRF_HEADER, CSRF_HEADER_VALUE, type Tokens } from '@auth/contracts';
import axios, { isAxiosError, type InternalAxiosRequestConfig } from 'axios';
import { API_BASE_URL, REQUEST_TIMEOUT_MS } from '../constants';
import { authState } from './auth-state';
import { toApiError } from './errors';
import { withAuthLock } from './lock';

declare module 'axios' {
  export interface AxiosRequestConfig {
    /** The caller already holds the auth lock, so a refresh must not take it again. */
    lockHeld?: boolean;
    skipRefresh?: boolean;
    retried?: boolean;
  }
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { [CSRF_HEADER]: CSRF_HEADER_VALUE },
});

let refreshRequest: (() => Promise<Tokens>) | null = null;
let inFlight: Promise<void> | null = null;

/** Injected from `app`, because `shared` may not import `services`. */
export function configureAuth(refresh: () => Promise<Tokens>): void {
  refreshRequest = refresh;
}

async function refreshUnlocked(): Promise<void> {
  if (!refreshRequest) throw new Error('configureAuth was not called');
  try {
    authState.authenticated((await refreshRequest()).accessToken);
  } catch (error) {
    if (toApiError(error).code === 'REFRESH_INVALID') authState.anonymous();
    throw error;
  }
}

/** One refresh at a time in this tab, and serialised with other tabs. */
export function refreshSession(): Promise<void> {
  inFlight ??= withAuthLock(refreshUnlocked).finally(() => (inFlight = null));
  return inFlight;
}

/** Restores the session after a page load. */
export async function bootstrapSession(): Promise<void> {
  try {
    await refreshSession();
  } catch {
    // REFRESH_INVALID already made us anonymous; anything else is worth a retry.
    if (authState.getStatus() === 'unknown') authState.failed();
  }
}

http.interceptors.request.use((config) => {
  const token = authState.getToken();
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

http.interceptors.response.use(undefined, async (error: unknown) => {
  if (!isAxiosError(error)) throw error;
  const config = error.config as InternalAxiosRequestConfig | undefined;
  if (
    !config ||
    config.skipRefresh ||
    config.retried ||
    toApiError(error).code !== 'UNAUTHENTICATED'
  ) {
    throw error;
  }
  const failedWith = config.headers.get('Authorization');
  // Another request may already have replaced the token.
  if (failedWith === `Bearer ${authState.getToken()}`) {
    await (config.lockHeld ? refreshUnlocked() : refreshSession()).catch(() => {
      throw error;
    });
  }
  return http.request({ ...config, retried: true });
});
