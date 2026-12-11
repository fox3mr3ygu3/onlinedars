import { AlertCircle, Inbox } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-4', className)}>{children}</div>;
}

export function PageHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="bg-tint relative overflow-hidden border-b">
      <div
        aria-hidden
        className="bg-primary/10 pointer-events-none absolute -top-32 right-1/4 size-[380px] rounded-full blur-3xl"
      />
      <Container className="relative py-10 sm:py-14">
        <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">{title}</h1>
        {subtitle && <p className="text-muted-foreground mt-3 max-w-2xl text-lg">{subtitle}</p>}
      </Container>
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="text-muted-foreground bg-card flex flex-col items-center gap-3 rounded-2xl border border-dashed px-6 py-14 text-center">
      <span className="bg-primary/10 text-primary flex size-14 items-center justify-center rounded-2xl">
        <Inbox className="size-7" aria-hidden />
      </span>
      <p>{children}</p>
    </div>
  );
}

export function ErrorState({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-3 rounded-xl border px-4 py-4"
    >
      <AlertCircle className="size-5 shrink-0" aria-hidden />
      <p className="text-sm">{children}</p>
    </div>
  );
}
