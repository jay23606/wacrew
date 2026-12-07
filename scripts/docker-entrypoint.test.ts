import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const entrypoint = readFileSync(
  fileURLToPath(new URL('../docker-entrypoint.sh', import.meta.url)),
  'utf8',
);

describe('docker-entrypoint.sh (Tailscale)', () => {
  it('expõe a porta do painel ($PORT), não uma porta fixa', () => {
    const serveLine = entrypoint.split('\n').find((l) => l.includes('serve --bg'));
    expect(serveLine).toBeDefined();
    expect(serveLine).toContain('${PORT:-3000}');
  });

  it('lê o hostname de TS_HOSTNAME, mantendo wa-painel como padrão', () => {
    expect(entrypoint).toContain('TS_HOSTNAME:-wa-painel');
  });
});
