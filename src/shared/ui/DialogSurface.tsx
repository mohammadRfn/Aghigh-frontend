import * as Dialog from '@radix-ui/react-dialog';
import type { ReactNode } from 'react';

import { useText } from '../i18n';
export default function DialogSurface({
  title,
  open,
  onOpen,
  children,
  variant,
}: {
  variant?: 'sheet' | 'drawer';
  title: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const t = useText();
  return (
    <Dialog.Root open={open} onOpenChange={onOpen}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className={'dialog ' + (variant ?? '')} aria-describedby={undefined}>
          <header>
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close aria-label={t('Close')}>×</Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
