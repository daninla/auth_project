import type { ErrorCode, ErrorEnvelope } from '@auth/contracts';
import { isAxiosError } from 'axios';

export interface ApiError {
  code: ErrorCode | 'NETWORK_ERROR';
  message: string;
  details: { path: string; message: string }[];
}

export function toApiError(error: unknown): ApiError {
  if (isAxiosError<ErrorEnvelope>(error) && error.response?.data?.error) {
    const { code, message, details = [] } = error.response.data.error;
    return { code, message, details };
  }
  return { code: 'NETWORK_ERROR', message: 'Cannot reach the server. Try again.', details: [] };
}
