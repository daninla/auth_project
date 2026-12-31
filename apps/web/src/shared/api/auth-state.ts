import { AUTH_CHANNEL_NAME } from '../constants';

export type AuthStatus = 'unknown' | 'authenticated' | 'anonymous' | 'error';
export type AuthEvent = 'signed-in' | 'signed-out';

let status: AuthStatus = 'unknown';
let accessToken: string | null = null;
const listeners = new Set<() => void>();
const channel =
  typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(AUTH_CHANNEL_NAME);

function update(nextStatus: AuthStatus, token: string | null) {
  status = nextStatus;
  accessToken = token;
  listeners.forEach((listener) => listener());
}

/** The access token lives only in this module's memory. */
export const authState = {
  getStatus: () => status,
  getToken: () => accessToken,
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  authenticated: (token: string) => update('authenticated', token),
  anonymous: () => update('anonymous', null),
  unknown: () => update('unknown', null),
  failed: () => update('error', null),
  /** Tells other tabs about an explicit sign-in or sign-out. Tokens are never sent. */
  broadcast: (event: AuthEvent) => channel?.postMessage(event),
  onRemote(handler: (event: AuthEvent) => void) {
    if (!channel) return () => {};
    const listener = (message: MessageEvent) => handler(message.data as AuthEvent);
    channel.addEventListener('message', listener);
    return () => channel.removeEventListener('message', listener);
  },
};
