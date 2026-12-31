import { confirmTwoFactorSchema, type ConfirmTwoFactorInput } from '@auth/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Button, Field } from '@/shared/ui';

interface ConfirmFormProps {
  pending: boolean;
  onSubmit: (input: ConfirmTwoFactorInput) => void;
  onCancel: () => void;
}

export function ConfirmForm({ pending, onSubmit, onCancel }: ConfirmFormProps) {
  const { register, handleSubmit, formState } = useForm<ConfirmTwoFactorInput>({
    resolver: zodResolver(confirmTwoFactorSchema),
    defaultValues: { code: '' },
  });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((values) => onSubmit(values))}>
      <Field
        label="Code from the app"
        inputMode="numeric"
        autoComplete="one-time-code"
        error={formState.errors.code?.message}
        {...register('code')}
      />
      <div className="flex gap-2">
        <Button type="submit" pending={pending}>
          Confirm
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
