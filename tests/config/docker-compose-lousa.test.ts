import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import yaml from 'js-yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { isNoApiModeEnabled } from '@/lib/config/feature-flags';
import {
  resetOwnerAuthenticationForTests,
  validateOwnerIdentityConfiguration,
} from '@/lib/server/identity/registry';

/**
 * The one-command installation (`docker-compose.lousa.yml`): it has to work in
 * a fresh checkout, with no `.env.local` and no API key, in no-API mode, and
 * be reachable from this computer only.
 */

const root = path.resolve(__dirname, '../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

const COMMAND = 'docker compose -f docker-compose.lousa.yml up -d --build --wait';
const GUIDES = ['README-lousa.md', 'README-lousa.en.md'];

interface ComposeService {
  ports?: string[];
  env_file?: string[];
  environment?: string[];
  extends?: { file?: string; service?: string };
  depends_on?: Record<string, { condition?: string }>;
  healthcheck?: { test?: string[] };
  volumes?: string[];
  build?: { args?: string[] };
}

const text = read('docker-compose.lousa.yml');
const compose = yaml.load(text) as {
  name?: string;
  services: Record<string, ComposeService>;
  volumes: Record<string, unknown>;
};
const { openmaic: app, postgres } = compose.services;

afterEach(() => {
  vi.unstubAllEnvs();
  resetOwnerAuthenticationForTests();
});

describe('docker-compose.lousa.yml', () => {
  it('is a separate Compose project with only the app and its database', () => {
    expect(compose.name).toBe('lousa');
    expect(Object.keys(compose.services)).toEqual(['openmaic', 'postgres']);
    expect(postgres.extends).toEqual({ file: 'docker-compose.yml', service: 'postgres' });
    expect(Object.keys(compose.volumes)).toEqual(['openmaic-data', 'openmaic-postgres']);
    expect(app.volumes).toEqual(['openmaic-data:/app/data']);
  });

  it('needs no file that a fresh checkout lacks', () => {
    // Extending the app service would bring back its required .env.local.
    expect(app.extends).toBeUndefined();
    expect(app.env_file).toEqual(['docker-compose.defaults.env']);
    for (const file of app.env_file!) expect(existsSync(path.join(root, file))).toBe(true);
  });

  it('turns the no-API mode on and passes no key to the app', () => {
    expect(app.environment).toEqual(['OPENMAIC_NO_API_MODE=true']);
    const [key, value] = app.environment![0].split('=');
    vi.stubEnv(key, value);
    expect(isNoApiModeEnabled()).toBe(true);
    expect(text).not.toMatch(/_API_KEY|ANTHROPIC|OPENAI/);
  });

  it('builds in the memory an ordinary Docker VM has', () => {
    expect(app.build?.args).toContain('OPENMAIC_LOW_MEMORY_BUILD=true');
    expect(read('Dockerfile')).toMatch(/^ARG OPENMAIC_LOW_MEMORY_BUILD$/m);
    // The original deployment builds as before.
    expect(read('docker-compose.yml')).not.toContain('OPENMAIC_LOW_MEMORY_BUILD');
  });

  it('publishes the app on loopback only, with no way to widen it', () => {
    expect(app.ports).toEqual(['127.0.0.1:${OPENMAIC_PORT:-3000}:3000']);
    expect(postgres.ports).toBeUndefined();
  });

  it('starts after the database, and reports healthy only once the app answers', () => {
    expect(app.depends_on?.postgres?.condition).toBe('service_healthy');
    expect(app.healthcheck?.test?.at(-1)).toBe('http://127.0.0.1:3000/api/health');
  });

  it('boots as a single-user installation', () => {
    vi.stubEnv('OWNER_SINGLE_USER', /^OWNER_SINGLE_USER=(.*)$/m.exec(read(app.env_file![0]))![1]);
    vi.stubEnv('OWNER_SINGLE_USER_ID', '');
    vi.stubEnv('PERSISTENCE_SHARED_OWNER_ID', '');
    vi.stubEnv('ACCESS_CODE', '');
    expect(validateOwnerIdentityConfiguration()).toBe('singleUser');
  });

  it.each(GUIDES)('is started by the command that %s gives', (guide) => {
    expect(read(guide)).toContain(COMMAND);
  });
});
