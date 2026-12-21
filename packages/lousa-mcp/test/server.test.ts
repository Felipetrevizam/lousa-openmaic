import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { beforeEach, describe, expect, it } from 'vitest';
import { actionsExample, interactiveExample, quizExample, slideExample } from '../src/examples.js';
import { createServer } from '../src/server.js';
import { BASE_URL, fakeApp } from './fake-app.js';

const LESSON = {
  titulo: 'Leis de Newton',
  idioma: 'pt-BR',
  pedido: 'Aula de graduação, 40 minutos',
  personagens: [
    { id: 'professor', nome: 'Helena', papel: 'professor', personalidade: 'Clara e paciente' },
    { id: 'aluno', nome: 'Caio', papel: 'aluno', personalidade: 'Curioso' },
  ],
  roteiro: [
    { tipo: 'slide', titulo: 'Força', descricao: 'd', pontos_chave: ['k'], origem: 'p. 3' },
    { tipo: 'quiz', titulo: 'Quiz', descricao: 'd', pontos_chave: ['k'], origem: 'p. 4' },
    { tipo: 'interativa', titulo: 'Simulação', descricao: 'd', pontos_chave: ['k'] },
  ],
};
const EXAMPLES = [slideExample, quizExample, interactiveExample];

let app: ReturnType<typeof fakeApp>;
let mcp: Client;

beforeEach(async () => {
  app = fakeApp();
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  mcp = new Client({ name: 'test', version: '1' });
  await Promise.all([createServer(app.client).connect(serverSide), mcp.connect(clientSide)]);
});

async function call(name: string, args: Record<string, unknown> = {}) {
  const result = await mcp.callTool({ name, arguments: args });
  const [first] = result.content as { text: string }[];
  let body: Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    body = JSON.parse(first!.text);
  } catch {
    // The SDK reports a malformed argument as plain text.
    body = { erro: first!.text };
  }
  return { failed: result.isError === true, body };
}

const create = async () => (await call('criar_aula', LESSON)).body.id_aula as string;
const save = (id_aula: string, ordem: number, scene: object = EXAMPLES[ordem - 1]!) =>
  call('salvar_cena', { id_aula, ordem, ...scene });

