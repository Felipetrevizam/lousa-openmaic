import {
  isAgentRuntimeConfigured,
  isNoApiModeEnabled,
  isWorkbenchEnabled,
} from '@/lib/config/feature-flags';

/** Server-authoritative decision shared by every workbench entry route. */
export function isWorkbenchEntryEnabled(): boolean {
  return !isNoApiModeEnabled() && isWorkbenchEnabled() && isAgentRuntimeConfigured();
}
