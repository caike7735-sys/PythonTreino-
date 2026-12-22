// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App.jsx";
import { TODOS } from "../src/exercicios.js";

// O Python de verdade é testado em exercicios.test.js. Aqui interessa a interface.
const { ajudar, pedir, executar, responder, interromper, sair } = vi.hoisted(() => ({
  ajudar: vi.fn(),
  interromper: vi.fn(),
  sair: vi.fn(),
  pedir: vi.fn(),
  executar: vi.fn(),
  responder: vi.fn(),
}));
vi.mock("../src/python/cliente.js", () => ({
  criarPython: (aoMudar) => {
    aoMudar("pronto");
    return { pedir, executar, responder, interromper, sair, encerrar() {} };
  },
}));

// O jsdom não tem tela: vale como celular, que usa o editor leve no lugar do Monaco.
vi.stubGlobal("matchMedia", () => ({ matches: true }));
vi.mock("../src/python/linguagem.js", () => ({ ajudar }));

const certo = { testes: [{ ok: true, obtido: "Olá, Python!" }] };
const errado = { testes: [{ ok: false, obtido: "oi", diagnostico: "Compare os textos." }] };

const clicar = (nome) => fireEvent.click(screen.getByRole("button", { name: nome }));
const escrever = (value) =>
  fireEvent.change(screen.getByLabelText("Código Python"), { target: { value } });
const lista = () => within(screen.getByRole("navigation", { name: "Exercícios" }));
const titulo = () => screen.getByRole("heading", { level: 2 }).textContent;

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("treino-python-sessao", JSON.stringify({ visitante: true }));
  pedir.mockReset();
  executar.mockReset();
  ajudar.mockReset().mockResolvedValue(null);
  Element.prototype.scrollIntoView = () => {};
  window.scrollTo = () => {};
  render(<App />);
});
afterEach(cleanup);

it("abre uma dica a cada erro novo, sem gastar dica com o mesmo código", async () => {
  pedir.mockResolvedValue(errado);
  escrever('print("oi")');
  clicar("Testar resposta");
  expect(await screen.findByText("Compare os textos.")).toBeTruthy();
  expect(screen.getByText("Dica 1:")).toBeTruthy();

  clicar("Testar resposta");
  await vi.waitFor(() => expect(screen.queryByText(/nova dica apareceu/)).toBeNull());
  expect(screen.queryByText("Dica 2:")).toBeNull();

  escrever('print("ola")');
  clicar("Testar resposta");
  expect(await screen.findByText("Dica 2:")).toBeTruthy();
});

it("marca como resolvido, guarda o progresso e segue para o próximo", async () => {
  pedir.mockResolvedValue(certo);
  escrever('print("Olá, Python!")');
  clicar("Testar resposta");
  expect(await screen.findByText("Resposta certa!")).toBeTruthy();
  expect(JSON.parse(localStorage.getItem("treino-python")).feitos).toEqual({ ola: true });
  expect(pedir.mock.calls[0][0]).toMatchObject({ codigo: 'print("Olá, Python!")' });

  clicar(/^Próximo:/);
  expect(titulo()).toBe(TODOS[1].titulo);
  expect(screen.queryByText("Resposta certa!")).toBeNull();
});

it("roda no terminal, entrega o que foi digitado e explica o erro", async () => {
  let avisos, terminar;
  executar.mockImplementation((_, a) => {
    avisos = a;
    return new Promise((ok) => (terminar = ok));
  });
  escrever('x = int(input("X: "))');
  clicar("Executar");
  await vi.waitFor(() => expect(executar).toHaveBeenCalled());
  expect(executar.mock.calls[0][0]).toBe('x = int(input("X: "))');
  act(() => avisos.aoEscrever("X: "));

  const campo = screen.getByLabelText("Digite para o programa");
  fireEvent.change(campo, { target: { value: "oi" } });
  fireEvent.submit(campo.form);
  expect(responder).toHaveBeenCalledWith("oi\n");

  await act(async () =>
    terminar({ erro: { linha: 1, explicacao: "O int() só converte número." } }),
  );
  const tela = screen.getByRole("log").textContent;
  expect(tela).toBe("PS C:\\treino> python resposta.py\nX: oi\nPS C:\\treino> ");
  expect(screen.getByText(/só converte número/)).toBeTruthy();
});

