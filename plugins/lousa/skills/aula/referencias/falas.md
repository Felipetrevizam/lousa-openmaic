# Falas e efeitos

Adaptado de `slide-actions`, `quiz-actions`, `interactive-actions` e do trecho `speech-tts-readability`, em `packages/@openmaic/generation`.

O slide mostra palavras-chave; a explicação inteira está nas falas. Uma cena de slide tem de 5 a 10 ações, com cerca de 150 a 350 palavras faladas.

Cumpra os minutos do roteiro aprovado: são cerca de 130 palavras por minuto, então uma cena de 2 minutos pede umas 260. `salvar_cena` devolve `minutos_de_fala`; se ficou bem abaixo do prometido, aprofunde a explicação com um exemplo, uma pergunta do aluno ou um erro comum, sem encher de repetição.

## Continuidade

Todas as cenas são da mesma aula, no mesmo dia.

- Só a primeira cena cumprimenta e apresenta o tema.
- As do meio continuam: "Agora que vimos…". Não cumprimente nem se apresente de novo.
- A última resume e encerra.
- Diga "acabamos de ver" ou "no slide 3", nunca "na aula passada".

## Texto que será lido em voz alta

O texto vai para um sintetizador de voz e aparece como legenda.

- Nada de LaTeX, notação ou código. Escreva "a ao quadrado vezes x, dividido por y", e não `a^2 x / y`.
- Escreva por extenso operadores, setas e unidades: "leva a", "maior ou igual a", "por cento", "metros por segundo ao quadrado".
- Números, anos e decimais simples podem ficar em algarismos.
- Letras gregas ficam como símbolo (π, θ, λ), não como som.
- Não use rubricas entre parênteses, como "(rindo)".

## Diálogo entre personagens

Escreva o diálogo pronto, como ações `speech` seguidas, cada uma com o `agentId` de quem fala. Sem `agentId`, a fala é do professor. Não escreva o nome da pessoa dentro do texto.

O diálogo precisa ensinar: o aluno faz a pergunta que quem estuda faria, ou erra de um jeito comum, e o professor esclarece. Duas ou três trocas em uma ou duas cenas bastam.

Não use `discussion`: ela depende de um modelo configurado no aplicativo.

## Efeitos

- `spotlight` vem antes da fala sobre aquele elemento. `laser` serve para uma menção rápida. Os dois usam o `id` de um elemento do slide.
- Aponte para o que está sendo explicado, nunca para enfeites.
- Quadro: `wb_open`, depois os desenhos intercalados com as falas, depois `wb_close`. Use-o para uma conta ou esquema que cresce aos poucos, sem repetir o slide.
- Em cenas interativas, use `widget_highlight`, `widget_setState`, `widget_annotation` e `widget_reveal`, só com seletores e estados que existem na página. Não use `spotlight` nem `laser`. De 3 a 8 ações.

## Abertura do quiz

Uma ou duas falas curtas que convidam a tentar sem ajuda. Não adiante, comente nem dê pistas sobre as questões, e não reexplique o conteúdo. Não prometa conversa ao vivo depois: a resposta aberta é corrigida com `/lousa:corrigir`.
