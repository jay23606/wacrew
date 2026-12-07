import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { StatusStore } from './statusStore.js';

async function readStatusFile(dataDir: string): Promise<{ connection: string; qr: string | null }> {
  const raw = await readFile(join(dataDir, '.collector-status.json'), 'utf8');
  return JSON.parse(raw);
}

describe('StatusStore', () => {
  it('persiste o estado logged_out', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'wac-status-'));
    const store = new StatusStore(dataDir);

    await store.setConnection('logged_out', null);

    const status = await readStatusFile(dataDir);
    expect(status.connection).toBe('logged_out');
  });

  it('cria o diretório ausente e grava o status sem rejeitar', async () => {
    const dataDir = join(await mkdtemp(join(tmpdir(), 'wac-status-')), 'ainda-nao-existe');
    const store = new StatusStore(dataDir);

    await expect(store.setConnection('open', null)).resolves.toBeUndefined();

    const status = await readStatusFile(dataDir);
    expect(status.connection).toBe('open');
  });

  it('falha de escrita real (caminho não gravável) rejeita a promise para o chamador tratar', async () => {
    // Um arquivo no lugar de um diretório impede qualquer escrita (ENOTDIR/EEXIST),
    // como um disco cheio ou sem permissão: o erro tem de chegar ao chamador.
    const blocker = join(await mkdtemp(join(tmpdir(), 'wac-status-')), 'arquivo');
    await writeFile(blocker, 'não é diretório', 'utf8');
    const store = new StatusStore(join(blocker, 'sub'));

    await expect(store.setConnection('open', null)).rejects.toThrow();
  });

  it('QR posterior ao logged_out volta o estado para qr', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'wac-status-'));
    const store = new StatusStore(dataDir);

    await store.setConnection('logged_out', null);
    await store.setConnection(undefined, 'QR-DATA');

    const status = await readStatusFile(dataDir);
    expect(status.connection).toBe('qr');
    expect(status.qr).toBe('QR-DATA');
  });
});
