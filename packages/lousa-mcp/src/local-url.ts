/**
 * The server only ever talks to an OpenMAIC running on this computer. The
 * address comes from `LOUSA_URL` and is refused when it is not a loopback host.
 */
export const DEFAULT_URL = 'http://127.0.0.1:3000';

function isLoopbackHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '[::1]') return true;
  // `URL` has already normalized IPv4 forms such as `127.1` or `0x7f.1`.
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
}

/** Return the origin of a local address, or throw a message the user can act on. */
export function resolveLocalUrl(raw: string | undefined): string {
  const value = raw?.trim() || DEFAULT_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`LOUSA_URL inválida: ${JSON.stringify(value)}. Exemplo: ${DEFAULT_URL}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`LOUSA_URL deve começar com http:// ou https://. Exemplo: ${DEFAULT_URL}`);
  }
  if (!isLoopbackHost(url.hostname) || url.username || url.password) {
    throw new Error(
      `LOUSA_URL deve apontar para este computador (localhost, 127.0.0.1 ou [::1]), sem usuário nem senha. Recebido: ${url.hostname}`,
    );
  }
  return url.origin;
}
