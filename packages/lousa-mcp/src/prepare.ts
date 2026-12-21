/**
 * Turn what the author wrote into a scene the app can store.
 *
 * This runs the same finishing steps as the original generator (element
 * defaults, KaTeX snapshots, interactive HTML post-processing). The original
 * drops an element it cannot repair and logs a warning; here every one of
 * those cases becomes a {@link Problem}, so nothing disappears silently.
 */
import katex from 'katex';
import {
  collectCourseIssues,
  normalizeElement,
  safeKatexOptions,
  validateScene,
  type CourseIssueScene,
  type PPTElement,
  type PPTShapeElement,
  type QuizQuestion,
} from '@openmaic/dsl';
import {
  buildCompleteScene,
  extractWidgetConfig,
  findInteractiveScriptSyntaxFailure,
  findQuizOptionsContractFailure,
  postProcessInteractiveHtml,
  type WidgetType,
} from '@openmaic/generation';
import { validateShapeGeometry } from '@openmaic/geometry';
import type { StoredScene } from './client.js';
import { dedupe, fieldPath, preview, sceneSchemaProblems, type Problem } from './schema.js';

type Raw = Record<string, unknown>;

export type SupportedSceneType = 'slide' | 'quiz' | 'interactive';

export interface SceneDraft {
  id: string;
  stageId: string;
  order: number;
  title: string;
  type: SupportedSceneType;
  content: unknown;
  actions: unknown;
  /** Ids of the characters in the lesson's roster. */
  agentIds: readonly string[];
  /** Used when the content does not name a widget type itself. */
  widgetType?: string;
  /** The stored scene being replaced, when there is one. */
  existing?: StoredScene;
}

export interface PreparedScene {
  scene: StoredScene;
  problems: Problem[];
  warnings: string[];
}

const CANVAS_WIDTH = 1000;
const CANVAS_HEIGHT = 562.5;

/**
 * The contract's default font is a Chinese one that most computers here lack,
 * and the browser then falls back to a serif. Arial or a metric-compatible
 * substitute exists on macOS, Windows and Linux.
 */
export const DEFAULT_FONT = 'Arial';

