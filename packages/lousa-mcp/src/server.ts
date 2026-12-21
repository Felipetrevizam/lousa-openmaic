import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { AppError, type OpenMaicClient } from './client.js';
import { FORMATS, getFormat } from './formats.js';
import { LessonError, LessonTools, ROLES, SCENE_KINDS } from './tools.js';

export const SERVER_VERSION = '0.2.0';

const lessonId = z
  .string()
  .regex(/^[\w-]{1,128}$/, 'use o id_aula devolvido por criar_aula ou ler_aula')
  .describe('Identificador da aula, devolvido por criar_aula');

const text = (label: string, max = 4000) => z.string().trim().min(1).max(max).describe(label);

const sceneOrder = z.number().int().min(1).describe('Posição da cena no roteiro, a partir de 1');

function success(value: unknown): CallToolResult {
  return { content: [{ type: 'text', text: JSON.stringify(value) }] };
}

function failure(error: unknown): CallToolResult {
  const body =
    error instanceof LessonError
      ? {
          erro: error.message,
          ...(error.problems.length > 0 ? { problemas: error.problems } : {}),
          ...(error.warnings.length > 0 ? { avisos: error.warnings } : {}),
        }
      : error instanceof AppError
        ? { erro: error.message, ...(error.details ? { detalhes: error.details } : {}) }
        : { erro: error instanceof Error ? error.message : String(error) };
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(body) }] };
}

async function run(operation: () => unknown): Promise<CallToolResult> {
  try {
    return success(await operation());
  } catch (error) {
    return failure(error);
  }
}

