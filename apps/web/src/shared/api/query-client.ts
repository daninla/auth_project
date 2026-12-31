import { QueryClient } from '@tanstack/react-query';

/** One cache for the app: services update it after a change, components read from it. */
export const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
