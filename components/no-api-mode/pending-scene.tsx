'use client';

import { useI18n } from '@/lib/hooks/use-i18n';
import { resumeCommand } from '@/lib/no-api-mode/commands';
import { useStageStore } from '@/lib/store';
import { CommandLine } from './command-line';

/** Stands in for a planned scene that has not been written yet. */
export function NoApiPendingScene() {
  const { t } = useI18n();
  const stageId = useStageStore((s) => s.stage?.id);
  return (
    <div data-testid="no-api-pending" className="w-full max-w-lg space-y-3 px-6 text-center">
      <p className="font-semibold text-foreground">{t('noApiMode.pendingTitle')}</p>
      <p className="text-sm text-muted-foreground">{t('noApiMode.pendingBody')}</p>
      <CommandLine command={resumeCommand(stageId)} />
    </div>
  );
}