function isObject(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const isBlank = (value: unknown) => typeof value !== 'string' || value.trim() === '';

const plainText = (html: string) =>
  html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .trim();

/** Give every list item an id, and report the ones that repeat. */
function withIds(items: unknown[], prefix: string, path: string, problems: Problem[]): unknown[] {
  const seen = new Set<unknown>(items.filter(isObject).map((item) => item.id));
  const used = new Set<unknown>();
  return items.map((item, index) => {
    if (!isObject(item)) return item;
    let id = item.id;
    if (id === undefined) {
      let next = index + 1;
      while (seen.has(`${prefix}${next}`)) next += 1;
      id = `${prefix}${next}`;
      seen.add(id);
    } else if (used.has(id)) {
      problems.push({
        campo: `${path}[${index}].id`,
        problema: 'id repetido',
        esperado: 'um id diferente para cada item',
        recebido: preview(id),
      });
    }
    used.add(id);
    return { ...item, id };
  });
}

/** `normalizeElement` errors read "`field` must be X, got Y". */
function normalizationProblem(campo: string, error: unknown): Problem {
  const message = error instanceof Error ? error.message : String(error);
  const match = /`([^`]+)` must be ([\s\S]+), got ([\s\S]*)$/.exec(message);
  if (!match) return { campo, problema: message.replace('@openmaic/dsl: ', '') };
  return {
    campo: `${campo}.${match[1]}`,
    problema: 'valor inválido',
    esperado: match[2],
    recebido: match[3]!.slice(0, 80),
  };
}

/** Media the stored scene already shows, including the app's opaque asset ids. */
function storedSources(scene: StoredScene | undefined): Set<unknown> {
  const canvas = scene?.content.canvas as { elements?: Raw[] } | undefined;
  return new Set(canvas?.elements?.map((element) => element.src).filter(Boolean));
}

function prepareElement(
  raw: unknown,
  campo: string,
  knownSources: ReadonlySet<unknown>,
  problems: Problem[],
  warnings: string[],
) {
  if (!isObject(raw)) return raw;
  let element: Raw = raw;
  // Lines are drawn from `start` to `end` and have no rotation in the contract.
  if (raw.type !== 'line' && raw.rotate === undefined) element = { ...raw, rotate: 0 };
  if (raw.type === 'text') element = { defaultFontName: DEFAULT_FONT, ...element };
  if (raw.type === 'shape' && isObject(raw.text)) {
    element = { ...element, text: { defaultFontName: DEFAULT_FONT, ...raw.text } };
  }

  try {
    element = normalizeElement(element) as unknown as Raw;
  } catch (error) {
    // An unknown `type` is reported by the schema, which lists the valid ones.
    if (!/unknown element type/.test(String(error))) {
      problems.push(normalizationProblem(campo, error));
    }
    return element;
  }

  if (element.type === 'text' && typeof element.content === 'string') {
    if (!plainText(element.content)) {
      problems.push({
        campo: `${campo}.content`,
        problema: 'texto vazio',
        esperado: 'HTML com texto, por exemplo <p style="font-size: 20px;">…</p>',
      });
    }
  }

  if (element.type === 'shape') {
    const geometry = validateShapeGeometry(element as unknown as PPTShapeElement);
    if (!geometry.ok) {
      problems.push({
        campo: `${campo}.${geometry.error.field}`,
        problema: `forma inválida: ${geometry.error.message}`,
        esperado: 'path SVG válido e viewBox, width e height maiores que zero',
      });
    }
  }

  if (element.type === 'latex' && typeof element.latex === 'string') {
    try {
      const html = katex.renderToString(
        element.latex,
        safeKatexOptions({ throwOnError: true, displayMode: true, output: 'html' }),
      );
      element = { ...element, html, fixedRatio: true };
    } catch (error) {
      problems.push({
        campo: `${campo}.latex`,
        problema: error instanceof Error ? error.message : String(error),
        esperado: 'LaTeX aceito pelo KaTeX, sem cifrões em volta',
        recebido: preview(element.latex),
      });
    }
  }

  if (element.type === 'image' || element.type === 'video') {
    // A local path or a made-up name would load nothing in the browser.
    const loads = typeof element.src === 'string' && /^(data:|https?:\/\/)/i.test(element.src);
    if (!loads && !knownSources.has(element.src)) {
      problems.push({
        campo: `${campo}.src`,
        problema:
          'o navegador não consegue abrir esta mídia; imagens e vídeos não são gerados aqui',
        esperado: 'URL data: ou http(s), ou ilustração feita com shape, line ou cena interativa',
        recebido: preview(element.src),
      });
    } else if (/^https?:/i.test(String(element.src))) {
      warnings.push(`${campo}.src vem da internet e não aparecerá sem conexão.`);
    }
  }

  const { left, top, width, height } = element;
  if (
    [left, top, width].every((value) => typeof value === 'number') &&
    ((left as number) < 0 ||
      (top as number) < 0 ||
      (left as number) + (width as number) > CANVAS_WIDTH ||
      (typeof height === 'number' && (top as number) + height > CANVAS_HEIGHT))
  ) {
    warnings.push(
      `${campo} (${String(element.id)}) sai da área do slide, que mede ${CANVAS_WIDTH} × ${CANVAS_HEIGHT}.`,
    );
  }
  return element;
}

function prepareSlide(
  content: Raw,
  existing: StoredScene | undefined,
  problems: Problem[],
  warnings: string[],
): Raw | undefined {
  const canvas = content.canvas;
  if (!isObject(canvas) || !Array.isArray(canvas.elements) || canvas.elements.length === 0) {
    problems.push({
      campo: 'conteudo.canvas.elements',
      problema: 'slide sem elementos',
      esperado: 'lista com pelo menos um elemento',
    });
    return undefined;
  }
  for (const [field, expected] of [
    ['viewportSize', CANVAS_WIDTH],
    ['viewportRatio', CANVAS_HEIGHT / CANVAS_WIDTH],
  ] as const) {
    if (canvas[field] !== undefined && canvas[field] !== expected) {
      problems.push({
        campo: `conteudo.canvas.${field}`,
        problema: 'tamanho de slide diferente do usado pelo aplicativo',
        esperado: `${expected}, ou omita o campo`,
        recebido: preview(canvas[field]),
      });
    }
  }
  const path = 'conteudo.canvas.elements';
  const knownSources = storedSources(existing);
  const elements = withIds(canvas.elements, 'elemento_', path, problems).map((element, index) =>
    prepareElement(element, `${path}[${index}]`, knownSources, problems, warnings),
  );
  return { ...content, canvas: { ...canvas, elements } };
}

function prepareQuiz(content: Raw, problems: Problem[], warnings: string[]): Raw | undefined {
  if (!Array.isArray(content.questions) || content.questions.length === 0) {
    problems.push({
      campo: 'conteudo.questions',
      problema: 'quiz sem questões',
      esperado: 'lista com pelo menos uma questão',
    });
    return undefined;
  }
  const path = 'conteudo.questions';
  const questions = withIds(content.questions, 'q', path, problems).map((question, index) => {
    if (!isObject(question)) return question;
    const open = question.type === 'short_answer';
    if (question.question !== undefined && isBlank(question.question)) {
      problems.push({
        campo: `${path}[${index}].question`,
        problema: 'enunciado vazio',
        esperado: 'texto da pergunta',
      });
    }
    if (
      question.type === 'single' &&
      Array.isArray(question.answer) &&
      question.answer.length > 1
    ) {
      problems.push({
        campo: `${path}[${index}].answer`,
        problema: 'questão de escolha única com mais de uma resposta',
        esperado: 'uma letra só, ou type "multiple"',
        recebido: preview(question.answer),
      });
    }
    if (open && isBlank(question.commentPrompt)) {
      warnings.push(
        `${path}[${index}] é aberta e não tem commentPrompt, o critério usado na correção.`,
      );
    }
    return { ...question, hasAnswer: question.hasAnswer ?? !open };
  });
  return { ...content, questions };
}

/** The message the app posts to the page for each widget action. */
const WIDGET_MESSAGES: Record<string, string> = {
  widget_highlight: 'HIGHLIGHT_ELEMENT',
  widget_setState: 'SET_WIDGET_STATE',
  widget_annotation: 'ANNOTATE_ELEMENT',
  widget_reveal: 'REVEAL_ELEMENT',
};

const EXTERNAL_RESOURCE =
  /<(?:script|link|img|iframe|video|audio|source)\b[^>]*?\b(?:src|href)\s*=\s*["']?((?:https?:)?\/\/[^"'\s>]+)/gi;

function prepareInteractive(
  content: Raw,
  actions: readonly unknown[],
  fallbackType: string | undefined,
  problems: Problem[],
  warnings: string[],
): Raw | undefined {
  const html = content.html;
  if (typeof html !== 'string' || !/<html[\s>]/i.test(html) || !/<\/html>\s*$/i.test(html)) {
    problems.push({
      campo: 'conteudo.html',
      problema: 'página HTML ausente ou incompleta',
      esperado: 'documento completo, de <!DOCTYPE html> até </html>',
      recebido: preview(html),
    });
    return undefined;
  }
  const failure = findInteractiveScriptSyntaxFailure(html);
  if (failure) {
    problems.push({
      campo: 'conteudo.html',
      problema: `erro de sintaxe no <script> número ${failure.scriptIndex}: ${failure.message}`,
      esperado: 'JavaScript válido',
    });
  }
  const widgetType = (content.widgetType ?? fallbackType ?? 'simulation') as WidgetType;
  const processed = postProcessInteractiveHtml(html);
  for (const [, url] of processed.matchAll(EXTERNAL_RESOURCE)) {
    warnings.push(`conteudo.html usa ${url}, que não funciona sem internet.`);
  }
  if (!/background/i.test(html)) {
    warnings.push(
      'conteudo.html não define cor de fundo; no tema escuro, texto preto pode ficar ilegível.',
    );
  }
  for (const [type, message] of Object.entries(WIDGET_MESSAGES)) {
    if (actions.some((action) => isObject(action) && action.type === type)) {
      if (!html.includes(message)) {
        warnings.push(`A cena usa ${type}, mas conteudo.html não trata a mensagem ${message}.`);
      }
    }
  }
  const widgetConfig = content.widgetConfig ?? extractWidgetConfig(html, widgetType);
  return {
    ...content,
    url: content.url ?? '',
    html: processed,
    widgetType,
    ...(widgetConfig === undefined ? {} : { widgetConfig }),
  };
}

function prepareActions(draft: SceneDraft, problems: Problem[], warnings: string[]): unknown[] {
  if (!Array.isArray(draft.actions)) {
    problems.push({
      campo: 'acoes',
      problema: 'lista de ações ausente',
      esperado: 'lista; cada fala é {"type":"speech","text":"…"}',
      recebido: preview(draft.actions),
    });
    return [];
  }
  const actions = withIds(draft.actions, 'acao_', 'acoes', problems);
  const roster = new Set(draft.agentIds);
  actions.forEach((action, index) => {
    if (!isObject(action)) return;
    if (typeof action.agentId === 'string' && !roster.has(action.agentId)) {
      problems.push({
        campo: `acoes[${index}].agentId`,
        problema: 'personagem que não existe nesta aula',
        esperado: `um de ${[...roster].map((id) => JSON.stringify(id)).join(', ')}`,
        recebido: preview(action.agentId),
      });
    }
    if (
      typeof action.type === 'string' &&
      action.type.startsWith('widget_') &&
      draft.type !== 'interactive'
    ) {
      problems.push({
        campo: `acoes[${index}].type`,
        problema: 'ação que só funciona em cena interativa',
        esperado: 'speech ou ações de quadro (wb_…)',
        recebido: preview(action.type),
      });
    }
    if (action.type === 'discussion') {
      warnings.push(
        `acoes[${index}]: discussion abre uma conversa ao vivo, que precisa de um modelo configurado no aplicativo. Para um diálogo pronto, use falas (speech) com agentId.`,
      );
    }
  });
  if (!actions.some((action) => isObject(action) && action.type === 'speech')) {
    warnings.push('Cena sem nenhuma fala: ela passará em silêncio.');
  }
  return actions;
}

const ISSUE_TEXT: Record<string, Omit<Problem, 'campo'>> = {
  'empty-speech': { problema: 'fala vazia', esperado: 'texto a ser narrado' },
  'empty-discussion': { problema: 'discussão sem tema', esperado: 'texto em topic' },
  'unbound-cue': { problema: 'ação sem elementId', esperado: 'id de um elemento do slide' },
  'dangling-cue': {
    problema: 'elementId não existe nesta cena',
    esperado: 'id de um elemento deste slide (vídeo, no caso de play_video)',
  },
  'media-not-generated': {
    problema: 'mídia que nunca será gerada',
    esperado: 'arquivo real ou ilustração com formas',
  },
};

/** Checks the DSL already offers for references between actions and elements. */
function referenceProblems(scene: StoredScene): Problem[] {
  const actions = scene.actions ?? [];
  return collectCourseIssues(
    { scenes: [scene as unknown as CourseIssueScene] },
    { narrationEnabled: false },
  ).flatMap((issue) => {
    const text = ISSUE_TEXT[issue.kind];
    if (!text) return [];
    const index = actions.findIndex((action) => action.id === issue.actionId);
    return [{ campo: index < 0 ? 'conteudo.canvas' : `acoes[${index}]`, ...text }];
  });
}

/** Every check that applies to a finished scene, new or read back from the app. */
export function checkScene(scene: StoredScene): Problem[] {
  const schema = sceneSchemaProblems(scene);
  const contract = validateScene(scene);
  const structural = contract.valid
    ? []
    : contract.errors.map(({ path, message }) => ({
        campo: fieldPath(path) || 'cena',
        problema: message,
      }));
  const problems: Problem[] = [...schema, ...structural];
  // The remaining checks read fields the schema has just guaranteed.
  if (problems.length > 0) return dedupe(problems);
  if (scene.type === 'quiz') {
    const failure = findQuizOptionsContractFailure(
      (scene.content as { questions: QuizQuestion[] }).questions,
    );
    if (failure) {
      problems.push({
        campo: 'conteudo.questions',
        problema: failure,
        esperado:
          'cada alternativa com value de uma letra (A, B, C…) sem repetir, e answer com essas letras',
      });
    }
  }
  return dedupe([...problems, ...referenceProblems(scene)]);
}

export function prepareScene(draft: SceneDraft): PreparedScene {
  const problems: Problem[] = [];
  const warnings: string[] = [];
  const now = Date.now();
  const base = {
    // Keep what the app stores beside the content, such as `whiteboards`.
    ...draft.existing,
    id: draft.id,
    stageId: draft.stageId,
    title: draft.title,
    order: draft.order,
    type: draft.type,
    createdAt: draft.existing?.createdAt ?? now,
    updatedAt: now,
  };
  const actions = prepareActions(draft, problems, warnings);
  const failed = () => ({
    scene: { ...base, content: {}, actions: [] },
    problems: dedupe(problems),
    warnings,
  });

  if (!isObject(draft.content)) {
    problems.unshift({
      campo: 'conteudo',
      problema: 'conteúdo da cena ausente',
      esperado: 'objeto no formato devolvido por obter_formato',
      recebido: preview(draft.content),
    });
    return failed();
  }

  let content: Raw | undefined = { ...draft.content, type: draft.content.type ?? draft.type };
  if (draft.type === 'slide') {
    content = prepareSlide(content, draft.existing, problems, warnings);
    if (content) content = withSlideDefaults(draft, content);
  } else if (draft.type === 'quiz') {
    content = prepareQuiz(content, problems, warnings);
  } else {
    content = prepareInteractive(content, actions, draft.widgetType, problems, warnings);
  }
  if (!content) return failed();

  const scene = { ...base, content, actions } as unknown as StoredScene;
  return { scene, problems: dedupe([...problems, ...checkScene(scene)]), warnings };
}

/** Take the canvas id, size and theme from the generator's own scene builder. */
function withSlideDefaults(draft: SceneDraft, content: Raw): Raw {
  const canvas = content.canvas as Raw;
  const built = buildCompleteScene(
    {
      id: draft.id,
      type: 'slide',
      title: draft.title,
      description: '',
      keyPoints: [],
      order: draft.order,
    },
    { elements: canvas.elements as PPTElement[] },
    [],
    draft.stageId,
  );
  const defaults = (built?.content as unknown as { canvas: Raw }).canvas;
  const { background: _background, ...rest } = defaults;
  const theme = { ...(rest.theme as Raw), fontName: DEFAULT_FONT };
  return { ...content, canvas: { ...rest, theme, ...canvas } };
}
