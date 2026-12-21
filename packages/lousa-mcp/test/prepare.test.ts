import { describe, expect, it } from 'vitest';
import { interactiveExample, quizExample, slideExample } from '../src/examples.js';
import { prepareScene, type SceneDraft, type SupportedSceneType } from '../src/prepare.js';

const AGENTS = ['professor', 'aluno'];

function prepare(type: SupportedSceneType, content: unknown, actions: unknown = []) {
  const draft: SceneDraft = {
    id: 'c1',
    stageId: 's1',
    order: 1,
    title: 'Cena',
    type,
    content,
    actions,
    agentIds: AGENTS,
  };
  return prepareScene(draft);
}

const slide = (...elements: unknown[]) => ({ type: 'slide', canvas: { elements } });
const box = { left: 10, top: 10, width: 100, height: 50 };
const text = { id: 't', type: 'text', ...box, content: '<p>Oi</p>' };
const question = {
  type: 'single',
  question: 'Um mais um?',
  options: [
    { value: 'A', label: 'Dois' },
    { value: 'B', label: 'Três' },
  ],
  answer: ['A'],
};
const page = (body: string) =>
  `<!DOCTYPE html><html><head><style>body{background:#fff}</style></head><body>${body}</body></html>`;

describe('valid scenes', () => {
  it('fills defaults, theme and the KaTeX snapshot of a slide', () => {
    const { scene, problems, warnings } = prepare(
      'slide',
      slideExample.conteudo,
      slideExample.acoes,
    );
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    const canvas = scene.content.canvas as { elements: Record<string, unknown>[]; theme: unknown };
    expect(canvas.theme).toBeDefined();
    const byId = Object.fromEntries(canvas.elements.map((element) => [element.id, element]));
    expect(byId.formula!.html).toContain('katex');
    expect(byId.caixa_formula!.path).toBe('M0 0 L400 0 L400 180 L0 180 Z');
    expect(byId.titulo).toMatchObject({ rotate: 0, defaultFontName: 'Arial' });
    expect(scene.actions!.every((action) => action.id)).toBe(true);
  });

  it('marks which quiz questions can be graded automatically', () => {
    const { scene, problems } = prepare('quiz', quizExample.conteudo, quizExample.acoes);
    expect(problems).toEqual([]);
    const { questions } = scene.content as { questions: { hasAnswer: boolean }[] };
    expect(questions.map(({ hasAnswer }) => hasAnswer)).toEqual([true, true, false]);
  });

  it('accepts an interactive page', () => {
    const { problems, warnings } = prepare(
      'interactive',
      interactiveExample.conteudo,
      interactiveExample.acoes,
    );
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
  });

  it('accepts an embedded image', () => {
    const image = { type: 'image', ...box, src: 'data:image/png;base64,iVBORw0KGgo=' };
    expect(prepare('slide', slide(image)).problems).toEqual([]);
  });

  it('does not change what the author passed in', () => {
    const before = structuredClone(slideExample);
    prepare('slide', slideExample.conteudo, slideExample.acoes);
    expect(slideExample).toEqual(before);
  });
});

