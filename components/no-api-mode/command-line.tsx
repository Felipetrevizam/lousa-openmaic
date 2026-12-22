'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { useI18n } from '@/lib/hooks/use-i18n';

/** A command to paste into Claude Code, with a copy button. */
export function CommandLine({ command }: { command: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access refused: the command stays selectable.
    }
  };
  const label = t(copied ? 'noApiMode.copied' : 'noApiMode.copy');
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-border bg-muted/60 py-1.5 pl-3 pr-1.5 text-left">
      <code
        data-testid="no-api-command"
        className="min-w-0 flex-1 select-all break-words font-mono text-xs leading-relaxed text-foreground"
      >
        {command}
      </code>
      <button
        type="button"
        onClick={() => void copy()}
        aria-label={label}
        title={label}
        className="shrink-0 rounded-md p-2 text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
      >
        {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
      </button>
    </div>
  );
}
