import { useMutation } from '@tanstack/react-query';
import { passwordService } from '@/services/password';

export const useForgotPassword = () => useMutation({ mutationFn: passwordService.forgot });
