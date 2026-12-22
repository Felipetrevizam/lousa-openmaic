'use client';

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useI18n } from '@/lib/hooks/use-i18n';
import { questionCommand } from '@/lib/no-api-mode/commands';
import { CommandLine } from './command-line';

/** Shown where the classroom would open a live conversation. */
export function NoApiAskDialog({
  open,
  onOpenChange,
  stageId,
  container,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stageId?: string;
  container?: HTMLElement | null;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        container={container ?? undefined}
        data-testid="no-api-ask"
        className="sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{t('noApiMode.askTitle')}</DialogTitle>
          <DialogDescription>{t('noApiMode.askBody')}</DialogDescription>
        </DialogHeader>
        {open && <CommandLine command={questionCommand(stageId, t('noApiMode.askExample'))} />}
      </DialogContent>
    </Dialog>
  );
}
