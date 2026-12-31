import type { QueryClient } from '@tanstack/react-query';
import { authService } from '@/services/auth';
import { authState, bootstrapSession, configureAuth } from '@/shared/api';

export function startAuth(queryClient: QueryClient): void {
  configureAuth(authService.refresh);
  // Drop one account's cached data as soon as this tab is signed out.
  authState.subscribe(() => {
    if (authState.getStatus() === 'anonymous') queryClient.clear();
  });
  authState.onRemote((event) => {
    queryClient.clear();
    if (event === 'signed-out') return authState.anonymous();
    authState.unknown();
    void bootstrapSession();
  });
  void bootstrapSession();
}
