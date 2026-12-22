'use client';

import { createContext, useContext, type ReactNode } from 'react';

const NoApiModeContext = createContext(false);

/** Carries the server's `OPENMAIC_NO_API_MODE` to the client. */
export function NoApiModeProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return <NoApiModeContext.Provider value={enabled}>{children}</NoApiModeContext.Provider>;
}

export function useNoApiMode(): boolean {
  return useContext(NoApiModeContext);
}
