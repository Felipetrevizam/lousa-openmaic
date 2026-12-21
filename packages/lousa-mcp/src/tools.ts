import { randomBytes } from 'node:crypto';
import {
  validateStage,
  type GeneratedAgentConfig,
  type QuizQuestion,
  type Stage,
} from '@openmaic/dsl';
import {
  AppError,
  type LessonDocument,
  type OpenMaicClient,
  type OutlineItem,
  type QuizAttempt,
  type StoredScene,
} from './client.js';
import { checkScene, prepareScene, type SupportedSceneType } from './prepare.js';
import { dedupe, fieldPath, stageSchemaProblems, type Problem } from './schema.js';

export const SCENE_KINDS = ['slide', 'quiz', 'interativa'] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

export const ROLES = ['professor', 'assistente', 'aluno'] as const;
export type Role = (typeof ROLES)[number];

export interface CreateLessonInput {
  titulo: string;
  idioma: string;
  pedido: string;
  descricao?: string;
  material?: string;
  personagens: { id: string; nome: string; papel: Role; personalidade: string; avatar?: string }[];
  roteiro: {
    tipo: SceneKind;
    titulo: string;
    descricao: string;
    pontos_chave: string[];
    origem?: string;
    tipo_interativo?: string;
  }[];
}

export interface SaveSceneInput {
  id_aula: string;
  ordem: number;
  conteudo: unknown;
  acoes: unknown;
  titulo?: string;
}

/** A refusal the author can fix; the message and problems go back as they are. */
export class LessonError extends Error {
  constructor(
    message: string,
    readonly problems: Problem[] = [],
    readonly warnings: string[] = [],
  ) {
    super(message);
    this.name = 'LessonError';
  }
}

const KIND_TO_TYPE: Record<SceneKind, SupportedSceneType> = {
  slide: 'slide',
  quiz: 'quiz',
  interativa: 'interactive',
};

const kindOf = (type: string) => (type === 'interactive' ? 'interativa' : type);

const ROLE_DEFAULTS: Record<Role, { role: string; avatars: string[]; colors: string[] }> = {
  professor: {
    role: 'teacher',
    avatars: ['/avatars/teacher.png', '/avatars/teacher-2.png'],
    colors: ['#3b82f6', '#0ea5e9'],
  },
  assistente: {
    role: 'assistant',
    avatars: ['/avatars/assist.png', '/avatars/assist-2.png'],
    colors: ['#10b981', '#14b8a6'],
  },
  aluno: {
    role: 'student',
    avatars: [
      '/avatars/curious.png',
      '/avatars/thinker.png',
      '/avatars/note-taker.png',
      '/avatars/clown.png',
    ],
    colors: ['#f59e0b', '#ec4899', '#8b5cf6', '#ef4444'],
  },
};

function buildRoster(input: CreateLessonInput['personagens']): GeneratedAgentConfig[] {
  const problems: Problem[] = [];
  const ids = new Set<string>();
  const counts: Record<Role, number> = { professor: 0, assistente: 0, aluno: 0 };
  const roster = input.map((person, index) => {
    if (ids.has(person.id)) {
      problems.push({
        campo: `personagens[${index}].id`,
        problema: 'id repetido',
        esperado: 'um id diferente para cada personagem',
        recebido: person.id,
      });
    }
    ids.add(person.id);
    const defaults = ROLE_DEFAULTS[person.papel];
    const position = counts[person.papel]++;
    return {
      id: person.id,
      name: person.nome,
      role: defaults.role,
      persona: person.personalidade,
      avatar: person.avatar ?? defaults.avatars[position % defaults.avatars.length]!,
      color: defaults.colors[position % defaults.colors.length]!,
      priority: person.papel === 'professor' ? 10 : person.papel === 'assistente' ? 7 : 5,
    };
  });
  if (counts.professor === 0) {
    problems.push({
      campo: 'personagens',
      problema: 'aula sem professor',
      esperado: 'pelo menos um personagem com papel "professor"',
    });
  }
  if (problems.length > 0)
    throw new LessonError('Personagens inválidos. Nada foi gravado.', problems);
  return roster;
}

