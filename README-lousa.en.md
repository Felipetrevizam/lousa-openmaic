# Lousa

[Português](README-lousa.md) | [English](README-lousa.en.md)

Interactive lessons on your own computer, made from your own material, with no API key.

Lousa ("blackboard" in Portuguese) is a fork of THU-MAIC's [OpenMAIC](https://github.com/THU-MAIC/OpenMAIC) 1.7.0 that works with Claude Code. You ask for a lesson in Claude Code. It reads the material, writes the slides, the quiz and the simulation in your own session, and saves them to the OpenMAIC on your computer. OpenMAIC only stores and plays the lesson: in this mode it never calls a language model.

**Independent project.** Not affiliated with, sponsored by or endorsed by THU-MAIC or Anthropic.

## Requirements

| What | Why |
| --- | --- |
| A Claude plan that includes Claude Code | Writes the lessons |
| [Claude Code](https://code.claude.com/docs/en/setup) | Where you ask for a lesson |
| Docker with Compose v2 | Runs the app and its database |
| [Node.js](https://nodejs.org/en/download) 20 or newer | Runs the plugin's server, which lives outside Docker |
| [Git](https://git-scm.com/downloads) | Downloads this repository |
| Poppler (the `pdftoppm` command) | Reads PDFs. Not needed if you don't use PDFs |

**Memory and disk:** the installation builds the app on your computer and needs **8 GB of memory for Docker**, which calls for a computer with 16 GB. In our tests 6 GB was barely enough and 4 GB was not. It took 12 GB of disk in our tests, 10 GB of which are build files you can [delete afterwards](#disk-space); set aside 20 GB. The first installation took about 4 minutes on a Mac with Apple silicon; it can take much longer on other computers.

### Which plans include Claude Code

According to [Anthropic's documentation](https://code.claude.com/docs/en/setup#authenticate), checked on December 22, 2026: **Pro, Max, Ultra, Team and Enterprise**. The free claude.ai plan does not. A Claude Console account also works, but it is billed by usage, like the API. Check the page before you subscribe, since this can change.

You sign in inside Claude Code itself, through Anthropic's own flow. Lousa has no sign-in button, and never asks for or reads your credentials.

## Installation

### 1. Install the programs

<details>
<summary><b>macOS</b></summary>

1. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/mac-install/) and open it. If you use Homebrew, you can install Colima instead; see [Colima](#colima-on-macos).
2. Install Node.js, Git and Poppler. With [Homebrew](https://brew.sh):

   ```bash
   brew install node git poppler
   ```

3. Install Claude Code:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

</details>

<details>
<summary><b>Windows</b></summary>

1. Install [Docker Desktop](https://docs.docker.com/desktop/setup/install/windows-install/), which uses WSL 2, and open it.
2. Install Node.js and Git. In PowerShell:

   ```powershell
   winget install OpenJS.NodeJS.LTS
   ```

   ```powershell
   winget install Git.Git
   ```

3. To read PDFs, download [Poppler for Windows](https://github.com/oschwartz10612/poppler-windows/releases), extract it and add its `Library\bin` folder to the `Path` variable.
4. Install Claude Code, in PowerShell:

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

5. Close PowerShell and open a new one, so the new commands are found.

If you use Claude Code inside WSL, follow the Linux steps inside WSL. Node.js, Poppler and the plugin must be in the same place as the `claude` command.

</details>

<details>
<summary><b>Linux</b></summary>

1. Install [Docker Engine](https://docs.docker.com/engine/install/) with the Compose plugin.
2. Install Git and Poppler. On Debian and Ubuntu:

   ```bash
   sudo apt-get install git poppler-utils
   ```

3. Install [Node.js](https://nodejs.org/en/download) 20 or newer. Your distribution's package may be older; check with `node --version`.
4. Install Claude Code:

   ```bash
   curl -fsSL https://claude.ai/install.sh | bash
   ```

</details>

### 2. Download the repository

```bash
git clone https://github.com/Felipetrevizam/lousa-openmaic.git lousa
```

```bash
cd lousa
```

### 3. Start the app

The command is the same on all three systems:

```bash
docker compose -f docker-compose.lousa.yml up -d --build --wait
```

When it finishes, open <http://localhost:3000>. There is no configuration file to create and no key to enter.

### 4. Install the plugin

In the same folder:

```bash
claude plugin marketplace add ./
```

```bash
claude plugin install lousa@lousa
```

The plugin is read from this folder. If you move or delete it, the plugin stops working.

### 5. Sign in to your account

```bash
claude auth login
```

## First use

1. Open a terminal in the folder that holds your material and start Claude Code:

   ```bash
   claude
   ```

2. Ask for the lesson. The commands have Portuguese names, but the lesson follows the language of your request:

   ```text
   /lousa:aula chapter3.pdf, undergraduate level, 20 minutes, in English
   ```

3. Read the outline and approve it. Nothing is saved before that.
4. Claude Code writes one scene at a time and, at the end, gives you the lesson's `localhost` link.

| Command | What it does |
| --- | --- |
| `/lousa:aula file or topic, level, length` | Shows the outline, waits for approval and makes the lesson |
| `/lousa:aula aprovado` | Approves the outline shown, when the question does not appear |
| `/lousa:aula continuar` | Resumes an interrupted lesson without redoing finished scenes |
| `/lousa:duvida your question` | Answers from the lesson's content |
| `/lousa:corrigir` | Grades the quiz answers, including the open ones |

**Making a lesson uses up your plan's usage limit**, and more scenes use more. The default is at most 10 scenes. To see your usage, run `/usage` in Claude Code.

## Day to day

Run these in the repository folder.

**Stop**, keeping the lessons:

```bash
docker compose -f docker-compose.lousa.yml stop
```

**Open again:** the app comes back with Docker by itself, unless you stopped it. In that case:

```bash
docker compose -f docker-compose.lousa.yml up -d --wait
```

**Update** the app and the plugin:

```bash
git pull
```

```bash
docker compose -f docker-compose.lousa.yml up -d --build --wait
```

The plugin is read from this folder, so `git pull` already updates it. Close and reopen Claude Code afterwards.

**Keep a copy of a lesson:** in the lesson's export menu, choose the classroom ZIP, which can be imported again, or the HTML, which opens in any browser without internet.

**Remove.** The first command deletes the app **and every lesson, for good**. To keep the lessons, leave out `--volumes`.

```bash
docker compose -f docker-compose.lousa.yml down --rmi local --volumes
```

```bash
claude plugin uninstall lousa@lousa
```

```bash
claude plugin marketplace remove lousa
```

### Disk space

Docker keeps about 10 GB of build files. This command deletes them, including those of your other projects, without touching the app or the lessons. The next update is just slower.

```bash
docker builder prune -a
```

## Limitations

- **Narration:** uses the browser's voice. Quality and languages depend on your system; with no voice installed for the lesson's language, only the captions remain.
- **Live chat and open answers:** happen in Claude Code, with `/lousa:duvida` and `/lousa:corrigir`. The grade from `/lousa:corrigir` does not appear in the app.
- **Images and videos:** are not generated. Illustrations are made with shapes, SVG and HTML. Video export is not included either.
- **Projects (PBL):** need a live model and do not work in this mode.
- **Auto-play:** stops at the quiz and the simulation until you move on.
- **Offline HTML:** does not play the whiteboard drawings.
- **Content:** Claude can make mistakes. Each scene names its source page or is marked as a supplement; check what matters.
- **Access:** only this computer can open the app. There is no password, so do not expose it to a network.
- **Tested systems:** the installation was tested only on macOS with Apple silicon, using Colima. The Windows, Linux and Docker Desktop steps follow the official documentation and have not been tested yet.

## Troubleshooting

<details>
<summary><b>"Cannot connect to the Docker daemon" or similar</b></summary>

Docker is not running. Open Docker Desktop and wait for it to start. On Linux, run `sudo systemctl start docker`.

</details>

<details>
<summary><b>Port 3000 is already in use</b></summary>

Pick another port for the app and give the same one to the plugin. Both variables last only for the terminal where you set them.

macOS and Linux:

```bash
export OPENMAIC_PORT=3100 LOUSA_URL=http://127.0.0.1:3100
```

Windows, in PowerShell:

```powershell
$env:OPENMAIC_PORT="3100"; $env:LOUSA_URL="http://127.0.0.1:3100"
```

In the same terminal, start the app again and open `claude`.

</details>

<details>
<summary><b>The build stops with "cannot allocate memory", "heap out of memory" or "Killed"</b></summary>

It ran out of memory: Docker needs 8 GB.

- **macOS:** in Docker Desktop, raise it in Settings → Resources. With Colima, run `colima stop` and `colima start --memory 8`.
- **Windows:** WSL 2 sets the limit. Create a `.wslconfig` file in your user folder with the content below, run `wsl --shutdown` and open Docker Desktop again.

```ini
[wsl2]
memory=8GB
```

</details>

<details>
<summary><b>The app does not open, or the command ends with "unhealthy"</b></summary>

Look at the app's messages:

```bash
docker compose -f docker-compose.lousa.yml logs --tail 50 openmaic
```

</details>

<details>
<summary><b>Claude Code says OpenMAIC is not running</b></summary>

Open <http://localhost:3000/api/health> in the browser. If there is no answer, start the app. If there is, check that the port matches `LOUSA_URL` and restart Claude Code.

</details>

<details>
<summary><b>The /lousa commands do not appear, or the "lousa" server failed</b></summary>

1. Run `claude plugin list` and check that `lousa@lousa` is listed and enabled.
2. Run `node --version`. It must be 20 or newer, in the same terminal where you open `claude`.
3. Close and reopen Claude Code. Inside it, `/mcp` shows the server's state.

</details>

<details>
<summary><b>"pdftoppm is not installed"</b></summary>

Install Poppler, as in step 1, and restart Claude Code.

</details>

<details>
<summary><b>Claude Code asks permission for every tool</b></summary>

The tools stay allowed until the end of the reply. If you approved the outline in another message, send `/lousa:aula aprovado`.

</details>

<details>
<summary><b>I am being billed for the API instead of using my plan</b></summary>

If your terminal has an `ANTHROPIC_API_KEY` variable and you approved it, Claude Code uses the key instead of the plan. See which one is active with `/status`. To go back to the plan, remove the variable and open Claude Code again. [Details in the documentation](https://code.claude.com/docs/en/authentication).

</details>

<details>
<summary><b>The lesson has no sound, or the voice speaks another language</b></summary>

Install a voice for the lesson's language in your system settings and restart the browser. If that does not help, try another browser, since each one offers different voices.

</details>

<details>
<summary><b>The lesson stopped halfway</b></summary>

The finished scenes are saved. Open Claude Code and send `/lousa:aula continuar`.

</details>

### Colima on macOS

Colima is a free alternative to Docker Desktop.

```bash
brew install colima docker docker-compose docker-buildx
```

```bash
colima start --memory 8
```

Docker only finds Homebrew's Compose if `~/.docker/config.json` has this entry. On Intel Macs the path starts with `/usr/local`:

```json
{ "cliPluginsExtraDirs": ["/opt/homebrew/lib/docker/cli-plugins"] }
```

After restarting the Mac, run `colima start` again.

## Using an API key

The no-API mode is off in the code and only this Docker file turns it on. To use model providers, follow the [original README](README.md), which still applies.

## Development

- MCP server: [`packages/lousa-mcp`](packages/lousa-mcp/README.md)
- Plugin and skills: [`plugins/lousa`](plugins/lousa/README.md)
- No-API mode: the `OPENMAIC_NO_API_MODE` variable, described in [`.env.example`](.env.example)

## License and credits

OpenMAIC was created by [THU-MAIC](https://github.com/THU-MAIC) and is distributed under the [MIT license](LICENSE), which also covers this fork. The licenses of the libraries bundled in the plugin are in [`THIRD-PARTY-NOTICES.txt`](plugins/lousa/server/THIRD-PARTY-NOTICES.txt).

Claude and Claude Code are trademarks of Anthropic, named here only to state compatibility.