it("aceita os comandos do terminal", () => {
  const campo = screen.getByLabelText("Comando do terminal");
  const digitar = (value) => {
    fireEvent.change(campo, { target: { value } });
    fireEvent.submit(campo.form);
  };
  const tela = () => screen.getByRole("log").textContent;
  digitar("python --version");
  expect(tela()).toContain("Python 3.14");
  digitar("dir");
  expect(tela()).toContain("Este terminal só tem");
  digitar("cls");
  expect(tela()).toBe("PS C:\\treino> ");

  fireEvent.keyDown(campo, { key: "ArrowUp" });
  fireEvent.keyDown(campo, { key: "ArrowUp" });
  expect(campo.value).toBe("dir");
  fireEvent.keyDown(campo, { key: "ArrowDown" });
  expect(campo.value).toBe("cls");
  fireEvent.keyDown(campo, { key: "c", ctrlKey: true });
  expect(campo.value).toBe("");
  expect(tela()).toContain("^C");
  fireEvent.keyDown(campo, { key: "l", ctrlKey: true });
  expect(tela()).toBe("PS C:\\treino> ");
});

it("sai do Python interativo antes de testar a resposta", async () => {
  let terminar;
  executar.mockImplementation((_, { aoEscrever }) => {
    aoEscrever(`${String.fromCharCode(27)}[1;35m>>> ${String.fromCharCode(27)}[0m`);
    return new Promise((ok) => (terminar = ok));
  });
  sair.mockImplementation(() => terminar({ erro: null }));
  pedir.mockResolvedValue(certo);
  const campo = screen.getByLabelText("Comando do terminal");
  fireEvent.change(campo, { target: { value: "python" } });
  fireEvent.submit(campo.form);
  expect(executar.mock.calls[0][0]).toBeNull();
  expect(screen.getByText(">>>").style.color).toBeTruthy();
  fireEvent.keyDown(campo, { key: "c", ctrlKey: true });
  expect(interromper).toHaveBeenCalledWith(undefined);

  clicar("Testar resposta");
  expect(await screen.findByText("Resposta certa!")).toBeTruthy();
  expect(sair).toHaveBeenCalledOnce();
});

it("ajuda a digitar no celular com sugestões, símbolos e problemas", async () => {
  // Faz o papel do navegador, que troca o texto escolhido e avisa o React.
  document.execCommand = (_, __, texto) => {
    const { value, selectionStart: a, selectionEnd: b } = campo;
    const novo = value.slice(0, a) + texto + value.slice(b);
    fireEvent.change(campo, { target: { value: novo } });
    campo.setSelectionRange(a + texto.length, a + texto.length);
  };
  ajudar.mockImplementation(async (acao) =>
    acao === "completar"
      ? [{ nome: "altura", tipo: "statement" }]
      : [{ linha: 1, coluna: 7, fim: 10, texto: '"alt" is not defined', ajuda: "Não existe." }],
  );
  const campo = screen.getByLabelText("Código Python");
  campo.focus();
  escrever("print");
  campo.setSelectionRange(5, 5);
  clicar("()");
  expect([campo.value, campo.selectionStart]).toEqual(["print()", 6]);

  fireEvent.change(campo, { target: { value: "print(alt)" } });
  campo.setSelectionRange(9, 9);
  fireEvent.click(await screen.findByRole("button", { name: "altura" }));
  expect(campo.value).toBe("print(altura)");

  fireEvent.click(await screen.findByRole("tab", { name: /Problemas/ }));
  fireEvent.click(await screen.findByRole("button", { name: /is not defined/ }));
  expect(campo.selectionStart).toBe(6);

  escrever("if x:");
  campo.setSelectionRange(5, 5);
  fireEvent.keyDown(campo, { key: "Enter" });
  expect(campo.value).toBe("if x:\n    ");
  clicar("Recomeçar");
  expect(campo.value).toBe("");
});

it("filtra por nível e por pendentes", () => {
  const doTema = (nivel) =>
    TODOS.filter((ex) => ex.tema === "variaveis" && (!nivel || ex.nivel === nivel)).length;
  expect(lista().getAllByRole("button")).toHaveLength(doTema());
  clicar("Difícil");
  expect(lista().getAllByRole("button")).toHaveLength(doTema("dificil"));
});

it("busca em todos os temas, sem exigir acentos, e oferece limpar os filtros", () => {
  const busca = screen.getByRole("searchbox");
  fireEvent.change(busca, { target: { value: "numeros romanos" } });
  expect(lista().getAllByRole("button")).toHaveLength(2);
  fireEvent.click(lista().getAllByRole("button")[0]);
  expect(titulo()).toMatch(/números romanos/i);

  fireEvent.change(busca, { target: { value: "xyz" } });
  clicar("Limpar filtros");
  expect(lista().getAllByRole("button").length).toBeGreaterThan(60);
});

it("mostra a solução só depois de todas as dicas", () => {
  for (let i = 0; i < TODOS[0].dicas.length; i++) clicar(/Ver (uma|outra) dica/);
  expect(screen.queryByLabelText("Solução")).toBeNull();
  clicar("Ver a solução");
  expect(screen.getByLabelText("Solução").textContent).toBe(TODOS[0].solucao);
});
