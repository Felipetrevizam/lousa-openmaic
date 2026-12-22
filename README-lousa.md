# Lousa

[Português](README-lousa.md) | [English](README-lousa.en.md)

Aulas interativas no seu computador, geradas a partir do seu material, sem chave de API.

A Lousa é um fork do [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) 1.7.0, do THU-MAIC, e funciona com o Claude Code. Você pede a aula no Claude Code, que lê o material, escreve os slides, o quiz e a simulação na sua própria sessão, e grava tudo no OpenMAIC do seu computador. O OpenMAIC só guarda e exibe a aula: neste modo ele não chama nenhum modelo de linguagem.

**Projeto independente.** Não é afiliado, patrocinado nem endossado pelo THU-MAIC nem pela Anthropic.

## Requisitos

| O quê | Para quê |
| --- | --- |
| Plano do Claude que inclua o Claude Code | Escrever as aulas |
| [Claude Code](https://code.claude.com/docs/en/setup) | Onde você pede a aula |
| Docker com Compose v2 | Rodar o aplicativo e o banco de dados |
| [Node.js](https://nodejs.org/en/download) 20 ou mais novo | Rodar o servidor do plugin, que fica fora do Docker |
| [Git](https://git-scm.com/downloads) | Baixar este repositório |
| Poppler (comando `pdftoppm`) | Ler PDF. Não precisa dele se você não usa PDF |

**Memória e espaço:** a instalação constrói o aplicativo no seu computador e precisa de **8 GB de memória para o Docker**, o que pede um computador com 16 GB. Nos nossos testes, 6 GB bastaram por pouco e 4 GB não bastaram. Ela ocupou 12 GB de disco nos nossos testes, dos quais 10 GB são arquivos de construção que podem ser [apagados depois](#espaço-em-disco); reserve 20 GB. A primeira instalação levou cerca de 4 minutos em um Mac com chip Apple; em outros computadores pode demorar bem mais.

### Quais planos incluem o Claude Code

Segundo a [documentação da Anthropic](https://code.claude.com/docs/en/setup#authenticate), consultada em 22 de dezembro de 2026: **Pro, Max, Ultra, Team e Enterprise**. O plano gratuito do claude.ai não inclui. Uma conta do Claude Console também funciona, mas cobra por uso, como API. Confira a página antes de assinar, porque isso pode mudar.

O login é feito no próprio Claude Code, pelo fluxo da Anthropic. A Lousa não tem botão de login, não pede e não lê as suas credenciais.

## Instalação

### 1. Instale os programas

<details>
<summary><b>macOS</b></summary>

1. Instale o [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) e abra-o. Quem usa Homebrew pode instalar o Colima no lugar dele; veja [Colima](#colima-no-macos).
2. Instale o Node.js, o Git e o Poppler. Com o [Homebrew](https://brew.sh):

   ```bash
   brew install node git poppler
   ```

3. Instale o Claude Code:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

</details>

<details>
<summary><b>Windows</b></summary>

1. Instale o [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), que usa o WSL 2, e abra-o.
2. Instale o Node.js e o Git. No PowerShell:

   ```powershell
   winget install OpenJS.NodeJS.LTS
   ```

   ```powershell
   winget install Git.Git
   ```

3. Para ler PDF, baixe o [Poppler para Windows](https://github.com/oschwartz10612/poppler-windows/releases), extraia e inclua a pasta `Library\bin` dele na variável `Path`.
4. Instale o Claude Code, no PowerShell:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

5. Feche o PowerShell e abra outro, para os comandos novos serem encontrados.

Se você usa o Claude Code dentro do WSL, siga as instruções do Linux dentro do WSL. O Node.js, o Poppler e o plugin precisam estar no mesmo lugar que o comando `claude`.

</details>

<details>
<summary><b>Linux</b></summary>

1. Instale o [Docker Engine](https://docs.docker.com/engine/install/) com o plugin Compose.
2. Instale o Git e o Poppler. No Debian e no Ubuntu:

   ```bash
   sudo apt-get install git poppler-utils
   ```

3. Instale o [Node.js](https://nodejs.org/en/download) 20 ou mais novo. O pacote da distribuição pode ser mais antigo; confira com `node --version`.
4. Instale o Claude Code:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

</details>

### 2. Baixe o repositório

```bash
git clone https://github.com/Felipetrevizam/lousa-openmaic.git lousa
```

```bash
cd lousa
```

### 3. Suba o aplicativo

O comando é o mesmo nos três sistemas:

```bash
docker compose -f docker-compose.lousa.yml up -d --build --wait
```

Quando ele terminar, abra <http://localhost:3000>. Não é preciso criar arquivo de configuração nem informar chave.

### 4. Instale o plugin

Na mesma pasta:

```bash
claude plugin marketplace add ./
```

```bash
claude plugin install lousa@lousa
```

O plugin é lido desta pasta. Se você a mover ou apagar, ele para de funcionar.

### 5. Entre na sua conta

```bash
claude auth login
```

## Primeiro uso

1. Abra o terminal na pasta onde está o seu material e inicie o Claude Code:

   ```bash
   claude
   ```

2. Peça a aula:

   ```text
   /lousa:aula capitulo3.pdf, nível graduação, 20 minutos
   ```

3. Leia o roteiro e aprove. Antes disso, nada é gravado.
4. O Claude Code escreve uma cena por vez e, no fim, entrega o link da aula em `localhost`.

| Comando | O que faz |
| --- | --- |
| `/lousa:aula arquivo ou tema, nível, duração` | Mostra o roteiro, espera a aprovação e gera a aula |
| `/lousa:aula aprovado` | Aprova o roteiro mostrado, quando a pergunta não aparece |
| `/lousa:aula continuar` | Retoma uma aula interrompida, sem refazer as cenas prontas |
| `/lousa:duvida sua pergunta` | Responde com base na aula |
| `/lousa:corrigir` | Corrige as respostas do quiz, inclusive as discursivas |

**Gerar uma aula consome o limite de uso do seu plano**, e mais cenas consomem mais. O padrão é no máximo 10 cenas. Para ver o consumo, use `/usage` no Claude Code.

## Dia a dia

Rode os comandos na pasta do repositório.

**Parar**, sem apagar as aulas:

```bash
docker compose -f docker-compose.lousa.yml stop
```

**Abrir de novo:** o aplicativo volta sozinho com o Docker, a menos que você o tenha parado. Nesse caso:

```bash
docker compose -f docker-compose.lousa.yml up -d --wait
```

**Atualizar** o aplicativo e o plugin:

```bash
git pull
```

```bash
docker compose -f docker-compose.lousa.yml up -d --build --wait
```

O plugin é lido desta pasta, então o `git pull` já o atualiza. Feche e abra o Claude Code depois.

**Guardar uma cópia de uma aula:** no menu de exportação da aula, escolha "Exportar ZIP da Sala", que pode ser importado de novo, ou o HTML, que abre em qualquer navegador sem internet.

**Remover.** O primeiro comando apaga o aplicativo **e todas as aulas, sem volta**. Para manter as aulas, tire o `--volumes`.

```bash
docker compose -f docker-compose.lousa.yml down --rmi local --volumes
```

```bash
claude plugin uninstall lousa@lousa
```

```bash
claude plugin marketplace remove lousa
```

### Espaço em disco

O Docker guarda cerca de 10 GB de arquivos de construção. Este comando os apaga, inclusive os de outros projetos seus, sem afetar o aplicativo nem as aulas. A próxima atualização só fica mais lenta.

```bash
docker builder prune -a
```

## Limitações

- **Narração:** usa a voz do navegador. A qualidade e os idiomas dependem do sistema; sem voz instalada para o idioma da aula, sobram as legendas.
- **Conversa ao vivo e respostas discursivas:** acontecem no Claude Code, com `/lousa:duvida` e `/lousa:corrigir`. A nota do `/lousa:corrigir` não aparece no aplicativo.
- **Imagens e vídeos:** não são gerados. As ilustrações são feitas com formas, SVG e HTML. A exportação em vídeo também não está incluída.
- **Projetos (PBL):** precisam de um modelo ao vivo e não funcionam neste modo.
- **Reprodução automática:** para no quiz e na simulação até você avançar.
- **HTML offline:** não reproduz os desenhos do quadro.
- **Conteúdo:** o Claude pode errar. Cada cena indica a página de origem ou aparece como complemento; confira o que for importante.
- **Acesso:** só este computador abre o aplicativo. Não há senha, então não o exponha na rede.
- **Sistemas testados:** a instalação foi testada só no macOS com chip Apple, com Colima. Os passos de Windows, de Linux e do Docker Desktop seguem a documentação oficial e ainda não foram testados.

## Solução de problemas

<details>
<summary><b>"Cannot connect to the Docker daemon" ou erro parecido</b></summary>

O Docker não está rodando. Abra o Docker Desktop e espere ele iniciar. No Linux, rode `sudo systemctl start docker`.

</details>

<details>
<summary><b>A porta 3000 já está em uso</b></summary>

Escolha outra porta para o aplicativo e informe a mesma ao plugin. As duas variáveis valem só para o terminal em que você as define.

macOS e Linux:

```bash
export OPENMAIC_PORT=3100 LOUSA_URL=http://127.0.0.1:3100
```

Windows, no PowerShell:

```powershell
$env:OPENMAIC_PORT="3100"; $env:LOUSA_URL="http://127.0.0.1:3100"
```

No mesmo terminal, suba o aplicativo outra vez e abra o `claude`.

</details>

<details>
<summary><b>A construção para no meio, com "cannot allocate memory", "heap out of memory" ou "Killed"</b></summary>

Faltou memória: o Docker precisa de 8 GB.

- **macOS:** no Docker Desktop, aumente em Settings → Resources. No Colima, rode `colima stop` e `colima start --memory 8`.
- **Windows:** quem define o limite é o WSL 2. Crie o arquivo `.wslconfig` na sua pasta de usuário com o conteúdo abaixo, rode `wsl --shutdown` e abra o Docker Desktop de novo.

```ini
[wsl2]
memory=8GB
```

</details>

<details>
<summary><b>O aplicativo não abre, ou o comando termina com "unhealthy"</b></summary>

Veja as mensagens do aplicativo:

```bash
docker compose -f docker-compose.lousa.yml logs --tail 50 openmaic
```

</details>

<details>
<summary><b>O Claude Code diz que o OpenMAIC não está no ar</b></summary>

Abra <http://localhost:3000/api/health> no navegador. Se não responder, suba o aplicativo. Se responder, confira se a porta é a mesma de `LOUSA_URL` e reinicie o Claude Code.

</details>

<details>
<summary><b>Os comandos /lousa não aparecem, ou o servidor "lousa" falhou</b></summary>

1. Rode `claude plugin list` e veja se `lousa@lousa` está na lista e ativo.
2. Rode `node --version`. Precisa ser 20 ou mais novo, no mesmo terminal em que você abre o `claude`.
3. Feche e abra o Claude Code. Dentro dele, `/mcp` mostra o estado do servidor.

</details>

<details>
<summary><b>"pdftoppm is not installed"</b></summary>

Instale o Poppler, como na etapa 1, e reinicie o Claude Code.

</details>

<details>
<summary><b>O Claude Code pede autorização para cada ferramenta</b></summary>

As ferramentas ficam liberadas até o fim da resposta. Se você aprovou o roteiro em outra mensagem, envie `/lousa:aula aprovado`.

</details>

<details>
<summary><b>Estou sendo cobrado por API em vez de usar o plano</b></summary>

Se a variável `ANTHROPIC_API_KEY` existe no seu terminal e você aprovou o uso dela, o Claude Code usa a chave no lugar do plano. Veja qual está ativa com `/status`. Para voltar ao plano, remova a variável e abra o Claude Code de novo. [Detalhes na documentação](https://code.claude.com/docs/en/authentication).

</details>

<details>
<summary><b>A aula não tem som, ou a voz fala em outro idioma</b></summary>

Instale uma voz do idioma da aula nas configurações do sistema e reinicie o navegador. Se não funcionar, tente outro navegador, porque cada um oferece vozes diferentes.

</details>

<details>
<summary><b>A geração parou no meio</b></summary>

As cenas prontas estão salvas. Abra o Claude Code e envie `/lousa:aula continuar`.

</details>

### Colima no macOS

O Colima é uma alternativa gratuita ao Docker Desktop.

```bash
brew install colima docker docker-compose docker-buildx
```

```bash
colima start --memory 8
```

O Docker só encontra o Compose do Homebrew se `~/.docker/config.json` tiver esta entrada. Em Macs com processador Intel, o caminho começa com `/usr/local`:

```json
{ "cliPluginsExtraDirs": ["/opt/homebrew/lib/docker/cli-plugins"] }
```

Depois de reiniciar o Mac, rode `colima start` de novo.

## Usar com chave de API

O modo sem API vem desligado no código e só é ligado por este arquivo do Docker. Para usar provedores de modelo, siga o [README original](README.md), que continua valendo.

## Desenvolvimento

- Servidor MCP: [`packages/lousa-mcp`](packages/lousa-mcp/README.md)
- Plugin e skills: [`plugins/lousa`](plugins/lousa/README.md)
- Modo sem API: variável `OPENMAIC_NO_API_MODE`, descrita em [`.env.example`](.env.example)

## Licença e créditos

O OpenMAIC foi criado pelo [THU-MAIC](https://github.com/THU-MAIC) e é distribuído sob a [licença MIT](LICENSE), que também vale para este fork. As licenças das bibliotecas incluídas no plugin estão em [`THIRD-PARTY-NOTICES.txt`](plugins/lousa/server/THIRD-PARTY-NOTICES.txt).

Claude e Claude Code são marcas da Anthropic, citadas aqui só para indicar compatibilidade.