describe('invalid scenes name the field, the problem and what was expected', () => {
  it.each<[string, SupportedSceneType, unknown, unknown, object]>([
    [
      'a number written as text',
      'slide',
      slide({ ...text, left: 'dez' }),
      [],
      { campo: 'conteudo.canvas.elements[0].left', esperado: 'número', recebido: '"dez"' },
    ],
    [
      'a missing size',
      'slide',
      slide({ ...text, width: undefined }),
      [],
      { campo: 'conteudo.canvas.elements[0].width', problema: 'campo obrigatório ausente' },
    ],
    [
      'an invented field',
      'slide',
      slide({ ...text, tamanho: 3 }),
      [],
      { campo: 'conteudo.canvas.elements[0].tamanho', problema: /não existe/ },
    ],
    [
      'an unknown element type',
      'slide',
      slide({ ...text, type: 'texto' }),
      [],
      { campo: 'conteudo.canvas.elements[0].type', esperado: /"text".*"latex"/ },
    ],
    [
      'an empty text box',
      'slide',
      slide({ ...text, content: '<p> </p>' }),
      [],
      { campo: 'conteudo.canvas.elements[0].content', problema: 'texto vazio' },
    ],
    [
      'a broken shape path, which the original generator would drop',
      'slide',
      slide({ type: 'shape', ...box, path: 'zzz' }),
      [],
      { campo: 'conteudo.canvas.elements[0].path', problema: /forma inválida/ },
    ],
    [
      'broken LaTeX',
      'slide',
      slide({ type: 'latex', ...box, latex: '\\frac{1' }),
      [],
      { campo: 'conteudo.canvas.elements[0].latex', problema: /KaTeX/ },
    ],
    [
      'an image nobody will generate',
      'slide',
      slide({ type: 'image', ...box, src: 'gen_img_1' }),
      [],
      { campo: 'conteudo.canvas.elements[0].src', problema: /não são gerados/ },
    ],
    [
      "a path on the author's disk",
      'slide',
      slide({ type: 'image', ...box, src: '/Users/ana/figura.png' }),
      [],
      { campo: 'conteudo.canvas.elements[0].src', problema: /não consegue abrir/ },
    ],
    [
      'a bare file name',
      'slide',
      slide({ type: 'image', ...box, src: 'figura.png' }),
      [],
      { campo: 'conteudo.canvas.elements[0].src' },
    ],
    [
      'repeated ids',
      'slide',
      slide(text, text),
      [],
      { campo: 'conteudo.canvas.elements[1].id', problema: 'id repetido' },
    ],
    ['a slide with nothing on it', 'slide', slide(), [], { campo: 'conteudo.canvas.elements' }],
    [
      'an unknown canvas field',
      'slide',
      { canvas: { elements: [text], cor: 'azul' } },
      [],
      { campo: 'conteudo.canvas.cor' },
    ],
    [
      'content of another scene type',
      'slide',
      { ...slide(text), type: 'quiz' },
      [],
      { campo: 'conteudo.type' },
    ],
    [
      'a question without its text',
      'quiz',
      { questions: [{ ...question, question: undefined, pergunta: '?' }] },
      [],
      { campo: 'conteudo.questions[0].question', problema: 'campo obrigatório ausente' },
    ],
    [
      'an answer that is not an option',
      'quiz',
      { questions: [{ ...question, answer: ['C'] }] },
      [],
      { campo: 'conteudo.questions', esperado: /letra/ },
    ],
    [
      'two answers to a single-choice question',
      'quiz',
      { questions: [{ ...question, answer: ['A', 'B'] }] },
      [],
      { campo: 'conteudo.questions[0].answer' },
    ],
    [
      'an incomplete page',
      'interactive',
      { html: '<div>oi</div>' },
      [],
      { campo: 'conteudo.html', problema: /incompleta/ },
    ],
    [
      'broken JavaScript',
      'interactive',
      { html: page('<script>const = 1</script>') },
      [],
      { campo: 'conteudo.html', problema: /<script> número 1/ },
    ],
    ['missing content', 'slide', undefined, [], { campo: 'conteudo' }],
    [
      'an unknown action',
      'slide',
      slide(text),
      [{ type: 'falar', text: 'oi' }],
      { campo: 'acoes[0].type', esperado: /"speech"/ },
    ],
    [
      'a speech without words',
      'slide',
      slide(text),
      [{ type: 'speech' }],
      { campo: 'acoes[0].text' },
    ],
    [
      'an empty speech',
      'slide',
      slide(text),
      [{ type: 'speech', text: ' ' }],
      { campo: 'acoes[0]', problema: 'fala vazia' },
    ],
    [
      'a spotlight on a missing element',
      'slide',
      slide(text),
      [{ type: 'spotlight', elementId: 'x' }],
      { campo: 'acoes[0]', problema: /não existe/ },
    ],
    [
      'a line said by someone outside the roster',
      'slide',
      slide(text),
      [{ type: 'speech', text: 'oi', agentId: 'maria' }],
      { campo: 'acoes[0].agentId', esperado: 'um de "professor", "aluno"' },
    ],
    [
      'a widget action on a slide',
      'slide',
      slide(text),
      [{ type: 'widget_highlight', target: '#a' }],
      { campo: 'acoes[0].type', problema: /cena interativa/ },
    ],
  ])('%s', (_name, type, content, actions, expected) => {
    const { problems } = prepare(type, content, actions);
    const match = Object.fromEntries(
      Object.entries(expected).map(([key, value]) => [
        key,
        value instanceof RegExp ? expect.stringMatching(value) : value,
      ]),
    );
    expect(problems).toContainEqual(expect.objectContaining(match));
  });

  it('reports only the wrong field, not every other element type', () => {
    const { problems } = prepare('slide', slide({ ...text, left: 'dez' }));
    expect(problems).toHaveLength(1);
  });
});

describe('warnings do not block a scene', () => {
  it.each<[string, SupportedSceneType, unknown, unknown, RegExp]>([
    ['off-slide elements', 'slide', slide({ ...text, left: 950 }), [], /sai da área/],
    ['silence', 'slide', slide(text), [], /silêncio/],
    [
      'live discussions',
      'slide',
      slide(text),
      [{ type: 'discussion', topic: 'Inércia' }],
      /conversa ao vivo/,
    ],
    [
      'open questions without a rubric',
      'quiz',
      { questions: [{ type: 'short_answer', question: 'Por quê?' }] },
      [],
      /commentPrompt/,
    ],
    [
      'resources from the internet',
      'interactive',
      { html: page('<img src="https://example.com/a.png">') },
      [],
      /example\.com/,
    ],
    [
      'widget actions the page ignores',
      'interactive',
      { html: page('oi') },
      [{ type: 'widget_reveal', target: '#a' }],
      /REVEAL_ELEMENT/,
    ],
    [
      'pages without a background',
      'interactive',
      { html: '<!DOCTYPE html><html><body>oi</body></html>' },
      [],
      /cor de fundo/,
    ],
  ])('%s', (_name, type, content, actions, expected) => {
    const { problems, warnings } = prepare(type, content, actions);
    expect(problems).toEqual([]);
    expect(warnings.join('\n')).toMatch(expected);
  });
});
