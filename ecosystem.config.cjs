const path = require("node:path");

const root = __dirname;
// Mesmo .env que `npm start` e os scripts npm carregam (ver package.json).
// Caminho relativo ao cwd de cada app (sem espaço, porque o pm2 separa node_args por espaço).
const envFile = "--env-file-if-exists=.env";
// wa-panel roda com cwd em web/, então o .env da raiz é ../.env.
const envFileWeb = "--env-file-if-exists=../.env";

/**
 * Processos gerenciados pelo pm2 — rodam sempre, reiniciam se cair, e podem
 * subir no boot (pm2 startup + pm2 save).
 *   pm2 start ecosystem.config.cjs
 *   pm2 save
 */
module.exports = {
  apps: [
    {
      name: "wa-collector",
      cwd: root,
      script: "dist/index.js",
      node_args: envFile,
      env: { NODE_ENV: "production" },
      autorestart: true,
      max_restarts: 30,
      restart_delay: 3000,
    },
    {
      name: "wa-panel",
      cwd: path.join(root, "web"),
      // Entrypoint JS do next (não o shim .bin/next): com interpreter "node" o pm2
      // aplica node_args; sem isso o pm2 executaria o shim direto e ignoraria o .env.
      script: path.join(root, "web", "node_modules", "next", "dist", "bin", "next"),
      interpreter: "node",
      node_args: envFileWeb,
      args: "start -p 3000",
      env: { NODE_ENV: "production" },
      autorestart: true,
    },
    {
      // Serviço de transcrição "morno": modelo carrega no 1º uso e libera após ocioso.
      name: "wa-transcriber",
      cwd: root,
      script: path.join(root, "transcriber", "service.py"),
      // Python com mlx-whisper. Troque exportando WAC_TRANSCRIBER_PYTHON no shell antes do
      // `pm2 start` (o .env da raiz não é lido aqui); para não subir este app, veja
      // "Run with pm2" no CONTRIBUTING.md.
      interpreter:
        process.env.WAC_TRANSCRIBER_PYTHON ??
        `${process.env.HOME}/.local/share/uv/tools/mlx-whisper/bin/python`,
      autorestart: true,
    },
    {
      // Notifica no Mac quando chega msg de cliente num chat com `alertar`.
      // Roda via tsx (importa web/lib, que não está no dist/ do coletor).
      name: "wa-notifier",
      cwd: root,
      script: path.join(root, "scripts", "notifier.ts"),
      interpreter: "node",
      interpreter_args: `${envFile} --import tsx`,
      env: { NODE_ENV: "production" },
      autorestart: true,
    },
    {
      // Ponte Orca: publica o estado do Orca local no painel da nuvem e executa
      // os comandos enfileirados lá, mesmo sem sessão de Claude Code aberta.
      name: "wa-orca-bridge",
      cwd: root,
      script: path.join(root, "scripts", "orca-bridge-daemon.ts"),
      interpreter: "node",
      interpreter_args: "--env-file-if-exists=.env --import tsx",
      env: { NODE_ENV: "production" },
      autorestart: true,
      // Sem CLI do Orca ou sem WAC_CLOUD_* o daemon sai com código 2: espera antes de tentar de novo.
      restart_delay: 15000,
    },
  ],
};
