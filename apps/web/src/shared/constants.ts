export const API_BASE_URL = '/api/v1';
/** A stalled request must not hold the cross-tab auth lock for ever. */
export const REQUEST_TIMEOUT_MS = 15_000;
export const AUTH_LOCK_NAME = 'auth-refresh';
export const AUTH_CHANNEL_NAME = 'auth-events';
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  security: '/settings/security',
  sessions: '/settings/sessions',
} as const;
export const CURRENT_USER_KEY = ['user', 'me'] as const;
export const SESSIONS_KEY = ['sessions'] as const;
