'use client';

import { Loader2, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useApiErrorMessage, useValidationMessage } from '../../common/useApiErrorMessage';

/** Type a name, press Enter, type the next one: the field clears and keeps the focus. */
export function QuickAdd({
  label,
  buttonLabel,
  onAdd,
}: {
  label: string;
  buttonLabel: string;
  onAdd: (title: string) => Promise<unknown>;
}) {
  const errMsg = useApiErrorMessage();
  const vmsg = useValidationMessage();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      noValidate
      className="grid min-w-0 grow basis-64 gap-1"
      onSubmit={async (e) => {
        e.preventDefault();
        const title = value.trim();
        if (busy || !title) return;
        if (title.length < 2) {
          setError(vmsg('too_small') ?? null);
          return;
        }
        setBusy(true);
        try {
          await onAdd(title);
          setValue('');
        } catch (err) {
          toast.error(errMsg(err));
        } finally {
          setBusy(false);
          input.current?.focus();
        }
      }}
    >
      <div className="flex gap-2">
        <Input
          ref={input}
          value={value}
          maxLength={200}
          placeholder={label}
          aria-label={label}
          aria-invalid={!!error}
          readOnly={busy}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
        />
        <Button type="submit" variant="outline" disabled={busy || !value.trim()}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          <span className="max-sm:sr-only">{buttonLabel}</span>
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </form>
  );
}
