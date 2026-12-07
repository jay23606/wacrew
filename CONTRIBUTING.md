# Contributing

[Leia em português](CONTRIBUTING.pt-BR.md)

Thank you for your interest. Issues and pull requests are welcome.

## Before opening a PR

The `.nvmrc` file specifies Node 20. With [nvm](https://github.com/nvm-sh/nvm) installed,
run the following commands at the repository root to install and select this version.

```bash
nvm install
nvm use

npm install
cd web && npm install && cd ..

npm test            # suíte (Vitest)
npx tsc --noEmit    # typecheck
```

Both the test suite and type check must pass. The project uses [Biome](https://biomejs.dev) for formatting and linting.

## How the code is organized

- **`src/`**: the collector (Baileys daemon). Baileys is isolated in `src/whatsapp/` using the Ports & Adapters pattern, so changes to adapters do not affect the rest of the code.
- **`web/`**: the dashboard (Next.js) and MCP server (`web/mcp/server.ts`). Libraries shared between them live in `web/lib/`.
- **`transcriber/`**: the transcription service (Python/MLX).

## Guidelines

- **Test what you add.** New parsing or selection logic (for example, what counts as a message or how a burst of messages is grouped) must have tests. See the `*.test.ts` files in `web/lib/` for examples.
- **Be careful with real data.** Never commit phone numbers, JIDs, customer names, or personal paths, even in tests or examples. Use placeholders (`Acme Corp`, `551199999999`, `120363000000000001@g.us`).
- **Do not commit collected content.** `data/`, `auth/`, `.env`, and `groups.config.json` are ignored by Git. Keep them that way.
- **Keep commits small and descriptive.** One topic per commit.
- **Use the PR title format `type(area): description`** (`feat`, `fix`, `docs`, `refactor`, `test`, `chore`), e.g. `fix(painel): fila não some ao trocar de chat` (keep the queue visible when switching chats). Merges always use squash: the PR title and description become the commit on main.

## Run with pm2

`ecosystem.config.cjs` starts the collector, panel, transcriber, notifier and Orca bridge.
Build first (`npm run build`), then from the repository root:

```bash
pm2 start ecosystem.config.cjs
pm2 save
```

The collector, panel and notifier read the root `.env`, as `npm start` does. Variables set
only in `.env` reach all three.

The transcriber runs `transcriber/service.py` with the mlx-whisper Python. To use another
interpreter, export `WAC_TRANSCRIBER_PYTHON` in the shell before `pm2 start`. To leave the
transcriber out (for example, on a machine without MLX), start the other apps by name:

```bash
pm2 start ecosystem.config.cjs --only wa-collector,wa-panel,wa-notifier
```

## Reporting a bug

Open an issue with your operating system, Node version, and steps to reproduce the bug. The more specific you are, the faster it can be resolved.
