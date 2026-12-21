/**
 * One valid example per format. The tests run each of them through the same
 * preparation as a real scene, so an example cannot drift from the contract.
 * They assume a roster with the ids `professor` and `aluno`.
 */

export const slideExample = {
  conteudo: {
    type: 'slide',
    canvas: {
      background: { type: 'solid', color: '#ffffff' },
      elements: [
        {
          id: 'titulo',
          type: 'text',
          left: 60,
          top: 40,
          width: 880,
          height: 70,
          content: '<p style="font-size: 32px;"><strong>Segunda lei de Newton</strong></p>',
          defaultColor: '#1f2937',
          textType: 'title',
        },
        {
          id: 'separador',
          type: 'line',
          left: 70,
          top: 115,
          width: 3,
          start: [0, 0],
          end: [860, 0],
          color: '#2563eb',
        },
        {
          id: 'explicacao',
          type: 'text',
          left: 60,
          top: 150,
          width: 440,
          height: 180,
          content:
            '<p style="font-size: 20px;">A aceleração cresce com a força resultante.</p><p style="font-size: 20px;">Ela diminui quando a massa aumenta.</p>',
          paragraphSpace: 12,
        },
        {
          id: 'caixa_formula',
          type: 'shape',
          left: 540,
          top: 150,
          width: 400,
          height: 180,
          fill: '#eff6ff',
        },
        {
          id: 'formula',
          type: 'latex',
          left: 640,
          top: 205,
          width: 200,
          height: 70,
          latex: '\\vec{F} = m\\,\\vec{a}',
          color: '#1e3a8a',
          align: 'center',
        },
        {
          id: 'origem',
          type: 'text',
          left: 60,
          top: 510,
          width: 880,
          height: 40,
          content: '<p style="font-size: 12px;">Fonte: material enviado, p. 3</p>',
          defaultColor: '#6b7280',
          textType: 'footer',
        },
      ],
    },
  },
  acoes: [
    { type: 'spotlight', elementId: 'explicacao' },
    { type: 'speech', text: 'Quanto maior a força resultante, maior a aceleração.' },
    { type: 'speech', agentId: 'aluno', text: 'E se o carrinho estiver mais pesado?' },
    {
      type: 'speech',
      agentId: 'professor',
      text: 'Com a mesma força, ele acelera menos, porque a massa é maior.',
    },
    { type: 'spotlight', elementId: 'formula' },
    { type: 'speech', text: 'A fórmula junta as duas ideias: força é massa vezes aceleração.' },
  ],
};

export const quizExample = {
  conteudo: {
    type: 'quiz',
    questions: [
      {
        id: 'q1',
        type: 'single',
        question: 'A força resultante dobra e a massa não muda. O que acontece com a aceleração?',
        options: [
          { value: 'A', label: 'Dobra' },
          { value: 'B', label: 'Cai pela metade' },
          { value: 'C', label: 'Não muda' },
        ],
        answer: ['A'],
        analysis: 'Com massa constante, a aceleração é proporcional à força resultante.',
        points: 10,
      },
      {
        id: 'q2',
        type: 'multiple',
        question: 'Quais mudanças aumentam a aceleração de um carrinho?',
        options: [
          { value: 'A', label: 'Aumentar a força resultante' },
          { value: 'B', label: 'Aumentar a massa' },
          { value: 'C', label: 'Diminuir a massa' },
        ],
        answer: ['A', 'C'],
        analysis: 'A aceleração é a força resultante dividida pela massa.',
        points: 10,
      },
      {
        id: 'q3',
        type: 'short_answer',
        question: 'Explique por que um caminhão carregado demora mais para ganhar velocidade.',
        commentPrompt:
          'A resposta deve relacionar a massa maior a uma aceleração menor para a mesma força do motor.',
        analysis: 'Com a mesma força, uma massa maior resulta em uma aceleração menor.',
        points: 10,
      },
    ],
  },
  acoes: [{ type: 'speech', text: 'Vamos ver o que ficou. Responda com calma.' }],
};

export const interactiveExample = {
  conteudo: {
    type: 'interactive',
    widgetType: 'simulation',
    html: `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Força e aceleração</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: #ffffff; color: #1f2937; font: 18px system-ui, sans-serif; }
  input { width: 100%; margin: 0; }
  output { font-size: 28px; font-weight: 700; }
</style>
</head>
<body>
<h1>Força e aceleração</h1>
<label for="forca">Força em newtons</label>
<input id="forca" type="range" min="0" max="100" value="20">
<p>Massa: 10 kg</p>
<p>Aceleração: <output id="aceleracao" for="forca"></output></p>
<script>
  const forca = document.getElementById('forca');
  const aceleracao = document.getElementById('aceleracao');
  function atualizar() {
    aceleracao.textContent = (forca.value / 10).toLocaleString('pt-BR') + ' m/s²';
  }
  forca.addEventListener('input', atualizar);
  window.addEventListener('message', (event) => {
    const { type, target, state } = event.data || {};
    if (type === 'SET_WIDGET_STATE' && state && state.forca !== undefined) {
      forca.value = state.forca;
      atualizar();
    }
    if (type === 'HIGHLIGHT_ELEMENT' && target) {
      const elemento = document.querySelector(target);
      if (!elemento) return;
      elemento.style.outline = '3px solid #7c3aed';
      elemento.style.outlineOffset = '4px';
      setTimeout(() => { elemento.style.outline = ''; }, 3000);
    }
  });
  atualizar();
</script>
</body>
</html>`,
  },
  acoes: [
    { type: 'speech', text: 'Mova o controle e observe a aceleração.' },
    { type: 'widget_highlight', target: '#forca' },
    {
      type: 'speech',
      text: 'Com sessenta newtons, a aceleração chega a seis metros por segundo ao quadrado.',
    },
    { type: 'widget_setState', state: { forca: 60 } },
  ],
};

export const actionsExample = {
  acoes: [
    { type: 'speech', text: 'Vamos calcular juntos no quadro.' },
    { type: 'wb_open' },
    { type: 'wb_draw_latex', latex: 'a = \\frac{F}{m}', x: 100, y: 80, width: 300, height: 90 },
    { type: 'speech', agentId: 'aluno', text: 'Então eu divido a força pela massa?' },
    { type: 'speech', agentId: 'professor', text: 'Isso. Vinte newtons divididos por dez quilos.' },
    { type: 'wb_draw_text', content: 'a = 2 m/s²', x: 100, y: 200, fontSize: 28 },
    { type: 'wb_close' },
  ],
};
