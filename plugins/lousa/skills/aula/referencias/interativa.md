# Cenas interativas

Adaptado de `simulation-content` e dos trechos `interactive-display-state` e `interactive-math`, em `packages/@openmaic/generation`. O esquema exato vem de `obter_formato`.

Uma página HTML completa, com CSS e JavaScript embutidos, que funciona sem internet. A pessoa mexe em algo e vê o efeito na hora.

## Conteúdo

- Uma ideia central. De 1 a 3 controles, com valores iniciais que já mostram algo interessante.
- Os resultados que a pessoa precisa observar ficam sempre à vista, com unidade, junto dos controles ou acima do desenho.
- Uma frase curta diz o que tentar: "Aumente a massa e veja o que acontece".
- As contas seguem as fórmulas do material. Confira um caso à mão antes de gravar.
- Em uma aula com material, mostre a origem em um texto pequeno: "Fonte: material, p. 5".

## Configuração

Inclua a descrição da atividade:

```html
<script type="application/json" id="widget-config">
  {
    "type": "simulation",
    "concept": "segunda_lei",
    "description": "…",
    "variables": [
      { "name": "massa", "label": "Massa", "min": 1, "max": 20, "default": 10, "unit": "kg" }
    ]
  }
</script>
```

Use `id` previsíveis: `massa-slider`, `aceleracao-display`, `iniciar-btn`, `reiniciar-btn`. As ações apontam para eles.

## Um só caminho do estado para a tela

Guarde tudo em um objeto de estado e tenha uma função `render()` que escreve todos os valores e redesenha. Início, controles, `SET_WIDGET_STATE` e reinício chamam essa mesma função. Reiniciar para as animações, recria o estado inicial e chama `render()`.

## Ações do professor

A página trata as mensagens das ações que a cena usa:

```js
window.addEventListener('message', (event) => {
  const { type, target, state: novo, content } = event.data || {};
  if (type === 'SET_WIDGET_STATE' && novo) {
    Object.assign(estado, novo);
    render();
    return;
  }
  const alvo = target && document.querySelector(target);
  if (!alvo) return;
  if (type === 'HIGHLIGHT_ELEMENT') {
    alvo.style.outline = '3px solid #7c3aed';
    alvo.style.outlineOffset = '4px';
    setTimeout(() => (alvo.style.outline = ''), 3000);
  }
  if (type === 'ANNOTATE_ELEMENT' && content) {
    const nota = document.createElement('div');
    const caixa = alvo.getBoundingClientRect();
    nota.textContent = content;
    nota.style.cssText = `position:fixed;left:${caixa.left}px;top:${Math.max(8, caixa.top - 44)}px;background:#7c3aed;color:#fff;padding:8px 12px;border-radius:8px;z-index:10`;
    document.body.appendChild(nota);
    setTimeout(() => nota.remove(), 4000);
  }
  if (type === 'REVEAL_ELEMENT') alvo.removeAttribute('hidden');
});
```

`render()` também atualiza a posição dos controles, para acompanharem um estado definido pelo professor.

## Aparência e robustez

- `* { box-sizing: border-box }`, e cor de fundo e de texto definidas no `body`.
- **Tudo cabe sem rolar em 1260 × 510 px**, a área que o aplicativo dá à cena em um notebook, e o desenho usa toda a altura que sobra. Não deixe o SVG crescer pela largura, porque ele empurra os resultados para fora, nem fixe uma altura pequena, porque metade da tela fica vazia. Em tela larga, use a altura da janela:

  ```css
  @media (min-width: 721px) {
    body { height: 100vh; margin: 0; padding: 14px; display: flex; flex-direction: column; }
    .grade { flex: 1; min-height: 0; display: grid; grid-template-columns: 260px 1fr; gap: 14px; }
    .visual { min-height: 0; display: flex; flex-direction: column; gap: 10px; }
    .visual svg { flex: 1; min-height: 0; width: 100%; }
  }
  ```

  Escolha um `viewBox` de proporção parecida com a do espaço (cerca de 960 × 340 nesse exemplo). Texto da página com pelo menos 14 px, inclusive o do desenho depois de escalado.
- A página se adapta de 320 px a 1300 px de largura. Em tela estreita, os controles ficam acima do desenho, sem cobri-lo, e rolar é aceitável.
- Botões com pelo menos 44 px de altura e rótulos ligados aos controles com `<label>`.
- Prefira SVG. Se usar `canvas`, dê altura definida ao elemento que o contém (por exemplo `clamp(240px, 55vh, 560px)`), posicione o canvas de forma absoluta dentro dele e meça sempre o contêiner, nunca o canvas.
- Se algo usa o atributo `hidden`, inclua `[hidden] { display: none !important; }`.
- Animação só com `requestAnimationFrame`, avançando pelo tempo decorrido. Deve ser óbvio que está em movimento, e pausar precisa funcionar.
- Matemática na página: LaTeX entre `\(` e `\)`. A plataforma desenha; não carregue KaTeX nem MathJax.
