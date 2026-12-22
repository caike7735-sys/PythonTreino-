// A conversa entre a página e o Python, com um Worker de mentira.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { criarPython } from "../src/python/cliente.js";
import { ajudar } from "../src/python/linguagem.js";

let workers, aoReceber;
class WorkerFalso {
  constructor() {
    workers.push(this);
    this.terminate = vi.fn();
  }
  postMessage(data) {
    if (data.base) {
      this.memoria = data.memoria;
      queueMicrotask(() => this.dizer({ pronto: true }));
    } else aoReceber(this, data);
  }
  dizer(data) {
    this.onmessage({ data });
  }
}

beforeEach(() => {
  workers = [];
  vi.useFakeTimers();
  vi.stubGlobal("Worker", WorkerFalso);
  vi.stubGlobal("crossOriginIsolated", true);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const terminado = { resposta: JSON.stringify({ erro: null }) };

it("mostra a saída e entrega ao input() o que foi digitado", async () => {
  const python = criarPython(() => {});
  let recebido;
  aoReceber = (w) => {
    w.dizer({ saida: "Nome: " });
    w.dizer({ lendo: true });
  };
  const aoEscrever = vi.fn();
  const aoLer = () => {
    python.responder("José\n");
    const { controle, texto } = workers[0].memoria;
    recebido = [controle[0], new TextDecoder().decode(texto.slice(0, controle[1]))];
    queueMicrotask(() => workers[0].dizer(terminado));
  };
  expect(await python.executar("input()", { aoEscrever, aoLer })).toEqual({ erro: null });
  expect(aoEscrever).toHaveBeenCalledWith("Nome: ");
  expect(recebido).toEqual([1, "José\n"]);
});

it("reinicia o Python quando o código não para com Ctrl+C", async () => {
  const python = criarPython(() => {});
  aoReceber = () => python.interromper();
  const fim = python.executar("while True: pass", { aoEscrever() {}, aoLer() {} });
  await vi.advanceTimersByTimeAsync(2000);
  expect(await fim).toEqual({ interrompido: true });
  expect(workers[0].memoria.interrupcao[0]).toBe(2);
  expect(workers[0].terminate).toHaveBeenCalled();
  expect(workers).toHaveLength(2);
});

it("não reinicia se o programa tratou o Ctrl+C e voltou a perguntar", async () => {
  const python = criarPython(() => {});
  let vezes = 0;
  aoReceber = (w) => w.dizer({ lendo: true });
  const aoLer = () => {
    if (++vezes > 1) return;
    python.interromper();
    queueMicrotask(() => workers[0].dizer({ lendo: true }));
  };
  const fim = python.executar(null, { aoEscrever() {}, aoLer });
  await vi.advanceTimersByTimeAsync(3000);
  expect(workers).toHaveLength(1);

  python.sair();
  expect([...workers[0].memoria.controle]).toEqual([1, 0]);
  workers[0].dizer(terminado);
  expect(await fim).toEqual({ erro: null });
});

it("interrompe a correção que passa do tempo", async () => {
  const python = criarPython(() => {});
  aoReceber = () => {};
  const fim = python.pedir({ codigo: "while True: pass", testes: [] });
  await vi.advanceTimersByTimeAsync(5100);
  expect(await fim).toEqual({ tempo: true });
  expect(workers).toHaveLength(2);
  python.encerrar();
  expect(workers[1].terminate).toHaveBeenCalled();
});

it("avisa quando o Python não carrega e tenta de novo no próximo pedido", async () => {
  const estados = [];
  const python = criarPython((e) => estados.push(e));
  workers[0].dizer({ falha: "sem rede" });
  await vi.advanceTimersByTimeAsync(0);
  expect(estados).toEqual(["carregando", "falhou"]);
  aoReceber = (w) => w.dizer({ resposta: '{"testes":[]}' });
  expect(await python.pedir({})).toEqual({ testes: [] });
});

it("relaciona cada pedido de ajuda com a sua resposta", async () => {
  const pedidos = [];
  aoReceber = (_, data) => pedidos.push(data);
  const a = ajudar("completar", "x");
  const b = ajudar("problemas", "y");
  await vi.advanceTimersByTimeAsync(0);
  for (const { id, acao } of pedidos.reverse())
    workers[0].dizer({ id, resposta: JSON.stringify(acao) });
  expect(await Promise.all([a, b])).toEqual(["completar", "problemas"]);
});
