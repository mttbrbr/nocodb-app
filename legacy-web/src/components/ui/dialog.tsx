'use client';
import * as D from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
  side = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
  side?: boolean;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="dialog-overlay" />
        <D.Content className={cn('dialog-content', wide && 'dialog-wide', side && 'dialog-sheet')}>
          <D.Title className="text-xl font-semibold">{title}</D.Title>
          <D.Description className="mt-1 mb-6 text-sm text-muted">
            {description ?? 'Gestisci le informazioni e conferma le modifiche.'}
          </D.Description>
          <D.Close className="dialog-close" aria-label="Chiudi">
            <X size={18} />
          </D.Close>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