export function createServer(client: OpenMaicClient): McpServer {
  const tools = new LessonTools(client);
  const server = new McpServer(
    { name: 'lousa', version: SERVER_VERSION },
    {
      instructions:
        'Grava aulas interativas no OpenMAIC deste computador. Ordem: verificar_ambiente, criar_aula, obter_formato (um por vez), salvar_cena para cada cena, validar_aula, finalizar_aula. Para retomar uma aula interrompida, use ler_aula e grave as cenas listadas em "faltam".',
    },
  );
  const readOnly = { readOnlyHint: true, openWorldHint: false };
  const write = { readOnlyHint: false, destructiveHint: false, openWorldHint: false };

  server.registerTool(
    'verificar_ambiente',
    {
      title: 'Verificar ambiente',
      description:
        'Diz se o OpenMAIC está no ar neste computador, qual versão responde e se grava.',
      annotations: readOnly,
    },
    () => run(() => tools.checkEnvironment()),
  );

  server.registerTool(
    'obter_formato',
    {
      title: 'Obter formato',
      description:
        'Devolve o esquema, as regras e um exemplo válido de um tipo de cena, ou das ações. Peça um tipo por vez, só quando for escrevê-lo.',
      inputSchema: {
        tipo: z.enum(FORMATS),
        detalhe: z
          .string()
          .optional()
          .describe(
            'Um tipo específico de elemento (com tipo "slide", ex.: "table") ou de ação (com tipo "acoes", ex.: "wb_draw_chart")',
          ),
      },
      annotations: readOnly,
    },
    ({ tipo, detalhe }) => run(() => getFormat(tipo, detalhe)),
  );

  server.registerTool(
    'criar_aula',
    {
      title: 'Criar aula',
      description:
        'Cria a aula com título, idioma, personagens e roteiro, ainda sem cenas. Use depois que a pessoa aprovar o roteiro. Cada chamada cria uma aula nova.',
      inputSchema: {
        titulo: text('Título da aula', 120),
        idioma: text('Idioma da aula, ex.: pt-BR', 40),
        pedido: text('O que a pessoa pediu, incluindo nível e duração'),
        descricao: text('Resumo de uma frase', 500).optional(),
        material: text(
          'Caminho ou nome do material usado. Com ele, toda cena do roteiro precisa de origem',
          1000,
        ).optional(),
        personagens: z
          .array(
            z.object({
              id: z
                .string()
                .regex(/^[\w-]{1,40}$/, 'use letras sem acento, números, _ ou -')
                .describe('Usado em agentId nas falas'),
              nome: text('Nome mostrado na aula', 60),
              papel: z.enum(ROLES),
              personalidade: text('Como a personagem fala e o que faz na aula'),
              avatar: z
                .string()
                .regex(/^\/avatars\/[\w-]+\.(png|svg)$/)
                .optional()
                .describe('Padrão conforme o papel'),
            }),
          )
          .min(1)
          .max(8)
          .describe('Pelo menos um professor'),
        roteiro: z
          .array(
            z.object({
              tipo: z.enum(SCENE_KINDS),
              titulo: text('Título da cena', 200),
              descricao: text('O que a cena ensina'),
              pontos_chave: z.array(text('Ponto-chave', 500)).min(1),
              origem: text(
                'Página ou seção do material, ou "complemento" se não estiver nele',
                300,
              ).optional(),
              tipo_interativo: z
                .enum(['simulation', 'diagram', 'code', 'game', 'visualization3d'])
                .optional()
                .describe('Só para cenas interativas'),
            }),
          )
          .min(1)
          .max(60)
          .describe('Cenas na ordem em que serão mostradas'),
      },
      annotations: write,
    },
    (input) => run(() => tools.createLesson(input)),
  );

  server.registerTool(
    'salvar_cena',
    {
      title: 'Salvar cena',
      description:
        'Valida e grava uma cena do roteiro. Se houver problema, nada é gravado e a resposta diz campo, problema e valor esperado. Chamar de novo com a mesma ordem substitui a cena.',
      inputSchema: {
        id_aula: lessonId,
        ordem: sceneOrder,
        titulo: text('Novo título, se mudar', 200).optional(),
        conteudo: z
          .record(z.string(), z.unknown())
          .describe('Conteúdo no formato devolvido por obter_formato'),
        acoes: z
          .array(z.record(z.string(), z.unknown()))
          .describe('Falas e efeitos, na ordem em que acontecem'),
      },
      annotations: { ...write, idempotentHint: true, destructiveHint: true },
    },
    (input) => run(() => tools.saveScene(input)),
  );

  server.registerTool(
    'validar_aula',
    {
      title: 'Validar aula',
      description: 'Verifica a aula inteira e lista problemas e cenas que faltam. Não altera nada.',
      inputSchema: { id_aula: lessonId },
      annotations: readOnly,
    },
    ({ id_aula }) => run(() => tools.validateLesson(id_aula)),
  );

  server.registerTool(
    'finalizar_aula',
    {
      title: 'Finalizar aula',
      description: 'Valida a aula, marca como concluída e devolve o link para abrir no navegador.',
      inputSchema: { id_aula: lessonId },
      annotations: { ...write, idempotentHint: true },
    },
    ({ id_aula }) => run(() => tools.finishLesson(id_aula)),
  );

  server.registerTool(
    'ler_aula',
    {
      title: 'Ler aula',
      description:
        'Sem parâmetros, lista as aulas, da criada por último para a mais antiga, com as cenas que faltam em cada uma. Com id_aula, resume a aula e diz quais cenas faltam. Com ordem, devolve uma cena completa, no formato aceito por salvar_cena.',
      inputSchema: { id_aula: lessonId.optional(), ordem: sceneOrder.optional() },
      annotations: readOnly,
    },
    ({ id_aula, ordem }) => run(() => tools.readLesson(id_aula, ordem)),
  );

  server.registerTool(
    'ler_respostas',
    {
      title: 'Ler respostas do quiz',
      description:
        'Devolve o que a pessoa respondeu nos quizzes de uma aula, com gabarito e critério de correção. Com ordem, só um quiz. Não altera nada.',
      inputSchema: { id_aula: lessonId, ordem: sceneOrder.optional() },
      annotations: readOnly,
    },
    ({ id_aula, ordem }) => run(() => tools.readAnswers(id_aula, ordem)),
  );

  return server;
}
