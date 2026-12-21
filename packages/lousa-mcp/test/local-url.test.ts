import { describe, expect, it, vi } from 'vitest';
import { OpenMaicClient } from '../src/client.js';
import { DEFAULT_URL, resolveLocalUrl } from '../src/local-url.js';

describe('resolveLocalUrl', () => {
  it.each([
    [undefined, DEFAULT_URL],
    ['  ', DEFAULT_URL],
    ['http://localhost:3100/classroom/x', 'http://localhost:3100'],
    ['http://127.0.0.1:3000', 'http://127.0.0.1:3000'],
    ['http://[::1]:3000', 'http://[::1]:3000'],
  ])('accepts %j', (input, expected) => {
    expect(resolveLocalUrl(input)).toBe(expected);
  });

  it.each([
    'https://example.com',
    'http://192.168.0.10:3000',
    'http://0.0.0.0:3000',
    'http://127.0.0.1.example.com',
    'http://localhost.example.com',
    'http://127.0.0.1@example.com',
    'http://user:pass@127.0.0.1:3000',
    'file:///etc/passwd',
    'localhost:3000',
    'not a url',
  ])('refuses %j', (input) => {
    expect(() => resolveLocalUrl(input)).toThrow(/LOUSA_URL/);
  });
});

describe('OpenMaicClient', () => {
  it('never follows a redirect away from this computer', async () => {
    const fetchImpl = vi.fn(async () => new Response('{}'));
    await new OpenMaicClient(DEFAULT_URL, fetchImpl as unknown as typeof fetch).health();
    expect(fetchImpl).toHaveBeenCalledWith(
      `${DEFAULT_URL}/api/health`,
      expect.objectContaining({ redirect: 'error' }),
    );
  });

  it('explains a closed app, another program on the port and an access code', async () => {
    const client = (reply: () => Promise<Response>) =>
      new OpenMaicClient(DEFAULT_URL, reply as unknown as typeof fetch);
    await expect(client(() => Promise.reject(new Error('refused'))).health()).rejects.toThrow(
      /não respondeu em http:\/\/127\.0\.0\.1:3000/,
    );
    await expect(client(async () => new Response('<html>')).health()).rejects.toThrow(
      /não parece ser o OpenMAIC/,
    );
    await expect(client(async () => new Response('{}', { status: 401 })).health()).rejects.toThrow(
      /ACCESS_CODE/,
    );
  });
});
