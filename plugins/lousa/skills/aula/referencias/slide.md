# Slides

Adaptado de `packages/@openmaic/generation/templates/slide-content`. O esquema exato vem de `obter_formato`.

**O slide é apoio visual, não é o texto da aula.** Use palavras-chave, frases curtas, dados e fórmulas, com até 20 palavras por item. Se a frase soa como fala de professor, ela vai para as falas.

## Área e margens

A área mede 1000 × 562. Deixe 50 px livres em cada borda: o conteúdo fica entre 50 e 950 na horizontal e entre 50 e 512 na vertical. A linha de origem pode ficar em `top: 516`.

| Uso                | Tamanho da letra |
| ------------------ | ---------------- |
| Título             | 32 a 36 px       |
| Subtítulo          | 24 a 28 px       |
| Pontos principais  | 18 a 20 px       |
| Texto de apoio     | 16 a 18 px       |
| Legenda e origem   | 12 a 14 px       |

## O texto cabe?

Você não vê o slide, então faça a conta para cada caixa:

- caracteres por linha ≈ (`width` − 20) ÷ (0,55 × tamanho da letra). Em negrito, use 0,6.
- linhas = soma, para cada `<p>`, de caracteres ÷ caracteres por linha, arredondando para cima.
- `height` vem desta tabela:

| Letra | 1 linha | 2 linhas | 3 linhas | 4 linhas | 5 linhas |
| ----- | ------- | -------- | -------- | -------- | -------- |
| 14 px | 43      | 64       | 85       | 106      | 127      |
| 16 px | 46      | 70       | 94       | 118      | 142      |
| 18 px | 49      | 76       | 103      | 130      | 157      |
| 20 px | 52      | 82       | 112      | 142      | 172      |
| 24 px | 58      | 94       | 130      | 166      | 202      |
| 28 px | 64      | 106      | 148      | 190      | 232      |
| 32 px | 70      | 118      | 166      | 214      | 262      |
| 36 px | 76      | 130      | 184      | 238      | 292      |

O elemento de baixo começa depois de `top + height` do de cima, com 20 a 40 px de folga. Confira de cima para baixo antes de gravar.

## Montagem

- Elementos paralelos têm medidas idênticas. Duas colunas: `left` 60 e 520, `width` 420. Três: `left` 60, 360 e 660, `width` 280.
- Texto sobre uma forma: 20 px de folga em cada lado e centralizado. `text.left = shape.left + 20`, `text.width = shape.width − 40`, `text.top = shape.top + (shape.height − text.height) ÷ 2`. A forma vem antes do texto na lista.
- Setas entre caixas: deixe de 60 a 80 px entre elas. Em `line`, `width` é a espessura, de 2 a 4; o comprimento vem de `start` e `end`.
- Varie a composição entre as cenas: comparação em colunas, fluxo com setas, tabela, gráfico, fórmula em destaque. Evite uma sequência de listas.
- Use duas ou três cores na aula inteira, com texto escuro em fundo claro.
- Omita `defaultFontName`: o servidor escolhe uma fonte que existe em qualquer computador.

## Fórmulas, tabelas e gráficos

- Toda fórmula é um elemento `latex`, inclusive `x^2`. Em `text` e nas células de tabela, LaTeX aparece como código.
- Fórmula simples: `height` de 50 a 80. Com fração, integral ou somatório: 60 a 120. `width` é o limite horizontal.
- `\text{}` aceita português. Para um rótulo longo, use um elemento `text`.
- Para tabela e gráfico, chame `obter_formato` com `tipo: "slide"` e `detalhe: "table"` ou `"chart"`.
- Só use dados que estão no material. Se inventar valores para ilustrar, escreva "valores ilustrativos" no slide.

## Ilustrações

Imagens não são geradas. Desenhe com `shape` (qualquer caminho SVG em `path`) e `line`, ou use uma cena interativa.

## Origem visível

Todo slide de uma aula com material mostra a origem em um texto pequeno no rodapé, exatamente como está no roteiro:

- `Fonte: material, p. 4`
- `Complemento: não está no material`

Se só uma parte do slide for acréscimo, mantenha a fonte e marque o trecho com "(complemento)". Isso inclui explicações e conclusões suas sobre os dados do material. Em uma aula sem material, omita a linha.

Dê `id` claro aos elementos que as falas vão apontar.
