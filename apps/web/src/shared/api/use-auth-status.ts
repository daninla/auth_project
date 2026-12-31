import { useSyncExternalStore } from 'react';
import { authState } from './auth-state';

export const useAuthStatus = () => useSyncExternalStore(authState.subscribe, authState.getStatus);
