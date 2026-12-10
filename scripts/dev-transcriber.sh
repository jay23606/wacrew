#!/bin/sh
# Sobe o transcriber (transcriber/service.py) com o Python do mlx-whisper.
# Sem o interpretador (Linux, Intel Mac, máquina sem mlx-whisper), registra uma
# linha e sai com 0 — assim `npm run dev` não derruba o coletor e o painel.
# WAC_TRANSCRIBER_PYTHON sobrescreve o caminho padrão.
PY="${WAC_TRANSCRIBER_PYTHON:-$HOME/.local/share/uv/tools/mlx-whisper/bin/python}"
if [ ! -x "$PY" ]; then
  echo "[transcriber] mlx-whisper não encontrado em $PY — pulando (defina WAC_TRANSCRIBER_PYTHON para usar outro Python)."
  exit 0
fi
exec "$PY" transcriber/service.py
