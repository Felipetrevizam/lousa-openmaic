/**
 * `obter_formato`: the slice of the DSL schema an author needs for one kind of
 * scene, plus a valid example. The slice is cut from the shipped schema at run
 * time; only the usage notes are written here.
 */
import { actionsExample, interactiveExample, quizExample, slideExample } from './examples.js';
import { DEFAULT_FONT } from './prepare.js';
import { definitionName, sceneDefinitions, type JsonSchema } from './schema.js';

export const FORMATS = ['slide', 'quiz', 'interativa', 'acoes'] as const;
export type Format = (typeof FORMATS)[number];

/** Map each variant of a tagged union (`text`, `speech`, …) to its definition. */
function variants(union: string): Map<string, string> {
  const branches = sceneDefinitions[union]!.anyOf as { $ref: string }[];
  return new Map(
    branches.map(({ $ref }) => {
      const name = definitionName($ref);
      const properties = sceneDefinitions[name]!.properties as Record<string, JsonSchema>;
      return [String(properties.type!.const), name];
    }),
  );
}

const elementTypes = variants('PPTElement');
const actionTypes = variants('Action');

const MAIN_ELEMENTS = ['text', 'shape', 'line', 'latex'];
const MAIN_ACTIONS = [
  'speech',
  'spotlight',
  'laser',
  'wb_open',
  'wb_draw_text',
  'wb_draw_latex',
  'wb_draw_shape',
  'wb_draw_line',
  'wb_clear',
  'wb_close',
];
const WIDGET_ACTIONS = [...actionTypes.keys()].filter((type) => type.startsWith('widget_'));

/** The named definitions and everything they refer to, without prose. */
function excerpt(names: string[]): Record<string, unknown> {
  const picked: Record<string, unknown> = {};
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (typeof node !== 'object' || node === null) return node;
    const entries = Object.entries(node);
    const ref = (node as { $ref?: unknown }).$ref;
    if (typeof ref === 'string') visit(definitionName(ref));
    return Object.fromEntries(
      entries
        // A property may itself be called "description"; those are objects.
        .filter(([key, value]) => key !== 'description' || typeof value === 'object')
        .map(([key, value]) => [key, strip(value)]),
    );
  };
  const visit = (name: string) => {
    if (name in picked) return;
    picked[name] = undefined;
    picked[name] = strip(sceneDefinitions[name]);
  };
  names.forEach(visit);
  return picked;
}

function pick(types: Map<string, string>, wanted: string[]): string[] {
  return wanted.map((type) => {
    const name = types.get(type);
    if (!name) {
      throw new Error(
        `Detalhe desconhecido: ${JSON.stringify(type)}. Opções: ${[...types.keys()].join(', ')}`,
      );
    }
    return name;
  });
}

const DEFAULTS_NOTE =
  'Campos com "default" podem ser omitidos, mesmo quando aparecem em "required". O id é criado se faltar, mas defina-o nos elementos que alguma ação vai usar.';

export function getFormat(format: Format, detail?: string): Record<string, unknown> {
  switch (format) {
    case 'slide':
      return {
        formato: 'conteudo = { type: "slide", canvas: { elements: [elemento, …], background? } }',
        regras: [
          'A área do slide mede 1000 × 562.5, com origem no canto superior esquerdo.',
          'A ordem da lista é a ordem de pintura: o primeiro elemento fica atrás.',
          'text.content e shape.text.content são HTML com estilo inline. Cada caixa tem 10 px de margem interna.',
          'height não corta o texto: o que passa da altura invade o que está abaixo.',
          'line não tem height nem rotate. width é a espessura; start e end são relativos a left e top.',
          'latex recebe só o campo latex, sem cifrões. O html é gerado aqui.',
          'viewBox, path e rotate são preenchidos se faltarem: shape sem path vira retângulo.',
          'Imagens não são geradas. Ilustre com shape e line, ou com uma cena interativa.',
          `Sem defaultFontName, a fonte é ${DEFAULT_FONT}.`,
          DEFAULTS_NOTE,
        ],
        outros_elementos: [...elementTypes.keys()].filter((type) => !MAIN_ELEMENTS.includes(type)),
        esquema: excerpt(
          detail
            ? pick(elementTypes, [detail])
            : [...pick(elementTypes, MAIN_ELEMENTS), 'SlideBackground'],
        ),
        ...(detail ? {} : { exemplo: slideExample }),
      };
    case 'quiz':
      return {
        formato: 'conteudo = { type: "quiz", questions: [questão, …] }',
        regras: [
          'type é "single", "multiple" ou "short_answer".',
          'Em single e multiple, cada opção tem value de uma letra (A, B, C…) e answer lista as letras certas.',
          'Em short_answer, omita options e answer, e escreva em commentPrompt o critério de correção.',
          'analysis é a explicação mostrada depois da resposta.',
        ],
        esquema: excerpt(['QuizQuestion']),
        exemplo: quizExample,
      };
    case 'interativa':
      return {
        formato: 'conteudo = { type: "interactive", widgetType, html }',
        regras: [
          'html é uma página completa, de <!DOCTYPE html> até </html>, com CSS e JavaScript embutidos.',
          'Defina cor de fundo e cor de texto no body: o aplicativo pode estar no tema escuro.',
          'Use * { box-sizing: border-box }: o aplicativo faz o body ocupar toda a área, e o padding vazaria.',
          'Não carregue nada da internet. KaTeX, Three.js e Chart.js são trocados por cópias locais.',
          'A página roda isolada (sandbox), sem acesso a armazenamento nem a outras páginas.',
          'Para as ações widget_…, a página precisa tratar postMessage: widget_setState envia SET_WIDGET_STATE (state); widget_highlight, HIGHLIGHT_ELEMENT (target); widget_annotation, ANNOTATE_ELEMENT (target, content); widget_reveal, REVEAL_ELEMENT (target).',
        ],
        esquema: excerpt(['InteractiveContent', ...pick(actionTypes, WIDGET_ACTIONS)]),
        exemplo: interactiveExample,
      };
    case 'acoes':
      return {
        formato: 'acoes = [ação, …], executadas em ordem',
        regras: [
          'speech é uma fala narrada. agentId diz qual personagem fala; sem ele, é o professor.',
          'Um diálogo é uma sequência de falas com agentId diferentes. Escreva-o inteiro.',
          'spotlight e laser só funcionam em slides e usam o id de um elemento.',
          'Abra o quadro com wb_open antes de desenhar e feche com wb_close.',
          'discussion precisa de um modelo configurado no aplicativo. Prefira falas prontas.',
        ],
        outras_acoes: [...actionTypes.keys()].filter((type) => !MAIN_ACTIONS.includes(type)),
        esquema: excerpt(pick(actionTypes, detail ? [detail] : MAIN_ACTIONS)),
        ...(detail ? {} : { exemplo: actionsExample }),
      };
  }
}
