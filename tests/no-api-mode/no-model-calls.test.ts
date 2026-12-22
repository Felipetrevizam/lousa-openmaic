/**
 * No-API mode calls no model: with every way of bringing a provider back in
 * place (a key in the environment, one saved in the workspace, one sent with
 * the request), the routes that would call `callLLM` or `streamLLM` refuse
 * first. The control at the end shows that the spies do see a call.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const llm = vi.hoisted(() => ({ callLLM: vi.fn(), streamLLM: vi.fn() }));
vi.mock('@/lib/ai/llm', async (original) => ({
  ...(await original<typeof import('@/lib/ai/llm')>()),
  callLLM: llm.callLLM,
  streamLLM: llm.streamLLM,
}));

// A signed-in owner, so that the settings saved in the workspace are read.
vi.mock('@/lib/server/identity/resolve', async (original) => ({
  ...(await original<typeof import('@/lib/server/identity/resolve')>()),
  ...(await import('../helpers/owner-resolution-mock')).ownerResolveModule(() => 'test-owner'),
}));
vi.mock('@/lib/persistence/owner-merges', async (original) => ({
  ...(await original<typeof import('@/lib/persistence/owner-merges')>()),
  isOwnerRetired: async () => false,
}));
vi.mock('@/lib/persistence/server-provider', () => ({
  getServerPersistenceProvider: async () => ({ pool: {} }),
}));

const runtime = await import('@/lib/server/model-config/runtime');

function post(path: string, body: unknown) {
  return new NextRequest(`http://localhost${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-model': 'openai:gpt-5.5',
      'x-api-key': 'sk-from-request',
    },
    body: JSON.stringify(body),
  });
}

const gradeOpenAnswer = async () =>
  (await import('@/app/api/quiz-grade/route')).POST(
    post('/api/quiz-grade', { question: 'Q', userAnswer: 'A', points: 2 }),
  );

const ROUTES: Record<string, () => Promise<Response>> = {
  'quiz-grade': gradeOpenAnswer,
  'chat/pi': async () =>
    (await import('@/app/api/chat/pi/route')).POST(
      post('/api/chat/pi', {
        messages: [{ id: 'm', role: 'user', parts: [{ type: 'text', text: 'Oi' }] }],
        storeState: { scenes: [] },
        config: {
          agentIds: ['t'],
          agentConfigs: [{ id: 't', name: 'T', role: 'teacher', persona: 'p', allowedActions: [] }],
        },
      }),
    ),
  'verify-model': async () =>
    (await import('@/app/api/verify-model/route')).POST(
      post('/api/verify-model', {
        provider: 'openai',
        model: 'gpt-5.5',
        apiKey: 'sk-from-request',
      }),
    ),
  'pbl/v2/instructor': async () =>
    (await import('@/app/api/pbl/v2/instructor/route')).POST(
      post('/api/pbl/v2/instructor', { project: { id: 'p' }, userMessage: 'Oi' }),
    ),
  'generate/image': async () =>
    (await import('@/app/api/generate/image/route')).POST(
      post('/api/generate/image', { prompt: 'Uma árvore' }),
    ),
  'generate/video': async () =>
    (await import('@/app/api/generate/video/route')).POST(
      post('/api/generate/video', { prompt: 'Um rio' }),
    ),
};

const savedProvider = {
  source: 'workspace' as const,
  config: {
    providers: { openai: { preset: 'openai', apiKey: 'sk-saved', models: ['gpt-5.5'] } },
    slots: { llm: 'openai:gpt-5.5' },
  },
};

const loadWorkspace = vi.fn(async () => savedProvider as never);
let network: ReturnType<typeof vi.fn>;

beforeEach(() => {
  llm.callLLM.mockReset().mockResolvedValue({ text: '{"score":1,"comment":"OK"}' });
  llm.streamLLM.mockReset();
  network = vi.fn(async () => {
    throw new Error('no network in this test');
  });
  vi.stubGlobal('fetch', network);
  vi.stubEnv('OPENAI_API_KEY', 'sk-from-env');
  vi.stubEnv('DATABASE_URL', 'postgres://unused');
  vi.stubEnv('OPENMAIC_CONFIG', '');
  runtime.setDeploymentConfigForTests();
  runtime.setWorkspaceLayerLoaderForTests(loadWorkspace);
});

afterEach(() => {
  runtime.setDeploymentConfigForTests();
  runtime.setWorkspaceLayerLoaderForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('no-API mode', () => {
  beforeEach(() => vi.stubEnv('OPENMAIC_NO_API_MODE', 'true'));

  it.each(Object.keys(ROUTES))('%s refuses without calling a model', async (path) => {
    const response = await ROUTES[path]!();
    expect(response.ok).toBe(false);
    expect(llm.callLLM).not.toHaveBeenCalled();
    expect(llm.streamLLM).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });

  it('wins over a configuration file and keeps only the browser voice', () => {
    vi.stubEnv('OPENMAIC_CONFIG', '/does/not/exist.yml');
    const { layer } = runtime.deploymentConfig();
    expect(layer?.config).toMatchObject({
      slots: { tts: 'browser-voice', llm: null, image: null, video: null, webSearch: null },
      allowUserKeys: false,
    });
    expect(runtime.requestProvidersAllowed()).toBe(false);
  });
});

it('control: with the mode off, the provider saved in the workspace does reach the model', async () => {
  vi.stubEnv('OPENMAIC_NO_API_MODE', '');
  loadWorkspace.mockClear();
  runtime.setDeploymentConfigForTests({ layer: null, legacy: false, notices: [] } as never);
  expect((await gradeOpenAnswer()).status).toBe(200);
  expect(loadWorkspace).toHaveBeenCalledWith('test-owner');
  expect(llm.callLLM).toHaveBeenCalledTimes(1);
});