describe('MCP server', () => {
  it('offers exactly the eight tools', async () => {
    const { tools } = await mcp.listTools();
    expect(tools.map(({ name }) => name).sort()).toEqual([
      'criar_aula',
      'finalizar_aula',
      'ler_aula',
      'ler_respostas',
      'obter_formato',
      'salvar_cena',
      'validar_aula',
      'verificar_ambiente',
    ]);
  });

  it('takes a lesson from outline to link, talking only to this computer', async () => {
    expect((await call('verificar_ambiente')).body).toMatchObject({
      no_ar: true,
      versao: '1.7.0',
      pode_gravar: true,
    });
    const id = await create();
    for (const ordem of [1, 2, 3]) expect((await save(id, ordem)).failed).toBe(false);
    expect((await call('validar_aula', { id_aula: id })).body).toEqual({
      valida: true,
      cenas_gravadas: 3,
      minutos_de_fala: expect.any(Number),
      faltam: [],
      problemas: [],
    });
    expect((await call('finalizar_aula', { id_aula: id })).body).toEqual({
      link: `${BASE_URL}/classroom/${id}`,
      cenas: 3,
    });
    expect(app.completed).toEqual(new Set([id]));
    expect(app.requests.every(({ url }) => url.startsWith(`${BASE_URL}/api/`))).toBe(true);
  });

  it('refuses an invalid scene without saving it, then accepts the correction', async () => {
    const id = await create();
    const bad = structuredClone(slideExample);
    (bad.conteudo.canvas.elements[0] as { left: unknown }).left = 'sessenta';
    const refused = await save(id, 1, bad);
    expect(refused.failed).toBe(true);
    expect(refused.body.problemas).toEqual([
      {
        campo: 'conteudo.canvas.elements[0].left',
        problema: 'valor do tipo errado ou fora da lista permitida',
        esperado: 'número',
        recebido: '"sessenta"',
      },
    ]);
    expect(app.documents.get(id)!.scenes).toEqual([]);

    const accepted = await save(id, 1);
    expect(accepted.body).toMatchObject({ gravada: 1, faltam: [2, 3] });
    expect(accepted.body.minutos_de_fala).toBeGreaterThan(0);
  });

  it('resumes an interrupted lesson without touching the finished scenes', async () => {
    const id = await create();
    await save(id, 1);
    const finished = structuredClone(app.documents.get(id)!.scenes[0]);

    expect((await call('finalizar_aula', { id_aula: id })).body.erro).toMatch(
      /faltam as cenas 2, 3/,
    );
    const summary = (await call('ler_aula', { id_aula: id })).body;
    expect(summary.faltam).toEqual([2, 3]);
    expect(summary.cenas[1]).toMatchObject({ gravada: false, origem: 'p. 4' });

    await save(id, 2);
    await save(id, 3);
    expect(app.documents.get(id)!.scenes[0]).toEqual(finished);
    expect((await call('finalizar_aula', { id_aula: id })).failed).toBe(false);
  });

  it('lists what each lesson is missing, so an older interrupted one is found', async () => {
    const interrupted = await create();
    await save(interrupted, 1);
    const finished = await create();
    for (const order of [1, 2, 3]) await save(finished, order);
    (app.documents.get(interrupted)!.stage as { createdAt?: number }).createdAt = 1000;
    (app.documents.get(finished)!.stage as { createdAt?: number }).createdAt = 2000;
    const { aulas } = (await call('ler_aula', {})).body;
    expect(aulas).toMatchObject([
      { id_aula: finished, faltam: [], criada_em: '1970-01-01T00:00:02.000Z' },
      { id_aula: interrupted, faltam: [2, 3] },
    ]);
  });

  it('replaces a scene in place when it is corrected', async () => {
    const id = await create();
    await save(id, 1);
    const [first] = app.documents.get(id)!.scenes;
    await call('salvar_cena', { id_aula: id, ordem: 1, titulo: 'Novo', ...slideExample });
    const { scenes } = app.documents.get(id)!;
    expect(scenes).toHaveLength(1);
    expect(scenes[0]).toMatchObject({ id: first!.id, title: 'Novo', createdAt: first!.createdAt });
  });

  it('reads a scene back in the format salvar_cena accepts', async () => {
    const id = await create();
    for (const ordem of [1, 2, 3]) {
      await save(id, ordem);
      const before = structuredClone(app.documents.get(id)!.scenes.find((s) => s.order === ordem)!);
      const { conteudo, acoes } = (await call('ler_aula', { id_aula: id, ordem })).body;
      expect(JSON.stringify(conteudo)).not.toContain('katex-html');
      expect((await save(id, ordem, { conteudo, acoes })).failed).toBe(false);
      const after = app.documents.get(id)!.scenes.find((s) => s.order === ordem)!;
      expect({ ...after, updatedAt: 0 }).toEqual({ ...before, updatedAt: 0 });
    }
  });

  it('keeps what the app stored beside and inside a scene when it is corrected', async () => {
    const id = await create();
    for (const ordem of [1, 2, 3]) await save(id, ordem);
    const [stored] = app.documents.get(id)!.scenes;
    const extras = {
      outlineId: 'roteiro_1',
      multiAgent: { enabled: true, agentIds: ['aluno'] },
      whiteboards: [],
    };
    Object.assign(stored!, extras);
    const canvas = stored!.content.canvas as { elements: object[] };
    canvas.elements.push({
      ...{ id: 'foto', type: 'image', src: 'ast_k3j2h1', fixedRatio: true },
      ...{ left: 0, top: 0, width: 50, height: 50, rotate: 0 },
    });

    expect((await call('validar_aula', { id_aula: id })).body.problemas).toEqual([]);
    const { conteudo, acoes } = (await call('ler_aula', { id_aula: id, ordem: 1 })).body;
    expect((await save(id, 1, { conteudo, acoes })).failed).toBe(false);
    const saved = app.documents.get(id)!.scenes.find(({ order }) => order === 1);
    expect(saved).toMatchObject(extras);
    expect((await call('finalizar_aula', { id_aula: id })).failed).toBe(false);
  });

  it('refuses a scene outside the outline and a project scene', async () => {
    const id = await create();
    expect((await save(id, 9, slideExample)).body.problemas[0]).toMatchObject({
      campo: 'ordem',
      esperado: 'um de 1, 2, 3',
    });
    app.documents.get(id)!.outline!.outlines[0]!.type = 'pbl';
    expect((await save(id, 1)).body.erro).toMatch(/depende de um modelo/);
  });

  it('finds damage in a lesson that was already saved', async () => {
    const id = await create();
    for (const ordem of [1, 2, 3]) await save(id, ordem);
    (app.documents.get(id)!.scenes[1]!.content as { questions: object[] }).questions = [{}];
    const { body } = await call('validar_aula', { id_aula: id });
    expect(body.valida).toBe(false);
    expect(body.problemas[0].campo).toMatch(/^cena 2: conteudo\.questions\[0\]/);
  });

  it.each([
    ['no teacher', { personagens: [LESSON.personagens[1]] }, /sem professor|inválidos/],
    [
      'repeated characters',
      { personagens: [LESSON.personagens[0], LESSON.personagens[0]] },
      /inválidos/,
    ],
    ['an empty outline', { roteiro: [] }, /roteiro/],
  ])('refuses to create a lesson with %s', async (_name, change, message) => {
    const { failed, body } = await call('criar_aula', { ...LESSON, ...change });
    expect(failed).toBe(true);
    expect(body.erro).toMatch(message);
    expect(app.documents.size).toBe(0);
  });

  it('refuses an id that could change the request path', async () => {
    expect((await call('ler_aula', { id_aula: '../stages' })).failed).toBe(true);
    expect(app.requests).toEqual([]);
  });
});

