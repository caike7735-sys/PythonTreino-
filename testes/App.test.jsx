// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App.jsx";
import { TODOS } from "../src/exercicios.js";

// O Python de verdade é testado em exercicios.test.js. Aqui interessa a interface.
const pedir = vi.hoisted(() => vi.fn());
vi.mock("../src/python/cliente.js", () => ({
  criarPython: (aoMudar) => {
    aoMudar("pronto");
    return { pedir, encerrar() {} };
  },
}));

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
  expect(pedir.mock.calls[0][0]).toMatchObject({ modo: "testar", codigo: 'print("Olá, Python!")' });

  clicar(/^Próximo:/);
  expect(titulo()).toBe(TODOS[1].titulo);
  expect(screen.queryByText("Resposta certa!")).toBeNull();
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
