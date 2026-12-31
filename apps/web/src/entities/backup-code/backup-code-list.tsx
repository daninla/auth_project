import { Alert, Button } from '@/shared/ui';

export function BackupCodeList({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  return (
    <div className="space-y-3">
      <Alert tone="info">
        Save these codes now. Each works once, and they will not be shown again.
      </Alert>
      <ul
        aria-label="Backup codes"
        className="grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-2"
      >
        {codes.map((code) => (
          <li key={code} className="rounded bg-slate-100 px-3 py-1">
            {code}
          </li>
        ))}
      </ul>
      <Button onClick={onDone}>I have saved my codes</Button>
    </div>
  );
}
