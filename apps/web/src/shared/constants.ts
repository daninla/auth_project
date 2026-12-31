export const API_BASE_URL = '/api/v1';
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