function checkStage(stage: Stage): Problem[] {
  const contract = validateStage(stage);
  return dedupe([
    ...stageSchemaProblems(stage),
    ...(contract.valid
      ? []
      : contract.errors.map(({ path, message }) => ({
          campo: fieldPath(path),
          problema: message,
        }))),
  ]);
}

const outlinesOf = (document: LessonDocument): OutlineItem[] =>
  [...(document.outline?.outlines ?? [])].sort((a, b) => a.order - b.order);

function missingOrders(document: LessonDocument): number[] {
  const saved = new Set(document.scenes.map((scene) => scene.order));
  return outlinesOf(document)
    .map((item) => item.order)
    .filter((order) => !saved.has(order));
}

const WORDS_PER_MINUTE = 130;
const wordSegmenter = new Intl.Segmenter(undefined, { granularity: 'word' });

/** How long the narration lasts, so the promised length can be checked. */
function speechMinutes(scenes: { actions?: readonly { type: string }[] }[]): number {
  let words = 0;
  for (const action of scenes.flatMap((scene) => scene.actions ?? [])) {
    if (action.type !== 'speech') continue;
    for (const part of wordSegmenter.segment((action as { text?: string }).text ?? '')) {
      if (part.isWordLike) words += 1;
    }
  }
  return Math.round((words / WORDS_PER_MINUTE) * 10) / 10;
}

