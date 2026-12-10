import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const SCRIPT = join(__dirname, 'dev-transcriber.sh');

describe('dev-transcriber.sh', () => {
  it('sai com 0 e avisa quando o interpretador do mlx-whisper não existe', () => {
    const r = spawnSync('sh', [SCRIPT], {
      env: { PATH: process.env.PATH ?? '', WAC_TRANSCRIBER_PYTHON: '/nonexistent/python' },
      encoding: 'utf8',
    });
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/mlx-whisper não encontrado/);
  });
});
