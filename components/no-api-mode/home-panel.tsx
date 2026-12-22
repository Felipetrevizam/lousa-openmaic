'use client';

import { useI18n } from '@/lib/hooks/use-i18n';
import { lessonCommand } from '@/lib/no-api-mode/commands';
import { CommandLine } from './command-line';

/** Takes the place of the home composer: lessons are written in Claude Code. */
export function NoApiHomePanel() {
  const { t } = useI18n();
  return (
    <div
      data-testid="no-api-home"
      className="w-full space-y-3 rounded-2xl border border-border/60 bg-white/80 p-5 shadow-xl shadow-black/[0.03] backdrop-blur-xl dark:bg-slate-900/80"
    >
      <h2 className="text-base font-semibold">{t('noApiMode.homeTitle')}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{t('noApiMode.homeBody')}</p>
      <CommandLine command={lessonCommand(t('noApiMode.homeExample'))} />
    </div>
  );
}
