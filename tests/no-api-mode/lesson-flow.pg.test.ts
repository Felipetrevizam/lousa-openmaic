/**
 * The whole lesson flow against the app's real route handlers and a real
 * PostgreSQL: the MCP server's tools create, save, check, finish and read a
 * lesson in no-API mode, and nothing goes through `callLLM` or `streamLLM`.
 */
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const llm = vi.hoisted(() => ({ callLLM: vi.fn(), streamLLM: vi.fn() }));
vi.mock('@/lib/ai/llm', async (original) => ({
  ...(await original<typeof import('@/lib/ai/llm')>()),
  callLLM: llm.callLLM,
  streamLLM: llm.streamLLM,
}));

import { OpenMaicClient } from '@/packages/lousa-mcp/src/client';
import { interactiveExample, quizExample, slideExample } from '@/packages/lousa-mcp/src/examples';
import { LessonTools, type CreateLessonInput } from '@/packages/lousa-mcp/src/tools';
import { getServerPersistenceProvider } from '@/lib/persistence/server-provider';

const contractUrl = process.env.PG_CONTRACT_URL;
const TEST_SCHEMA = 'openmaic_no_api_lesson_test';
const BASE = 'http://localhost:3000';

/** Send the client's requests to the route handlers instead of a server. */
const toRoutes: typeof fetch = async (input, init) => {
  const { redirect: _redirect, signal: _signal, ...rest } = init ?? {};
  const request = new NextRequest(String(input), rest as never);
  const method = request.method as 'GET' | 'POST' | 'PUT';
  const { pathname } = new URL(request.url);
  if (pathname.startsWith('/api/persistence/')) {
    return (await import('@/app/api/persistence/[...path]/route'))[method](request);
  }
  if (pathname === '/api/health') return (await import('@/app/api/health/route')).GET();
  if (pathname === '/api/stages') return (await import('@/app/api/stages/route')).GET(request);
  const complete = pathname.match(/^\/api\/stages\/([^/]+)\/generation-complete$/);
  if (complete) {
    const route = await import('@/app/api/stages/[id]/generation-complete/route');
    return route.POST(request, { params: Promise.resolve({ id: complete[1]! }) });
  }
  throw new Error(`Unexpected request: ${method} ${pathname}`);
};

const scene = (tipo: 'slide' | 'quiz' | 'interativa', titulo: string) => ({
  tipo,
  titulo,
  descricao: 'd',
  pontos_chave: ['k'],
  origem: 'p. 1',
});

const LESSON: CreateLessonInput = {
  titulo: 'Leis de Newton',
  idioma: 'pt-BR',
  pedido: 'Aula de graduação',
  personagens: [
    { id: 'professor', nome: 'Helena', papel: 'professor', personalidade: 'Clara' },
    { id: 'aluno', nome: 'Caio', papel: 'aluno', personalidade: 'Curioso' },
  ],
  roteiro: [
    scene('slide', 'Um'),
    scene('slide', 'Dois'),
    scene('slide', 'Três'),
    scene('slide', 'Quatro'),
    scene('quiz', 'Quiz'),
    scene('interativa', 'Simulação'),
  ],
};
const CONTENT = [
  slideExample,
  slideExample,
  slideExample,
  slideExample,
  quizExample,
  interactiveExample,
];

describe.skipIf(!contractUrl)('a lesson in no-API mode', () => {
  let admin: Pool;
  let pool: Pool;

  beforeAll(async () => {
    admin = new Pool({ connectionString: contractUrl });
    await admin.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
    await admin.query(`CREATE SCHEMA ${TEST_SCHEMA}`);
    pool = new Pool({
      connectionString: contractUrl,
      options: `-c search_path=${TEST_SCHEMA}`,
      max: 6,
    });
    const url = `${contractUrl}${contractUrl!.includes('?') ? '&' : '?'}application_name=no-api-lesson`;
    vi.stubEnv('DATABASE_URL', url);
    vi.stubEnv('ASSET_S3_BUCKET', '');
    vi.stubEnv('OWNER_SINGLE_USER', 'true');
    vi.stubEnv('OPENMAIC_NO_API_MODE', 'true');
    vi.stubEnv('OPENAI_API_KEY', 'sk-from-env');
    await getServerPersistenceProvider(url, () => pool);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    await pool?.end();
    await admin?.query(`DROP SCHEMA IF EXISTS ${TEST_SCHEMA} CASCADE`);
    await admin?.end();
  });

  it('goes from outline to finished lesson without a model call', async () => {
    const tools = new LessonTools(new OpenMaicClient(BASE, toRoutes));
    expect(await tools.checkEnvironment()).toMatchObject({ no_ar: true, pode_gravar: true });
    const { id_aula } = (await tools.createLesson(LESSON)) as { id_aula: string };
    for (const [index, example] of CONTENT.entries()) {
      await tools.saveScene({ id_aula, ordem: index + 1, ...example });
    }
    expect(await tools.validateLesson(id_aula)).toMatchObject({ valida: true, faltam: [] });
    expect(await tools.finishLesson(id_aula)).toMatchObject({
      cenas: 6,
      link: `${BASE}/classroom/${id_aula}`,
    });
    await tools.readLesson(id_aula);
    await tools.readAnswers(id_aula);

    expect(llm.callLLM).not.toHaveBeenCalled();
    expect(llm.streamLLM).not.toHaveBeenCalled();
  });
});