describe('lessons made from a material', () => {
  it('asks for the origin of every planned scene', async () => {
    const refused = await call('criar_aula', { ...LESSON, material: '/aulas/cap3.pdf' });
    expect(refused.failed).toBe(true);
    expect(refused.body.problemas).toMatchObject([{ campo: 'roteiro[2].origem' }]);
    expect(app.documents.size).toBe(0);
  });

  it('remembers the material, so another session can reread it', async () => {
    const roteiro = LESSON.roteiro.map((item) => ({ origem: 'complemento', ...item }));
    const { body } = await call('criar_aula', { ...LESSON, roteiro, material: '/aulas/cap3.pdf' });
    const lesson = (await call('ler_aula', { id_aula: body.id_aula })).body;
    expect(lesson.pedido).toBe('Aula de graduação, 40 minutos\n\nMaterial: /aulas/cap3.pdf');
  });

  it('does not ask for a label when the lesson has no material', async () => {
    const roteiro = LESSON.roteiro.map((item) => ({ ...item, origem: 'complemento' }));
    const { body } = await call('criar_aula', { ...LESSON, roteiro });
    expect((await save(body.id_aula, 1)).body.avisos).toBeUndefined();
  });

  it('warns when a scene does not show its origin', async () => {
    const id = await create();
    expect((await save(id, 1)).body.avisos).toBeUndefined();
    const hidden = structuredClone(slideExample);
    hidden.conteudo.canvas.elements = hidden.conteudo.canvas.elements.filter(
      (element) => element.id !== 'origem',
    );
    expect((await save(id, 1, hidden)).body.avisos).toEqual([
      expect.stringContaining('não mostra a origem "p. 3"'),
    ]);
  });
});

