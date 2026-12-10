import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Cada tool registrada em web/mcp/server.ts precisa de `title` e `annotations`
// (o cliente MCP usa readOnlyHint para aprovar leituras sem perguntar).
const fonte = readFileSync(new URL('../mcp/server.ts', import.meta.url), 'utf8');
const blocos = [
  ...fonte.matchAll(/server\.registerTool\(\n  "([a-z_]+)",\n  \{\n([\s\S]*?)\n  \},?\n  async/g),
];

describe('anotações das tools MCP', () => {
  it('encontra todas as 38 tools registradas', () => {
    const registros = fonte.match(/server\.registerTool\(/g)?.length ?? 0;
    expect(registros).toBe(38);
    expect(blocos.length).toBe(registros);
  });

  it('toda tool tem title e annotations com readOnlyHint', () => {
    const semAnotacao = blocos
      .filter(([, , corpo]) => !/^ {4}title: "[^"]+",/m.test(corpo) || !/annotations: \{ readOnlyHint: (true|false)/.test(corpo))
      .map(([, nome]) => nome);
    expect(semAnotacao).toEqual([]);
  });

  it('tools que enviam ou alteram algo não são somente leitura', () => {
    const escrita = ['responder', 'responder_midia', 'editar_mensagem', 'reagir', 'editar_perfil', 'agenda_marcar', 'agenda_editar', 'agenda_apagar'];
    for (const nome of escrita) {
      const bloco = blocos.find(([, n]) => n === nome);
      expect(bloco, nome).toBeDefined();
      expect(bloco?.[2], nome).toMatch(/readOnlyHint: false, [^}]*openWorldHint: true/);
    }
  });

  it('novidades marca como visto, então não é somente leitura', () => {
    const bloco = blocos.find(([, n]) => n === 'novidades');
    expect(bloco?.[2]).toMatch(/readOnlyHint: false/);
  });

  it('agenda_apagar é destrutiva', () => {
    const bloco = blocos.find(([, n]) => n === 'agenda_apagar');
    expect(bloco?.[2]).toMatch(/destructiveHint: true/);
  });
});
