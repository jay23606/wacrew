import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { describe, expect, it } from 'vitest';
import pacoteMcp from '../../packages/mcp/package.json';
import servidorMcp from '../../packages/mcp/server.json';
import plugin from '../../plugin.json';

describe('metadados do MCP', () => {
  it('mantém as versões do plugin e do registro iguais à versão do pacote npm', () => {
    expect(plugin.version).toBe(pacoteMcp.version);
    expect(servidorMcp.version).toBe(pacoteMcp.version);
    expect(servidorMcp.packages.find((pacote) => pacote.identifier === pacoteMcp.name)?.version).toBe(
      pacoteMcp.version,
    );
  });

  it.each([
    ['usa a versão do pacote ao rodar do código-fonte', undefined, pacoteMcp.version],
    ['respeita WACREW_MCP_VERSION quando definida', '9.8.7', '9.8.7'],
  ] as const)('%s', async (_descricao, versaoAmbiente, versaoEsperada) => {
    const env: Record<string, string> = {
      // Ignora o .env local para o teste controlar o ambiente do servidor.
      WACREW_MCP_PACKAGED: '1',
      WAC_ORCA_RELAY: '0',
    };
    if (versaoAmbiente !== undefined) env.WACREW_MCP_VERSION = versaoAmbiente;

    const client = new Client({ name: 'teste-metadata', version: '0.0.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', resolve('web/mcp/server.ts')],
      env,
      stderr: 'ignore',
    });

    try {
      await client.connect(transport);
      expect(client.getServerVersion()).toMatchObject({ name: 'wacrew', version: versaoEsperada });
    } finally {
      await client.close();
    }
  });
});
