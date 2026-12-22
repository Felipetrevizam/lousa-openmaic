# Lousa

Plugin que gera aulas interativas no [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) do seu computador. Funciona com o Claude Code, sem chave de API: a aula é escrita na sua própria sessão, e o plugin só valida, grava e lê.

| Comando                                               | O que faz                                                             |
| ----------------------------------------------------- | --------------------------------------------------------------------- |
| `/lousa:aula capitulo3.pdf, nível graduação, 20 min`  | Lê o material, mostra o roteiro, espera sua aprovação e gera a aula   |
| `/lousa:aula continuar`                               | Retoma uma aula interrompida, sem refazer as cenas prontas            |
| `/lousa:duvida por que a massa aparece no divisor?`   | Responde com base no conteúdo da aula                                 |
| `/lousa:corrigir`                                     | Corrige as respostas do quiz, inclusive as abertas                    |

Gerar uma aula consome o limite de uso do seu plano. O padrão é no máximo 10 cenas.

Para instalar o aplicativo e o plugin do zero, siga o [guia completo](../../README-lousa.md) ([English](../../README-lousa.en.md)).

## Requisitos

- OpenMAIC no ar neste computador, com banco de dados e `OWNER_SINGLE_USER=true`.
- Node.js 20 ou mais novo, disponível como `node` no terminal.
- Para ler PDF, o Claude Code usa o `pdftoppm`, do Poppler. No macOS, `brew install poppler`; no Debian e no Ubuntu, `apt-get install poppler-utils`.
- O endereço padrão é `http://127.0.0.1:3000`. Para outra porta, defina a variável `LOUSA_URL` antes de abrir o Claude Code. Só endereços deste computador são aceitos.

## Instalação a partir de uma cópia do repositório

```bash
claude plugin marketplace add /caminho/do/repositorio
```

```bash
claude plugin install lousa@lousa
```

## Permissões

Ao chamar uma destas skills, as ferramentas dela ficam liberadas até o fim da resposta. Se você aprovar o roteiro em uma mensagem nova e o Claude Code pedir autorização para cada ferramenta, responda com `/lousa:aula aprovado`, que libera de novo as ferramentas da skill.

Também é possível permitir `mcp__plugin_lousa_lousa__*` nas suas configurações. Essa regra cobre o servidor, que só acessa o OpenMAIC deste computador, mas não a leitura dos arquivos de referência da skill, que ainda pode pedir autorização.

## Desenvolvimento

`server/lousa-mcp.mjs` é gerado a partir de [`packages/lousa-mcp`](../../packages/lousa-mcp). Não o edite: rode `pnpm --filter lousa-mcp bundle`. As licenças das bibliotecas incluídas estão em `server/THIRD-PARTY-NOTICES.txt`.

As referências em `skills/aula/referencias/` são adaptações dos prompts de `packages/@openmaic/generation`.

Projeto independente, sem afiliação com o THU-MAIC nem com a Anthropic. Licença MIT.