/** The words on a scene, for a summary that does not carry its whole JSON. */
function sceneText(content: Record<string, unknown>): string {
  const canvas = content.canvas as { elements?: Record<string, unknown>[] } | undefined;
  const questions = content.questions as { question?: string }[] | undefined;
  const parts =
    canvas?.elements?.map((element) =>
      String(
        element.content ??
          (element.text as { content?: string } | undefined)?.content ??
          element.latex ??
          (element.data as { text?: string }[][] | undefined)
            ?.flat?.()
            .map((cell) => cell.text)
            .join(' ; ') ??
          '',
      ),
    ) ??
    questions?.map((question) => question.question ?? '') ??
    [];
  return parts
    .map((part) =>
      part
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join(' | ');
}

/** Drop the KaTeX snapshot: it is long, and rebuilt whenever a scene is saved. */
function withoutSnapshots(content: Record<string, unknown>): Record<string, unknown> {
  const canvas = content.canvas as { elements?: Record<string, unknown>[] } | undefined;
  if (!canvas?.elements) return content;
  return {
    ...content,
    canvas: {
      ...canvas,
      elements: canvas.elements.map((element) => {
        if (element.type !== 'latex') return element;
        const { html: _html, ...rest } = element;
        return rest;
      }),
    },
  };
}

/** The lesson operations, independent of the MCP transport. */
export class LessonTools {
  constructor(private readonly client: OpenMaicClient) {}

  async checkEnvironment() {
    let version: string | undefined;
    try {
      version = (await this.client.health()).version;
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return { no_ar: false, endereco: this.client.baseUrl, problema: error.message };
    }
    try {
      const lessons = await this.client.listLessons();
      return {
        no_ar: true,
        endereco: this.client.baseUrl,
        versao: version,
        pode_gravar: true,
        aulas: lessons.length,
      };
    } catch (error) {
      if (!(error instanceof AppError)) throw error;
      return {
        no_ar: true,
        endereco: this.client.baseUrl,
        versao: version,
        pode_gravar: false,
        problema:
          error.status === 404
            ? 'O OpenMAIC está no ar, mas sem banco de dados. Configure DATABASE_URL.'
            : error.message,
      };
    }
  }

  async createLesson(input: CreateLessonInput) {
    const withoutSource = input.material
      ? input.roteiro.flatMap((item, index) => (item.origem ? [] : [index]))
      : [];
    if (withoutSource.length > 0) {
      throw new LessonError(
        'Roteiro sem origem. Nada foi gravado.',
        withoutSource.map((index) => ({
          campo: `roteiro[${index}].origem`,
          problema: 'a aula usa um material, mas a cena não diz de onde vem',
          esperado: 'página ou seção do material, ex.: "p. 3", ou "complemento"',
        })),
      );
    }
    const now = Date.now();
    const id = `stage-${randomBytes(9).toString('base64url')}`;
    const stage: LessonDocument['stage'] = {
      id,
      name: input.titulo,
      ...(input.descricao ? { description: input.descricao } : {}),
      languageDirective: `Idioma da aula: ${input.idioma}. Todo o texto e toda a narração devem estar neste idioma.`,
      createdAt: now,
      updatedAt: now,
      generatedAgentConfigs: buildRoster(input.personagens),
    };
    const problems = checkStage(stage);
    if (problems.length > 0) throw new LessonError('Aula inválida. Nada foi gravado.', problems);

    const outlines: OutlineItem[] = input.roteiro.map((item, index) => ({
      id: `roteiro_${index + 1}`,
      type: KIND_TO_TYPE[item.tipo],
      title: item.titulo,
      description: item.descricao,
      keyPoints: item.pontos_chave,
      order: index + 1,
      ...(item.tipo === 'interativa' ? { widgetType: item.tipo_interativo ?? 'simulation' } : {}),
      // Without a material the whole lesson is the author's own: nothing to label.
      ...(item.origem && (input.material || item.origem !== 'complemento')
        ? { origem: item.origem }
        : {}),
    }));
    await this.client.putLesson({
      stage,
      scenes: [],
      outline: {
        outlines,
        // Kept with the request so another session can reread the material.
        requirement: input.material
          ? `${input.pedido}\n\nMaterial: ${input.material}`
          : input.pedido,
        generationComplete: false,
        createdAt: now,
        updatedAt: now,
      },
    });
    return {
      id_aula: id,
      cenas: outlines.map((item) => ({
        ordem: item.order,
        tipo: kindOf(item.type),
        titulo: item.title,
      })),
      proximo_passo:
        'Grave cada cena com salvar_cena. Só abra a aula no navegador depois de finalizar_aula.',
    };
  }

  async saveScene(input: SaveSceneInput) {
    const document = await this.client.getLesson(input.id_aula);
    const item = outlinesOf(document).find(({ order }) => order === input.ordem);
    const existing = document.scenes.find(({ order }) => order === input.ordem);
    const type = item?.type ?? existing?.type;
    if (!type) {
      throw new LessonError(`A aula não tem a cena ${input.ordem}.`, [
        {
          campo: 'ordem',
          problema: 'cena fora do roteiro',
          esperado: `um de ${outlinesOf(document)
            .map(({ order }) => order)
            .join(', ')}`,
          recebido: String(input.ordem),
        },
      ]);
    }
    if (type !== 'slide' && type !== 'quiz' && type !== 'interactive') {
      throw new LessonError(
        `A cena ${input.ordem} é do tipo ${type}, que depende de um modelo durante a aula e não pode ser gravada aqui.`,
      );
    }
    const { scene, problems, warnings } = prepareScene({
      id: existing?.id ?? `${input.id_aula}-cena-${input.ordem}`,
      stageId: input.id_aula,
      order: input.ordem,
      title: input.titulo ?? existing?.title ?? item!.title,
      type,
      content: input.conteudo,
      actions: input.acoes,
      agentIds: (document.stage.generatedAgentConfigs ?? []).map((agent) => agent.id),
      widgetType: item?.widgetType,
      existing,
    });
    if (problems.length > 0) {
      throw new LessonError(
        `A cena ${input.ordem} não foi gravada. Corrija os campos abaixo e chame salvar_cena de novo.`,
        problems,
        warnings,
      );
    }
    if (item?.origem && type !== 'quiz' && !shows(scene.content, item.origem)) {
      warnings.push(
        `A cena não mostra a origem ${JSON.stringify(item.origem)}. Escreva-a em um texto visível.`,
      );
    }
    await this.client.putScene(scene);
    return {
      gravada: input.ordem,
      minutos_de_fala: speechMinutes([scene]),
      ...(warnings.length > 0 ? { avisos: warnings } : {}),
      faltam: missingOrders(document).filter((order) => order !== input.ordem),
    };
  }

  private inspect(document: LessonDocument) {
    const problems = checkStage(document.stage);
    const roster = new Set(document.stage.generatedAgentConfigs?.map((agent) => agent.id));
    const scenes = [...document.scenes].sort((a, b) => a.order - b.order);
    const orders = new Set<number>();
    for (const scene of scenes) {
      const prefix = `cena ${scene.order}: `;
      if (orders.has(scene.order)) {
        problems.push({ campo: `${prefix}order`, problema: 'há duas cenas nesta posição' });
      }
      orders.add(scene.order);
      problems.push(...checkScene(scene).map((p) => ({ ...p, campo: prefix + p.campo })));
      scene.actions?.forEach((action, index) => {
        const agentId = (action as { agentId?: string }).agentId;
        if (agentId !== undefined && !roster.has(agentId)) {
          problems.push({
            campo: `${prefix}acoes[${index}].agentId`,
            problema: 'personagem que não existe nesta aula',
            recebido: agentId,
          });
        }
      });
    }
    const missing = missingOrders(document);
    const empty = scenes.length === 0 && missing.length === 0;
    return { valid: problems.length === 0 && missing.length === 0 && !empty, problems, missing };
  }

  async validateLesson(id: string) {
    const document = await this.client.getLesson(id);
    const { valid, problems, missing } = this.inspect(document);
    return {
      valida: valid,
      cenas_gravadas: document.scenes.length,
      minutos_de_fala: speechMinutes(document.scenes),
      faltam: missing,
      problemas: problems,
    };
  }

  async finishLesson(id: string) {
    const document = await this.client.getLesson(id);
    const { valid, problems, missing } = this.inspect(document);
    if (!valid) {
      throw new LessonError(
        missing.length > 0
          ? `A aula não foi finalizada: faltam as cenas ${missing.join(', ')}.`
          : 'A aula não foi finalizada: não há cenas ou alguma delas tem problemas.',
        problems,
      );
    }
    await this.client.markComplete(id);
    return { link: this.client.lessonUrl(id), cenas: document.scenes.length };
  }

  async readAnswers(id: string, order?: number) {
    const document = await this.client.getLesson(id);
    const quizzes = document.scenes
      .filter((scene) => scene.type === 'quiz' && (order === undefined || scene.order === order))
      .sort((a, b) => a.order - b.order);
    if (quizzes.length === 0) {
      throw new LessonError(
        order === undefined ? 'A aula não tem quiz gravado.' : `A cena ${order} não é um quiz.`,
      );
    }
    return {
      id_aula: id,
      titulo: document.stage.name,
      quizzes: await Promise.all(
        quizzes.map(async (scene) =>
          quizReport(scene, await this.client.listQuizAttempts(id, scene.id)),
        ),
      ),
    };
  }

  async readLesson(id?: string, order?: number) {
    if (!id) {
      const lessons = await this.client.listLessons();
      // The list endpoint does not know the outline, and its updatedAt does not
      // move when a scene is saved, so what is missing comes from each lesson.
      const aulas = await Promise.all(
        lessons
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
          .map(async ({ id: id_aula, name, createdAt }) => ({
            id_aula,
            titulo: name,
            ...(createdAt ? { criada_em: new Date(createdAt).toISOString() } : {}),
            ...(await this.client.getLesson(id_aula).then(
              (document) => ({ faltam: missingOrders(document) }),
              () => ({ aviso: 'não foi possível ler esta aula' }),
            )),
          })),
      );
      return { aulas };
    }
    const document = await this.client.getLesson(id);
    const outlines = outlinesOf(document);
    if (order !== undefined) {
      const scene = document.scenes.find((candidate) => candidate.order === order);
      const item = outlines.find((candidate) => candidate.order === order);
      if (!scene) {
        throw new LessonError(
          item ? `A cena ${order} ainda não foi gravada.` : `A aula não tem a cena ${order}.`,
        );
      }
      return {
        ordem: order,
        tipo: kindOf(scene.type),
        titulo: scene.title,
        ...(item ? { roteiro: outlineSummary(item) } : {}),
        conteudo: withoutSnapshots(scene.content),
        acoes: scene.actions ?? [],
      };
    }
    const orders = [
      ...new Set([...outlines, ...document.scenes].map((candidate) => candidate.order)),
    ].sort((a, b) => a - b);
    return {
      id_aula: id,
      titulo: document.stage.name,
      idioma: document.stage.languageDirective,
      pedido: document.outline?.requirement,
      link: this.client.lessonUrl(id),
      personagens: (document.stage.generatedAgentConfigs ?? []).map((agent) => ({
        id: agent.id,
        nome: agent.name,
        papel: agent.role,
        personalidade: agent.persona,
      })),
      cenas: orders.map((position) => {
        const item = outlines.find((candidate) => candidate.order === position);
        const scene = document.scenes.find((candidate) => candidate.order === position);
        return {
          ordem: position,
          tipo: kindOf(scene?.type ?? item!.type),
          titulo: scene?.title ?? item!.title,
          gravada: scene !== undefined,
          ...(item ? outlineSummary(item) : {}),
          ...(scene ? { texto: sceneText(scene.content), falas: speeches(scene.actions) } : {}),
        };
      }),
      faltam: missingOrders(document),
    };
  }
}

/** Whether a scene displays the text, whatever the case or line breaks. */
function shows(content: Record<string, unknown>, text: string): boolean {
  const plain = (value: string) => value.replace(/\s+/g, ' ').toLowerCase();
  const visible = typeof content.html === 'string' ? content.html : sceneText(content);
  return plain(visible).includes(plain(text));
}

const PHASES: Record<QuizAttempt['phase'], string> = {
  draft: 'rascunho',
  submitted: 'enviado',
  reviewed: 'enviado',
};

/**
 * What the learner answered, next to what the quiz expects. "Try again" opens
 * a new empty attempt, so the latest one that was sent takes precedence.
 */
function quizReport(scene: StoredScene, attempts: QuizAttempt[]) {
  const attempt =
    attempts.findLast(({ phase }) => phase !== 'draft') ??
    attempts.findLast(({ answers }) => Object.keys(answers).length > 0);
  const questions = scene.content.questions as QuizQuestion[];
  return {
    ordem: scene.order,
    titulo: scene.title,
    estado: attempt ? PHASES[attempt.phase] : 'sem respostas',
    questoes: questions.map((question) => {
      const open = question.type === 'short_answer';
      const result = attempt?.results?.find(({ questionId }) => questionId === question.id);
      return {
        id: question.id,
        tipo: question.type,
        pergunta: question.question,
        pontos: question.points ?? 1,
        resposta: attempt?.answers[question.id] ?? null,
        ...(open
          ? {
              criterio: question.commentPrompt,
              // Without a model the app gives half the points and leaves
              // `correct` empty, which is not a grade.
              nota_no_app: result && result.correct !== null ? result.earned : 'não corrigida',
            }
          : {
              opcoes: question.options,
              gabarito: question.answer,
              ...(result ? { acertou: result.correct } : {}),
            }),
        explicacao: question.analysis,
      };
    }),
  };
}

function outlineSummary(item: OutlineItem) {
  return {
    descricao: item.description,
    pontos_chave: item.keyPoints,
    ...(item.origem ? { origem: item.origem } : {}),
  };
}

function speeches(actions: LessonDocument['scenes'][number]['actions']): string[] {
  return (actions ?? []).flatMap((action) =>
    action.type === 'speech'
      ? [action.agentId ? `${action.agentId}: ${action.text}` : action.text]
      : [],
  );
}
