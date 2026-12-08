import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

// Smoke test do servidor MCP: sobe `web/mcp/server.ts` de verdade (stdio, via tsx),
// faz initialize + tools/list e confere a contagem de tools e o teto de 2 KB das
// `instructions` (o Claude Code trunca acima disso). Pega import ruim (ex.: alias "@/"
// que só quebra na hora de subir o MCP) e instructions grandes demais.

const RAIZ = resolve(__dirname, "..", "..");
const TSX = join(RAIZ, "node_modules", "tsx", "dist", "cli.mjs");
const SERVER = join(RAIZ, "web", "mcp", "server.ts");
const TOOLS_ESPERADAS = 38;
const LIMITE_INSTRUCTIONS = 2048;

const diretorios: string[] = [];
afterEach(async () => {
  while (diretorios.length) await rm(diretorios.pop()!, { recursive: true, force: true });
});

type Resposta = { id?: number; result?: any; error?: unknown };

/** Sobe o servidor, faz initialize + tools/list (e, se pedido, uma tools/call) e devolve as respostas. */
async function subirServidor(
  env: Record<string, string>,
  dirExistente?: string,
  chamada?: { name: string; arguments: Record<string, unknown> },
): Promise<{ init: Resposta; lista: Resposta; chamada?: Resposta }> {
  const dir = dirExistente ?? (await mkdtemp(join(tmpdir(), "wac-mcp-smoke-")));
  if (!dirExistente) diretorios.push(dir);
  const proc = spawn(process.execPath, [TSX, SERVER], {
    cwd: RAIZ,
    env: {
      ...process.env,
      WAC_DATA_DIR: dir,
      WAC_ORCA_RELAY: "0",
      // Zera a nuvem: o teste não pode herdar contas do .env de quem roda.
      WAC_CLOUD_URL: "",
      WAC_CLOUD_USER: "",
      WAC_CLOUD_PASS: "",
      WAC_CONTAS: "",
      WAC_CONTA_NOME: "",
      ...env,
    },
    stdio: ["pipe", "pipe", "pipe"],
  });

  const respostas = new Map<number, Resposta>();
  let buffer = "";
  proc.stdout.on("data", (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    let nl: number;
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const linha = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (!linha) continue;
      try {
        const msg = JSON.parse(linha) as Resposta;
        if (typeof msg.id === "number") respostas.set(msg.id, msg);
      } catch {
        // ruído fora do protocolo: ignora
      }
    }
  });

  const esperar = async (id: number): Promise<Resposta> => {
    const limite = Date.now() + 20_000;
    while (!respostas.has(id)) {
      if (Date.now() > limite) throw new Error(`sem resposta ao pedido ${id}; stderr: ${erro}`);
      await new Promise((r) => setTimeout(r, 50));
    }
    return respostas.get(id)!;
  };
  let erro = "";
  proc.stderr.on("data", (chunk: Buffer) => {
    erro += chunk.toString("utf8");
  });

  try {
    const send = (msg: unknown) => proc.stdin.write(`${JSON.stringify(msg)}\n`);
    send({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2024-11-05",
        capabilities: {},
        clientInfo: { name: "smoke-test", version: "0.0.0" },
      },
    });
    const init = await esperar(1);
    send({ jsonrpc: "2.0", method: "notifications/initialized" });
    send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    const lista = await esperar(2);
    if (!chamada) return { init, lista };
    send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: chamada });
    return { init, lista, chamada: await esperar(3) };
  } finally {
    proc.kill();
  }
}

describe("servidor MCP (smoke)", () => {
  it("sobe, lista as tools e mantém as instructions até 2 KB com uma conta", async () => {
    const { init, lista } = await subirServidor({});
    const instructions: string = init.result?.instructions ?? "";
    expect(instructions.length).toBeGreaterThan(0);
    expect(lista.result?.tools).toHaveLength(TOOLS_ESPERADAS);
    expect(Buffer.byteLength(instructions, "utf8")).toBeLessThanOrEqual(LIMITE_INSTRUCTIONS);
  }, 60_000);

  it("mantém as instructions até 2 KB com duas contas", async () => {
    const { init, lista } = await subirServidor({
      WAC_CLOUD_URL: "https://painel.example.com",
      WAC_CLOUD_USER: "usuario",
      WAC_CLOUD_PASS: "senha",
      WAC_CONTAS: "pessoal=https://usuario:senha@pessoal.example.com",
    });
    const instructions: string = init.result?.instructions ?? "";
    expect(instructions).toContain("2 WhatsApps");
    expect(lista.result?.tools).toHaveLength(TOOLS_ESPERADAS);
    expect(Buffer.byteLength(instructions, "utf8")).toBeLessThanOrEqual(LIMITE_INSTRUCTIONS);
  }, 60_000);

  it("transcrever sem nada pendente devolve JSON no formato de lote", async () => {
    const { chamada } = await subirServidor({}, undefined, {
      name: "transcrever",
      arguments: { grupo: "chat-vazio" },
    });
    const texto: string = chamada?.result?.content?.[0]?.text ?? "";
    const payload = JSON.parse(texto);
    expect(payload).toMatchObject({ pendentes: 0, transcritos: 0, textos: [] });
    expect(typeof payload.nota).toBe("string");
  }, 60_000);
});

describe("estado_triagem com grupo (ponta a ponta)", () => {
  it("devolve só as entradas do chat pedido, resolvendo o nome pro slug", async () => {
    const dir = await mkdtemp(join(tmpdir(), "wac-mcp-triagem-"));
    diretorios.push(dir);
    await writeFile(
      join(dir, ".triage.json"),
      JSON.stringify({
        resolved: { "acme-corp": "2026-01-01T00:00:00.000Z", outro: "2026-01-02T00:00:00.000Z" },
        autonomo: { "acme-corp": true, outro: false },
        sinaisIgnorados: { "acme-corp|espera": "2026-01-03T00:00:00.000Z", "outro|espera": "2026-01-04T00:00:00.000Z" },
      }),
    );
    const grupos = join(dir, "groups.json");
    await writeFile(
      grupos,
      JSON.stringify([
        { id: "120363000000000001@g.us", name: "Acme Corp", watch: true, slug: "acme-corp" },
        { id: "120363000000000002@g.us", name: "Outro", watch: true, slug: "outro" },
      ]),
    );
    const { chamada } = await subirServidor({ WAC_GROUPS_CONFIG: grupos }, dir, {
      name: "estado_triagem",
      arguments: { grupo: "Acme Corp" },
    });
    const corpo: string = chamada?.result?.content?.[0]?.text ?? "";
    expect(chamada?.result?.isError).not.toBe(true);
    expect(corpo).not.toContain("outro");
    const estado = JSON.parse(corpo);
    expect(estado.autonomo).toBe(true);
    expect(estado.resolved).toBe("2026-01-01T00:00:00.000Z");
    expect(estado.muted).toBeNull();
    expect(estado.sinaisIgnorados).toEqual({ espera: "2026-01-03T00:00:00.000Z" });
  }, 60_000);
});
