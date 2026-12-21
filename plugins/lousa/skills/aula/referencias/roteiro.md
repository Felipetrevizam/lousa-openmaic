# Roteiro

Adaptado de `packages/@openmaic/generation/templates/requirements-to-outlines`.

## Tipos de cena

| Tipo         | Para quê                                             | Minutos                 |
| ------------ | ---------------------------------------------------- | ----------------------- |
| `slide`      | Explicar, com texto curto, formas, tabela ou gráfico | 1 a 2,5                 |
| `quiz`       | Verificar o que ficou: escolha única, múltipla, aberta | 2 a 4                   |
| `interativa` | Explorar algo que muda quando a pessoa mexe          | 2 a 4                   |

O quadro não é um tipo de cena: é um recurso dos slides, bom para desenvolver uma conta passo a passo.

## Regras

- Cada cena tem uma função clara, e a sequência avança do que a pessoa já sabe para o que é novo.
- De 3 a 5 pontos-chave por cena, específicos o bastante para outra pessoa escrever a cena. "Fórmula de X e o significado de cada termo" serve; "conceitos importantes" não.
- Use 1 ou 2 cenas interativas, no máximo. Elas valem a pena quando há uma variável para mudar e um efeito para observar. Para conteúdo só conceitual, use slide.
- Coloque pelo menos um quiz, depois do conteúdo que ele cobra. Inclua uma questão aberta quando for importante a pessoa explicar com as próprias palavras.
- A primeira cena apresenta o tema. A última resume.
- Títulos neutros, sobre o tema, sem nome de professor. O título da aula tem até 30 caracteres.

| O conceito tem                          | `tipo_interativo` |
| --------------------------------------- | ----------------- |
| Parâmetros ajustáveis e um resultado    | `simulation`      |
| Etapas, fluxo, causa e efeito           | `diagram`         |
| Programação ou algoritmo                | `code`            |
| Prática repetida, em forma de jogo      | `game`            |
| Estrutura espacial que precisa girar    | `visualization3d` |

## Duração

A narração em voz alta anda a cerca de 130 palavras por minuto. Estime cada cena pelo que será falado, mais o tempo de responder ou explorar: um slide de 200 palavras dura um minuto e meio, e um de 350 dura menos de três. Dez cenas costumam render de 15 a 25 minutos. Não prometa mais do que a soma das cenas.

## Origem

Toda cena de uma aula com material tem `origem`:

- `p. 4` ou `p. 4 a 6`: o conteúdo está nessas páginas;
- `seção 2.1`: para material sem páginas;
- `complemento`: não está no material. Vale para a cena inteira. Um acréscimo pequeno em uma cena que vem do material é marcado dentro dela, no slide.

Não atribua ao material o que ele não diz, nem que seja correto e conhecido.

Se dois números ou trechos do material não combinam, mostre a diferença e diga que o material não a explica. Uma explicação sua é `complemento`, e só entra depois de conferida com uma conta que mostre que ela age no sentido certo e no tamanho certo. Sem essa conta, não explique. Se a pessoa pediu um assunto que o material não cobre, ele entra como `complemento`.

## Personagens

Um professor é obrigatório. Inclua um aluno curioso quando houver diálogo. Bastam dois ou três. Em `personalidade`, descreva como a pessoa fala e o que faz na aula.
