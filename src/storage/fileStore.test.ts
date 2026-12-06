import { access, mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FileStore } from './fileStore.js';

/** Stream que entrega um pedaço e depois cai no meio do download. */
function streamQueCai(): Readable {
  let enviou = false;
  return new Readable({
    read() {
      if (!enviou) {
        enviou = true;
        this.push(Buffer.from('parcial'));
      } else {
        this.destroy(new Error('conexão caiu'));
      }
    },
  });
}

async function existe(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

describe('FileStore: gravação atômica', () => {
  let dir: string;
  let store: FileStore;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'filestore-test-'));
    store = new FileStore(dir);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('saveMedia com download interrompido não deixa arquivo final nem .part', async () => {
    await expect(store.saveMedia('acme-corp', 'image', 'foto.jpg', streamQueCai())).rejects.toThrow(
      'conexão caiu',
    );

    const pasta = join(dir, 'acme-corp', 'image');
    expect(await existe(join(pasta, 'foto.jpg'))).toBe(false);
    expect(await readdir(pasta)).toEqual([]);
  });

  it('saveMedia com sucesso devolve o caminho relativo e grava o conteúdo', async () => {
    const caminho = await store.saveMedia(
      'acme-corp',
      'image',
      'foto.jpg',
      Readable.from([Buffer.from('conteudo completo')]),
    );

    expect(caminho).toBe('acme-corp/image/foto.jpg');
    expect(await readFile(join(dir, caminho), 'utf8')).toBe('conteudo completo');
    expect(await readdir(join(dir, 'acme-corp', 'image'))).toEqual(['foto.jpg']);
  });

  it('saveAvatar com download interrompido não deixa avatar.jpg nem .part', async () => {
    await expect(store.saveAvatar('acme-corp', streamQueCai())).rejects.toThrow('conexão caiu');

    const pasta = join(dir, 'acme-corp');
    expect(await existe(join(pasta, 'avatar.jpg'))).toBe(false);
    expect(await readdir(pasta)).toEqual([]);
  });

  it('saveAvatar com sucesso grava avatar.jpg', async () => {
    await store.saveAvatar('acme-corp', Readable.from([Buffer.from('foto')]));
    expect(await readFile(join(dir, 'acme-corp', 'avatar.jpg'), 'utf8')).toBe('foto');
  });
});
