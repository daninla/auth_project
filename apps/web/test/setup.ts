import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { queryClient } from '@/shared/api';

afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.restoreAllMocks();
});
