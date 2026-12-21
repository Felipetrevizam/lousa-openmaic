# Quiz

Adaptado de `packages/@openmaic/generation/templates/quiz-content`. O esquema exato vem de `obter_formato`.

- De 3 a 5 questões, só sobre o que as cenas anteriores ensinaram.
- Enunciado claro e com uma única interpretação.
- Opções de tamanho parecido. As erradas são plausíveis e partem de enganos comuns. Sem "todas as anteriores" ou "nenhuma das anteriores".
- Varie a posição da resposta certa.
- Em `multiple`, há pelo menos duas certas, e o enunciado diz que pode haver mais de uma.
- `value` é a letra; `label` é o texto da opção; `answer` lista letras.
- Escreva matemática por extenso, sem LaTeX.
- `points` acompanha a dificuldade.

| Nível   | O que cobra                                |
| ------- | ------------------------------------------ |
| Fácil   | Lembrar, aplicar direto                    |
| Médio   | Entender e fazer uma análise simples       |
| Difícil | Combinar ideias, avaliar, raciocinar mais  |

## Explicação

`analysis` diz por que a resposta está certa e por que as outras não estão. Em uma aula com material, termine com a origem: "(Fonte: material, p. 4)" ou "(Complemento)". Não ponha a origem no enunciado, para não dar pista.

## Questão aberta

`commentPrompt` é o critério que `/lousa:corrigir` vai usar. Liste os pontos que a resposta precisa ter, com o peso de cada um: "(1) relaciona A e B: 40%; (2) cita o efeito em C: 40%; (3) clareza: 20%". `analysis` traz uma resposta de referência.
