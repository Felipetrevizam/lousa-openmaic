# lousa-mcp

Servidor MCP local que recebe uma aula escrita no Claude Code, valida cada cena e grava no OpenMAIC deste computador. Ele nunca chama um modelo de linguagem e não lê nenhuma credencial.

As skills que usam estas ferramentas estão no plugin [`plugins/lousa`](../../plugins/lousa). Este pacote é só o servidor.

## Ferramentas

| Ferramenta | O que faz |
| --- | --- |
| `verificar_ambiente` | Diz se o OpenMAIC está no ar, qual versão responde e se há banco para gravar |
| `obter_formato` | Devolve esquema, regras e exemplo de `slide`, `quiz`, `interativa` ou `acoes` |
| `criar_aula` | Cria a aula com título, idioma, personagens e roteiro |
| `salvar_cena` | Valida e grava uma cena; repetir a mesma `ordem` substitui a cena |
| `validar_aula` | Verifica a aula inteira e lista o que falta |
| `finalizar_aula` | Marca a aula como concluída e devolve o link |
| `ler_aula` | Lista as aulas, resume uma aula ou devolve uma cena completa |
| `ler_respostas` | Devolve as respostas da pessoa nos quizzes, com gabarito e critério de correção |

Uma cena recusada não é gravada. A resposta diz o campo, o problema e o valor esperado:

```json
{
  "erro": "A cena 1 não foi gravada. Corrija os campos abaixo e chame salvar_cena de novo.",
  "problemas": [
    {
      "campo": "conteudo.canvas.elements[0].left",
      "problema": "valor do tipo errado ou fora da lista permitida",
      "esperado": "número",
      "recebido": "\"dez\""
    }
  ]
}
```

## Como funciona

- **Validação:** usa o JSON Schema e os validadores de `@openmaic/dsl`, e as verificações de `@openmaic/generation`. Não há um segundo esquema.
- **Gravação:** usa a API que o aplicativo já tem (`/api/persistence/documents`), com as regras de dono do projeto. A instalação local precisa de `OWNER_SINGLE_USER=true`.
- **Retomada:** cada cena é gravada sozinha. `ler_aula` mostra em `faltam` as cenas que ainda não existem.
- **Rede:** só aceita `localhost`, `127.0.0.0/8` ou `[::1]`, e não segue redirecionamentos.

## Uso

O endereço padrão é `http://127.0.0.1:3000`. Para mudar a porta, defina `LOUSA_URL`.

O plugin já inclui e inicia o servidor. Para usá-lo sem o plugin:

```bash
pnpm --filter lousa-mcp build
```

```bash
claude mcp add lousa -- node "$PWD/packages/lousa-mcp/dist/index.js"
```

## Desenvolvimento

Depois de mudar o servidor, atualize a cópia que vai no plugin. Um teste falha se ela ficar desatualizada.

```bash
pnpm --filter lousa-mcp bundle
```

```bash
pnpm --filter lousa-mcp test
```