describe('ler_respostas', () => {
  let id: string;
  const attempt = (sceneId: string, records: (typeof app.attempts)[number]['records']) =>
    app.attempts.push({
      id: `quiz-attempt:${sceneId}:${app.attempts.length}`,
      sceneId,
      createdAt: new Date(Date.UTC(2026, 0, 1 + app.attempts.length)).toISOString(),
      records,
    });
  const read = async () => (await call('ler_respostas', { id_aula: id })).body.quizzes[0];

  beforeEach(async () => {
    id = await create();
    await save(id, 2);
  });

  it('puts each answer next to the key and the grading criteria', async () => {
    const answers = { q1: 'A', q2: ['A'], q3: 'Porque é grande.' };
    const results = [
      { questionId: 'q1', correct: true, earned: 10 },
      { questionId: 'q2', correct: false, earned: 0 },
      // What the app records when no model is configured.
      { questionId: 'q3', correct: null, earned: 5, aiComment: 'Grading service unavailable.' },
    ];
    attempt(`${id}-cena-2`, [
      { phase: 'submitted', answers },
      { phase: 'reviewed', answers, results },
    ]);
    const quiz = await read();
    expect(quiz).toMatchObject({ ordem: 2, estado: 'enviado' });
    expect(quiz.questoes).toMatchObject([
      { id: 'q1', resposta: 'A', gabarito: ['A'], acertou: true },
      { id: 'q2', resposta: ['A'], gabarito: ['A', 'C'], acertou: false },
      {
        id: 'q3',
        resposta: 'Porque é grande.',
        criterio: expect.stringContaining('massa maior'),
        nota_no_app: 'não corrigida',
      },
    ]);
  });

  it('prefers the last sent attempt to the empty one a retry opens', async () => {
    attempt(`${id}-cena-2`, [{ phase: 'submitted', answers: { q1: 'B' } }]);
    attempt(`${id}-cena-2`, [{ phase: 'submitted', answers: { q1: 'C' } }]);
    attempt(`${id}-cena-2`, [{ phase: 'draft', answers: {} }]);
    expect(await read()).toMatchObject({
      estado: 'enviado',
      questoes: [{ resposta: 'C' }, {}, {}],
    });
  });

  it('says when nothing was sent yet', async () => {
    expect((await read()).estado).toBe('sem respostas');
    attempt('outra-cena', [{ phase: 'submitted', answers: { q1: 'B' } }]);
    expect((await read()).estado).toBe('sem respostas');
    attempt(`${id}-cena-2`, [{ phase: 'draft', answers: { q1: 'B' } }]);
    expect(await read()).toMatchObject({
      estado: 'rascunho',
      questoes: [{ resposta: 'B' }, {}, {}],
    });
  });

  it('refuses a scene that is not a quiz', async () => {
    const { failed, body } = await call('ler_respostas', { id_aula: id, ordem: 1 });
    expect(failed).toBe(true);
    expect(body.erro).toContain('não é um quiz');
  });
});

describe('obter_formato', () => {
  it.each(['slide', 'quiz', 'interativa', 'acoes'])('keeps %s small', async (tipo) => {
    const { body } = await call('obter_formato', { tipo });
    expect(body.exemplo).toBeDefined();
    expect(JSON.stringify(body).length).toBeLessThan(16_000);
  });

  it('gives one specific element or action on request', async () => {
    const table = await call('obter_formato', { tipo: 'slide', detalhe: 'table' });
    expect(Object.keys(table.body.esquema)).toContain('PPTTableElement');
    const unknown = await call('obter_formato', { tipo: 'slide', detalhe: 'mapa' });
    expect(unknown.failed).toBe(true);
    expect(unknown.body.erro).toContain('table');
  });

  it('gives an actions example that is valid on a slide', async () => {
    const id = await create();
    const { failed, body } = await save(id, 1, {
      conteudo: slideExample.conteudo,
      acoes: actionsExample.acoes,
    });
    expect(failed).toBe(false);
    expect(body).toMatchObject({ gravada: 1, faltam: [2, 3] });
    expect(body.avisos).toBeUndefined();
  });
});
